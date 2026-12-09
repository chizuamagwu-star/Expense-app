# CLAUDE.md

Guidance for Claude Code working in this repository. Read this first, then `docs/BUILD_BRIEF.md` for the current slice.

## Stack change (2026-12-06)

The owner chose one app for iPhone and Android. The app is now Expo (React Native, TypeScript) in `app/`:
logic in `app/src/domain` with Jest tests in `app/__tests__`, screens in `app/src/app` (Expo Router).
Run `cd app && npm test && npx tsc --noEmit && npx eslint .` before saying a task is done; these run on Linux, no Mac needed.
`app/scripts/web-preview.sh` builds the browser preview. The Swift code (`ExpenseCore/`, `AppSources/`) is kept as the
reference it was ported from. The money, privacy, UK English and "user rules beat AI" rules below still apply.
Apple Pay capture and Siri need a native module and a paid Apple account later.

## Who it's for (decided 2026-12-06)

Students, primarily international students new to London who don't yet know prices, where to shop or what a
sensible monthly budget is. Other UK students are welcome. London first, other UK cities later. Onboarding asks
student type and city. Sharing anonymous monthly category totals (rounded to £5, with city and student type) is
ON by default with a one-tap switch to turn it off; it powers "what a typical month costs" for new students.
Nothing else ever leaves the phone. Get a legal/ICO check on the default before real students use it.

## What we are building

A near-zero-effort expense app for UK iPhone users. Expenses are captured automatically at the moment of payment, so nobody has to snap receipts or type amounts.

- **Now (MVP):** an iPhone app for individuals. It captures spending, categorises it with AI, asks the user only about uncertain items, and produces a monthly summary. It also has a monthly spending limit with alerts, a one-tap monthly grocery list, adding list items through Siri, and (once there are users) two community features: cheaper shops for the items you buy, built from prices other users share from their receipts, and average monthly spend by city and category.
- **Later (main market):** UK companies. Employees tap "work" on a captured expense and it becomes a claim line with the receipt and VAT attached, ready for approval, mileage and reimbursement. Every MVP decision should carry over to this.

## Capture sources

1. **Apple FinanceKit (UK, iOS 18.4+).** Reads transactions from bank accounts the user has connected in Wallet. Background delivery needs iOS 26. Requires Apple's Financial Data entitlement, and the app must be in the Finance category. Until the entitlement is granted, use `MockFinanceSource`.
2. **Shortcuts Wallet "Transaction" automation.** Runs on each Apple Pay tap and calls our `LogExpenseIntent` App Intent with merchant, amount and card. The user sets it up once, and we guide them through it.
3. **Manual entry.** A one-line text entry ("cash 12 haircut") or a photo, as a fallback only.

FinanceKit is the source of truth. Shortcuts captures are fast but provisional, and get matched to FinanceKit transactions when those arrive.

## Tech stack

- Swift 6, SwiftUI, SwiftData with CloudKit sync. Minimum iOS 26.
- App Intents for Shortcuts, plus a FinanceKit background delivery extension.
- Apple Foundation Models framework for on-device categorisation, used only when available. Otherwise fall back to user rules and then the merchant dictionary.
- No backend until slice 14 (shared price comparison). Everything before it runs on the device. Keep `CategorisationService` and `PriceService` protocols so server implementations slot in later.
- Vision framework for reading receipts on the device.
- Swift Testing (`@Test`) for unit tests. No third-party dependencies without asking first.

## Project layout

```
project.yml     XcodeGen spec. The .xcodeproj is generated, never committed.
ExpenseCore/    Swift package = the Domain layer: Money, SwiftData models, matching, categorisation,
                parsing and all pure logic. Tests in ExpenseCore/Tests. The app depends on it locally.
AppSources/
  App/          App entry, root navigation
  Features/     One folder per feature (Home, Capture, Review, Summary, Limit, Groceries, Receipts, Prices, Onboarding, Settings)
  Sources/      FinanceKitSource, MockFinanceSource
  Intents/      App Intents and App Shortcuts (LogExpenseIntent, AddGroceryItemIntent, ShowGroceryListIntent)
Widgets/        Widget extension (limit, groceries), added when needed
Extensions/     FinanceKit background delivery extension, added when needed
docs/           BUILD_BRIEF.md, decisions log
```

## Rules

- **Money:** always integer pence (`Int`) plus a currency code (default GBP). Never `Double` for money. Format with `Locale(identifier: "en_GB")`.
- **Raw captures are immutable.** Each source writes a `RawCapture`, and the user only ever edits `Expense`. `CaptureLink` connects them. This is how we de-duplicate.
- **Privacy:** financial data stays on the device and in the user's iCloud. The only things that ever leave the phone are opted-in price reports (item, size, price, shop chain, postcode district, week) and monthly category totals (city, rounded), with no user id, card, exact time or exact location. The website's optional reminders (10pm check-in, Monday 9am "Your week is ready") also store the browser's push address (nothing attached, deleted when turned off); the phone app's reminders are local. Receipt photos kept for work claims stay on the device (IndexedDB on the website, SQLite in the app). Never log merchant names, amounts or account details to the console or analytics.
- **Shared prices (changed 2026-12-06):** share with monthly totals under ONE switch, "Compare and save with other students", ON by default with a one-tap off and a "See exactly what's shared" screen. Only product, price for one, shop chain, city and week leave the phone. Never show a price reported by fewer than 3 users in the last 30 days.
- **City averages:** opt-in monthly category totals, rounded to £5, no user id. Show medians only when 20+ users in that city reported that month.
- **Siri:** App Shortcut phrases can't carry free text, so intents ask a follow-up question for the item name. Every intent works with the app closed.
- **Work-ready:** `Expense` has `isWork: Bool` from day one, even though the MVP UI barely uses it.
- **User rules beat AI.** A `MerchantRule` learned from the user's corrections always overrides model output.
- **Ask rarely.** Only expenses with confidence below the threshold (start at 0.7) go to the review queue or trigger a notification.
- **Language:** UK English in all UI copy ("categorise", "£", "colour"). The tone is plain and friendly, with no financial advice.
- Keep views thin. Put logic in Domain/ so it can be tested without UI.
- Every Domain change comes with unit tests. Run the tests before saying a task is done.

## Commands

```
# Build and test (replace scheme and device as needed)
cd ExpenseCore && swift test          # Domain tests, fast, no simulator
xcodegen generate                     # creates ExpenseApp.xcodeproj from project.yml
xcodebuild -project ExpenseApp.xcodeproj -scheme ExpenseApp -destination 'generic/platform=iOS Simulator' CODE_SIGNING_ALLOWED=NO build
```

The owner has no Mac. GitHub Actions (`.github/workflows/ci.yml`, macOS 26 runner) is the test loop: push a branch, open a PR, and read the check results.

FinanceKit, Wallet and Shortcuts automations only work on a real iPhone. Run those from Xcode on a device and describe what to check by hand.

## Working style

- Work one slice from `docs/BUILD_BRIEF.md` at a time. Don't start the next slice until the current slice's acceptance checks pass.
- Before writing code for a slice, state your plan in a few bullet points.
- If an Apple API behaves differently from this file, check the current Apple documentation and record what you found in `docs/decisions.md`.
- Make small commits with clear messages, one per working step.
