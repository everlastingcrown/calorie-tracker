import CryptoKit
import Foundation
import zlib

private let streamBufferSize = 64 * 1024
private let maximumJSONValueBytes = 8 * 1024 * 1024
private let invalidDatabaseMessage = "Branded food database is invalid."

enum BrandedFoodDatabaseError: LocalizedError {
  case invalidDatabase
  case invalidFile
  case invalidLimit
  case outputTooLarge
  case cancelled
  case streamClosed
  case streamComplete
  case gzip(String)

  var errorDescription: String? {
    switch self {
    case .invalidDatabase: return invalidDatabaseMessage
    case .invalidFile: return "Database must be a local file."
    case .invalidLimit: return "Maximum decompressed size must be positive."
    case .outputTooLarge: return "Database is larger than the configured storage limit."
    case .cancelled: return "Database install cancelled."
    case .streamClosed: return "Branded food database stream is unavailable."
    case .streamComplete: return "Branded food database stream is complete."
    case .gzip(let message): return message
    }
  }
}

final class CancellationFlag {
  private let lock = NSLock()
  private var value = false

  func cancel() {
    lock.lock()
    value = true
    lock.unlock()
  }

  var isCancelled: Bool {
    lock.lock()
    defer { lock.unlock() }
    return value
  }
}

enum FileSHA256 {
  static func digest(_ url: URL) throws -> String {
    let handle = try FileHandle(forReadingFrom: url)
    defer { try? handle.close() }
    var hasher = SHA256()

    while let data = try handle.read(upToCount: streamBufferSize), !data.isEmpty {
      hasher.update(data: data)
    }
    return hasher.finalize().map { String(format: "%02x", $0) }.joined()
  }
}

enum GzipFileDecompressor {
  static func decompress(
    input: URL,
    output: URL,
    maxOutputBytes: Int64,
    cancellation: CancellationFlag
  ) throws -> Int64 {
    guard maxOutputBytes > 0 else { throw BrandedFoodDatabaseError.invalidLimit }
    guard let gzip = gzopen(input.path, "rb") else {
      throw BrandedFoodDatabaseError.gzip("Compressed database could not be opened.")
    }
    defer { gzclose(gzip) }

    FileManager.default.createFile(atPath: output.path, contents: nil)
    let destination = try FileHandle(forWritingTo: output)
    defer { try? destination.close() }
    var buffer = [UInt8](repeating: 0, count: streamBufferSize)
    var outputBytes: Int64 = 0

    while true {
      if cancellation.isCancelled { throw BrandedFoodDatabaseError.cancelled }
      let count = gzread(gzip, &buffer, UInt32(buffer.count))
      if count < 0 {
        var errorNumber: Int32 = 0
        let errorPointer = gzerror(gzip, &errorNumber)
        let message = errorPointer.map { String(cString: $0) }
          ?? "Compressed database is invalid."
        throw BrandedFoodDatabaseError.gzip(message)
      }
      if count == 0 { break }
      if outputBytes > maxOutputBytes - Int64(count) {
        throw BrandedFoodDatabaseError.outputTooLarge
      }
      try destination.write(contentsOf: Data(buffer[0..<Int(count)]))
      outputBytes += Int64(count)
    }
    return outputBytes
  }
}

private final class BufferedByteReader {
  private let handle: FileHandle
  private var buffer = Data()
  private var offset = 0
  private var reachedEnd = false

  init(url: URL) throws {
    handle = try FileHandle(forReadingFrom: url)
  }

  deinit { try? handle.close() }

  func close() { try? handle.close() }

  func peek() throws -> UInt8? {
    try refillIfNeeded()
    return offset < buffer.count ? buffer[offset] : nil
  }

  func read() throws -> UInt8? {
    let byte = try peek()
    if byte != nil { offset += 1 }
    return byte
  }

  private func refillIfNeeded() throws {
    guard offset >= buffer.count, !reachedEnd else { return }
    buffer = try handle.read(upToCount: streamBufferSize) ?? Data()
    offset = 0
    reachedEnd = buffer.isEmpty
  }

  func skipWhitespace() throws {
    while let byte = try peek(), byte == 0x20 || byte == 0x0a || byte == 0x0d || byte == 0x09 {
      _ = try read()
    }
  }

  func expect(_ expected: UInt8) throws {
    try skipWhitespace()
    guard try read() == expected else { throw BrandedFoodDatabaseError.invalidDatabase }
  }

  func readJSONValue(delimiters: Set<UInt8>) throws -> Data {
    try skipWhitespace()
    guard try peek() != nil else { throw BrandedFoodDatabaseError.invalidDatabase }
    var result = Data()
    var depth = 0
    var inString = false
    var escaped = false

    while let byte = try peek() {
      if !inString && depth == 0 && delimiters.contains(byte) { break }
      _ = try read()
      result.append(byte)
      if result.count > maximumJSONValueBytes { throw BrandedFoodDatabaseError.invalidDatabase }

      if inString {
        if escaped { escaped = false }
        else if byte == 0x5c { escaped = true }
        else if byte == 0x22 { inString = false }
      } else if byte == 0x22 {
        inString = true
      } else if byte == 0x7b || byte == 0x5b {
        depth += 1
      } else if byte == 0x7d || byte == 0x5d {
        depth -= 1
        if depth < 0 { throw BrandedFoodDatabaseError.invalidDatabase }
      }
    }

    while let last = result.last, last == 0x20 || last == 0x0a || last == 0x0d || last == 0x09 {
      result.removeLast()
    }
    guard !result.isEmpty, !inString, depth == 0 else {
      throw BrandedFoodDatabaseError.invalidDatabase
    }
    return result
  }
}

