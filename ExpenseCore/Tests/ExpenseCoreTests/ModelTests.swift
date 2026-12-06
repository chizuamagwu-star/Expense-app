import Foundation
import SwiftData
import Testing
@testable import ExpenseCore

@Suite("SwiftData models")
@MainActor
struct ModelTests {
    let container: ModelContainer
    let context: ModelContext

    init() throws {
        container = try ExpenseSchema.inMemoryContainer()
        context = container.mainContext
    }

    @Test func seedsStarterCategoriesOnce() throws {
        #expect(try CategorySeeder.seedIfNeeded(in: context) == 10)
        #expect(try CategorySeeder.seedIfNeeded(in: context) == 0)

        let categories = try context.fetch(FetchDescriptor<ExpenseCategory>(sortBy: [SortDescriptor(\.sortOrder)]))
        #expect(categories.map(\.name) == CategorySeeder.starterNames)
    }

    @Test func doesNotSeedWhenUserAlreadyHasCategories() throws {
        context.insert(ExpenseCategory(name: "My own"))
        try context.save()
        #expect(try CategorySeeder.seedIfNeeded(in: context) == 0)
        #expect(try context.fetchCount(FetchDescriptor<ExpenseCategory>()) == 1)
    }

    @Test func expenseStoresMoneyAndStatus() throws {
        let date = Date(timeIntervalSince1970: 1_780_000_000)
        let expense = Expense(amount: Money(pounds: 4, pence: 50), occurredAt: date, status: .needsReview, confidence: 0.4)
        context.insert(expense)
        try context.save()

        let fetched = try #require(try context.fetch(FetchDescriptor<Expense>()).first)
        #expect(fetched.amount == Money(pence: 450))
        #expect(fetched.status == .needsReview)
        #expect(fetched.isWork == false)

        fetched.status = .confirmed
        fetched.amount = Money(pence: 500)
        #expect(fetched.statusRaw == "confirmed")
        #expect(fetched.amountPence == 500)
    }

    @Test func linksRawCaptureToExpense() throws {
        let when = Date()
        let raw = RawCapture(source: .shortcut, merchantRaw: "PRET A MANGER", amount: Money(pence: 680), occurredAt: when)
        let expense = Expense(amount: raw.amount, occurredAt: when)
        let link = CaptureLink(rawCapture: raw, expense: expense, matchMethod: .exact)
        context.insert(raw)
        context.insert(expense)
        context.insert(link)
        try context.save()

        #expect(expense.links?.count == 1)
        #expect(raw.links?.first?.expense === expense)
        #expect(link.matchMethod == .exact)
    }

    @Test func overallBudgetHasNoCategory() throws {
        let budget = Budget(month: Month(year: 2026, month: 12), limit: Money(pounds: 1_500))
        context.insert(budget)
        try context.save()
        #expect(budget.isOverall)
        #expect(budget.month == Month(year: 2026, month: 12))
        #expect(budget.limit.formatted() == "£1,500.00")
    }

    @Test func groceryItemRemembersItsMonthAndSource() throws {
        let item = GroceryItem(name: "Oat milk", normalisedName: "oat milk", source: .siri, listMonth: Month(year: 2026, month: 12))
        context.insert(item)
        try context.save()
        #expect(item.source == .siri)
        #expect(item.listMonthKey == "2026-12")
        #expect(item.isTicked == false)
    }
}
