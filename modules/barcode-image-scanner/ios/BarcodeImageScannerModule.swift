import ExpoModulesCore
import Foundation
import Vision

enum BarcodeImageScannerError: LocalizedError {
  case invalidImage

  var errorDescription: String? {
    "The selected image could not be opened."
  }
}

public final class BarcodeImageScannerModule: Module {
  public func definition() -> ModuleDefinition {
    Name("BarcodeImageScanner")

    AsyncFunction("scan") { (imageURI: String) throws -> [[String: String]] in
      guard let imageURL = URL(string: imageURI), imageURL.isFileURL else {
        throw BarcodeImageScannerError.invalidImage
      }

      let request = VNDetectBarcodesRequest()
      request.symbologies = [
        .ean13,
        .ean8,
        .upca,
        .upce,
        .code128,
        .code39,
        .code93,
        .itf14,
        .codabar,
      ]
      let handler = VNImageRequestHandler(url: imageURL, options: [:])
      try handler.perform([request])

      return (request.results ?? []).compactMap { observation in
        guard let data = observation.payloadStringValue, !data.isEmpty else { return nil }
        return ["data": data]
      }
    }
  }
}
