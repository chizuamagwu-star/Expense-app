import AppIntents
import SwiftData
import ExpenseCore

/// Called by the Shortcuts Wallet "Transaction" automation on every Apple Pay tap.
/// Runs without opening the app.
struct LogExpenseIntent: AppIntent {
    static let title: LocalizedStringResource = "Log Apple Pay expense"
    static let description = IntentDescription("Saves an Apple Pay purchase to your spending. Use it in a Wallet Transaction automation.")
    static let openAppWhenRun = false
    static let isDiscoverable = true

    @Parameter(title: "Merchant")
    var merchant: String

    @Parameter(title: "Amount", description: "The transaction amount, such as £12.40")
    var amount: String

    @Parameter(title: "Card", description: "The card or pass used")
    var card: String?

    static var parameterSummary: some ParameterSummary {
        Summary("Log \(\.$amount) at \(\.$merchant)") {
            \.$card
        }
    }

    @MainActor
    func perform() async throws -> some IntentResult & ProvidesDialog {
        let context = AppDataStore.container.mainContext
        let store = ExpenseStore(context: context)
        do {
            let expense = try store.addFromShortcut(merchant: merchant, amountText: amount, cardName: card)
            let guess = try await Categoriser.live(context: context).categorise(expense, rawMerchant: merchant)
            await LimitNotifier.checkAndNotify(context: context)
            let name = expense.merchant?.canonicalName ?? merchant
            if guess.confidence < Categoriser.reviewThreshold {
                return .result(dialog: "Logged \(expense.amount.formatted()) at \(name). Check its category when you have a moment.")
            }
            return .result(dialog: "Logged \(expense.amount.formatted()) at \(name) under \(guess.categoryName).")
        } catch ShortcutCaptureError.unreadableAmount {
            throw LogExpenseError.unreadableAmount
        }
    }
}

enum LogExpenseError: Error, CustomLocalizedStringResourceConvertible {
    case unreadableAmount

    var localizedStringResource: LocalizedStringResource {
        switch self {
        case .unreadableAmount:
            "Couldn't read the amount. In the automation, pass the Transaction's Amount to this action."
        }
    }
}
