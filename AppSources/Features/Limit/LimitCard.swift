import SwiftUI
import SwiftData
import ExpenseCore

/// The limit progress shown at the top of the home screen.
struct LimitCard: View {
    @Environment(\.modelContext) private var context
    @Query private var budgets: [Budget]
    /// Re-render when expenses change.
    let spentPence: Int
    @State private var showingEditor = false

    private var month: Month { Month(containing: .now) }

    private var status: LimitStatus? {
        guard let budget = try? LimitStore(context: context).overallBudget(for: month), budget.limitPence > 0 else { return nil }
        return try? LimitStore(context: context).status(of: budget)
    }

    var body: some View {
        Group {
            if let status {
                Button { showingEditor = true } label: { progress(status) }
                    .buttonStyle(.plain)
            } else {
                Button("Set a monthly limit") { showingEditor = true }
            }
        }
        .sheet(isPresented: $showingEditor) {
            SetLimitView(month: month)
        }
        .id(spentPence + budgets.count)
    }

    private func progress(_ s: LimitStatus) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack {
                Text(s.isOver ? "Over by \((-s.left).formatted())" : "\(s.left.formatted()) left")
                    .font(.headline)
                Spacer()
                Text("of \(s.limit.formatted())").foregroundStyle(.secondary)
            }
            ProgressView(value: min(s.fraction, 1))
                .tint(color(for: s))
            HStack {
                Text("\(s.daysLeft) \(s.daysLeft == 1 ? "day" : "days") left")
                Spacer()
                if !s.isOver { Text("About \(s.safePerDay.formatted()) a day") }
            }
            .font(.caption)
            .foregroundStyle(.secondary)
            if s.onCourseToGoOver && !s.isOver {
                Text("At this pace: about \(s.projected.formatted()) this month")
                    .font(.caption)
                    .foregroundStyle(.orange)
            }
        }
        .padding(.vertical, 4)
    }

    private func color(for s: LimitStatus) -> Color {
        if s.fraction >= 1 { return .red }
        if s.fraction >= 0.8 || s.onCourseToGoOver { return .orange }
        return .green
    }
}

struct SetLimitView: View {
    @Environment(\.modelContext) private var context
    @Environment(\.dismiss) private var dismiss
    let month: Month
    @State private var amountText = ""
    @State private var invalid = false

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    TextField("e.g. 1500", text: $amountText)
                        .keyboardType(.decimalPad)
                } header: {
                    Text("Monthly limit")
                } footer: {
                    Text("Everything you spend this month counts towards it, except work expenses. Refunds reduce it. We'll let you know at 80%, at 100%, and if you're on course to go over.")
                }
                if invalid {
                    Text("Enter an amount, like 1500 or £1,500.").foregroundStyle(.red)
                }
            }
            .navigationTitle(month.title())
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) { Button("Save", action: save) }
            }
            .onAppear {
                if let budget = try? LimitStore(context: context).overallBudget(for: month), budget.limitPence > 0 {
                    amountText = budget.limit.plainText
                }
            }
        }
    }

    private func save() {
        guard let pence = QuickAddParser.parseAmount(amountText.trimmingCharacters(in: .whitespaces)), pence > 0 else {
            invalid = true
            return
        }
        try? LimitStore(context: context).setOverallLimit(Money(pence: pence), for: month)
        Task {
            await LimitNotifier.requestPermission()
            await LimitNotifier.checkAndNotify(context: context)
        }
        dismiss()
    }
}
