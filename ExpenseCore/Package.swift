// swift-tools-version: 6.2
import PackageDescription

// ExpenseCore holds the Domain layer: money, SwiftData models and pure logic.
// The iOS app target depends on it as a local package, and `swift test`
// runs its tests on a Mac without a simulator.
let package = Package(
    name: "ExpenseCore",
    platforms: [.iOS(.v26), .macOS(.v26)],
    products: [
        .library(name: "ExpenseCore", targets: ["ExpenseCore"])
    ],
    targets: [
        .target(name: "ExpenseCore", resources: [.process("Resources")]),
        .testTarget(name: "ExpenseCoreTests", dependencies: ["ExpenseCore"])
    ]
)
