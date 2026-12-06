import Foundation

/// The result of parsing one line of quick-add text, such as "cash 12 haircut".
public struct QuickAddEntry: Equatable, Sendable {
    public var amount: Money
    /// What was bought or where, e.g. "haircut" or "Tesco". Empty if none was given.
    public var description: String
    public var isCash: Bool
    public var isWork: Bool
    public var occurredAt: Date
}

/// Parses free-text quick-add lines. Pure logic, no SwiftData.
///
/// Understands:
/// - amounts: "12", "12.40", "£12.40", "£1,234.50", "45p", "12.4"
/// - keywords: "cash", "card", "work", "refund" (amount becomes negative)
/// - days: "today", "yesterday"
public enum QuickAddParser {
    public enum ParseError: Error, Equatable {
        case empty
        case noAmount
        case moreThanOneAmount
    }

    public static func parse(_ text: String, now: Date = Date(), calendar: Calendar = .uk) throws(ParseError) -> QuickAddEntry {
        let tokens = text
            .split(whereSeparator: \.isWhitespace)
            .map(String.init)
        guard !tokens.isEmpty else { throw .empty }

        var amountPence: Int?
        var words: [String] = []
        var isCash = false
        var isWork = false
        var isRefund = false
        var dayOffset = 0

        for token in tokens {
            let lower = token.lowercased()
            switch lower {
            case "cash": isCash = true; continue
            case "card": continue
            case "work": isWork = true; continue
            case "refund", "refunded": isRefund = true; continue
            case "today": continue
            case "yesterday": dayOffset = -1; continue
            default: break
            }
            if let pence = parseAmount(token) {
                guard amountPence == nil else { throw .moreThanOneAmount }
                amountPence = pence
            } else {
                words.append(token)
            }
        }

        guard let pence = amountPence else { throw .noAmount }
        let date = dayOffset == 0 ? now : (calendar.date(byAdding: .day, value: dayOffset, to: now) ?? now)

        return QuickAddEntry(
            amount: Money(pence: isRefund ? -pence : pence),
            description: tidy(words),
            isCash: isCash,
            isWork: isWork,
            occurredAt: date
        )
    }

    /// Reads one token as an amount in pence, or returns nil if it isn't one.
    /// "£12.40" → 1240, "12" → 1200, "12.4" → 1240, "45p" → 45, "£1,234.50" → 123450.
    public static func parseAmount(_ token: String) -> Int? {
        var text = token.trimmingCharacters(in: CharacterSet(charactersIn: ",.;:!?"))
        var hasPound = false
        if text.hasPrefix("£") { text.removeFirst(); hasPound = true }

        if !hasPound, text.lowercased().hasSuffix("p") {
            let digits = String(text.dropLast())
            guard !digits.isEmpty, digits.allSatisfy(\.isASCIIDigit), let pence = Int(digits) else { return nil }
            return pence
        }

        // Thousands separators only in groups of three: "1,234" yes, "12,34" no.
        let parts = text.split(separator: ".", omittingEmptySubsequences: false)
        guard parts.count == 1 || parts.count == 2 else { return nil }
        let wholeText = String(parts[0])
        guard !wholeText.isEmpty, isValidWholeNumber(wholeText) else { return nil }
        guard let pounds = Int(wholeText.replacingOccurrences(of: ",", with: "")) else { return nil }

        var pence = 0
        if parts.count == 2 {
            let fraction = String(parts[1])
            guard (1...2).contains(fraction.count), fraction.allSatisfy(\.isASCIIDigit) else { return nil }
            pence = Int(fraction.count == 1 ? fraction + "0" : fraction)!
        }
        let (scaled, overflow) = pounds.multipliedReportingOverflow(by: 100)
        guard !overflow else { return nil }
        return scaled + pence
    }

    private static func isValidWholeNumber(_ text: String) -> Bool {
        if text.allSatisfy(\.isASCIIDigit) { return text.count <= 9 }
        let groups = text.split(separator: ",", omittingEmptySubsequences: false)
        guard groups.count > 1,
              let first = groups.first, (1...3).contains(first.count),
              groups.dropFirst().allSatisfy({ $0.count == 3 }),
              groups.allSatisfy({ $0.allSatisfy(\.isASCIIDigit) }) else { return false }
        return true
    }

    private static func tidy(_ words: [String]) -> String {
        // "12 on coffee" and "£30 at Tesco" read as "coffee" and "Tesco".
        let fillers: Set<String> = ["on", "for", "at"]
        let trimmed = words.drop { fillers.contains($0.lowercased()) }
        return trimmed.joined(separator: " ")
    }
}

private extension Character {
    var isASCIIDigit: Bool { isASCII && isNumber }
}
