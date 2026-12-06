import Foundation
import SwiftData

// SwiftData models for the whole app.
//
// CloudKit sync rules apply to every model here: every stored property has a
// default value or is optional, there are no unique constraints, and every
// relationship is optional. Enums are stored as raw strings with typed accessors,
// because predicates on raw strings are reliable.

@Model
public final class Account {
    public var id: UUID = UUID()
    public var sourceRaw: String = CaptureSource.manual.rawValue
    public var institution: String = ""
    public var displayName: String = ""
    public var last4: String?
    public var externalId: String?

    @Relationship(deleteRule: .nullify, inverse: \Expense.account)
    public var expenses: [Expense]? = []

    public var source: CaptureSource {
        get { CaptureSource(rawValue: sourceRaw) ?? .manual }
        set { sourceRaw = newValue.rawValue }
    }

    public init(source: CaptureSource, institution: String = "", displayName: String, last4: String? = nil, externalId: String? = nil) {
        self.sourceRaw = source.rawValue
        self.institution = institution
        self.displayName = displayName
        self.last4 = last4
        self.externalId = externalId
    }
}

/// What a source reported, exactly as received. Never edited after creation.
@Model
public final class RawCapture {
    public var id: UUID = UUID()
    public var sourceRaw: String = CaptureSource.manual.rawValue
    /// The source's own id (FinanceKit transaction id, Shortcut run id).
    public var sourceRef: String?
    public var merchantRaw: String = ""
    public var amountPence: Int = 0
    public var currency: String = Money.defaultCurrency
    public var occurredAt: Date = Date()
    public var payloadJSON: String?
    public var createdAt: Date = Date()

    @Relationship(deleteRule: .cascade, inverse: \CaptureLink.rawCapture)
    public var links: [CaptureLink]? = []

    public var source: CaptureSource { CaptureSource(rawValue: sourceRaw) ?? .manual }
    public var amount: Money { Money(pence: amountPence, currency: currency) }

    public init(source: CaptureSource, sourceRef: String? = nil, merchantRaw: String, amount: Money, occurredAt: Date, payloadJSON: String? = nil, createdAt: Date = Date()) {
        self.sourceRaw = source.rawValue
        self.sourceRef = sourceRef
        self.merchantRaw = merchantRaw
        self.amountPence = amount.pence
        self.currency = amount.currency
        self.occurredAt = occurredAt
        self.payloadJSON = payloadJSON
        self.createdAt = createdAt
    }
}

/// The user's view of one purchase. Refunds are negative amounts.
@Model
public final class Expense {
    public var id: UUID = UUID()
    public var account: Account?
    public var merchant: Merchant?
    public var amountPence: Int = 0
    public var currency: String = Money.defaultCurrency
    public var occurredAt: Date = Date()
    public var category: ExpenseCategory?
    public var isWork: Bool = false
    public var statusRaw: String = ExpenseStatus.auto.rawValue
    public var confidence: Double = 1.0
    public var note: String?

    @Relationship(deleteRule: .cascade, inverse: \CaptureLink.expense)
    public var links: [CaptureLink]? = []

    @Relationship(deleteRule: .cascade, inverse: \ReceiptLine.expense)
    public var receiptLines: [ReceiptLine]? = []

    public var amount: Money {
        get { Money(pence: amountPence, currency: currency) }
        set { amountPence = newValue.pence; currency = newValue.currency }
    }

    public var status: ExpenseStatus {
        get { ExpenseStatus(rawValue: statusRaw) ?? .auto }
        set { statusRaw = newValue.rawValue }
    }

    public var month: Month { Month(containing: occurredAt) }

    public init(amount: Money, occurredAt: Date, account: Account? = nil, merchant: Merchant? = nil, category: ExpenseCategory? = nil, isWork: Bool = false, status: ExpenseStatus = .auto, confidence: Double = 1.0, note: String? = nil) {
        self.amountPence = amount.pence
        self.currency = amount.currency
        self.occurredAt = occurredAt
        self.account = account
        self.merchant = merchant
        self.category = category
        self.isWork = isWork
        self.statusRaw = status.rawValue
        self.confidence = confidence
        self.note = note
    }
}

/// Connects a RawCapture to the Expense it became. Used for de-duplication.
@Model
public final class CaptureLink {
    public var rawCapture: RawCapture?
    public var expense: Expense?
    public var matchMethodRaw: String = MatchMethod.exact.rawValue

    public var matchMethod: MatchMethod { MatchMethod(rawValue: matchMethodRaw) ?? .exact }

    public init(rawCapture: RawCapture, expense: Expense, matchMethod: MatchMethod) {
        self.rawCapture = rawCapture
        self.expense = expense
        self.matchMethodRaw = matchMethod.rawValue
    }
}

@Model
public final class Merchant {
    public var id: UUID = UUID()
    public var canonicalName: String = ""
    public var aliases: [String] = []
    public var defaultCategory: ExpenseCategory?

    @Relationship(deleteRule: .nullify, inverse: \Expense.merchant)
    public var expenses: [Expense]? = []

