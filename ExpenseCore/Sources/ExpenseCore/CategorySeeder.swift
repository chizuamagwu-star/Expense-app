import Foundation
import SwiftData

/// Creates the starter categories the first time the app runs, and never again.
public enum CategorySeeder {
    public static let starterNames = [
        "Groceries", "Eating out", "Transport", "Travel", "Bills",
        "Shopping", "Entertainment", "Health", "Personal care", "Other"
    ]

    /// Inserts the starter categories only when there are no categories yet.
    /// Returns the number of categories inserted (0 when already seeded).
    @discardableResult
    public static func seedIfNeeded(in context: ModelContext) throws -> Int {
        let existing = try context.fetchCount(FetchDescriptor<ExpenseCategory>())
        guard existing == 0 else { return 0 }
        for (index, name) in starterNames.enumerated() {
            context.insert(ExpenseCategory(name: name, sortOrder: index))
        }
        try context.save()
        return starterNames.count
    }
}
