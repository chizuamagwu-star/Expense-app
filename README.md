# Expense app

A personal UK spending tracker for iPhone: Apple Pay taps captured automatically, a monthly spending limit, a one-tap grocery list, adding items with Siri, and community price comparison.

Start with `CLAUDE.md`, then `docs/BUILD_BRIEF.md`.

## Status

- [x] Slice 1: Money, Month and the SwiftData models, with tests (`ExpenseCore/`)
- [x] Slice 2 logic: quick-add parser, add/edit/delete, month total, grouping by day (tests in `ExpenseCore/`)
- [x] Slice 2 screens: `AppSources/` (home screen, quick add, edit sheet)
- [ ] Slice 3 onwards: see `docs/BUILD_BRIEF.md`

## First-time setup on your Mac

1. Clone this repo and open the folder.
2. Run the Domain tests: `cd ExpenseCore && swift test`
3. In Xcode 26: File > New > Project > iOS App. Name it `ExpenseApp`, interface SwiftUI, storage None, include tests. Save it inside this repo folder.
4. In the project: File > Add Package Dependencies > Add Local, choose the `ExpenseCore` folder, and add the `ExpenseCore` library to the app target.
5. Delete the `ContentView.swift` and app file Xcode generated, then drag the `AppSources/App` and `AppSources/Features` folders into the project (choose "Create groups" and tick the app target).
6. Set the minimum iOS version to 26.0, then build and run on your iPhone.
7. Commit the new `ExpenseApp/` folder.
