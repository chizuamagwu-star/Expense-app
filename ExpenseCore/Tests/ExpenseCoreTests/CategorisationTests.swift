import Foundation
import SwiftData
import Testing
@testable import ExpenseCore

@Suite("Merchant name cleaning")
struct MerchantNameCleanerTests {
    @Test("Cleans statement text", arguments: [
        ("TESCO STORES 3021", "Tesco"),
        ("PRET A MANGER 0123 LONDON", "Pret A Manger"),
        ("SQ *THE BLUE CAFE", "The Blue Cafe"),
        ("SUMUP *JOES BARBERS", "Joes Barbers"),
        ("PAYPAL *SPOTIFY", "Spotify"),
        ("Joe's Barbers Ltd", "Joes Barbers"),
        ("  greggs   ", "Greggs"),
        ("TK MAXX 1234", "TK Maxx"),
        ("STORE", "Store"),
    ])
    func cleans(raw: String, expected: String) {
        #expect(MerchantNameCleaner.clean(raw) == expected)
    }

    @Test func matchKeyNormalisesPunctuationAndPrefixes() {
        #expect(MerchantNameCleaner.matchKey("SQ *Joe's  Café-Bar") == "JOE'S CAFÉ BAR")
        #expect(MerchantNameCleaner.matchKey("booking.com") == "BOOKING COM")
    }
}

@Suite("Merchant dictionary")
struct MerchantDictionaryTests {
    let dictionary = MerchantDictionary.bundled

    @Test func bundledDictionaryLoads() {
        #expect(dictionary.entries.count >= 200)
    }

    @Test func everyEntryUsesAStarterCategory() {
        let starter = Set(CategorySeeder.starterNames)
        let unknown = dictionary.entries.filter { !starter.contains($0.category) }.map(\.name)
        #expect(unknown.isEmpty, "Unknown categories for: \(unknown)")
    }

    @Test("Matches common UK merchants", arguments: [
        ("TESCO STORES 3021", "Tesco", "Groceries"),
        ("SAINSBURYS S/MKTS", "Sainsbury's", "Groceries"),
        ("PRET A MANGER 0123", "Pret A Manger", "Eating out"),
        ("TFL TRAVEL CH", "TfL", "Transport"),
        ("UBER *TRIP HELP.UBER.COM", "Uber", "Transport"),
        ("UBER * EATS PENDING", "Uber Eats", "Eating out"),
        ("AMZN MKTP UK*AB12CD", "Amazon", "Shopping"),
        ("AMAZON FRESH", "Amazon Fresh", "Groceries"),
        ("TRAINLINE.COM", "Trainline", "Travel"),
        ("M&S SIMPLY FOOD 123", "M&S Food", "Groceries"),
        ("MARKS & SPENCER PLC", "Marks & Spencer", "Shopping"),
        ("NETFLIX.COM", "Netflix", "Entertainment"),
        ("BOOKING.COM HOTEL", "Booking.com", "Travel"),
        ("CO-OP GROUP 070", "Co-op", "Groceries"),
    ])
    func matches(raw: String, name: String, category: String) {
        let match = dictionary.match(raw)
        #expect(match?.name == name)
        #expect(match?.category == category)
    }

    @Test("Doesn't match parts of words", arguments: ["BPX CONSULTING", "THE EEL SHOP", "SKYLINE BAR", "PRETTY NAILS"])
    func wholeWordsOnly(raw: String) {
        #expect(dictionary.match(raw) == nil)
    }
}

/// A stand-in for Apple's on-device model.
struct FakeModel: CategoryModel {
    let answer: (category: String, confidence: Double)?
    func suggestCategory(merchant: String, amount: Money, categories: [String]) async -> (category: String, confidence: Double)? {
        answer
    }
}

@Suite("Categoriser")
@MainActor
struct CategoriserTests {
    let container: ModelContainer
    let context: ModelContext
    let store: ExpenseStore
    let now = ISO8601DateFormatter().date(from: "2026-12-05T08:15:00Z")!

    init() throws {
        container = try ExpenseSchema.inMemoryContainer()
        context = container.mainContext
        try CategorySeeder.seedIfNeeded(in: context)
        store = ExpenseStore(context: context)
    }

    func makeCategoriser(model: (any CategoryModel)? = nil) -> Categoriser {
        Categoriser(context: context, model: model)
    }

    func category(_ name: String) throws -> ExpenseCategory {
        try #require(try context.fetch(FetchDescriptor<ExpenseCategory>(predicate: #Predicate { $0.name == name })).first)
    }

