import ExpoModulesCore
import Vision

public class SupplierBillOcrModule: Module {
  public func definition() -> ModuleDefinition {
    Name("SupplierBillOcr")

    AsyncFunction("recognize") { (url: URL) -> [[String: Any]] in
      let request = VNRecognizeTextRequest()
      request.recognitionLevel = .accurate
      request.usesLanguageCorrection = false
      try VNImageRequestHandler(url: url, options: [:]).perform([request])
      return (request.results ?? []).compactMap { observation in
        guard let candidate = observation.topCandidates(1).first else { return nil }
        let box = observation.boundingBox
        return [
          "text": candidate.string,
          "x": box.minX,
          "y": 1 - box.maxY,
          "height": box.height
        ]
      }
    }
  }
}
