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
    @Environment(\.modelContext) private var context
    @State private var tab = DemoData.initialTab
    @State private var ready = !DemoData.isEnabled

    var body: some View {
        Group {
            if ready {
                TabView(selection: $tab) {
                    Tab("Spending", systemImage: "sterlingsign.circle", value: 0) {
                        HomeView()
                    }
                    Tab("Groceries", systemImage: "cart", value: 1) {
                        GroceriesView()
                    }
                    Tab("Apple Pay", systemImage: "wave.3.right.circle", value: 2) {
                        ShortcutSetupView()
                    }
                }
            } else {
                ProgressView()
            }
        }
        .task {
            guard DemoData.isEnabled, !ready else { return }
            await DemoData.seed(context)
            ready = true
        }
    }
}
