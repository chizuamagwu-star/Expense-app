import Foundation
import SwiftData
import Testing
@testable import ExpenseCore

@Suite("Shortcut amount parsing")
struct ShortcutAmountParserTests {
    @Test("Reads amount formats Shortcuts can send", arguments: [
        ("£12.40", 1_240, "GBP"),
        ("12.40", 1_240, "GBP"),
        ("12.4", 1_240, "GBP"),
        ("12", 1_200, "GBP"),
        ("£1,234.50", 123_450, "GBP"),
        ("1234.50", 123_450, "GBP"),
        ("GBP 12.40", 1_240, "GBP"),
        ("12.40 GBP", 1_240, "GBP"),
        ("12,40", 1_240, "GBP"),
        ("1.234,50", 123_450, "GBP"),
        (" £3.20\n", 320, "GBP"),
        ("€8.00", 800, "EUR"),
        ("$5", 500, "USD"),
        ("£0.99", 99, "GBP"),
    ])
    func formats(text: String, pence: Int, currency: String) {
        #expect(ShortcutAmountParser.parse(text) == Money(pence: pence, currency: currency))
    }

    @Test("Refunds are negative", arguments: ["-£5.00", "−£5.00", "£-5.00", "(£5.00)"])
    func refunds(text: String) {
        #expect(ShortcutAmountParser.parse(text) == Money(pence: -500))
    }

    @Test("Rejects text that isn't an amount", arguments: ["", "   ", "abc", "£", "12.40 POUNDS", "Amount"])
    func rejects(text: String) {
        #expect(ShortcutAmountParser.parse(text) == nil)
    }
}

@Suite("Shortcut capture")
@MainActor
struct ShortcutCaptureTests {
    let container: ModelContainer
    let context: ModelContext
    let store: ExpenseStore
    let now = ISO8601DateFormatter().date(from: "2026-12-05T08:15:00Z")!

    init() throws {
        container = try ExpenseSchema.inMemoryContainer()
        context = container.mainContext
        store = ExpenseStore(context: context)
    }

    @Test func logsATapAsRawCaptureAndExpense() throws {
        let expense = try store.addFromShortcut(merchant: " Pret A Manger ", amountText: "£6.80", cardName: "Monzo", now: now)

        #expect(expense.amount == Money(pence: 680))
        #expect(expense.note == "Pret A Manger")
        #expect(expense.occurredAt == now)
        #expect(expense.account?.displayName == "Monzo")
        #expect(expense.account?.source == .shortcut)

        let raw = try #require(try context.fetch(FetchDescriptor<RawCapture>()).first)
        #expect(raw.source == .shortcut)
        #expect(raw.merchantRaw == "Pret A Manger")
        #expect(raw.payloadJSON?.contains("£6.80") == true)
        #expect(expense.links?.first?.rawCapture === raw)
    }

    @Test func reusesTheAccountForTheSameCard() throws {
        try store.addFromShortcut(merchant: "Tesco", amountText: "12.40", cardName: "Monzo", now: now)
        try store.addFromShortcut(merchant: "TfL", amountText: "2.80", cardName: "Monzo", now: now)
        try store.addFromShortcut(merchant: "Boots", amountText: "4.00", cardName: "Amex", now: now)
        #expect(try context.fetchCount(FetchDescriptor<Account>()) == 2)
    }

    @Test func worksWithoutACardName() throws {
        let expense = try store.addFromShortcut(merchant: "Tesco", amountText: "12.40", cardName: nil, now: now)
        #expect(expense.account == nil)
    }

    @Test func refusesAnUnreadableAmountAndSavesNothing() throws {
        #expect(throws: ShortcutCaptureError.unreadableAmount("Amount")) {
            try store.addFromShortcut(merchant: "Tesco", amountText: "Amount", cardName: nil, now: now)
        }
        #expect(try context.fetchCount(FetchDescriptor<Expense>()) == 0)
        #expect(try context.fetchCount(FetchDescriptor<RawCapture>()) == 0)
    }
}
