import ExpoModulesCore
import Foundation
import ImageIO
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

      guard let sourceImage = self.loadImage(at: imageURL) else {
        throw BarcodeImageScannerError.invalidImage
      }

      let results = try self.scan(
        cgImage: sourceImage.image,
        orientation: sourceImage.orientation
      )
      if !results.isEmpty {
        return results
      }

      // Some generated barcodes have transparency or no quiet margin. Redraw with
      // Core Graphics so the fallback remains available when Core Image has no Metal
      // renderer (notably in the iOS simulator).
      guard let preparedImage = self.addQuietMargin(to: sourceImage.image) else {
        throw BarcodeImageScannerError.invalidImage
      }

      return try self.scan(cgImage: preparedImage, orientation: sourceImage.orientation)
    }
  }

  private func makeRequest() -> VNDetectBarcodesRequest {
    let request = VNDetectBarcodesRequest()
    request.symbologies = symbologies
    return request
  }

  private func scan(
    cgImage: CGImage,
    orientation: CGImagePropertyOrientation
  ) throws -> [[String: String]] {
    let request = makeRequest()
    try VNImageRequestHandler(cgImage: cgImage, orientation: orientation, options: [:])
      .perform([request])
    return results(from: request)
  }

  private func results(from request: VNDetectBarcodesRequest) -> [[String: String]] {
    (request.results ?? []).compactMap { observation in
      guard let data = observation.payloadStringValue, !data.isEmpty else { return nil }
      return ["data": data]
    }
  }

  private func loadImage(
    at imageURL: URL
  ) -> (image: CGImage, orientation: CGImagePropertyOrientation)? {
    guard
      let source = CGImageSourceCreateWithURL(imageURL as CFURL, nil),
      let image = CGImageSourceCreateImageAtIndex(source, 0, nil)
    else {
      return nil
    }

    let properties = CGImageSourceCopyPropertiesAtIndex(source, 0, nil) as? [CFString: Any]
    let orientationValue = (properties?[kCGImagePropertyOrientation] as? NSNumber)?.uint32Value
    let orientation = orientationValue.flatMap(CGImagePropertyOrientation.init(rawValue:)) ?? .up
    return (image, orientation)
  }

  private func addQuietMargin(to image: CGImage) -> CGImage? {
    guard image.width > 0, image.height > 0 else { return nil }

    let padding = max(16, min(128, Int(ceil(Double(min(image.width, image.height)) * 0.05))))
    let width = image.width + padding * 2
    let height = image.height + padding * 2
    guard
      let context = CGContext(
        data: nil,
        width: width,
        height: height,
        bitsPerComponent: 8,
        bytesPerRow: 0,
        space: CGColorSpaceCreateDeviceRGB(),
        bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue
      )
    else {
      return nil
    }

    context.setFillColor(CGColor(gray: 1, alpha: 1))
    context.fill(CGRect(x: 0, y: 0, width: CGFloat(width), height: CGFloat(height)))
    context.interpolationQuality = .none
    context.draw(
      image,
      in: CGRect(
        x: CGFloat(padding),
        y: CGFloat(padding),
        width: CGFloat(image.width),
        height: CGFloat(image.height)
      )
    )
    return context.makeImage()
  }
}
