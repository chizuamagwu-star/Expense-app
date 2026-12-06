import Foundation

/// A calendar month, used as the key for budgets and grocery lists.
public struct Month: Hashable, Codable, Sendable, Comparable, CustomStringConvertible {
    public let year: Int
    public let month: Int

    public init(year: Int, month: Int) {
        precondition((1...12).contains(month), "month must be 1...12")
        self.year = year
        self.month = month
    }

    /// The month containing `date` in the given calendar (UK time by default).
    public init(containing date: Date, calendar: Calendar = .uk) {
        let parts = calendar.dateComponents([.year, .month], from: date)
        self.init(year: parts.year!, month: parts.month!)
    }

    /// A stable string key such as "2026-12", for storing in SwiftData.
    public var key: String { String(format: "%04d-%02d", year, month) }

    public init?(key: String) {
        let parts = key.split(separator: "-")
        guard parts.count == 2, let y = Int(parts[0]), let m = Int(parts[1]), (1...12).contains(m) else { return nil }
        self.init(year: y, month: m)
    }

    public var next: Month { month == 12 ? Month(year: year + 1, month: 1) : Month(year: year, month: month + 1) }
    public var previous: Month { month == 1 ? Month(year: year - 1, month: 12) : Month(year: year, month: month - 1) }

    public var description: String { key }

    /// A display title such as "December 2026".
    public func title(calendar: Calendar = .uk) -> String {
        let date = calendar.date(from: DateComponents(year: year, month: month, day: 1))!
        return date.formatted(.dateTime.month(.wide).year().locale(Locale(identifier: "en_GB")))
    }

    public static func < (lhs: Month, rhs: Month) -> Bool {
        (lhs.year, lhs.month) < (rhs.year, rhs.month)
    }
}

extension Calendar {
    /// Gregorian calendar in London time, so month boundaries match a UK user's day.
    public static var uk: Calendar {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = TimeZone(identifier: "Europe/London")!
        calendar.locale = Locale(identifier: "en_GB")
        return calendar
    }
}
