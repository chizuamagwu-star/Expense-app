import Foundation

/// Where a capture or account came from.
public enum CaptureSource: String, Codable, Sendable, CaseIterable {
    case financeKit
    case shortcut
    case manual
    case receipt
}

public enum ExpenseStatus: String, Codable, Sendable, CaseIterable {
    case auto
    case needsReview
    case confirmed
}

public enum MatchMethod: String, Codable, Sendable, CaseIterable {
    case exact
    case fuzzy
    case manual
}

/// How an item got onto the grocery list.
public enum GroceryItemSource: String, Codable, Sendable, CaseIterable {
    case manual
    case siri
    case receipt
    case staple
}
