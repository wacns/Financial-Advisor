import ExpoModulesCore
import Vision
import Foundation
import UIKit

// LiveContainer sets one of these for the app it is running (LP_ in its multitask mode).
private func isInsideLiveContainer() -> Bool {
  return getenv("LC_HOME_PATH") != nil || getenv("LP_HOME_PATH") != nil
}

public class FinancialAdvisorNativeModule: Module {
  private let speech = FinancialAdvisorSpeechCapture()
  public func definition() -> ModuleDefinition {
    Name("FinancialAdvisorNative")
    AsyncFunction("recognize") { (uri: String) -> String in
      guard let url = URL(string: uri), url.isFileURL else {
        throw NSError(domain: "FinancialAdvisor", code: 1, userInfo: [NSLocalizedDescriptionKey: "Choose a local receipt image."])
      }
      let request = VNRecognizeTextRequest()
      request.recognitionLevel = .accurate
      request.recognitionLanguages = ["en-US"]
      request.usesLanguageCorrection = true
      try VNImageRequestHandler(url: url).perform([request])
      return (request.results ?? []).compactMap { $0.topCandidates(1).first?.string }.joined(separator: "\n")
    }
    AsyncFunction("recognizeSpeech") { (language: String, promise: Promise) in
      DispatchQueue.main.async { self.speech.start(language: language, promise: promise) }
    }
    AsyncFunction("stopSpeech") { DispatchQueue.main.async { self.speech.stop() } }
    OnDestroy { DispatchQueue.main.async { self.speech.cancel() } }
    AsyncFunction("updateWidgets") { (_: String) in }
    AsyncFunction("requestWidget") { return false }
    Constant("insideLiveContainer") { isInsideLiveContainer() }
    // LiveContainer cannot install an app while that app is running inside it, so the app has to
    // close once the install page is open. Outside LiveContainer this does nothing.
    AsyncFunction("openAndClose") { (address: String, promise: Promise) in
      guard isInsideLiveContainer(), let url = URL(string: address), url.scheme == "https" else {
        promise.resolve(false)
        return
      }
      DispatchQueue.main.async {
        UIApplication.shared.open(url, options: [:]) { opened in
          promise.resolve(opened)
          if opened { DispatchQueue.main.asyncAfter(deadline: .now() + 1) { exit(0) } }
        }
      }
    }
  }
}
