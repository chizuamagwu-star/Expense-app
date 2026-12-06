import Foundation
import SwiftData
import Testing
@testable import ExpenseCore

@Suite("Category breakdown")
@MainActor
struct CategoryBreakdownTests {
    let container: ModelContainer
    let context: ModelContext
    let store: ExpenseStore
    let categoriser: Categoriser

    init() throws {
        container = try ExpenseSchema.inMemoryContainer()
        context = container.mainContext
        try CategorySeeder.seedIfNeeded(in: context)
        store = ExpenseStore(context: context)
        categoriser = Categoriser(context: context)
    }

    func capture(_ merchant: String, _ amount: String, day: Int) async throws {
        let expense = try store.addFromShortcut(merchant: merchant, amountText: amount, cardName: nil, now: december(day))
        try await categoriser.categorise(expense, rawMerchant: merchant)
    }

    @Test func groupsByCategoryBiggestFirstWithShopSubtotals() async throws {
        try await capture("TESCO STORES 3021", "£40.00", day: 1)
        try await capture("TESCO STORES 3021", "£10.00", day: 2)
        try await capture("ALDI 112", "£20.00", day: 3)
        try await capture("PRET A MANGER 0123", "£6.00", day: 3)
        try await capture("TFL TRAVEL CH", "£24.00", day: 4)

        let groups = CategoryBreakdown.groups(for: try store.expenses(in: dec2026))
        #expect(groups.map(\.name) == ["Groceries", "Transport", "Eating out"])

        let groceries = groups[0]
        #expect(groceries.total == Money(pounds: 70))
        #expect(groceries.count == 3)
        #expect(abs(groceries.share - 0.7) < 0.0001)
        #expect(groceries.merchants.map(\.name) == ["Tesco", "Aldi"])
        #expect(groceries.merchants[0].total == Money(pounds: 50))
        #expect(groceries.merchants[0].count == 2)
    }

    @Test func uncategorisedGoesToOtherAndRefundsReduceTotals() throws {
        try store.addManual("£30 mystery", now: december(2))
        try store.addManual("refund £5 mystery", now: december(3))
        let groups = CategoryBreakdown.groups(for: try store.expenses(in: dec2026))
        #expect(groups.count == 1)
        #expect(groups[0].name == "Other")
        #expect(groups[0].total == Money(pounds: 25))
        #expect(groups[0].merchants.first?.name == "mystery")
    }

    @Test func emptyMonthHasNoGroups() throws {
        #expect(CategoryBreakdown.groups(for: []).isEmpty)
    }
}
