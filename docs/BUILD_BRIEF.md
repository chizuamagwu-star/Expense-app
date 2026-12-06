# Build brief: slice by slice

Put this file at `docs/BUILD_BRIEF.md` and `CLAUDE.md` at the repo root. Work through one slice per Claude Code session (or a few sessions). Each slice ends with something you can run on your iPhone.

To start a slice, paste its **Prompt** into Claude Code. When its **Done when** checks pass, commit and move on.

---

## Before slice 1 (you, not Claude Code)

- [ ] Apple Developer Program enrolment as your company (needs a D-U-N-S number)
- [ ] Request the FinanceKit entitlement: developer.apple.com/financekit
- [ ] Install Xcode, and install Claude Code on the Mac
- [ ] Create a GitHub repo
- [ ] In Xcode: new iOS App, SwiftUI, SwiftData storage, name `ExpenseApp`. Add the test target. Commit.
- [ ] Copy in `CLAUDE.md` and `docs/BUILD_BRIEF.md`, then commit.

---

## Slice 1: Domain model and money

**Goal:** the core data types, fully tested, with no UI.

Build `Money` (pence + currency), plus the SwiftData models `Account`, `RawCapture`, `Expense`, `CaptureLink`, `Merchant`, `MerchantRule`, `ExpenseCategory`, `Budget`, `GroceryItem` and `ReceiptLine`. Fields are listed below. Seed a starter category set: Groceries, Eating out, Transport, Travel, Bills, Shopping, Entertainment, Health, Personal care, Other.

| Model | Fields |
| --- | --- |
| Account | id, source (financeKit, shortcut, manual), institution, displayName, last4, externalId |
| RawCapture | id, source, sourceRef, merchantRaw, amountPence, currency, occurredAt, payloadJSON, createdAt |
| Expense | id, account, merchant, amountPence, currency, occurredAt, category, isWork, status (auto, needsReview, confirmed), confidence, note |
| CaptureLink | rawCapture, expense, matchMethod (exact, fuzzy, manual) |
| Merchant | id, canonicalName, aliases, defaultCategory |
| MerchantRule | merchant, category, isWork |
| ExpenseCategory | id, name, parent, sortOrder |
| Budget | category (nil = whole month), month, limitPence, alertAt80Sent, alertAt100Sent |
| GroceryItem | id, name, normalisedName, quantity, unit, isStaple, source (manual, siri, receipt, staple), isTicked, listMonth, addedAt |
| ReceiptLine | id, expense, rawText, normalisedName, sizeText, pricePence, quantity |

**Prompt:** "Read CLAUDE.md and slice 1 of docs/BUILD_BRIEF.md. Plan, then build the domain models and Money type with unit tests."

**Done when:** tests pass for money formatting (£1,234.50), pence arithmetic, and seeding categories once only.

---

## Slice 2: Manual entry and expense list

**Goal:** a usable app with no automation yet.

Build a home screen showing this month's total and a list of expenses grouped by day. Add a quick-add field that parses one line of text ("cash 12 haircut", "£4.50 coffee") into a RawCapture and an Expense, with edit and delete.

**Prompt:** "Do slice 2. Keep parsing logic in Domain/ with tests for at least 10 input phrasings."

**Done when:** on your phone you can add, edit and delete expenses, and the total is correct.

---

## Slice 3: Apple Pay capture via Shortcuts

**Goal:** an Apple Pay tap logs an expense with no typing.

Build `LogExpenseIntent` (an App Intent) with parameters for merchant, amount and card name. It creates a RawCapture and Expense without opening the app. Add an onboarding screen with step-by-step instructions for creating the Wallet "Transaction" automation set to Run Immediately and calling the intent. Add an App Shortcut so the action is easy to find.

**Prompt:** "Do slice 3. The intent must work with the app closed. Handle amount strings in different formats, such as '£12.40' and '12.40'."

**Done when:** you set up the automation on your phone, buy something with Apple Pay, and it appears in the app within seconds.

---

## Slice 4: Categorisation

**Goal:** most expenses are categorised correctly with no input.

