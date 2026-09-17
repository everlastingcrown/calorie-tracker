import ExpoModulesCore
import Foundation
import UIKit
import Vision

enum BarcodeImageScannerError: LocalizedError {
  case invalidImage

  var errorDescription: String? {
    "The selected image could not be opened."
  }
}

public final class BarcodeImageScannerModule: Module {
  private let symbologies: [VNBarcodeSymbology] = [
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

  public func definition() -> ModuleDefinition {
    Name("BarcodeImageScanner")

    AsyncFunction("scan") { (imageURI: String) throws -> [[String: String]] in
      guard let imageURL = URL(string: imageURI), imageURL.isFileURL else {
        throw BarcodeImageScannerError.invalidImage
      }

      let results = try self.scan(imageURL: imageURL)
      if !results.isEmpty {
        return results
      }

      // Vision assumes URL-backed images are upright. Photo-library assets may instead
      // store their orientation as metadata, and generated PNG barcodes may be transparent
      // or have no quiet margin. Redrawing through UIImage applies the orientation and
      // gives Vision an opaque, padded image without changing the original file.
      guard let preparedImage = self.prepareImage(at: imageURL) else {
        throw BarcodeImageScannerError.invalidImage
      }

      return try self.scan(cgImage: preparedImage)
    }
  }

  private func makeRequest() -> VNDetectBarcodesRequest {
    let request = VNDetectBarcodesRequest()
    request.symbologies = symbologies
    return request
  }

  private func scan(imageURL: URL) throws -> [[String: String]] {
    let request = makeRequest()
    try VNImageRequestHandler(url: imageURL, options: [:]).perform([request])
    return results(from: request)
  }

  private func scan(cgImage: CGImage) throws -> [[String: String]] {
    let request = makeRequest()
    try VNImageRequestHandler(cgImage: cgImage, orientation: .up, options: [:])
      .perform([request])
    return results(from: request)
  }

  private func results(from request: VNDetectBarcodesRequest) -> [[String: String]] {
    (request.results ?? []).compactMap { observation in
      guard let data = observation.payloadStringValue, !data.isEmpty else { return nil }
      return ["data": data]
    }
  }

  private func prepareImage(at imageURL: URL) -> CGImage? {
    guard let image = UIImage(contentsOfFile: imageURL.path) else { return nil }

    let imageSize = image.size
    guard imageSize.width > 0, imageSize.height > 0 else { return nil }

    let padding = max(16, min(128, ceil(min(imageSize.width, imageSize.height) * 0.05)))
    let canvasSize = CGSize(
      width: imageSize.width + padding * 2,
      height: imageSize.height + padding * 2
    )
    let format = UIGraphicsImageRendererFormat()
    format.scale = image.scale
    format.opaque = true
    let renderer = UIGraphicsImageRenderer(size: canvasSize, format: format)
    let preparedImage = renderer.image { context in
      UIColor.white.setFill()
      context.fill(CGRect(origin: .zero, size: canvasSize))
      image.draw(
        in: CGRect(x: padding, y: padding, width: imageSize.width, height: imageSize.height)
      )
    }

    return preparedImage.cgImage
  }
}
