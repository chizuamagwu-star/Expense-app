import SwiftUI
import SwiftData
import ExpenseCore

@main
struct ExpenseApp: App {
    let container: ModelContainer

    init() {
        do {
            container = try ModelContainer(for: Schema(ExpenseSchema.models))
            try CategorySeeder.seedIfNeeded(in: container.mainContext)
        } catch {
            fatalError("Could not open the data store: \(error)")
        }
    }

    var body: some Scene {
        WindowGroup {
            HomeView()
        }
        .modelContainer(container)
    }
}