Build a `CategorisationService` protocol and a pipeline:
1. A MerchantRule for this user (always wins)
2. The merchant dictionary: a bundled JSON of about 300 common UK merchants (Tesco, Sainsbury's, Pret, TfL, Trainline, Uber, Amazon...) with name cleaning ("TESCO STORES 3021" becomes "Tesco")
3. The Foundation Models on-device model, if available, returning a category and confidence
4. Otherwise "Other" with low confidence

Below 0.7 confidence, set the status to needsReview. When a user changes a category, save a MerchantRule.

**Prompt:** "Do slice 4. Write tests for merchant name cleaning and rule precedence. Draft the merchant JSON for me to review."

**Done when:** 20 real purchases from your history get mostly correct categories, and correcting one merchant fixes future ones.

---

## Slice 5: Review queue and notifications

**Goal:** the user's only job is a quick weekly swipe.

Build a review screen showing only needsReview items: swipe right to confirm, tap to change the category, toggle work/personal. Send an actionable notification right after a low-confidence capture ("Pret £6.80: lunch or work?") with category buttons. Send a weekly reminder on the user's chosen day if any items are waiting.

**Prompt:** "Do slice 5. Notification actions must update the expense without opening the app."

**Done when:** a week of real use needs under a minute of review.

---

## Slice 6: Monthly summary and export

**Goal:** a one-tap monthly picture.

Build a month view showing the total, the change against last month, a category breakdown chart (Swift Charts), top merchants, and budget progress. Add simple budgets per category, and export to PDF and CSV through the share sheet.

**Prompt:** "Do slice 6. Calculations go in Domain/ with tests; the chart is a view over them."

**Done when:** last month's summary matches your bank statement total for the captured accounts.

---

## Slice 7: Monthly spending limit

**Goal:** you always know how much of this month's limit is left.

Let the user set one overall monthly limit (a Budget with no category) plus optional category limits. Show a progress bar on the home screen with spent, left, and days left, and a "safe to spend per day" figure. Add a Home Screen and Lock Screen widget. Send a local notification at 80% and at 100%, and a mid-month warning when the current pace would overshoot by month end. Each alert fires once per month. Refunds reduce the spent total.

**Prompt:** "Do slice 7. Put pace and alert logic in Domain/ with tests for: start of month, refunds, a limit changed mid-month, and alerts never firing twice."

**Done when:** you set a limit on your phone, Apple Pay captures move the bar, and the 80% alert arrives once.

---

## Slice 8: One-tap monthly grocery list

**Goal:** this month's grocery list is one tap away.

Build a Groceries tab with a "Make this month's list" button. It builds the list from: staples the user marked, items added during the month (from any source), and (once receipts exist) items bought in at least 2 of the last 3 months. De-duplicate by normalised name ("Oat milk" and "oat milk 1L" are one item). The user can tick, edit, reorder and share the list. Unticked items carry over to next month.

**Prompt:** "Do slice 8. List generation and name normalisation go in Domain/ with tests, including duplicates and carry-over."

**Done when:** one tap produces a sensible list, and you can shop with it and tick items off.

---

## Slice 9: Add to the list with Siri

**Goal:** remember something mid-month, say it to Siri, and it is on the list.

Build `AddGroceryItemIntent` (App Intent) with an item name parameter (String) and an optional quantity. It saves a GroceryItem with source siri without opening the app, and replies "Added oat milk to your list." Publish it as an App Shortcut with phrases such as "Add to my list in ${applicationName}" and "Add groceries in ${applicationName}". App Shortcut phrases cannot carry free text, so when the item is missing, Siri asks "What should I add?" (`requestValueDialog`). Also add `ShowGroceryListIntent` ("What's on my list in ${applicationName}") and make the add action available for the Action button and a widget.

**Prompt:** "Do slice 9. The intent must work with the app closed and the phone locked where Apple allows. Check the current App Intents documentation for phrase rules before writing phrases, and record findings in docs/decisions.md."

**Done when:** on your iPhone, "Hey Siri, add to my list in [app]" then "oat milk" adds the item, with the app closed.

---

## Slice 10: FinanceKit (mock first, then real)

**Goal:** complete, authoritative bank data.

Define `FinanceSource` with `MockFinanceSource` (realistic UK sample data, including a few that duplicate Shortcuts captures). When the entitlement arrives, add `FinanceKitSource`: authorisation flow, account selection, transaction query, and the background delivery extension. Map transactions to RawCaptures.

**Prompt:** "Do slice 10 using the mock source. Check the current FinanceKit documentation for API names before writing the real source."

**Done when:** (mock) the sample data imports cleanly; (real) transactions from your connected bank appear without opening the app.

---

## Slice 11: Matching and de-duplication

**Goal:** one Apple Pay purchase shows as one expense, never two.

When a FinanceKit RawCapture arrives, look for a Shortcuts capture with the same amount, a similar merchant, and a time within 72 hours. If found, link it to the existing Expense (FinanceKit's data wins for amount and date). If unsure, create the Expense and add a "possible duplicate" review item. Handle refunds as negative amounts.

**Prompt:** "Do slice 11. Write table-driven tests covering exact matches, fuzzy merchant names, posting delays, two identical coffees on the same day, and refunds."

**Done when:** a week of real use shows no duplicates and nothing missing compared with your bank app.

---

## Slice 12: Onboarding, settings and privacy

**Goal:** a new user is set up in about 3 minutes.

Build onboarding: Sign in with Apple, connect your bank in Wallet (with a link and instructions), allow FinanceKit, set up the Shortcut, set a monthly limit, add the Siri shortcut, and mark grocery staples (each skippable). Add settings for the review day, categories, and data export. Add a delete-all-data option, and a privacy screen that explains data stays on the device.

**Prompt:** "Do slice 12. Every onboarding step must be skippable and resumable later from settings."

**Done when:** a friend can set it up on their own phone without your help.

---

## Slice 13: Receipt scanning

**Goal:** item prices from a photo, with no typing.

Add a "Scan receipt" action (camera, or a photo from the library) on an expense and on the home screen. Use Vision text recognition on the device to read the shop, date, total and line items into ReceiptLines. Match the receipt to an existing Expense by total and date. Normalise item names with a bundled dictionary of common UK supermarket abbreviations, then the on-device model where available. Bought items feed the grocery list history.

**Prompt:** "Do slice 13. Write tests for parsing line items from at least 8 sample receipt texts (Tesco, Sainsbury's, Asda, Aldi, Lidl, Morrisons, Co-op, M&S). Draft the abbreviation dictionary for me to review."

**Done when:** scanning 5 of your real receipts gets nearly every line item and price right, and each links to its expense.

---

## Slice 14: Shared price comparison (first backend)

**Goal:** see what other users paid for an item, and the cheapest shop for this month's list.

This is the first server. Build a small API in a UK region with: submit price reports, and query prices by item and area. The app shares only when the user opts in, and each report holds normalised item, size, price, shop chain, postcode district and week, with no user id, card, exact time or exact location. The server shows a price only when at least 3 users reported it in the last 30 days, and drops outliers. In the app, an item screen shows the recent price per shop, plus similar products (same type and size, other brands) and where they are cheaper. A "Could save" card flags items you buy regularly that other users get cheaper elsewhere ("You pay £4.00 for water at Waitrose; Tesco £2.50, Aldi £1.89"). The grocery list shows an estimated total per shop.

**Prompt:** "Do slice 14. Start with the API contract and privacy rules in docs/decisions.md and wait for my OK before choosing a host. App-side aggregation and display logic goes in Domain/ with tests."

**Done when:** with test data from a few accounts, an item shows prices by shop for your area, and nothing in a report can identify a user.

---

## Slice 14b: Average monthly spend by city

**Goal:** a newcomer can see what people in their city typically spend, for example on groceries in London.

With opt-in, the app sends one report per month: city, category totals for the month (rounded to the nearest £5), and household size if the user gave it, with no user id. The server shows the median and typical range (middle half) per city and category, only once at least 20 users in that city reported that month. In the app, the month view shows "People in London spent about £X on groceries in November" next to your own figure, without judging.

**Prompt:** "Do slice 14b. Add the benchmark endpoint and privacy rules to docs/decisions.md, and test the minimum-users rule and rounding."

**Done when:** with test data, the London grocery median shows next to your own total, and a city with fewer than 20 users shows nothing.

---

## Slice 15: Beta

- [ ] App icon, App Store listing in the Finance category, privacy nutrition label
- [ ] Privacy policy and terms (have the lawyer review them)
- [ ] TestFlight to about 50 users, ideally clustered in one or two areas so shared prices fill up; add a feedback button
- [ ] Measure: share of expenses captured automatically, review items per week, correction rate

**Gate to public launch:** 90% of beta spend captured automatically.

---

## Phase 2 preview (work tools), so you don't design it out

- Receipts: a forwarding email address plus photo, with AI extraction of total, VAT and line items. This needs the first backend.
- Mileage trips priced at HMRC rates (55p a mile for the first 10,000 car miles from 6 April 2026, then 25p), with the rate stored on each trip.
- A claim report: choose work expenses for a period and export a PDF with receipts.

Then phase 3: company workspaces, policies, approvals, a finance web dashboard, and accounting exports.
