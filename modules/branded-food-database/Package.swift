// swift-tools-version: 5.9
import PackageDescription

let package = Package(
  name: "BrandedFoodDatabaseCore",
  platforms: [.macOS(.v13), .iOS(.v15)],
  products: [.library(name: "BrandedFoodDatabaseCore", targets: ["BrandedFoodDatabaseCore"])],
  targets: [
    .target(
      name: "BrandedFoodDatabaseCore",
      path: "ios",
      exclude: ["BrandedFoodDatabase.podspec", "BrandedFoodDatabaseModule.swift"],
      linkerSettings: [.linkedLibrary("z")]
    ),
    .testTarget(
      name: "BrandedFoodDatabaseCoreTests",
      dependencies: ["BrandedFoodDatabaseCore"],
      path: "ios-tests"
    ),
  ]
)
