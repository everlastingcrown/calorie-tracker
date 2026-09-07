import ExpoModulesCore
import Foundation

public final class BrandedFoodDatabaseModule: Module {
  private let lock = NSLock()
  private var cancellations: [String: CancellationFlag] = [:]
  private var foodJSONStreams: [String: FoodJSONStream] = [:]

  public func definition() -> ModuleDefinition {
    Name("BrandedFoodDatabase")

    AsyncFunction("decompressGzip") {
      (inputURI: String, maxOutputBytes: Double, operationID: String) throws -> [String: Any] in
      guard maxOutputBytes.isFinite, maxOutputBytes > 0, maxOutputBytes <= Double(Int64.max) else {
        throw BrandedFoodDatabaseError.invalidLimit
      }
      let input = try self.fileURL(inputURI)
      let output = FileManager.default.temporaryDirectory
        .appendingPathComponent("branded-food-decompressed-\(UUID().uuidString).json")
      let cancellation = self.cancellation(for: operationID)

      do {
        let byteLength = try GzipFileDecompressor.decompress(
          input: input,
          output: output,
          maxOutputBytes: Int64(maxOutputBytes),
          cancellation: cancellation
        )
        self.removeCancellation(for: operationID)
        return ["uri": output.absoluteString, "byteLength": Double(byteLength)]
      } catch {
        self.removeCancellation(for: operationID)
        try? FileManager.default.removeItem(at: output)
        throw error
      }
    }

    Function("cancelGzipDecompression") { (operationID: String) in
      self.cancellation(for: operationID).cancel()
    }

    AsyncFunction("sha256File") { (inputURI: String) throws -> String in
      try FileSHA256.digest(self.fileURL(inputURI))
    }

    AsyncFunction("openFoodJsonStream") { (inputURI: String, operationID: String) throws in
      let stream = try FoodJSONStream(file: self.fileURL(inputURI))
      self.lock.lock()
      let previous = self.foodJSONStreams.updateValue(stream, forKey: operationID)
      self.lock.unlock()
      previous?.close()
    }

    AsyncFunction("readFoodJsonChunk") {
      (operationID: String, maxChunkSize: Int) throws -> [String: Any] in
      self.lock.lock()
      let stream = self.foodJSONStreams[operationID]
      self.lock.unlock()
      guard let stream else { throw BrandedFoodDatabaseError.streamClosed }
      let chunk = try stream.readChunk(maxChunkSize: maxChunkSize)
      return ["foodsJson": chunk.foodsJSON, "done": chunk.done]
    }

    Function("closeFoodJsonStream") { (operationID: String) in
      self.lock.lock()
      let stream = self.foodJSONStreams.removeValue(forKey: operationID)
      self.lock.unlock()
      stream?.close()
    }
  }

  private func fileURL(_ value: String) throws -> URL {
    guard let url = URL(string: value), url.isFileURL, !url.path.isEmpty else {
      throw BrandedFoodDatabaseError.invalidFile
    }
    return url
  }

  private func cancellation(for operationID: String) -> CancellationFlag {
    lock.lock()
    defer { lock.unlock() }
    if let cancellation = cancellations[operationID] { return cancellation }
    let cancellation = CancellationFlag()
    cancellations[operationID] = cancellation
    return cancellation
  }

  private func removeCancellation(for operationID: String) {
    lock.lock()
    cancellations.removeValue(forKey: operationID)
    lock.unlock()
  }
}
