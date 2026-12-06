import SwiftData
import ExpenseCore

/// One ModelContainer shared by the app and its App Intents, so a Siri or
/// Shortcuts action can save data while the app is closed.
@MainActor
enum AppDataStore {
    static let container: ModelContainer = {
        do {
            let container = DemoData.isEnabled
                ? try ExpenseSchema.inMemoryContainer()
                : try ModelContainer(for: Schema(ExpenseSchema.models))
            try CategorySeeder.seedIfNeeded(in: container.mainContext)
            return container
        } catch {
            fatalError("Could not open the data store: \(error)")
        }
    }()
}
