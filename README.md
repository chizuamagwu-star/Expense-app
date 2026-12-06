# Expense app

A personal UK spending tracker for iPhone: Apple Pay taps captured automatically, a monthly spending limit, a one-tap grocery list, adding items with Siri, and community price comparison.

Start with `CLAUDE.md`, then `docs/BUILD_BRIEF.md`.

## Status

- [x] Slice 1: Money, Month and the SwiftData models, with tests (`ExpenseCore/`)
- [x] Slice 2 logic: quick-add parser, add/edit/delete, month total, grouping by day (tests in `ExpenseCore/`)
- [x] Slice 2 screens: `AppSources/` (home screen, quick add, edit sheet)
- [x] Slice 3: `LogExpenseIntent` for the Wallet Transaction automation, App Shortcut, setup guide (needs an iPhone check)
- [x] Slice 4: categorisation (rules, UK merchant dictionary, on-device AI)
- [x] Slice 7: monthly spending limit, alerts, home screen card (widget still to do)
- [x] Slice 8: one-tap monthly grocery list, staples, share
- [ ] Slices 5, 6, 9 onwards: see `docs/BUILD_BRIEF.md`

## How it is built and tested (no Mac needed)

Every push and pull request runs GitHub Actions on a macOS 26 runner (`.github/workflows/ci.yml`):

- **Domain tests:** `cd ExpenseCore && swift test`
- **App build:** generates the Xcode project from `project.yml` with XcodeGen, then builds the app for the iOS Simulator.

Getting the app onto an iPhone later needs an Apple Developer account and a cloud build to TestFlight.

## Working on a Mac (optional)

1. `brew install xcodegen`, then `xcodegen generate` in the repo folder.
2. Open `ExpenseApp.xcodeproj` and run on a simulator or your iPhone.
3. Domain tests: `cd ExpenseCore && swift test`
