import Foundation
import SwiftData

/// Where a category guess came from, strongest first.
public enum CategoryGuessSource: String, Sendable {
    case userRule
    case dictionary
    case model
    case fallback
}

public struct CategoryGuess: Sendable, Equatable {
    public let categoryName: String
    public let confidence: Double
    public let source: CategoryGuessSource
    public let isWork: Bool?
}

/// An AI that suggests a category. The app plugs in Apple's on-device
/// Foundation Models here; a server model can be added later.
public protocol CategoryModel: Sendable {
    /// Returns one of `categories` and a confidence from 0 to 1, or nil if unavailable.
    func suggestCategory(merchant: String, amount: Money, categories: [String]) async -> (category: String, confidence: Double)?
}

/// Categorises expenses: the user's own rules, then the merchant dictionary,
/// then the on-device model, then "Other". Low confidence goes to review.
@MainActor
public struct Categoriser {
    public static let reviewThreshold = 0.7
    public static let fallbackCategory = "Other"

    public let context: ModelContext
    public let dictionary: MerchantDictionary
    public let model: (any CategoryModel)?

    public init(context: ModelContext, dictionary: MerchantDictionary = .bundled, model: (any CategoryModel)? = nil) {
        self.context = context
        self.dictionary = dictionary
        self.model = model
    }

    /// Works out the merchant and category for an expense and saves it.
    @discardableResult
    public func categorise(_ expense: Expense, rawMerchant: String) async throws -> CategoryGuess {
        let match = dictionary.match(rawMerchant)
        let displayName = match?.name ?? MerchantNameCleaner.clean(rawMerchant)
        let merchant = displayName.isEmpty ? nil : try findOrCreateMerchant(named: displayName, alias: rawMerchant)
        expense.merchant = merchant

        let guess = try await guessCategory(merchant: merchant, displayName: displayName, match: match, amount: expense.amount)
        expense.category = try category(named: guess.categoryName)
        expense.confidence = guess.confidence
        if let isWork = guess.isWork { expense.isWork = isWork }
        if expense.status != .confirmed {
            expense.status = guess.confidence < Self.reviewThreshold ? .needsReview : .auto
        }
        try context.save()
        return guess
    }

    /// The user changed the category: apply it, confirm the expense, and remember it for this merchant.
    public func recordCorrection(_ expense: Expense, category: ExpenseCategory, isWork: Bool? = nil) throws {
        expense.category = category
        expense.confidence = 1.0
        expense.status = .confirmed
        if let isWork { expense.isWork = isWork }

        if let merchant = expense.merchant {
            if let existing = try rule(for: merchant) {
                existing.category = category
                if let isWork { existing.isWork = isWork }
            } else {
                context.insert(MerchantRule(merchant: merchant, category: category, isWork: isWork ?? expense.isWork))
            }
        }
        try context.save()
    }

    // MARK: Pipeline

    func guessCategory(merchant: Merchant?, displayName: String, match: MerchantDictionary.Match?, amount: Money) async throws -> CategoryGuess {
        // 1. The user's own rule always wins.
        if let merchant, let userRule = try rule(for: merchant), let name = userRule.category?.name {
            return CategoryGuess(categoryName: name, confidence: 1.0, source: .userRule, isWork: userRule.isWork)
        }
        // 2. The bundled merchant dictionary.
        if let match, try category(named: match.category) != nil {
            return CategoryGuess(categoryName: match.category, confidence: 0.9, source: .dictionary, isWork: nil)
        }
        // 3. The on-device model, if there is one.
        let names = try allCategoryNames()
        if let model, !displayName.isEmpty,
           let suggestion = await model.suggestCategory(merchant: displayName, amount: amount, categories: names),
           names.contains(suggestion.category) {
            let confidence = min(max(suggestion.confidence, 0), 1)
            return CategoryGuess(categoryName: suggestion.category, confidence: confidence, source: .model, isWork: nil)
        }
        // 4. Give up gracefully.
        return CategoryGuess(categoryName: Self.fallbackCategory, confidence: 0.3, source: .fallback, isWork: nil)
    }

    func findOrCreateMerchant(named name: String, alias: String) throws -> Merchant {
        let descriptor = FetchDescriptor<Merchant>(predicate: #Predicate { $0.canonicalName == name })
        let aliasText = alias.trimmingCharacters(in: .whitespacesAndNewlines)
        if let existing = try context.fetch(descriptor).first {
            if !aliasText.isEmpty, !existing.aliases.contains(aliasText) { existing.aliases.append(aliasText) }
            return existing
        }
        let merchant = Merchant(canonicalName: name, aliases: aliasText.isEmpty ? [] : [aliasText])
        context.insert(merchant)
        return merchant
    }

    /// The user's rule for a merchant. Fetched rather than read from `merchant.rules`,
    /// so a rule inserted moments ago is always found.
    func rule(for merchant: Merchant) throws -> MerchantRule? {
        let id = merchant.persistentModelID
        return try context.fetch(FetchDescriptor<MerchantRule>()).first { $0.merchant?.persistentModelID == id }
    }

    func category(named name: String) throws -> ExpenseCategory? {
        try context.fetch(FetchDescriptor<ExpenseCategory>(predicate: #Predicate { $0.name == name })).first
    }

    func allCategoryNames() throws -> [String] {
        try context.fetch(FetchDescriptor<ExpenseCategory>(sortBy: [SortDescriptor(\.sortOrder)])).map(\.name)
    }
}