struct FoodJSONChunk {
  let foodsJSON: String
  let done: Bool
}

final class FoodJSONStream {
  private let lock = NSLock()
  private let reader: BufferedByteReader
  private var wrapped = false
  private var done = false
  private var closed = false

  init(file: URL) throws {
    reader = try BufferedByteReader(url: file)
    do {
      try reader.skipWhitespace()
      switch try reader.peek() {
      case 0x5b:
        try reader.expect(0x5b)
      case 0x7b:
        wrapped = true
        try reader.expect(0x7b)
        try findFoodsArray()
      default:
        throw BrandedFoodDatabaseError.invalidDatabase
      }
    } catch {
      reader.close()
      throw error
    }
  }

  func close() {
    lock.lock()
    defer { lock.unlock() }
    guard !closed else { return }
    closed = true
    reader.close()
  }

  func readChunk(maxChunkSize: Int) throws -> FoodJSONChunk {
    guard maxChunkSize > 0 else { throw BrandedFoodDatabaseError.invalidDatabase }
    lock.lock()
    defer { lock.unlock() }
    guard !closed else { throw BrandedFoodDatabaseError.streamClosed }
    guard !done else { throw BrandedFoodDatabaseError.streamComplete }

    var values: [Data] = []
    try reader.skipWhitespace()
    while values.count < maxChunkSize, try reader.peek() != 0x5d {
      let value = try reader.readJSONValue(delimiters: [0x2c, 0x5d])
      guard isValidJSONValue(value) else {
        throw BrandedFoodDatabaseError.invalidDatabase
      }
      values.append(value)
      try reader.skipWhitespace()
      guard let delimiter = try reader.peek() else { throw BrandedFoodDatabaseError.invalidDatabase }
      if delimiter == 0x2c {
        _ = try reader.read()
        try reader.skipWhitespace()
        if try reader.peek() == 0x5d { throw BrandedFoodDatabaseError.invalidDatabase }
      } else if delimiter != 0x5d {
        throw BrandedFoodDatabaseError.invalidDatabase
      }
    }

    try reader.skipWhitespace()
    if try reader.peek() == 0x5d {
      _ = try reader.read()
      try finishDocument()
      done = true
    }

    var output = Data([0x5b])
    for (index, value) in values.enumerated() {
      if index > 0 { output.append(0x2c) }
      output.append(value)
    }
    output.append(0x5d)
    guard let json = String(data: output, encoding: .utf8) else {
      throw BrandedFoodDatabaseError.invalidDatabase
    }
    return FoodJSONChunk(foodsJSON: json, done: done)
  }

  private func findFoodsArray() throws {
    try reader.skipWhitespace()
    while try reader.peek() != 0x7d {
      let rawKey = try reader.readJSONValue(delimiters: [0x3a])
      guard let key = try JSONSerialization.jsonObject(with: rawKey, options: [.fragmentsAllowed]) as? String else {
        throw BrandedFoodDatabaseError.invalidDatabase
      }
      try reader.expect(0x3a)
      if key == "foods" {
        try reader.expect(0x5b)
        return
      }
      let value = try reader.readJSONValue(delimiters: [0x2c, 0x7d])
      guard isValidJSONValue(value) else {
        throw BrandedFoodDatabaseError.invalidDatabase
      }
      try reader.skipWhitespace()
      let delimiter = try reader.read()
      if delimiter == 0x7d { break }
      guard delimiter == 0x2c else { throw BrandedFoodDatabaseError.invalidDatabase }
    }
    throw BrandedFoodDatabaseError.invalidDatabase
  }

  private func finishDocument() throws {
    if wrapped {
      try reader.skipWhitespace()
      while try reader.peek() != 0x7d {
        try reader.expect(0x2c)
        let rawKey = try reader.readJSONValue(delimiters: [0x3a])
        guard let key = try JSONSerialization.jsonObject(with: rawKey, options: [.fragmentsAllowed]) as? String,
              key != "foods" else {
          throw BrandedFoodDatabaseError.invalidDatabase
        }
        try reader.expect(0x3a)
        let value = try reader.readJSONValue(delimiters: [0x2c, 0x7d])
        guard isValidJSONValue(value) else {
          throw BrandedFoodDatabaseError.invalidDatabase
        }
        try reader.skipWhitespace()
      }
      try reader.expect(0x7d)
    }
    try reader.skipWhitespace()
    guard try reader.read() == nil else { throw BrandedFoodDatabaseError.invalidDatabase }
  }
}

private func isValidJSONValue(_ data: Data) -> Bool {
  (try? JSONSerialization.jsonObject(with: data, options: [.fragmentsAllowed])) != nil
}
