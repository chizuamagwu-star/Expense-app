import Foundation
import SwiftData

/// Where the user stands against a monthly limit on a given day.
public struct LimitStatus: Equatable, Sendable {
    public let month: Month
    public let limit: Money
    public let spent: Money
    /// Negative when over the limit.
    public let left: Money
    public let daysInMonth: Int
    /// Days left including today.
    public let daysLeft: Int
    /// What can be spent per remaining day to finish on the limit. Zero when over.
    public let safePerDay: Money
    /// Spent so far ÷ days elapsed × days in month.
    public let projected: Money

    /// Share of the limit spent, e.g. 0.8 for 80%. Can exceed 1.
    public var fraction: Double {
        limit.pence > 0 ? Double(spent.pence) / Double(limit.pence) : 0
    }
    public var isOver: Bool { spent > limit }
    public var onCourseToGoOver: Bool { projected > limit }
}

public enum LimitAlert: Equatable, Sendable {
    /// "You've used 80% of your £1,500 limit, with 9 days to go."
    case reached80(LimitStatus)
    /// "You've gone over your limit."
    case reached100(LimitStatus)
    /// "At this pace you'll spend about £1,740 this month."
    case onPaceToOvershoot(LimitStatus)

    public var title: String {
        switch self {
        case .reached80: "80% of your limit used"
        case .reached100: "You've reached your limit"
        case .onPaceToOvershoot: "On course to go over"
        }
    }

    public var body: String {
        switch self {
        case .reached80(let s):
            "You've spent \(s.spent.formatted()) of \(s.limit.formatted()), with \(s.daysLeft) \(s.daysLeft == 1 ? "day" : "days") to go. About \(s.safePerDay.formatted()) a day keeps you on track."
        case .reached100(let s):
            "You've spent \(s.spent.formatted()) against your \(s.limit.formatted()) limit this month."
        case .onPaceToOvershoot(let s):
            "At this pace you'll spend about \(s.projected.formatted()) this month, against a \(s.limit.formatted()) limit. About \(s.safePerDay.formatted()) a day keeps you on track."
        }
    }
}

public enum LimitCalculator {
    /// The pace warning only fires between these days of the month: earlier is too noisy, later is covered by 80%/100%.
    public static let paceWarningDays = 8...24

    public static func status(limit: Money, spent: Money, month: Month, now: Date, calendar: Calendar = .uk) -> LimitStatus {
        let (start, end) = month.dateRange(calendar: calendar)
        let daysInMonth = calendar.dateComponents([.day], from: start, to: end).day ?? 30

        let today: Int
        if now < start { today = 0 }
        else if now >= end { today = daysInMonth + 1 }
        else { today = calendar.component(.day, from: now) }

        let daysLeft = max(daysInMonth - today + 1, 0)
        let daysElapsed = min(max(today, 1), daysInMonth)
        let left = limit - spent

        let safePerDay: Money
        if daysLeft > 0, left.pence > 0 {
            safePerDay = Money(pence: left.pence / daysLeft, currency: limit.currency)
        } else {
            safePerDay = .zero(limit.currency)
        }
        let projected = Money(pence: spent.pence * daysInMonth / daysElapsed, currency: spent.currency)

        return LimitStatus(month: month, limit: limit, spent: spent, left: left, daysInMonth: daysInMonth,
                           daysLeft: daysLeft, safePerDay: safePerDay, projected: projected)
    }
}

/// Reads and sets limits, and decides which alerts are due.
@MainActor
public struct LimitStore {
    public let context: ModelContext

    public init(context: ModelContext) {
        self.context = context
    }

    /// The overall limit for a month. If none was set for that month, the most
    /// recent earlier limit carries forward and is copied into this month.
    public func overallBudget(for month: Month) throws -> Budget? {
        let all = try context.fetch(FetchDescriptor<Budget>()).filter(\.isOverall)
        if let exact = all.first(where: { $0.monthKey == month.key }) { return exact }
        guard let previous = all
            .filter({ ($0.month ?? month) < month })
            .max(by: { ($0.month ?? month) < ($1.month ?? month) }) else { return nil }
        let carried = Budget(month: month, limit: previous.limit)
        context.insert(carried)
        try context.save()
        return carried
    }

    /// Sets this month's overall limit. Alerts that no longer apply can fire again.
    @discardableResult
    public func setOverallLimit(_ limit: Money, for month: Month, now: Date = Date()) throws -> Budget {
        let budget: Budget
        if let existing = try context.fetch(FetchDescriptor<Budget>()).first(where: { $0.isOverall && $0.monthKey == month.key }) {
            existing.limit = limit
            budget = existing
        } else {
            budget = Budget(month: month, limit: limit)
            context.insert(budget)
        }
        let status = try self.status(of: budget, now: now)
        if status.fraction < 0.8 { budget.alertAt80Sent = false }
        if status.fraction < 1.0 { budget.alertAt100Sent = false }
        if !status.onCourseToGoOver { budget.alertPaceSent = false }
        try context.save()
        return budget
    }

    /// Money spent in a month that counts against the limit. Work expenses are left
    /// out because they get reimbursed; refunds reduce the total.
    public func spent(in month: Month, category: ExpenseCategory? = nil) throws -> Money {
        let expenses = try ExpenseStore(context: context).expenses(in: month).filter { !$0.isWork }
        let relevant = category.map { c in expenses.filter { $0.category?.persistentModelID == c.persistentModelID } } ?? expenses
        return ExpenseSummary.total(of: relevant)
    }

    public func status(of budget: Budget, now: Date = Date()) throws -> LimitStatus {
        let month = budget.month ?? Month(containing: now)
        return LimitCalculator.status(limit: budget.limit, spent: try spent(in: month, category: budget.category), month: month, now: now)
    }

    /// Alerts that should be sent now. Each fires at most once per month, and is marked as sent.
    public func dueAlerts(now: Date = Date(), calendar: Calendar = .uk) throws -> [LimitAlert] {
        let month = Month(containing: now, calendar: calendar)
        guard let budget = try overallBudget(for: month), budget.limitPence > 0 else { return [] }
        let status = try self.status(of: budget, now: now)
        var alerts: [LimitAlert] = []

        if status.fraction >= 1.0 {
            if !budget.alertAt100Sent {
                alerts.append(.reached100(status))
                budget.alertAt100Sent = true
                budget.alertAt80Sent = true // no point warning about 80% afterwards
            }
        } else if status.fraction >= 0.8 {
            if !budget.alertAt80Sent {
                alerts.append(.reached80(status))
                budget.alertAt80Sent = true
            }
        } else if status.onCourseToGoOver,
                  !budget.alertPaceSent,
                  LimitCalculator.paceWarningDays.contains(calendar.component(.day, from: now)) {
            alerts.append(.onPaceToOvershoot(status))
            budget.alertPaceSent = true
        }
        try context.save()
        return alerts
    }
}
