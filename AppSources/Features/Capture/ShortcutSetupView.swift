import SwiftUI
import AppIntents

/// Step-by-step guide to the Wallet "Transaction" automation that logs every Apple Pay tap.
struct ShortcutSetupView: View {
    private let steps: [(title: String, detail: String)] = [
        ("Open the Shortcuts app", "Tap Automation at the bottom, then the + button."),
        ("Choose Wallet", "Pick \"Transaction\" from the list."),
        ("Pick your cards", "Choose the cards you pay with. Leave every category ticked."),
        ("Run immediately", "Choose \"Run Immediately\" so it doesn't ask you each time, then tap Next."),
        ("Add our action", "Choose \"New Blank Automation\", tap Add Action, search for \"Log Apple Pay expense\" and add it."),
        ("Fill in the blanks", "Tap Amount and choose Shortcut Input > Amount. Tap Merchant and choose Merchant. Tap Card and choose Card or Pass > Name."),
        ("Done", "Tap Done. Your next Apple Pay purchase appears here within seconds.")
    ]

    var body: some View {
        NavigationStack {
            List {
                Section {
                    Text("Set this up once and every Apple Pay tap is saved for you. No typing, no receipts.")
                        .foregroundStyle(.secondary)
                }
                Section("Steps") {
                    ForEach(Array(steps.enumerated()), id: \.offset) { index, step in
                        HStack(alignment: .top, spacing: 12) {
                            Text("\(index + 1)")
                                .font(.headline)
                                .frame(width: 28, height: 28)
                                .background(Circle().fill(.tint.opacity(0.15)))
                            VStack(alignment: .leading, spacing: 2) {
                                Text(step.title).font(.headline)
                                Text(step.detail).font(.subheadline).foregroundStyle(.secondary)
                            }
                        }
                        .padding(.vertical, 4)
                    }
                }
                Section {
                    Link("Open Shortcuts", destination: URL(string: "shortcuts://")!)
                    ShortcutsLink()
                }
            }
            .navigationTitle("Log Apple Pay")
        }
    }
}
