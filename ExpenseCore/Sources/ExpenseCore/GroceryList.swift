import Foundation
import SwiftData

/// Makes grocery item names comparable: "Oat Milk 1L" and "oat milk" are the same item.
public enum GroceryNameNormaliser {
    static let sizePattern = try! NSRegularExpression(
        pattern: #"\b\d+(\.\d+)?\s*(ml|l|litre|litres|liter|g|kg|pt|pint|pints|pk|pack|x)\b|\bx\s*\d+\b|\b\d+\s*x\b"#,
        options: [.caseInsensitive]
    )

    /// Splits "2 oat milk" into (2, "oat milk"). Quantities 1 to 99 at the start only.
    public static func splitQuantity(_ text: String) -> (quantity: Int, name: String) {
        let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
        let parts = trimmed.split(separator: " ", maxSplits: 1).map(String.init)
        if parts.count == 2, let n = Int(parts[0]), (1...99).contains(n) {
            return (n, parts[1].trimmingCharacters(in: .whitespaces))
        }
        return (1, trimmed)
    }

    /// Lowercase, sizes removed, punctuation removed, simple plurals made singular.
    public static func normalise(_ name: String) -> String {
        let range = NSRange(name.startIndex..., in: name)
        let withoutSizes = sizePattern.stringByReplacingMatches(in: name, range: range, withTemplate: " ")
        let words = withoutSizes
            .lowercased()
            .unicodeScalars
            .map { CharacterSet.alphanumerics.contains($0) ? Character($0) : " " }
        return String(words)
            .split(separator: " ")
            .map { singular(String($0)) }
            .joined(separator: " ")
    }

    private static func singular(_ word: String) -> String {
        guard word.count > 3 else { return word }
        if word.hasSuffix("ies") { return String(word.dropLast(3)) + "y" }      // berries → berry
        if word.hasSuffix("oes") { return String(word.dropLast(2)) }            // tomatoes → tomato
        if word.hasSuffix("ss") || word.hasSuffix("us") { return word }         // glass, hummus
        if word.hasSuffix("s") { return String(word.dropLast()) }               // eggs → egg
        return word
    }

    /// A tidy display name: first letter capitalised, rest as typed.
    public static func displayName(_ name: String) -> String {
        let trimmed = name.trimmingCharacters(in: .whitespacesAndNewlines)
        return trimmed.prefix(1).uppercased() + trimmed.dropFirst()
    }
}

/// Builds and edits the monthly grocery list.
@MainActor
public struct GroceryStore {
    public let context: ModelContext
    /// An item bought in at least this many of the last 3 months counts as a regular.
    public static let regularMonths = 2

    public init(context: ModelContext) {
        self.context = context
    }

    // MARK: Reading