    @Relationship(deleteRule: .cascade, inverse: \MerchantRule.merchant)
    public var rules: [MerchantRule]? = []

    public init(canonicalName: String, aliases: [String] = [], defaultCategory: ExpenseCategory? = nil) {
        self.canonicalName = canonicalName
        self.aliases = aliases
        self.defaultCategory = defaultCategory
    }
}

/// Learned from the user's corrections. Always beats AI output.
@Model
public final class MerchantRule {
    public var merchant: Merchant?
    public var category: ExpenseCategory?
    public var isWork: Bool = false

    public init(merchant: Merchant, category: ExpenseCategory?, isWork: Bool = false) {
        self.merchant = merchant
        self.category = category
        self.isWork = isWork
    }
}

@Model
public final class ExpenseCategory {
    public var id: UUID = UUID()
    public var name: String = ""
    public var parent: ExpenseCategory?
    public var sortOrder: Int = 0

    @Relationship(deleteRule: .nullify, inverse: \ExpenseCategory.parent)
    public var children: [ExpenseCategory]? = []

    @Relationship(deleteRule: .nullify, inverse: \Expense.category)
    public var expenses: [Expense]? = []

    @Relationship(deleteRule: .nullify, inverse: \Merchant.defaultCategory)
    public var merchantDefaults: [Merchant]? = []

    @Relationship(deleteRule: .nullify, inverse: \MerchantRule.category)
    public var rules: [MerchantRule]? = []

    @Relationship(deleteRule: .cascade, inverse: \Budget.category)
    public var budgets: [Budget]? = []

    public init(name: String, parent: ExpenseCategory? = nil, sortOrder: Int = 0) {
        self.name = name
        self.parent = parent
        self.sortOrder = sortOrder
    }
}

/// A monthly limit. `category == nil` means the overall limit for the month.
@Model
public final class Budget {
    public var category: ExpenseCategory?
    /// Month key such as "2026-12".
    public var monthKey: String = ""
    public var limitPence: Int = 0
    public var currency: String = Money.defaultCurrency
    public var alertAt80Sent: Bool = false
    public var alertAt100Sent: Bool = false
    public var alertPaceSent: Bool = false

    public var month: Month? { Month(key: monthKey) }
    public var limit: Money {
        get { Money(pence: limitPence, currency: currency) }
        set { limitPence = newValue.pence; currency = newValue.currency }
    }
    public var isOverall: Bool { category == nil }

    public init(month: Month, limit: Money, category: ExpenseCategory? = nil) {
        self.monthKey = month.key
        self.limitPence = limit.pence
        self.currency = limit.currency
        self.category = category
    }
}

@Model
public final class GroceryItem {
    public var id: UUID = UUID()
    public var name: String = ""
    public var normalisedName: String = ""
    public var quantity: Int = 1
    public var unit: String?
    public var isStaple: Bool = false
    public var sourceRaw: String = GroceryItemSource.manual.rawValue
    public var isTicked: Bool = false
    /// Month key such as "2026-12". Nil for a staple that isn't on a list yet.
    public var listMonthKey: String?
    public var addedAt: Date = Date()
    /// Position on the list; lower comes first.
    public var sortOrder: Int = 0

    public var source: GroceryItemSource { GroceryItemSource(rawValue: sourceRaw) ?? .manual }

    public init(name: String, normalisedName: String, quantity: Int = 1, unit: String? = nil, isStaple: Bool = false, source: GroceryItemSource, listMonth: Month?, addedAt: Date = Date()) {
        self.name = name
        self.normalisedName = normalisedName
        self.quantity = quantity
        self.unit = unit
        self.isStaple = isStaple
        self.sourceRaw = source.rawValue
        self.listMonthKey = listMonth?.key
        self.addedAt = addedAt
    }
}

/// One line read from a scanned receipt.
@Model
public final class ReceiptLine {
    public var id: UUID = UUID()
    public var expense: Expense?
    public var rawText: String = ""
    public var normalisedName: String?
    public var sizeText: String?
    public var pricePence: Int = 0
    public var quantity: Int = 1

    public init(expense: Expense?, rawText: String, normalisedName: String? = nil, sizeText: String? = nil, pricePence: Int, quantity: Int = 1) {
        self.expense = expense
        self.rawText = rawText
        self.normalisedName = normalisedName
        self.sizeText = sizeText
        self.pricePence = pricePence
        self.quantity = quantity
    }
}

/// Every model type, for building a `ModelContainer`.
public enum ExpenseSchema {
    public static var models: [any PersistentModel.Type] { [
        Account.self, RawCapture.self, Expense.self, CaptureLink.self,
        Merchant.self, MerchantRule.self, ExpenseCategory.self, Budget.self,
        GroceryItem.self, ReceiptLine.self
    ] }

    /// An in-memory container for tests and SwiftUI previews.
    public static func inMemoryContainer() throws -> ModelContainer {
        let configuration = ModelConfiguration(isStoredInMemoryOnly: true, cloudKitDatabase: .none)
        return try ModelContainer(for: Schema(models), configurations: configuration)
    }
}
