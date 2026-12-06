# Decisions log

Newest first. Record anything where Apple's APIs or the plan turned out different from CLAUDE.md.

| Date | Decision | Why |
| --- | --- | --- |
| 2026-12-05 | The category model is named `ExpenseCategory`, not `Category`. | `Category` clashes with Objective-C's `Category` type in any file that imports Foundation on Apple platforms. |
| 2026-12-05 | Domain lives in a local Swift package, `ExpenseCore`, not inside the app target. | Its tests run with `swift test` in seconds, and the app, widgets and intents extensions can all share it. |
| 2026-12-05 | SwiftData models follow CloudKit rules: defaults on every property, optional relationships, no `@Attribute(.unique)`. | CloudKit sync refuses models that break these rules. |
| 2026-12-05 | Enums are stored as raw strings (`statusRaw`) with typed accessors. | `#Predicate` on raw strings is reliable; on enum properties it is not. |
| 2026-12-05 | `Budget.category == nil` means the overall monthly limit. | One model covers the overall limit and per-category limits. |
| 2026-12-05 | Month boundaries use London time (`Calendar.uk`). | A purchase at 00:30 on 1 June BST belongs to June, not May. |
| 2026-12-05 | Added `receipt` to `CaptureSource`, and `GroceryItem` and `ReceiptLine` models in slice 1. | Grocery list, Siri and price comparison need them, and adding models now avoids a migration later. |
