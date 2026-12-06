import Foundation
import SwiftData
import ExpenseCore

/// Sample data for previews and screenshots. Used only when the app is launched
/// with `-demo`, and then the store is in memory, so nothing real is touched.
@MainActor
enum DemoData {
    static var isEnabled: Bool { ProcessInfo.processInfo.arguments.contains("-demo") }

    /// The tab to open, from `-tab N`.
    static var initialTab: Int {
        let args = ProcessInfo.processInfo.arguments
        guard let i = args.firstIndex(of: "-tab"), i + 1 < args.count else { return 0 }
        return Int(args[i + 1]) ?? 0
    }

    static func seed(_ context: ModelContext) async {
        let calendar = Calendar.uk
        let now = Date.now
        let day = calendar.component(.day, from: now)
        func daysAgo(_ n: Int, hour: Int) -> Date {
            let base = calendar.date(byAdding: .day, value: -min(n, day - 1), to: now)!
            return calendar.date(bySettingHour: hour, minute: 15, second: 0, of: base)!
        }

        let month = Month(containing: now)
        let limits = LimitStore(context: context)
        try? limits.setOverallLimit(Money(pounds: 1_200), for: month, now: now)

        let store = ExpenseStore(context: context)
        let categoriser = Categoriser(context: context)
        let purchases: [(String, String, String, Int, Int)] = [
            ("TESCO STORES 3021", "£42.18", "Monzo", 0, 18),
            ("PRET A MANGER 0123", "£6.80", "Monzo", 0, 8),
            ("TFL TRAVEL CH", "£2.80", "Monzo", 0, 8),
            ("ALDI 112", "£23.45", "Barclays", 1, 17),
            ("UBER * EATS PENDING", "£18.90", "Monzo", 1, 20),
            ("NETFLIX.COM", "£12.99", "Barclays", 2, 6),
            ("BOOTS 1182", "£9.50", "Monzo", 2, 13),
            ("SQ *THE BLUE CAFE", "£4.20", "Monzo", 3, 10),
            ("AMZN MKTP UK*AB12CD", "£31.99", "Barclays", 3, 21),
            ("OCTOPUS ENERGY", "£86.00", "Barclays", 4, 9),
            ("SAINSBURYS S/MKTS", "£54.70", "Monzo", 5, 18),
            ("TRAINLINE.COM", "£64.30", "Barclays", 6, 12),
        ]
        for (merchant, amount, card, ago, hour) in purchases {
            if let expense = try? store.addFromShortcut(merchant: merchant, amountText: amount, cardName: card, now: daysAgo(ago, hour: hour)) {
                _ = try? await categoriser.categorise(expense, rawMerchant: merchant)
            }
        }
        try? store.addManual("cash 12 haircut", now: daysAgo(4, hour: 15))

        let groceries = GroceryStore(context: context)
        for staple in ["Milk", "Bread", "Eggs", "Basmati rice", "Bananas"] { try? groceries.addStaple(staple) }
        try? groceries.add("2 oat milk", source: .siri, to: month)
        try? groceries.add("Plantain", source: .manual, to: month)
        try? groceries.generateList(for: month)
        if let first = try? groceries.items(for: month).first(where: { $0.name == "Bread" }) {
            try? groceries.toggle(first)
        }
    }
}