    /// This month's list: unticked items first in list order, then ticked ones.
    public func items(for month: Month) throws -> [GroceryItem] {
        let key = month.key
        let items = try context.fetch(FetchDescriptor<GroceryItem>(predicate: #Predicate { $0.listMonthKey == key }))
        return items.sorted { a, b in
            if a.isTicked != b.isTicked { return !a.isTicked }
            if a.sortOrder != b.sortOrder { return a.sortOrder < b.sortOrder }
            return a.addedAt < b.addedAt
        }
    }

    public func staples() throws -> [GroceryItem] {
        try context.fetch(FetchDescriptor<GroceryItem>(predicate: #Predicate { $0.isStaple && $0.listMonthKey == nil }))
            .sorted { $0.name.localizedCaseInsensitiveCompare($1.name) == .orderedAscending }
    }

    // MARK: Adding

    /// Adds an item to a month's list, from typing, Siri or a receipt.
    /// If the same item is already on the list it is not added twice; a ticked one is unticked.
    @discardableResult
    public func add(_ text: String, source: GroceryItemSource, to month: Month, now: Date = Date()) throws -> GroceryItem? {
        let (quantity, rawName) = GroceryNameNormaliser.splitQuantity(text)
        let key = GroceryNameNormaliser.normalise(rawName)
        guard !key.isEmpty else { return nil }

        let current = try items(for: month)
        if let existing = current.first(where: { $0.normalisedName == key }) {
            if existing.isTicked {
                existing.isTicked = false
                existing.quantity = quantity
            }
            try context.save()
            return existing
        }
        let item = GroceryItem(
            name: GroceryNameNormaliser.displayName(rawName),
            normalisedName: key,
            quantity: quantity,
            source: source,
            listMonth: month,
            addedAt: now
        )
        item.sortOrder = (current.map(\.sortOrder).max() ?? -1) + 1
        context.insert(item)
        try context.save()
        return item
    }

    /// Marks an item as something bought every month.
    @discardableResult
    public func addStaple(_ text: String) throws -> GroceryItem? {
        let (quantity, rawName) = GroceryNameNormaliser.splitQuantity(text)
        let key = GroceryNameNormaliser.normalise(rawName)
        guard !key.isEmpty else { return nil }
        if let existing = try staples().first(where: { $0.normalisedName == key }) { return existing }
        let staple = GroceryItem(name: GroceryNameNormaliser.displayName(rawName), normalisedName: key, quantity: quantity,
                                 isStaple: true, source: .staple, listMonth: nil)
        context.insert(staple)
        try context.save()
        return staple
    }

    public func removeStaple(_ staple: GroceryItem) throws {
        context.delete(staple)
        try context.save()
    }

    // MARK: The one tap

    public struct GenerationResult: Equatable, Sendable {
        public var staples = 0
        public var carriedOver = 0
        public var regulars = 0
        public var total: Int { staples + carriedOver + regulars }
    }

    /// "Make this month's list": adds staples, last month's unticked items, and regular buys
    /// from receipts. Items already on the list are skipped, so tapping twice changes nothing.
    @discardableResult
    public func generateList(for month: Month, now: Date = Date()) throws -> GenerationResult {
        var result = GenerationResult()
        var onList = Set(try items(for: month).map(\.normalisedName))
        var nextOrder = (try items(for: month).map(\.sortOrder).max() ?? -1) + 1

        func append(name: String, key: String, quantity: Int, source: GroceryItemSource) -> Bool {
            guard !key.isEmpty, !onList.contains(key) else { return false }
            let item = GroceryItem(name: name, normalisedName: key, quantity: quantity, source: source, listMonth: month, addedAt: now)
            item.sortOrder = nextOrder
            nextOrder += 1
            context.insert(item)
            onList.insert(key)
            return true
        }

        for staple in try staples() where append(name: staple.name, key: staple.normalisedName, quantity: staple.quantity, source: .staple) {
            result.staples += 1
        }
        for old in try items(for: month.previous) where !old.isTicked {
            if append(name: old.name, key: old.normalisedName, quantity: old.quantity, source: old.source) {
                result.carriedOver += 1
            }
        }
        for regular in try regularBuys(before: month) where append(name: regular.name, key: regular.key, quantity: 1, source: .receipt) {
            result.regulars += 1
        }
        try context.save()
        return result
    }

    /// Items from scanned receipts bought in at least 2 of the 3 months before `month`.
    func regularBuys(before month: Month) throws -> [(name: String, key: String)] {
        let window = Set([month.previous, month.previous.previous, month.previous.previous.previous])
        var months: [String: Set<Month>] = [:]
        var names: [String: String] = [:]
        for line in try context.fetch(FetchDescriptor<ReceiptLine>()) {
            guard let raw = line.normalisedName, let date = line.expense?.occurredAt else { continue }
            let lineMonth = Month(containing: date)
            guard window.contains(lineMonth) else { continue }
            let key = GroceryNameNormaliser.normalise(raw)
            guard !key.isEmpty else { continue }
            months[key, default: []].insert(lineMonth)
            names[key] = names[key] ?? GroceryNameNormaliser.displayName(raw.lowercased())
        }
        return months
            .filter { $0.value.count >= Self.regularMonths }
            .keys
            .sorted()
            .map { (names[$0]!, $0) }
    }

    // MARK: Editing

    public func toggle(_ item: GroceryItem) throws {
        item.isTicked.toggle()
        try context.save()
    }

    public func delete(_ item: GroceryItem) throws {
        context.delete(item)
        try context.save()
    }

    /// Saves a new order after the user drags items, given the unticked items in their new order.
    public func reorder(_ items: [GroceryItem]) throws {
        for (index, item) in items.enumerated() { item.sortOrder = index }
        try context.save()
    }

    /// Plain text for sharing through Messages or WhatsApp.
    public func shareText(for month: Month) throws -> String {
        let lines = try items(for: month).filter { !$0.isTicked }.map { item in
            item.quantity > 1 ? "• \(item.quantity) × \(item.name)" : "• \(item.name)"
        }
        return (["Groceries, \(month.title())"] + lines).joined(separator: "\n")
    }
}