    @Test func dictionaryMerchantIsCategorisedConfidently() async throws {
        let expense = try store.addFromShortcut(merchant: "TESCO STORES 3021", amountText: "£12.40", cardName: nil, now: now)
        let guess = try await makeCategoriser().categorise(expense, rawMerchant: "TESCO STORES 3021")

        #expect(guess.source == .dictionary)
        #expect(expense.category?.name == "Groceries")
        #expect(expense.merchant?.canonicalName == "Tesco")
        #expect(expense.status == .auto)
    }

    @Test func unknownMerchantWithoutModelGoesToReview() async throws {
        let expense = try store.addFromShortcut(merchant: "SQ *THE BLUE CAFE", amountText: "4.20", cardName: nil, now: now)
        let guess = try await makeCategoriser().categorise(expense, rawMerchant: "SQ *THE BLUE CAFE")

        #expect(guess.source == .fallback)
        #expect(expense.category?.name == "Other")
        #expect(expense.merchant?.canonicalName == "The Blue Cafe")
        #expect(expense.status == .needsReview)
    }

    @Test func modelIsUsedWhenDictionaryHasNoMatch() async throws {
        let expense = try store.addFromShortcut(merchant: "THE BLUE CAFE", amountText: "4.20", cardName: nil, now: now)
        let guess = try await makeCategoriser(model: FakeModel(answer: ("Eating out", 0.85))).categorise(expense, rawMerchant: "THE BLUE CAFE")

        #expect(guess.source == .model)
        #expect(expense.category?.name == "Eating out")
        #expect(expense.status == .auto)
    }

    @Test func lowConfidenceModelAnswerGoesToReview() async throws {
        let expense = try store.addFromShortcut(merchant: "ACME 42", amountText: "9.99", cardName: nil, now: now)
        try await makeCategoriser(model: FakeModel(answer: ("Shopping", 0.5))).categorise(expense, rawMerchant: "ACME 42")
        #expect(expense.category?.name == "Shopping")
        #expect(expense.status == .needsReview)
    }

    @Test func modelAnswerOutsideTheCategoryListIsIgnored() async throws {
        let expense = try store.addFromShortcut(merchant: "ACME", amountText: "9.99", cardName: nil, now: now)
        let guess = try await makeCategoriser(model: FakeModel(answer: ("Gadgets", 0.95))).categorise(expense, rawMerchant: "ACME")
        #expect(guess.source == .fallback)
    }

    @Test func userRuleBeatsDictionaryAndModel() async throws {
        let first = try store.addFromShortcut(merchant: "PRET A MANGER 0123", amountText: "6.80", cardName: nil, now: now)
        let sut = makeCategoriser(model: FakeModel(answer: ("Shopping", 0.99)))
        try await sut.categorise(first, rawMerchant: "PRET A MANGER 0123")
        #expect(first.category?.name == "Eating out")

        // The user says Pret is a work expense under Travel.
        try sut.recordCorrection(first, category: try category("Travel"), isWork: true)
        #expect(first.status == .confirmed)

        let second = try store.addFromShortcut(merchant: "PRET A MANGER 0456", amountText: "5.10", cardName: nil, now: now)
        let guess = try await sut.categorise(second, rawMerchant: "PRET A MANGER 0456")
        #expect(guess.source == .userRule)
        #expect(second.category?.name == "Travel")
        #expect(second.isWork)
        #expect(second.merchant === first.merchant)
    }

    @Test func correctingTwiceUpdatesTheSameRule() async throws {
        let expense = try store.addFromShortcut(merchant: "THE BLUE CAFE", amountText: "4.20", cardName: nil, now: now)
        let sut = makeCategoriser()
        try await sut.categorise(expense, rawMerchant: "THE BLUE CAFE")
        try sut.recordCorrection(expense, category: try category("Eating out"))
        try sut.recordCorrection(expense, category: try category("Groceries"))

        #expect(try context.fetchCount(FetchDescriptor<MerchantRule>()) == 1)
        let next = try store.addFromShortcut(merchant: "THE BLUE CAFE", amountText: "3.00", cardName: nil, now: now)
        try await sut.categorise(next, rawMerchant: "THE BLUE CAFE")
        #expect(next.category?.name == "Groceries")
    }

    @Test func confirmedExpenseKeepsItsStatus() async throws {
        let expense = try store.addManual("£20 mystery shop", now: now)
        #expect(expense.status == .confirmed)
        try await makeCategoriser().categorise(expense, rawMerchant: "mystery shop")
        #expect(expense.status == .confirmed)
    }
}
