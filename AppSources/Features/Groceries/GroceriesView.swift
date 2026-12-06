import SwiftUI
import SwiftData
import ExpenseCore

/// This month's grocery list, built with one tap.
struct GroceriesView: View {
    @Environment(\.modelContext) private var context
    @Query private var allItems: [GroceryItem]
    @State private var newItem = ""
    @State private var message: String?
    @State private var showingStaples = false

    private var month: Month { Month(containing: .now) }
    private var store: GroceryStore { GroceryStore(context: context) }
    private var items: [GroceryItem] {
        _ = allItems.count // re-render when items change
        return (try? store.items(for: month)) ?? []
    }
    private var toBuy: [GroceryItem] { items.filter { !$0.isTicked } }
    private var bought: [GroceryItem] { items.filter(\.isTicked) }

    var body: some View {
        NavigationStack {
            List {
                Section {
                    Button {
                        generate()
                    } label: {
                        Label("Make this month's list", systemImage: "wand.and.stars")
                            .font(.headline)
                    }
                    if let message {
                        Text(message).font(.footnote).foregroundStyle(.secondary)
                    }
                    HStack {
                        TextField("Add an item, e.g. 2 oat milk", text: $newItem)
                            .submitLabel(.done)
                            .onSubmit(add)
                        Button("Add", action: add)
                            .disabled(newItem.trimmingCharacters(in: .whitespaces).isEmpty)
                    }
                }

                if !toBuy.isEmpty {
                    Section("To buy") {
                        ForEach(toBuy) { item in row(item) }
                            .onDelete { offsets in offsets.map { toBuy[$0] }.forEach { try? store.delete($0) } }
                            .onMove { from, to in
                                var reordered = toBuy
                                reordered.move(fromOffsets: from, toOffset: to)
                                try? store.reorder(reordered)
                            }
                    }
                }
                if !bought.isEmpty {
                    Section("In the basket") {
                        ForEach(bought) { item in row(item) }
                            .onDelete { offsets in offsets.map { bought[$0] }.forEach { try? store.delete($0) } }
                    }
                }
                if items.isEmpty {
                    Section {
                        Text("Your list is empty. Tap \"Make this month's list\", add items here, or say \"Hey Siri, add to my list in Expenses\".")
                            .foregroundStyle(.secondary)
                    }
                }
            }
            .navigationTitle("Groceries")
            .toolbar {
                ToolbarItem(placement: .topBarLeading) {
                    Button("Staples") { showingStaples = true }
                }
                ToolbarItemGroup(placement: .topBarTrailing) {
                    if let text = try? store.shareText(for: month), !toBuy.isEmpty {
                        ShareLink(item: text)
                    }
                    EditButton()
                }
            }
            .sheet(isPresented: $showingStaples) { StaplesView() }
        }
    }

    private func row(_ item: GroceryItem) -> some View {
        Button {
            try? store.toggle(item)
        } label: {
            HStack {
                Image(systemName: item.isTicked ? "checkmark.circle.fill" : "circle")
                    .foregroundStyle(item.isTicked ? .green : .secondary)
                Text(item.quantity > 1 ? "\(item.quantity) × \(item.name)" : item.name)
                    .strikethrough(item.isTicked)
                    .foregroundStyle(item.isTicked ? .secondary : .primary)
                Spacer()
                if item.source == .siri {
                    Image(systemName: "mic.fill").font(.caption).foregroundStyle(.secondary)
                }
            }
        }
        .tint(.primary)
    }

    private func add() {
        try? store.add(newItem, source: .manual, to: month)
        newItem = ""
    }

    private func generate() {
        guard let result = try? store.generateList(for: month) else { return }
        if result.total == 0 {
            message = (try? store.staples().isEmpty) == true
                ? "Nothing to add yet. Tap Staples to choose what you buy every month."
                : "Your list already has everything."
        } else {
            var parts: [String] = []
            if result.staples > 0 { parts.append("\(result.staples) staple\(result.staples == 1 ? "" : "s")") }
            if result.carriedOver > 0 { parts.append("\(result.carriedOver) from last month") }
            if result.regulars > 0 { parts.append("\(result.regulars) you buy often") }
            message = "Added " + parts.joined(separator: ", ") + "."
        }
    }
}

/// Things bought every month. They go on the list each time it's made.
struct StaplesView: View {
    @Environment(\.modelContext) private var context
    @Environment(\.dismiss) private var dismiss
    @Query private var allItems: [GroceryItem]
    @State private var newStaple = ""

    private var store: GroceryStore { GroceryStore(context: context) }
    private var staples: [GroceryItem] {
        _ = allItems.count
        return (try? store.staples()) ?? []
    }

    var body: some View {
        NavigationStack {
            List {
                Section {
                    HStack {
                        TextField("e.g. Milk, Bread, Rice", text: $newStaple)
                            .onSubmit(add)
                        Button("Add", action: add)
                            .disabled(newStaple.trimmingCharacters(in: .whitespaces).isEmpty)
                    }
                } footer: {
                    Text("Staples go on your list every time you tap \"Make this month's list\".")
                }
                Section {
                    ForEach(staples) { staple in
                        Text(staple.quantity > 1 ? "\(staple.quantity) × \(staple.name)" : staple.name)
                    }
                    .onDelete { offsets in offsets.map { staples[$0] }.forEach { try? store.removeStaple($0) } }
                }
            }
            .navigationTitle("Staples")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) { Button("Done") { dismiss() } }
            }
        }
    }

    private func add() {
        try? store.addStaple(newStaple)
        newStaple = ""
    }
}
