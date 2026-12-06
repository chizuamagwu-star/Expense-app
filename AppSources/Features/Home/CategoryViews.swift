import SwiftUI
import SwiftData
import ExpenseCore

enum CategoryStyle {
    static func icon(for name: String) -> String {
        switch name {
        case "Groceries": "cart.fill"
        case "Eating out": "fork.knife"
        case "Transport": "tram.fill"
        case "Travel": "airplane"
        case "Bills": "doc.text.fill"
        case "Shopping": "bag.fill"
        case "Entertainment": "film.fill"
        case "Health": "cross.case.fill"
        case "Personal care": "comb.fill"
        default: "square.grid.2x2.fill"
        }
    }

    static func colour(for name: String) -> Color {
        switch name {
        case "Groceries": .green
        case "Eating out": .orange
        case "Transport": .blue
        case "Travel": .teal
        case "Bills": .indigo
        case "Shopping": .pink
        case "Entertainment": .purple
        case "Health": .red
        case "Personal care": .mint
        default: .gray
        }
    }
}

struct CategoryRow: View {
    let group: CategoryGroup

    var body: some View {
        HStack(spacing: 12) {
            Image(systemName: CategoryStyle.icon(for: group.name))
                .foregroundStyle(.white)
                .frame(width: 34, height: 34)
                .background(RoundedRectangle(cornerRadius: 8).fill(CategoryStyle.colour(for: group.name)))
            VStack(alignment: .leading, spacing: 4) {
                HStack {
                    Text(group.name).font(.body.weight(.medium))
                    Spacer()
                    Text(group.total.formatted()).monospacedDigit()
                }
                ProgressView(value: group.share)
                    .tint(CategoryStyle.colour(for: group.name))
                Text("\(group.count) \(group.count == 1 ? "purchase" : "purchases") · \(Int((group.share * 100).rounded()))%")
                    .font(.caption)
                    .foregroundStyle(.secondary)
            }
        }
        .padding(.vertical, 2)
    }
}

/// One category's breakdown: total, shops, then every purchase by day.
struct CategoryDetailView: View {
    @Query(sort: \Expense.occurredAt, order: .reverse) private var allExpenses: [Expense]
    @State private var editing: Expense?
    let categoryName: String
    let month: Month

    private var expenses: [Expense] {
        allExpenses.filter { $0.month == month && ($0.category?.name ?? CategoryBreakdown.uncategorised) == categoryName }
    }

    var body: some View {
        let group = CategoryBreakdown.groups(for: expenses).first
        List {
            Section {
                VStack(alignment: .leading, spacing: 4) {
                    Text(month.title()).font(.subheadline).foregroundStyle(.secondary)
                    Text((group?.total ?? .zero()).formatted()).font(.largeTitle.bold()).monospacedDigit()
                }
                .padding(.vertical, 4)
            }
            if let group, !group.merchants.isEmpty {
                Section("Where") {
                    ForEach(group.merchants, id: \.name) { merchant in
                        HStack {
                            Text(merchant.name)
                            Spacer()
                            Text("\(merchant.count)×").foregroundStyle(.secondary)
                            Text(merchant.total.formatted()).monospacedDigit()
                        }
                    }
                }
            }
            ForEach(ExpenseSummary.groupedByDay(expenses), id: \.day) { day in
                Section(day.day.formatted(.dateTime.weekday(.wide).day().month(.wide).locale(Money.ukLocale))) {
                    ForEach(day.expenses) { expense in
                        Button { editing = expense } label: { ExpenseRow(expense: expense) }
                            .tint(.primary)
                    }
                }
            }
        }
        .navigationTitle(categoryName)
        .sheet(item: $editing) { expense in
            EditExpenseView(expense: expense)
        }
    }
}
