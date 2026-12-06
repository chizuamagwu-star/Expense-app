import SwiftUI
import SwiftData
import ExpenseCore

@main
struct ExpenseApp: App {
    var body: some Scene {
        WindowGroup {
            RootView()
        }
        .modelContainer(AppDataStore.container)
    }
}

struct RootView: View {
    var body: some View {
        TabView {
            Tab("Spending", systemImage: "sterlingsign.circle") {
                HomeView()
            }
            Tab("Groceries", systemImage: "cart") {
                GroceriesView()
            }
            Tab("Apple Pay", systemImage: "wave.3.right.circle") {
                ShortcutSetupView()
            }
        }
    }
}
