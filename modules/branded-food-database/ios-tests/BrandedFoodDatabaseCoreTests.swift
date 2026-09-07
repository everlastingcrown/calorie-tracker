import Foundation
import XCTest
@testable import BrandedFoodDatabaseCore

final class BrandedFoodDatabaseCoreTests: XCTestCase {
  func testStreamsRepresentativeLargePayloadInBoundedChunks() throws {
    let count = 50_001
    let file = temporaryURL(extension: "json")
    let output = OutputStream(url: file, append: false)!
    output.open()
    write("{\"schemaVersion\":1,\"foods\":[", to: output)
    for index in 0..<count {
      write("\(index == 0 ? "" : ","){\"id\":\"food-\(index)\",\"name\":\"Food \(index)\"}", to: output)
    }
    write("],\"source\":\"benchmark\"}", to: output)
    output.close()
    defer { try? FileManager.default.removeItem(at: file) }

    var chunkSizes: [Int] = []
    measure {
      let stream = try! FoodJSONStream(file: file)
      defer { stream.close() }
      chunkSizes.removeAll(keepingCapacity: true)
      var done = false
      while !done {
        let chunk = try! stream.readChunk(maxChunkSize: 2_000)
        let foods = try! JSONSerialization.jsonObject(with: Data(chunk.foodsJSON.utf8)) as! [Any]
        chunkSizes.append(foods.count)
        done = chunk.done
      }
    }
    XCTAssertEqual(chunkSizes, Array(repeating: 2_000, count: 25) + [1])
  }

  func testRejectsMalformedAndDuplicateFoodsPayloads() throws {
    for json in ["{\"items\":[]}", "[{\"id\":1},]", "{\"foods\":[],\"foods\":[]}"] {
      let file = try writeTemporary(json)
      defer { try? FileManager.default.removeItem(at: file) }
      XCTAssertThrowsError(try {
        let stream = try FoodJSONStream(file: file)
        defer { stream.close() }
        _ = try stream.readChunk(maxChunkSize: 2_000)
      }())
    }
  }

  func testStreamsSHA256WithoutLoadingTheFile() throws {
    let file = temporaryURL(extension: "bin")
    try Data(repeating: 0x61, count: 1_000_000).write(to: file)
    defer { try? FileManager.default.removeItem(at: file) }
    XCTAssertEqual(
      try FileSHA256.digest(file),
      "cdc76e5c9914fb9281a1c7e284d73e67f1809a48a497200e046d39ccc7112cd0"
    )
  }

  func testDecompressionHonorsSizeLimitAndCancellation() throws {
    let fixture = "H4sIAAAAAAAAA+3BMQ0AAADDoNS/6WnYDxQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA8BpFGO81QA0DAA=="
    let input = temporaryURL(extension: "json.gz")
    try XCTUnwrap(Data(base64Encoded: fixture)).write(to: input)
    defer { try? FileManager.default.removeItem(at: input) }

    let oversizedOutput = temporaryURL(extension: "json")
    defer { try? FileManager.default.removeItem(at: oversizedOutput) }
    XCTAssertThrowsError(
      try GzipFileDecompressor.decompress(
        input: input,
        output: oversizedOutput,
        maxOutputBytes: 100_000,
        cancellation: CancellationFlag()
      )
    )

    let cancelled = CancellationFlag()
    cancelled.cancel()
    let cancelledOutput = temporaryURL(extension: "json")
    defer { try? FileManager.default.removeItem(at: cancelledOutput) }
    XCTAssertThrowsError(
      try GzipFileDecompressor.decompress(
        input: input,
        output: cancelledOutput,
        maxOutputBytes: 300_000,
        cancellation: cancelled
      )
    )
  }

  private func temporaryURL(extension suffix: String) -> URL {
    FileManager.default.temporaryDirectory
      .appendingPathComponent("branded-food-test-\(UUID().uuidString).\(suffix)")
  }

  private func writeTemporary(_ string: String) throws -> URL {
    let url = temporaryURL(extension: "json")
    try string.write(to: url, atomically: true, encoding: .utf8)
    return url
  }

  private func write(_ string: String, to output: OutputStream) {
    let bytes = Array(string.utf8)
    bytes.withUnsafeBufferPointer { pointer in
      XCTAssertEqual(output.write(pointer.baseAddress!, maxLength: pointer.count), pointer.count)
    }
  }
}
