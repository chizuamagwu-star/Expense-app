import Foundation
import SwiftData
import Testing
@testable import ExpenseCore

/// Noon London time on a day in December 2026 (GMT, so UTC is the same).
func december(_ day: Int) -> Date {
    ISO8601DateFormatter().date(from: String(format: "2026-12-%02dT12:00:00Z", day))!
}

let dec2026 = Month(year: 2026, month: 12)

@Suite("Limit calculations")
struct LimitCalculatorTests {
    @Test func startOfMonth() {
        let s = LimitCalculator.status(limit: Money(pounds: 1_550), spent: .zero(), month: dec2026, now: december(1))
        #expect(s.daysInMonth == 31)
        #expect(s.daysLeft == 31)
        #expect(s.left == Money(pounds: 1_550))
        #expect(s.safePerDay == Money(pounds: 50))
        #expect(s.projected == .zero())
        #expect(!s.onCourseToGoOver)
    }

    @Test func midMonthPace() {
        // £600 spent by 10 Dec: 22 days left (10th to 31st), pace = 600 / 10 × 31 = £1,860.
        let s = LimitCalculator.status(limit: Money(pounds: 1_500), spent: Money(pounds: 600), month: dec2026, now: december(10))
        #expect(s.daysLeft == 22)
        #expect(s.left == Money(pounds: 900))
        #expect(s.safePerDay == Money(pence: 90_000 / 22))
        #expect(s.projected == Money(pounds: 1_860))
        #expect(s.onCourseToGoOver)
        #expect(abs(s.fraction - 0.4) < 0.0001)
    }

    @Test func overTheLimit() {
        let s = LimitCalculator.status(limit: Money(pounds: 100), spent: Money(pounds: 120), month: dec2026, now: december(20))
        #expect(s.isOver)
        #expect(s.left == Money(pounds: -20))
        #expect(s.safePerDay == .zero())
    }

    @Test func lastDayCountsAsOneDayLeft() {
        let s = LimitCalculator.status(limit: Money(pounds: 100), spent: Money(pounds: 50), month: dec2026, now: december(31))
        #expect(s.daysLeft == 1)
        #expect(s.safePerDay == Money(pounds: 50))
    }

    @Test func februaryHas28Days() {
        let feb = Month(year: 2027, month: 2)
        let s = LimitCalculator.status(limit: Money(pounds: 280), spent: .zero(), month: feb, now: ISO8601DateFormatter().date(from: "2027-02-01T12:00:00Z")!)
        #expect(s.daysInMonth == 28)
        #expect(s.safePerDay == Money(pounds: 10))
    }
}

@Suite("Limit store and alerts")
@MainActor
struct LimitStoreTests {
    let container: ModelContainer
    let context: ModelContext
    let expenses: ExpenseStore
    let limits: LimitStore

    init() throws {
        container = try ExpenseSchema.inMemoryContainer()
        context = container.mainContext
        expenses = ExpenseStore(context: context)
        limits = LimitStore(context: context)
    }

    @Test func noLimitMeansNoAlerts() throws {
        try expenses.addManual("£5,000 sofa", now: december(3))
        #expect(try limits.dueAlerts(now: december(3)).isEmpty)
    }

    @Test func alertAt80PercentFiresOnce() throws {
        try limits.setOverallLimit(Money(pounds: 1_000), for: dec2026, now: december(1))
        try expenses.addManual("£700 rent", now: december(2))
        #expect(try limits.dueAlerts(now: december(2)).isEmpty)

        try expenses.addManual("£120 shopping", now: december(26))
        let alerts = try limits.dueAlerts(now: december(26))
        #expect(alerts.count == 1)
        guard case .reached80(let status)? = alerts.first else { Issue.record("Expected an 80% alert"); return }
        #expect(status.spent == Money(pounds: 820))

        try expenses.addManual("£10 lunch", now: december(27))
        #expect(try limits.dueAlerts(now: december(27)).isEmpty)
    }

