import Foundation
import FoundationModels
import ExpenseCore
import SwiftData

/// Apple's on-device model (Apple Intelligence). Returns nil when the phone
/// doesn't support it or it isn't switched on, so the pipeline falls back.
/// Only the merchant name and amount are given to the model, and nothing leaves the phone.
struct OnDeviceCategoryModel: CategoryModel {
    @Generable
    struct Suggestion {
        @Guide(description: "The best category for this purchase, copied exactly from the list")
        var category: String
        @Guide(description: "How sure you are, from 0 (guessing) to 100 (certain)", .range(0...100))
        var confidence: Int
    }

    func suggestCategory(merchant: String, amount: Money, categories: [String]) async -> (category: String, confidence: Double)? {
        guard case .available = SystemLanguageModel.default.availability else { return nil }
        let session = LanguageModelSession(instructions: """
            You categorise card purchases made in the United Kingdom.
            Answer with one category from this list, exactly as written: \(categories.joined(separator: ", ")).
            If the merchant is unfamiliar, choose "Other" and a low confidence.
            """)
        let prompt = "Merchant: \(merchant). Amount: \(amount.formatted())."
        do {
            let response = try await session.respond(to: prompt, generating: Suggestion.self)
            return (response.content.category, Double(response.content.confidence) / 100)
        } catch {
            return nil
        }
    }
}

@MainActor
extension Categoriser {
    /// The categoriser the app uses: bundled dictionary plus the on-device model.
    static func live(context: ModelContext) -> Categoriser {
        Categoriser(context: context, model: OnDeviceCategoryModel())
    }
}
