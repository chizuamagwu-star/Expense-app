import Foundation
import SwiftData
import Testing
@testable import ExpenseCore

@Suite("Quick add parsing")
struct QuickAddParserTests {
    // 5 Dec 2026 12:00 London (GMT).
    let now = ISO8601DateFormatter().date(from: "2026-12-05T12:00:00Z")!

    @Test("Parses common phrasings", arguments: [
        ("cash 12 haircut", 1_200, "haircut", true, false),
        ("£4.50 coffee", 450, "coffee", false, false),
        ("coffee 3.20", 320, "coffee", false, false),
        ("12.99 Tesco", 1_299, "Tesco", false, false),
        ("£1,234.50 rent", 123_450, "rent", false, false),
        ("2.5 bus", 250, "bus", false, false),
        ("45p chewing gum", 45, "chewing gum", false, false),
        ("lunch with team 15 work", 1_500, "lunch with team", false, true),
        ("£30 at Tesco", 3_000, "Tesco", false, false),
        ("12 on coffee", 1_200, "coffee", false, false),
        ("card 8 Pret", 800, "Pret", false, false),
        ("19.99", 1_999, "", false, false),
        ("taxi £22.", 2_200, "taxi", false, false),
    ])
    func phrasings(text: String, pence: Int, description: String, isCash: Bool, isWork: Bool) throws {
        let entry = try QuickAddParser.parse(text, now: now)
        #expect(entry.amount == Money(pence: pence))
        #expect(entry.description == description)
        #expect(entry.isCash == isCash)
        #expect(entry.isWork == isWork)
        #expect(entry.occurredAt == now)
    }

    @Test func refundIsNegative() throws {
        let entry = try QuickAddParser.parse("refund 10 amazon", now: now)
        #expect(entry.amount == Money(pence: -1_000))
        #expect(entry.description == "amazon")
    }

    @Test func yesterdayMovesTheDateBack() throws {
        let entry = try QuickAddParser.parse("tesco £30 yesterday", now: now)
        let expected = Calendar.uk.date(byAdding: .day, value: -1, to: now)
        #expect(entry.occurredAt == expected)
        #expect(entry.description == "tesco")
    }

    @Test func rejectsEmptyText() {
        #expect(throws: QuickAddParser.ParseError.empty) { try QuickAddParser.parse("   ", now: now) }
    }

    @Test func rejectsTextWithoutAmount() {
        #expect(throws: QuickAddParser.ParseError.noAmount) { try QuickAddParser.parse("coffee with Sam", now: now) }
    }

    @Test func rejectsTwoAmounts() {
        #expect(throws: QuickAddParser.ParseError.moreThanOneAmount) { try QuickAddParser.parse("12 coffee 4", now: now) }
    }

    @Test("Amount tokens", arguments: [
        ("12", 1_200), ("12.4", 1_240), ("12.40", 1_240), ("£0.99", 99), ("45p", 45), ("1,000", 100_000),
    ])
    func amountTokens(token: String, pence: Int) {
        #expect(QuickAddParser.parseAmount(token) == pence)
    }

    @Test("Not amounts", arguments: ["12.345", "12,34", "£", "p", "abc", "1.2.3", "M&S", "3pm"])
    func notAmounts(token: String) {
        #expect(QuickAddParser.parseAmount(token) == nil)
    }
}

@Suite("Expense store")
@MainActor
struct ExpenseStoreTests {
    // Keep the container alive: a ModelContext does not retain its container,
    // and using the context after the container is freed crashes.
    let container: ModelContainer
    let context: ModelContext
    let store: ExpenseStore
    let now = ISO8601DateFormatter().date(from: "2026-12-05T12:00:00Z")!

    init() throws {
        container = try ExpenseSchema.inMemoryContainer()
        context = container.mainContext
        store = ExpenseStore(context: context)
    }

    @Test func addingCreatesLinkedRawCaptureAndExpense() throws {
        let expense = try store.addManual("£4.50 coffee", now: now)
        #expect(expense.amount == Money(pence: 450))
        #expect(expense.status == .confirmed)
        #expect(expense.note == "coffee")

        let raws = try context.fetch(FetchDescriptor<RawCapture>())
        #expect(raws.count == 1)
        #expect(raws.first?.source == .manual)
        #expect(expense.links?.first?.matchMethod == .manual)
    }

    @Test func editingLeavesTheRawCaptureUnchanged() throws {
        let expense = try store.addManual("£4.50 coffee", now: now)
        try store.update(expense, amount: Money(pence: 500), note: "flat white")

        let raw = try #require(try context.fetch(FetchDescriptor<RawCapture>()).first)
        #expect(raw.amountPence == 450)
        #expect(raw.merchantRaw == "coffee")
        #expect(expense.amount == Money(pence: 500))
        #expect(expense.note == "flat white")
    }

    @Test func deletingRemovesExpenseAndItsManualCapture() throws {
        let expense = try store.addManual("cash 12 haircut", now: now)
        try store.delete(expense)
        #expect(try context.fetchCount(FetchDescriptor<Expense>()) == 0)
        #expect(try context.fetchCount(FetchDescriptor<RawCapture>()) == 0)
        #expect(try context.fetchCount(FetchDescriptor<CaptureLink>()) == 0)
    }

    @Test func monthTotalCountsOnlyThatMonthAndSubtractsRefunds() throws {
        try store.addManual("£4.50 coffee", now: now)
        try store.addManual("£30 Tesco", now: now)
        try store.addManual("refund £10 Amazon", now: now)
        let lastMonth = Calendar.uk.date(byAdding: .month, value: -1, to: now)!
        try store.addManual("£99 shoes", now: lastMonth)

        let december = try store.expenses(in: Month(year: 2026, month: 12))
        #expect(december.count == 3)
        #expect(ExpenseSummary.total(of: december) == Money(pence: 2_450))
    }

    @Test func groupsByDayNewestFirst() throws {
        let yesterday = Calendar.uk.date(byAdding: .day, value: -1, to: now)!
        try store.addManual("£1 a", now: yesterday)
        try store.addManual("£2 b", now: now)
        try store.addManual("£3 c", now: now.addingTimeInterval(60))

        let groups = ExpenseSummary.groupedByDay(try store.expenses(in: Month(year: 2026, month: 12)))
        #expect(groups.count == 2)
        #expect(groups[0].expenses.map(\.note) == ["c", "b"])
        #expect(groups[1].expenses.map(\.note) == ["a"])
    }
}
