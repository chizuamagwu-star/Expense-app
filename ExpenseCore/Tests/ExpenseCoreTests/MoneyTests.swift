import Foundation
import Testing
@testable import ExpenseCore

@Suite("Money")
struct MoneyTests {
    @Test("Formats with UK conventions", arguments: [
        (123_450, "£1,234.50"),
        (0, "£0.00"),
        (5, "£0.05"),
        (99, "£0.99"),
        (100_000_000, "£1,000,000.00"),
    ])
    func formatting(pence: Int, expected: String) {
        #expect(Money(pence: pence).formatted() == expected)
    }

    @Test func formatsNegativeAmounts() {
        let text = Money(pence: -320).formatted()
        #expect(text.contains("£3.20"))
        #expect(text.hasPrefix("-") || text.hasPrefix("−"))
    }

    @Test func poundsAndPence() {
        #expect(Money(pounds: 12, pence: 40).pence == 1240)
        #expect(Money(pounds: -3, pence: 20).pence == -320)
        #expect(Money(pounds: 7).pence == 700)
    }

    @Test func currencyIsUppercasedAndDefaultsToGBP() {
        #expect(Money(pence: 1).currency == "GBP")
        #expect(Money(pence: 1, currency: "eur").currency == "EUR")
    }

    @Test func addsAndSubtractsExactly() {
        // 0.1 + 0.2 style errors cannot happen in pence.
        let a = Money(pence: 10)
        let b = Money(pence: 20)
        #expect((a + b).pence == 30)
        #expect((a - b).pence == -10)
        #expect((-a).pence == -10)
        #expect((a * 3).pence == 30)

        var running = Money.zero()
        running += Money(pence: 450)
        running -= Money(pence: 50)
        #expect(running == Money(pence: 400))
    }

    @Test func sumsASequence() {
        let total = [Money(pence: 450), Money(pence: 1_200), Money(pence: -200)].sum()
        #expect(total == Money(pence: 1_450))
        #expect([Money]().sum() == .zero())
    }

    @Test func comparesAmounts() {
        #expect(Money(pence: 100) < Money(pence: 101))
        #expect(Money(pence: -1) < .zero())
    }

    @Test func splitsWithoutLosingPence() {
        let parts = Money(pence: 1_000).split(into: 3)
        #expect(parts.map(\.pence) == [334, 333, 333])
        #expect(parts.sum() == Money(pence: 1_000))

        let refund = Money(pence: -1_000).split(into: 3)
        #expect(refund.map(\.pence) == [-334, -333, -333])
        #expect(refund.sum() == Money(pence: -1_000))
    }

    @Test("Rounds to the nearest £5", arguments: [
        (1_249, 1_000), (1_250, 1_500), (1_751, 2_000), (0, 0), (-1_250, -1_500),
    ])
    func roundsToNearestStep(pence: Int, expected: Int) {
        #expect(Money(pence: pence).rounded(toNearest: 500).pence == expected)
    }

    @Test func decimalAmountIsExact() {
        #expect(Money(pence: 123_450).decimalAmount == Decimal(string: "1234.5"))
    }

    @Test func plainTextForEditing() {
        #expect(Money(pence: 123_450).plainText == "1234.50")
        #expect(Money(pence: -5).plainText == "0.05")
    }

    @Test func codableRoundTrip() throws {
        let original = Money(pence: 4_299, currency: "GBP")
        let data = try JSONEncoder().encode(original)
        #expect(try JSONDecoder().decode(Money.self, from: data) == original)
    }
}

@Suite("Month")
struct MonthTests {
    @Test func keysRoundTrip() {
        let month = Month(year: 2026, month: 3)
        #expect(month.key == "2026-03")
        #expect(Month(key: "2026-03") == month)
        #expect(Month(key: "2026-13") == nil)
        #expect(Month(key: "rubbish") == nil)
    }

    @Test func title() {
        #expect(Month(year: 2026, month: 12).title() == "December 2026")
    }

    @Test func nextAndPreviousCrossYears() {
        #expect(Month(year: 2026, month: 12).next == Month(year: 2027, month: 1))
        #expect(Month(year: 2027, month: 1).previous == Month(year: 2026, month: 12))
    }

    @Test func usesLondonTimeForMonthBoundaries() throws {
        // 31 May 2026 23:30 UTC is 1 June 00:30 in London (BST).
        let date = try #require(ISO8601DateFormatter().date(from: "2026-05-31T23:30:00Z"))
        #expect(Month(containing: date) == Month(year: 2026, month: 6))
    }
}
