import Foundation

/// An amount of money in minor units (pence for GBP). Never use `Double` for money.
public struct Money: Hashable, Codable, Sendable {
    public var pence: Int
    public var currency: String

    public static let defaultCurrency = "GBP"
    public static let ukLocale = Locale(identifier: "en_GB")

    public init(pence: Int, currency: String = Money.defaultCurrency) {
        self.pence = pence
        self.currency = currency.uppercased()
    }

    public static func zero(_ currency: String = Money.defaultCurrency) -> Money {
        Money(pence: 0, currency: currency)
    }

    /// Builds money from pounds and pence, e.g. `Money(pounds: 12, pence: 40)` is £12.40.
    public init(pounds: Int, pence: Int = 0, currency: String = Money.defaultCurrency) {
        precondition((0..<100).contains(pence), "pence must be 0...99")
        let sign = pounds < 0 ? -1 : 1
        self.init(pence: pounds * 100 + sign * pence, currency: currency)
    }

    public var isNegative: Bool { pence < 0 }
    public var isZero: Bool { pence == 0 }

    /// The amount as a `Decimal` in major units, exact (no floating point).
    public var decimalAmount: Decimal {
        Decimal(pence) / 100
    }

    /// Formats with UK conventions, e.g. "£1,234.50" and "-£3.20".
    public func formatted(locale: Locale = Money.ukLocale) -> String {
        decimalAmount.formatted(.currency(code: currency).locale(locale))
    }

    /// The unsigned amount as plain text for an edit field, e.g. "1234.50" (no symbol, no separators).
    public var plainText: String {
        let magnitude = abs(pence)
        return "\(magnitude / 100)." + String(format: "%02d", magnitude % 100)
    }

    // MARK: Arithmetic

    public static func + (lhs: Money, rhs: Money) -> Money {
        precondition(lhs.currency == rhs.currency, "Cannot add \(lhs.currency) and \(rhs.currency)")
        return Money(pence: lhs.pence + rhs.pence, currency: lhs.currency)
    }

    public static func - (lhs: Money, rhs: Money) -> Money {
        precondition(lhs.currency == rhs.currency, "Cannot subtract \(rhs.currency) from \(lhs.currency)")
        return Money(pence: lhs.pence - rhs.pence, currency: lhs.currency)
    }

    public static prefix func - (value: Money) -> Money {
        Money(pence: -value.pence, currency: value.currency)
    }

    public static func * (lhs: Money, rhs: Int) -> Money {
        Money(pence: lhs.pence * rhs, currency: lhs.currency)
    }

    public static func += (lhs: inout Money, rhs: Money) { lhs = lhs + rhs }
    public static func -= (lhs: inout Money, rhs: Money) { lhs = lhs - rhs }

    /// Splits into `parts` amounts that sum exactly to this one.
    /// The leftover pence go to the first parts: £10.00 / 3 = £3.34, £3.33, £3.33.
    public func split(into parts: Int) -> [Money] {
        precondition(parts > 0, "parts must be positive")
        let base = pence / parts
        let remainder = pence % parts
        let step = remainder >= 0 ? 1 : -1
        return (0..<parts).map { index in
            Money(pence: base + (index < abs(remainder) ? step : 0), currency: currency)
        }
    }

    /// Rounds to the nearest multiple of `pence` (half away from zero), e.g. £5 steps for city averages.
    public func rounded(toNearest step: Int) -> Money {
        precondition(step > 0, "step must be positive")
        let half = step / 2
        let magnitude = (abs(pence) + half) / step * step
        return Money(pence: pence < 0 ? -magnitude : magnitude, currency: currency)
    }
}

extension Money: Comparable {
    public static func < (lhs: Money, rhs: Money) -> Bool {
        precondition(lhs.currency == rhs.currency, "Cannot compare \(lhs.currency) and \(rhs.currency)")
        return lhs.pence < rhs.pence
    }
}

extension Money: CustomStringConvertible {
    public var description: String { formatted() }
}

extension Sequence where Element == Money {
    /// Sums amounts that share one currency. Returns zero in `currency` when empty.
    public func sum(currency: String = Money.defaultCurrency) -> Money {
        reduce(Money.zero(currency), +)
    }
}