    @Test func alertAt100PercentFiresOnceAndSkips80() throws {
        try limits.setOverallLimit(Money(pounds: 100), for: dec2026, now: december(1))
        try expenses.addManual("£150 coat", now: december(5))
        let alerts = try limits.dueAlerts(now: december(5))
        #expect(alerts.count == 1)
        if case .reached100 = alerts.first {} else { Issue.record("Expected a 100% alert") }

        try expenses.addManual("£5 coffee", now: december(6))
        #expect(try limits.dueAlerts(now: december(6)).isEmpty)
    }

    @Test func refundsReduceSpending() throws {
        try limits.setOverallLimit(Money(pounds: 100), for: dec2026, now: december(1))
        try expenses.addManual("£90 shoes", now: december(26))
        try expenses.addManual("refund £40 shoes", now: december(27))
        #expect(try limits.spent(in: dec2026) == Money(pounds: 50))
        #expect(try limits.dueAlerts(now: december(27)).isEmpty)
    }

    @Test func workExpensesDontCount() throws {
        try expenses.addManual("£300 hotel work", now: december(4))
        try expenses.addManual("£20 lunch", now: december(4))
        #expect(try limits.spent(in: dec2026) == Money(pounds: 20))
    }

    @Test func raisingTheLimitMidMonthLetsThe80AlertFireAgain() throws {
        try limits.setOverallLimit(Money(pounds: 100), for: dec2026, now: december(1))
        try expenses.addManual("£85 groceries", now: december(26))
        #expect(try limits.dueAlerts(now: december(26)).count == 1)

        try limits.setOverallLimit(Money(pounds: 200), for: dec2026, now: december(26))
        #expect(try limits.dueAlerts(now: december(26)).isEmpty)

        try expenses.addManual("£80 dinner", now: december(27))
        let alerts = try limits.dueAlerts(now: december(27))
        if case .reached80? = alerts.first {} else { Issue.record("Expected a fresh 80% alert") }
    }

    @Test func loweringTheLimitBelowSpendingFires100() throws {
        try limits.setOverallLimit(Money(pounds: 500), for: dec2026, now: december(1))
        try expenses.addManual("£300 flights", now: december(26))
        #expect(try limits.dueAlerts(now: december(26)).isEmpty)
        try limits.setOverallLimit(Money(pounds: 250), for: dec2026, now: december(26))
        if case .reached100? = try limits.dueAlerts(now: december(26)).first {} else { Issue.record("Expected a 100% alert") }
    }

    @Test func paceWarningFiresOnceMidMonth() throws {
        try limits.setOverallLimit(Money(pounds: 1_000), for: dec2026, now: december(1))
        try expenses.addManual("£500 stuff", now: december(10)) // 50%, pace £1,550
        let alerts = try limits.dueAlerts(now: december(10))
        if case .onPaceToOvershoot(let s)? = alerts.first {
            #expect(s.projected == Money(pounds: 1_550))
        } else {
            Issue.record("Expected a pace warning")
        }
        #expect(try limits.dueAlerts(now: december(11)).isEmpty)
    }

    @Test func noPaceWarningInTheFirstWeek() throws {
        try limits.setOverallLimit(Money(pounds: 1_000), for: dec2026, now: december(1))
        try expenses.addManual("£300 stuff", now: december(3))
        #expect(try limits.dueAlerts(now: december(3)).isEmpty)
    }

    @Test func limitCarriesForwardToNextMonth() throws {
        try limits.setOverallLimit(Money(pounds: 1_200), for: dec2026, now: december(1))
        let january = Month(year: 2027, month: 1)
        let budget = try #require(try limits.overallBudget(for: january))
        #expect(budget.limit == Money(pounds: 1_200))
        #expect(budget.monthKey == "2027-01")
        #expect(!budget.alertAt80Sent)
        // Asking again doesn't create another copy.
        _ = try limits.overallBudget(for: january)
        #expect(try context.fetchCount(FetchDescriptor<Budget>()) == 2)
    }

    @Test func alertTextIsPlainUKEnglish() {
        let s = LimitCalculator.status(limit: Money(pounds: 1_500), spent: Money(pounds: 1_200), month: dec2026, now: december(22))
        let alert = LimitAlert.reached80(s)
        #expect(alert.title == "80% of your limit used")
        #expect(alert.body.contains("£1,200.00 of £1,500.00"))
        #expect(alert.body.contains("10 days to go"))
    }
}
