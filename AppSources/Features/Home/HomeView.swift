import SwiftUI
import SwiftData
import ExpenseCore

/// This month's total, a quick-add field, and expenses grouped by day.
struct HomeView: View {
    @Environment(\.modelContext) private var context
    @Query(sort: \Expense.occurredAt, order: .reverse) private var allExpenses: [Expense]

    @State private var quickAddText = ""
    @State private var errorMessage: String?
    @State private var editing: Expense?

    private var month: Month { Month(containing: .now) }
    private var monthExpenses: [Expense] { allExpenses.filter { $0.month == month } }
    private var store: ExpenseStore { ExpenseStore(context: context) }

    var body: some View {
        NavigationStack {
            List {
                Section {
                    LimitCard(spentPence: ExpenseSummary.total(of: monthExpenses).pence)
                }

                Section {
                    VStack(alignment: .leading, spacing: 4) {
                        Text("Spent this month")
                            .font(.subheadline)
                            .foregroundStyle(.secondary)
                        Text(ExpenseSummary.total(of: monthExpenses).formatted())
                            .font(.largeTitle.bold())
                            .monospacedDigit()
                    }
                    .padding(.vertical, 4)

                    HStack {
                        TextField("e.g. £4.50 coffee", text: $quickAddText)
                            .submitLabel(.done)
                            .onSubmit(add)
                        Button("Add", action: add)
                            .disabled(quickAddText.trimmingCharacters(in: .whitespaces).isEmpty)
                    }
                    if let errorMessage {
                        Text(errorMessage).font(.footnote).foregroundStyle(.red)
                    }
                }

                ForEach(ExpenseSummary.groupedByDay(monthExpenses), id: \.day) { group in
                    Section(group.day.formatted(.dateTime.weekday(.wide).day().month(.wide).locale(Money.ukLocale))) {
                        ForEach(group.expenses) { expense in
                            Button { editing = expense } label: { ExpenseRow(expense: expense) }
                                .tint(.primary)
                        }
                        .onDelete { offsets in
                            for index in offsets { try? store.delete(group.expenses[index]) }
                        }
                    }
                }
            }
            .navigationTitle(month.title())
            .sheet(item: $editing) { expense in
                EditExpenseView(expense: expense)
            }
        }
    }

    private func add() {
        do {
            let expense = try store.addManual(quickAddText)
            let description = expense.note ?? ""
            quickAddText = ""
            errorMessage = nil
            Task {
                if !description.isEmpty {
                    try? await Categoriser.live(context: context).categorise(expense, rawMerchant: description)
                }
                await LimitNotifier.checkAndNotify(context: context)
            }
        } catch QuickAddParser.ParseError.noAmount {
            errorMessage = "Add an amount, like £4.50."
        } catch QuickAddParser.ParseError.moreThanOneAmount {
            errorMessage = "Use one amount per line."
        } catch {
            errorMessage = "Couldn't add that. Try something like \"£4.50 coffee\"."
        }
    }
}

struct ExpenseRow: View {
    let expense: Expense

    var body: some View {
        HStack {
            VStack(alignment: .leading) {
                Text(expense.merchant?.canonicalName ?? expense.note ?? "Expense")
                if let category = expense.category {
                    Text(category.name).font(.caption).foregroundStyle(.secondary)
                }
            }
            Spacer()
            Text(expense.amount.formatted())
                .monospacedDigit()
                .foregroundStyle(expense.amount.isNegative ? .green : .primary)
        }
    }
}

struct EditExpenseView: View {
    @Environment(\.modelContext) private var context
    @Environment(\.dismiss) private var dismiss
    @Query(sort: \ExpenseCategory.sortOrder) private var categories: [ExpenseCategory]

    let expense: Expense
    @State private var amountText = ""
    @State private var note = ""
    @State private var date = Date.now
    @State private var category: ExpenseCategory?
    @State private var isWork = false

    var body: some View {
        NavigationStack {
            Form {
                TextField("Amount", text: $amountText).keyboardType(.decimalPad)
                TextField("What was it?", text: $note)
                DatePicker("Date", selection: $date)
                Picker("ExpenseCategory", selection: $category) {
                    Text("None").tag(ExpenseCategory?.none)
                    ForEach(categories) { Text($0.name).tag(Optional($0)) }
                }
                Toggle("Work expense", isOn: $isWork)
                Section {
                    Button("Delete expense", role: .destructive) {
                        try? ExpenseStore(context: context).delete(expense)
                        dismiss()
                    }
                }
            }
            .navigationTitle("Edit expense")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) { Button("Save", action: save) }
            }
            .onAppear {
                amountText = expense.amount.plainText
                note = expense.note ?? ""
                date = expense.occurredAt
                category = expense.category
                isWork = expense.isWork
            }
        }
    }

    private func save() {
        let sign = expense.amount.isNegative ? -1 : 1
        let pence = QuickAddParser.parseAmount(amountText).map { $0 * sign }
        let categoryChanged = category != nil && category?.persistentModelID != expense.category?.persistentModelID
        let workChanged = isWork != expense.isWork
        try? ExpenseStore(context: context).update(
            expense,
            amount: pence.map { Money(pence: $0, currency: expense.currency) },
            occurredAt: date,
            note: note,
            isWork: isWork
        )
        // Remember the user's choice for this merchant: their rules beat AI.
        if let category, categoryChanged || workChanged {
            try? Categoriser.live(context: context).recordCorrection(expense, category: category, isWork: isWork)
        }
        dismiss()
    }
}
