import Foundation
import SwiftData

/// Turns what the Shortcuts Wallet "Transaction" automation passes in into Money.
///
/// Shortcuts hands the amount over as text, and its format depends on the user's
/// region and how the automation was built: "£12.40", "12.40", "GBP 12.40",
/// "12.40 GBP", "£1,234.50", "-£5.00" for a refund, or "12,40" in some locales.
public enum ShortcutAmountParser {
    private static let symbols: [String: String] = ["£": "GBP", "€": "EUR", "$": "USD"]

    public static func parse(_ text: String, defaultCurrency: String = Money.defaultCurrency) -> Money? {
        var s = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !s.isEmpty else { return nil }

        var negative = false
        if s.hasPrefix("-") || s.hasPrefix("−") { negative = true; s.removeFirst() }
        if s.hasPrefix("(") && s.hasSuffix(")") { negative = true; s = String(s.dropFirst().dropLast()) }

        var currency = defaultCurrency
        for (symbol, code) in symbols where s.contains(symbol) {
            currency = code
            s = s.replacingOccurrences(of: symbol, with: "")
        }
        // ISO codes before or after the number.
        let letters = s.filter(\.isLetter)
        if !letters.isEmpty {
            guard letters.count == 3 else { return nil }
            currency = letters.uppercased()
            s = s.filter { !$0.isLetter }
        }
        s = s.trimmingCharacters(in: .whitespaces)
        if s.hasPrefix("-") || s.hasPrefix("−") { negative = true; s.removeFirst() }
        s = s.replacingOccurrences(of: " ", with: "").replacingOccurrences(of: "\u{00A0}", with: "")
        guard !s.isEmpty, s.allSatisfy({ $0.isASCII && ($0.isNumber || $0 == "." || $0 == ",") }) else { return nil }

        // Decide which separator is the decimal point: the last one, if 1-2 digits follow it.
        var whole = s
        var fraction = ""
        if let index = s.lastIndex(where: { $0 == "." || $0 == "," }) {
            let after = s[s.index(after: index)...]
            if (1...2).contains(after.count) {
                whole = String(s[..<index])
                fraction = String(after)
            }
        }
        whole = whole.replacingOccurrences(of: ",", with: "").replacingOccurrences(of: ".", with: "")
        guard !whole.isEmpty || !fraction.isEmpty else { return nil }
        guard let pounds = Int(whole.isEmpty ? "0" : whole) else { return nil }
        let pence = fraction.isEmpty ? 0 : Int(fraction.count == 1 ? fraction + "0" : fraction)!
        let total = pounds * 100 + pence
        return Money(pence: negative ? -total : total, currency: currency)
    }
}

public enum ShortcutCaptureError: Error, Equatable {
    case unreadableAmount(String)
}

@MainActor
extension ExpenseStore {
    /// Logs one Apple Pay tap reported by the Shortcuts automation.
    /// Creates an immutable RawCapture and a provisional Expense, linked together.
    @discardableResult
    public func addFromShortcut(merchant: String, amountText: String, cardName: String?, now: Date = Date()) throws -> Expense {
        guard let amount = ShortcutAmountParser.parse(amountText) else {
            throw ShortcutCaptureError.unreadableAmount(amountText)
        }
        let merchantName = merchant.trimmingCharacters(in: .whitespacesAndNewlines)
        let payload = try? JSONEncoder().encode(["merchant": merchant, "amount": amountText, "card": cardName ?? ""])

        let raw = RawCapture(
            source: .shortcut,
            sourceRef: nil,
            merchantRaw: merchantName,
            amount: amount,
            occurredAt: now,
            payloadJSON: payload.flatMap { String(data: $0, encoding: .utf8) },
            createdAt: now
        )
        let expense = Expense(
            amount: amount,
            occurredAt: now,
            account: try shortcutAccount(named: cardName),
            status: .auto,
            confidence: 1.0,
            note: merchantName.isEmpty ? nil : merchantName
        )
        context.insert(raw)
        context.insert(expense)
        context.insert(CaptureLink(rawCapture: raw, expense: expense, matchMethod: .exact))
        try context.save()
        return expense
    }

    /// Finds or creates the Account for a card name such as "Monzo" or "Barclays Visa".
    func shortcutAccount(named cardName: String?) throws -> Account? {
        let name = (cardName ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        guard !name.isEmpty else { return nil }
        let source = CaptureSource.shortcut.rawValue
        let descriptor = FetchDescriptor<Account>(predicate: #Predicate { $0.sourceRaw == source && $0.displayName == name })
        if let existing = try context.fetch(descriptor).first { return existing }
        let account = Account(source: .shortcut, displayName: name)
        context.insert(account)
        return account
    }
}
