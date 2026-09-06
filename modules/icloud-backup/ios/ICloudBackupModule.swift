import ExpoModulesCore
import Foundation

public final class ICloudBackupModule: Module {
  private let backupFileName = "calorie-tracker-backup.json"

  public func definition() -> ModuleDefinition {
    Name("ICloudBackup")

    AsyncFunction("getAccountStatus") { (containerIdentifier: String) -> String in
      guard FileManager.default.ubiquityIdentityToken != nil else {
        return "signed_out"
      }
      return self.containerURL(containerIdentifier) == nil ? "unavailable" : "available"
    }

    AsyncFunction("readBackup") { (containerIdentifier: String) throws -> String? in
      guard let fileURL = self.backupURL(containerIdentifier) else {
        throw ICloudBackupUnavailableException()
      }
      guard FileManager.default.fileExists(atPath: fileURL.path) else {
        return nil
      }

      try? FileManager.default.startDownloadingUbiquitousItem(at: fileURL)
      return try String(contentsOf: fileURL, encoding: .utf8)
    }

    AsyncFunction("writeBackup") { (containerIdentifier: String, contents: String) throws in
      guard let fileURL = self.backupURL(containerIdentifier) else {
        throw ICloudBackupUnavailableException()
      }
      let directory = fileURL.deletingLastPathComponent()
      try FileManager.default.createDirectory(
        at: directory,
        withIntermediateDirectories: true,
        attributes: nil
      )
      try contents.write(to: fileURL, atomically: true, encoding: .utf8)
    }

    AsyncFunction("deleteBackup") { (containerIdentifier: String) throws in
      guard let fileURL = self.backupURL(containerIdentifier) else {
        throw ICloudBackupUnavailableException()
      }
      if FileManager.default.fileExists(atPath: fileURL.path) {
        try FileManager.default.removeItem(at: fileURL)
      }
    }
  }

  private func containerURL(_ identifier: String) -> URL? {
    FileManager.default.url(forUbiquityContainerIdentifier: identifier)
  }

  private func backupURL(_ identifier: String) -> URL? {
    containerURL(identifier)?
      .appendingPathComponent("Documents", isDirectory: true)
      .appendingPathComponent(backupFileName, isDirectory: false)
  }
}

private final class ICloudBackupUnavailableException: Exception {
  override var reason: String {
    "iCloud Drive is unavailable. Check that you are signed in to iCloud and that this build has a provisioned iCloud container."
  }
}
