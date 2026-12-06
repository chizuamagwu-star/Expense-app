import Foundation
import SwiftData

/// Creates, edits and deletes expenses while keeping RawCaptures immutable.
@MainActor
public struct ExpenseStore {
    public let context: ModelContext

    public init(context: ModelContext) {
        self.context = context
    }

    /// Saves a quick-add line as a manual RawCapture plus an Expense, linked together.
    @discardableResult
    public func addManual(_ text: String, now: Date = Date()) throws -> Expense {
        let entry = try QuickAddParser.parse(text, now: now)
        let raw = RawCapture(
            source: .manual,
            merchantRaw: entry.description,
            amount: entry.amount,
            occurredAt: entry.occurredAt,
            payloadJSON: nil,
            createdAt: now
        )
        let expense = Expense(
            amount: entry.amount,
            occurredAt: entry.occurredAt,
            isWork: entry.isWork,
            status: .confirmed,
            note: entry.description.isEmpty ? nil : entry.description
        )
        context.insert(raw)
        context.insert(expense)
        context.insert(CaptureLink(rawCapture: raw, expense: expense, matchMethod: .manual))
        try context.save()
        return expense
    }

    /// Changes only the Expense. The RawCapture keeps what was originally captured.
    public func update(_ expense: Expense, amount: Money? = nil, occurredAt: Date? = nil, note: String? = nil, category: ExpenseCategory? = nil, isWork: Bool? = nil) throws {
        if let amount { expense.amount = amount }
        if let occurredAt { expense.occurredAt = occurredAt }
        if let note { expense.note = note.isEmpty ? nil : note }
        if let category { expense.category = category }
        if let isWork { expense.isWork = isWork }
        try context.save()
    }

    /// Deletes the expense and its links. A manual RawCapture with nothing else linked is removed too.
    public func delete(_ expense: Expense) throws {
        for link in expense.links ?? [] {
            if let raw = link.rawCapture {
                let linkedElsewhere = (raw.links ?? []).contains { $0.expense !== expense }
                if raw.source == .manual && !linkedElsewhere {
                    context.delete(raw)
                }
            }
            context.delete(link)
        }
        context.delete(expense)
        try context.save()
    }

    /// All expenses in a month, newest first.
    public func expenses(in month: Month, calendar: Calendar = .uk) throws -> [Expense] {
        let (start, end) = month.dateRange(calendar: calendar)
        let descriptor = FetchDescriptor<Expense>(
            predicate: #Predicate { $0.occurredAt >= start && $0.occurredAt < end },
            sortBy: [SortDescriptor(\.occurredAt, order: .reverse)]
        )
        return try context.fetch(descriptor)
    }
}

public enum ExpenseSummary {
    /// Total for a set of expenses. Refunds (negative amounts) reduce it.
    public static func total(of expenses: [Expense], currency: String = Money.defaultCurrency) -> Money {
        expenses.filter { $0.currency == currency }.map(\.amount).sum(currency: currency)
    }

    /// Groups expenses by calendar day, newest day first, newest expense first within a day.
    public static func groupedByDay(_ expenses: [Expense], calendar: Calendar = .uk) -> [(day: Date, expenses: [Expense])] {
        let groups = Dictionary(grouping: expenses) { calendar.startOfDay(for: $0.occurredAt) }
        return groups
            .map { (day: $0.key, expenses: $0.value.sorted { $0.occurredAt > $1.occurredAt }) }
            .sorted { $0.day > $1.day }
    }
}

extension Month {
    /// The first instant of this month and the first instant of the next, in the given calendar.
    public func dateRange(calendar: Calendar = .uk) -> (start: Date, end: Date) {
        let start = calendar.date(from: DateComponents(year: year, month: month, day: 1))!
        let nextMonth = next
        let end = calendar.date(from: DateComponents(year: nextMonth.year, month: nextMonth.month, day: 1))!
        return (start, end)
    }
}
