import AppIntents

/// Makes the actions easy to find in the Shortcuts app and Spotlight.
struct ExpenseAppShortcuts: AppShortcutsProvider {
    static var appShortcuts: [AppShortcut] {
        AppShortcut(
            intent: LogExpenseIntent(),
            phrases: [
                "Log an expense in \(.applicationName)",
                "Log Apple Pay in \(.applicationName)"
            ],
            shortTitle: "Log expense",
            systemImageName: "sterlingsign.circle"
        )
    }
}
