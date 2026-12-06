import Foundation

/// Spending grouped by category for one month, biggest first.
public struct CategoryGroup: Identifiable, Sendable {
    public var id: String { name }
    public let name: String
    public let total: Money
    public let count: Int
    /// Share of the month's spending, 0...1. Refund-only groups are 0.
    public let share: Double
    /// Shop subtotals inside the category, biggest first.
    public let merchants: [(name: String, total: Money, count: Int)]
}

public enum CategoryBreakdown {
    public static let uncategorised = "Other"

    /// Groups expenses by category name. Expenses with no category count as "Other".
    public static func groups(for expenses: [Expense], currency: String = Money.defaultCurrency) -> [CategoryGroup] {
        let relevant = expenses.filter { $0.currency == currency }
        let grandTotal = relevant.map(\.amount).sum(currency: currency)
        let byCategory = Dictionary(grouping: relevant) { $0.category?.name ?? uncategorised }

        return byCategory.map { name, items in
            let total = items.map(\.amount).sum(currency: currency)
            let byMerchant = Dictionary(grouping: items) { merchantName(of: $0) }
            let merchants = byMerchant
                .map { (name: $0.key, total: $0.value.map(\.amount).sum(currency: currency), count: $0.value.count) }
                .sorted { $0.total != $1.total ? $0.total > $1.total : $0.name < $1.name }
            let share = grandTotal.pence > 0 ? max(Double(total.pence) / Double(grandTotal.pence), 0) : 0
            return CategoryGroup(name: name, total: total, count: items.count, share: share, merchants: merchants)
        }
        .sorted { $0.total != $1.total ? $0.total > $1.total : $0.name < $1.name }
    }

    /// The best name for where an expense was made.
    public static func merchantName(of expense: Expense) -> String {
        if let name = expense.merchant?.canonicalName, !name.isEmpty { return name }
        if let note = expense.note, !note.isEmpty { return note }
        return "Unknown"
    }
}
