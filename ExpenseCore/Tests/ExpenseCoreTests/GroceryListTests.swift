import Foundation
import SwiftData
import Testing
@testable import ExpenseCore

@Suite("Grocery names")
struct GroceryNameTests {
    @Test("Normalises names so duplicates match", arguments: [
        ("Oat milk", "oat milk"),
        ("oat milk 1L", "oat milk"),
        ("OAT MILK 2 pints", "oat milk"),
        ("Eggs", "egg"),
        ("eggs x12", "egg"),
        ("Strawberries", "strawberry"),
        ("Tomatoes", "tomato"),
        ("Hummus", "hummus"),
        ("Basmati rice 500g", "basmati rice"),
        ("Bread!", "bread"),
        ("Coke 6 pack", "coke"),
    ])
    func normalises(input: String, expected: String) {
        #expect(GroceryNameNormaliser.normalise(input) == expected)
    }

    @Test("Splits a leading quantity", arguments: [
        ("2 oat milk", 2, "oat milk"),
        ("oat milk", 1, "oat milk"),
        ("7up", 1, "7up"),
        ("500 grams flour", 1, "500 grams flour"),
    ])
    func splitsALeadingQuantity(text: String, quantity: Int, name: String) {
        let result = GroceryNameNormaliser.splitQuantity(text)
        #expect(result.quantity == quantity)
        #expect(result.name == name)
    }
}

@Suite("Grocery list")
@MainActor
struct GroceryStoreTests {
    let container: ModelContainer
    let context: ModelContext
    let store: GroceryStore
    let nov = Month(year: 2026, month: 11)

    init() throws {
        container = try ExpenseSchema.inMemoryContainer()
        context = container.mainContext
        store = GroceryStore(context: context)
    }

    @Test func addingTheSameItemTwiceKeepsOne() throws {
        try store.add("Oat milk", source: .manual, to: dec2026)
        try store.add("oat milk 1L", source: .siri, to: dec2026)
        let items = try store.items(for: dec2026)
        #expect(items.count == 1)
        #expect(items[0].name == "Oat milk")
        #expect(items[0].source == .manual)
    }

    @Test func addingATickedItemUnticksIt() throws {
        let item = try #require(try store.add("bread", source: .manual, to: dec2026))
        try store.toggle(item)
        try store.add("2 bread", source: .siri, to: dec2026)
        #expect(!item.isTicked)
        #expect(item.quantity == 2)
        #expect(item.name == "Bread")
    }

    @Test func emptyTextAddsNothing() throws {
        #expect(try store.add("  !! ", source: .siri, to: dec2026) == nil)
        #expect(try store.items(for: dec2026).isEmpty)
    }

    @Test func oneTapBuildsTheListFromStaplesCarryOverAndRegulars() throws {
        try store.addStaple("Milk")
        try store.addStaple("2 Bread")

        // Last month: rice was bought, coffee wasn't.
        let rice = try #require(try store.add("Rice", source: .manual, to: nov))
        try store.toggle(rice)
        try store.add("Coffee beans", source: .siri, to: nov)

        // Receipts: eggs in Oct and Nov (regular), chocolate only once.
        try addReceiptLine("EGGS", date: "2026-10-12T10:00:00Z")
        try addReceiptLine("Eggs", date: "2026-11-09T10:00:00Z")
        try addReceiptLine("Chocolate", date: "2026-11-20T10:00:00Z")

        // Already added this month by Siri.
        try store.add("milk", source: .siri, to: dec2026)

        let result = try store.generateList(for: dec2026)
        #expect(result == GroceryStore.GenerationResult(staples: 1, carriedOver: 1, regulars: 1))

        let names = try store.items(for: dec2026).map(\.name)
        #expect(names == ["Milk", "Bread", "Coffee beans", "Eggs"])
        let bread = try #require(try store.items(for: dec2026).first { $0.name == "Bread" })
        #expect(bread.quantity == 2)
    }

    @Test func tappingTwiceChangesNothing() throws {
        try store.addStaple("Milk")
        try store.generateList(for: dec2026)
        let second = try store.generateList(for: dec2026)
        #expect(second.total == 0)
        #expect(try store.items(for: dec2026).count == 1)
    }

    @Test func staplesAreNotDuplicatedAndStayOffMonthlyLists() throws {
        try store.addStaple("Milk")
        try store.addStaple("milk 2 pints")
        #expect(try store.staples().count == 1)
        #expect(try store.items(for: dec2026).isEmpty)
    }

    @Test func tickedItemsSortToTheBottom() throws {
        let a = try #require(try store.add("Apples", source: .manual, to: dec2026))
        try store.add("Bananas", source: .manual, to: dec2026)
        try store.add("Carrots", source: .manual, to: dec2026)
        try store.toggle(a)
        #expect(try store.items(for: dec2026).map(\.name) == ["Bananas", "Carrots", "Apples"])
    }

    @Test func reorderingIsSaved() throws {
        let a = try #require(try store.add("Apples", source: .manual, to: dec2026))
        let b = try #require(try store.add("Bananas", source: .manual, to: dec2026))
        try store.reorder([b, a])
        #expect(try store.items(for: dec2026).map(\.name) == ["Bananas", "Apples"])
    }

    @Test func shareTextListsWhatIsLeftToBuy() throws {
        try store.add("2 oat milk", source: .manual, to: dec2026)
        let bread = try #require(try store.add("bread", source: .manual, to: dec2026))
        try store.add("eggs", source: .manual, to: dec2026)
        try store.toggle(bread)
        #expect(try store.shareText(for: dec2026) == "Groceries, December 2026\n• 2 × Oat milk\n• Eggs")
    }

    private func addReceiptLine(_ name: String, date: String) throws {
        let when = ISO8601DateFormatter().date(from: date)!
        let expense = Expense(amount: Money(pounds: 20), occurredAt: when)
        context.insert(expense)
        context.insert(ReceiptLine(expense: expense, rawText: name.uppercased(), normalisedName: name, pricePence: 250))
        try context.save()
    }
}
