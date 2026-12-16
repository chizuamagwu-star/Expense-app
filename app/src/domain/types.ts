export const CATEGORIES = [
  'Groceries', 'Eating out', 'Transport', 'Travel', 'Bills',
  'Shopping', 'Entertainment', 'Fitness', 'Health', 'Personal care', 'Other',
] as const;
export type Category = string;
export const OTHER = 'Other';

/** How a purchase got into the app. */
export type Source = 'manual' | 'receipt' | 'till-screen' | 'item-photo' | 'shortcut' | 'notification' | 'mileage';
export type Status = 'auto' | 'needsReview' | 'confirmed';

/** One line from a receipt, or the single item from an item photo. */
export type LineItem = {
  id: string;
  name: string;
  normalisedName: string;
  /** Brand, product and size in a standard form, for comparing prices between shops. */
  productKey?: string;
  /** The standard name itself, e.g. "Volvic still water 1.5L", for showing on lists. */
  product?: string;
  /** Total for the line (quantity × unit price). Discounts are negative lines. */
  pricePence: number;
  quantity: number;
  category: Category | null;
  /** On a work purchase: false = "Mine", paid personally and left out of the claim. */
  isWork?: boolean;
  /** Money off this item (positive) already taken from pricePence, and the price before it (shelf price). */
  offPence?: number;
  shelfPence?: number;
};

export type Expense = {
  id: string;
  amountPence: number; // negative for refunds
  currency: string;
  occurredAt: string; // ISO 8601
  /** Tidy shop name, e.g. "Tesco". */
  merchant: string | null;
  /** What the source said, e.g. "TESCO STORES 3021". Never edited. */
  merchantRaw: string;
  category: Category | null;
  isWork: boolean;
  status: Status;
  confidence: number;
  note: string | null;
  source: Source;
  items: LineItem[];
  createdAt: string;
  /** The work trip it was captured during. Set once, so switching it to personal sticks. */
  tripId?: string | null;
  /** Receipt photos kept on the phone for claims (see services/photos). */
  photoCount?: number;
  /** Bill-wide discounts (negative) and charges (service, bags, delivery) already shared into the item prices. */
  adjustments?: { name: string; pence: number }[];
  /** VAT shown on the receipt, already included in the prices; companies can often reclaim it. */
  vatPence?: number;
  /** The shop's VAT number from the receipt ("GB123456789"); null if the receipt was read and shows none. */
  vatNumber?: string | null;
  /** Where it goes on a claim form, if you changed it (otherwise guessed, see domain/claimSections). */
  claimSection?: ClaimSection;
  /** "What was it?" on a work purchase, if you picked it (see domain/claimSections WORK_KINDS). */
  workKind?: WorkKind;
  /** Travel: how you went, and from where to where ("Heathrow" to "Hotel"). */
  travel?: { mode?: TravelMode; from?: string; to?: string; returnTrip?: boolean };
  /** Mileage (source 'mileage'): miles driven in your own car, paid at ratePence a mile; laterMiles (past 10,000
   *  in the tax year) at laterRatePence. */
  mileage?: { miles: number; ratePence: number; laterMiles?: number; laterRatePence?: number };
  /** A work meal with others: who it was with. Makes it Entertainment on the claim. */
  guests?: { name: string; organisation: string; count: number; nonStaff: boolean };
  /** Paid in another currency: what the receipt said. amountPence is the pounds it came to. */
  foreign?: { currency: string; amountMinor: number };
  /** The claim form's expense type for "Hotels, meals and other" (e.g. "HOTEL / SUBSISTENCE", "BOOKS"). */
  expenseType?: string;
};

export type WorkKind = 'taxi' | 'train' | 'flight' | 'bus' | 'parking' | 'hire' | 'hotel' | 'meal' | 'guests' | 'other';
export type ClaimSection = 'travel' | 'mileage' | 'entertainment' | 'other';
/** The E1 form's travel modes. */
export type TravelMode = 'AIR TRAVEL' | 'RAIL' | 'TAXI' | 'CAR HIRE' | 'CAR PARKING' | 'OTHER';

/** Extra details for claim forms. Kept on this device only; bank details never leave it except in your own form. */
export type Claimant = {
  /** "Dr Jane Smith" */
  fullName?: string;
  /** College ID (CID) or staff number. */
  staffId?: string;
  /** Students, casual staff and visitors fill in the box below on the E1; employees don't. */
  studentOrVisitor?: boolean;
  dateOfBirth?: string;
  address?: string;
  postcode?: string;
  bankName?: string;
  bankBranch?: string;
  sortCode?: string;
  accountNumber?: string;
  /** A finance team's code: claims sent for approval also go to that team's finance view. */
  teamCode?: string;
  teamName?: string;
};

/** Per-claim details: advance, budget codes, abroad. Kept in AppState.claims by claim key. */
export type ClaimMeta = {
  sentAt?: string;
  paidAt?: string;
  /** Cash advance or per diem you were given for this claim. */
  advancePence?: number;
  costCentre?: string;
  project?: string;
  /** The trip was outside the UK/EU (the E1 ticks "Non UK/EU" and uses other budget codes). */
  abroad?: boolean;
  /** What it was for, as the form's "Purpose of claim". Defaults to the claim's name. */
  purpose?: string;
  /** Approve by link: where it is on the server, and what the approver said. */
  approval?: {
    id: string; ownerToken: string; approverEmail?: string; sentAt: string; status: 'waiting' | 'approved' | 'sentBack'; note?: string; decidedAt?: string;
    /** The name the approver typed when answering. */
    approverName?: string;
    /** What was sent: a fingerprint of the claim and its total, to spot changes made afterwards. */
    fingerprint?: string; sentTotalPence?: number;
    /** The finance team's latest question, if they asked one. */
    financeQuestion?: string;
    /** When finance approved it for payment (finance teams only). */
    financeApprovedAt?: string;
  };
};

/** Learned from the user's corrections. Always beats automatic guesses. */
export type MerchantRule = { merchant: string; category: Category; isWork: boolean };

/** Monthly limit. category null = the overall limit. */
export type Budget = {
  monthKey: string;
  category: Category | null;
  limitPence: number;
  currency: string;
  alert80Sent: boolean;
  alert100Sent: boolean;
  alertPaceSent: boolean;
};

export type GrocerySource = 'manual' | 'voice' | 'receipt' | 'staple';

export type GroceryItem = {
  id: string;
  name: string;
  normalisedName: string;
  quantity: number;
  source: GrocerySource;
  isTicked: boolean;
  /** "2026-12" for a list item; null for a staple. */
  monthKey: string | null;
  isStaple: boolean;
  addedAt: string;
  sortOrder: number;
  /** Price for one that the user typed or picked from other students' prices. */
  plannedPence?: number | null;
  /** Shop the user plans to buy it at, when picked from other students' prices. */
  plannedShop?: string | null;
  /** How often the user buys it, learned from receipts: "Every week", "A few times a month" or "Once a month". */
  rhythm?: 'weekly' | 'fewTimes' | 'monthly' | null;
  /** true when receipts ticked it; false once the user un-ticked it, so receipts stop ticking it. */
  autoTicked?: boolean;
};

export type StudentType = 'international' | 'uk' | 'notStudent';

/** Who the user is, set during onboarding. */
export type Profile = {
  studentType: StudentType | null;
  /** UK city, e.g. "London". */
  city: string;
  /** Share anonymous monthly category totals to help new students. On by default; one tap to turn off. */
  shareTotals: boolean;
  onboardedAt: string | null;
  /** Your name as it goes on claims; asked the first time you export one. */
  name?: string;
  /** Details some claim forms need (staff ID, and for students and visitors: date of birth, address, bank). */
  claimant?: Claimant;
};

export const defaultProfile = (): Profile => ({ studentType: null, city: 'London', shareTotals: true, onboardedAt: null });

export type AppState = {
  version: 1;
  profile: Profile;
  /** A random key per month for shared totals, so months can't be linked to each other or to this phone. */
  submissionKeys: Record<string, string>;
  expenses: Expense[];
  rules: MerchantRule[];
  budgets: Budget[];
  groceries: GroceryItem[];
  /** Items the user took off a month's automatic list, by month ("2026-12"), so they don't come back. */
  groceryRemoved: Record<string, string[]>;
  /** Days ("2026-12-06") the user answered "Did you forget anything?" for. */
  checkIns: Record<string, true>;
  /** What the user last added for each check-in button, to suggest next time. */
  checkInUsual: Record<string, { merchant: string; pence: number }>;
  /** Regular bills that add themselves on their day each month. */
  bills: Bill[];
  /** The 10pm "Did you forget anything?" notification, turned on by the user. */
  reminderOn: boolean;
  /** Categories the user gave single receipt items (by normalised name). Always beat the automatic guess. */
  itemRules: Record<string, Category>;
  /** Work trips: everything captured between from and to counts as work. */
  trips: Trip[];
  /** When each claim was sent and paid back, by claim key ("trip:<id>" or "month:2026-12"). */
  claims: Record<string, ClaimMeta>;
  /** Claims this phone's owner approved or sent back as an approver (domain/approvalLog), newest first. */
  approvalsHandled?: import('./approvalLog').Handled[];
  /** When a backup file was last saved (Back up my claims). */
  lastBackupAt?: string;
  /** The name they last approved as, filled in next time. */
  approverName?: string;
  /** Pence a mile each payer pays for driving, if less than HMRC's rate (key: payer name, lower case). */
  mileageRates?: Record<string, number>;
  /** Budget codes used last time, offered on the next claim. */
  lastCodes?: { costCentre?: string; project?: string };
  /** One-off data updates already applied to this person's saved data, so each runs once. */
  migrations: string[];
  /** Which side of the app is showing: your own money, or work. New spending goes to this side. */
  view: 'personal' | 'work';
  /** The open claim new work spending goes on (a trip id), or 'month' for "Other work spending". null: the newest open claim. */
  addTo: string | null;
  /** Claim forms from schools or companies (fillable PDFs), with which box gets what. The PDF itself is kept on the device. */
  claimForms: ClaimForm[];
  /** Finance views this person set up or opened here, so they can find them again. The token stays on this device. */
  financeLinks?: { team: string; t: string; name: string; code: string }[];
};

export type ClaimForm = { id: string; name: string; fields: Record<string, FormSource> };
/** What can go in a box on a claim form. */
export type FormSource = 'none' | 'name' | 'claim' | 'payer' | 'total' | 'vat' | 'from' | 'to' | 'today' | 'list' | 'count';

/**
 * A claim you're collecting work spending for: a trip, an award lunch, a client dinner. (Called a trip in
 * older versions, so the name and the "trip:<id>" keys stay.)
 */
export type Trip = {
  id: string;
  name: string;
  /** First and last day ("2026-12-08"). to is null while the claim is still open. */
  from: string;
  to: string | null;
  /** Who pays you back, as you typed it ("Westminster Business School"). */
  payer?: string;
  /** false when you gave no dates: anything you add on Work goes on it, whatever its date. Older trips had dates. */
  dated?: boolean;
};

export type Bill = {
  id: string;
  name: string;
  amountPence: number;
  /** Day of the month it's paid, 1-31 (the last day in shorter months). */
  dayOfMonth: number;
  category: Category;
  /** First day ("2026-12-06") it may be added; set to its next due day when created, so nothing doubles. */
  startsOn: string;
  /** Months ("2026-12") it has already been added for. */
  addedFor: string[];
};

export const emptyState = (): AppState => ({
  version: 1, profile: defaultProfile(), submissionKeys: {}, expenses: [], rules: [], budgets: [], groceries: [], groceryRemoved: {},
  checkIns: {}, checkInUsual: {}, bills: [], reminderOn: false, itemRules: {}, trips: [], claims: {}, migrations: [], view: 'personal', addTo: null, claimForms: [],
});

let counter = 0;
export function newId(): string {
  counter += 1;
  return `${Date.now().toString(36)}-${counter.toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Loads saved data from any earlier version of the app. Nothing is ever wiped on an update:
 * fields added later start empty, and everything the person already has is kept as it is.
 */
export function restoreState(raw: string | null): AppState {
  if (!raw) return emptyState();
  const saved = JSON.parse(raw) as Partial<AppState>;
  const base = emptyState();
  const out = { ...base, ...saved, profile: { ...base.profile, ...(saved.profile ?? {}) } } as AppState;
  for (const k of Object.keys(base) as (keyof AppState)[]) {
    if (out[k] === undefined || out[k] === null) (out as Record<string, unknown>)[k] = base[k];
  }
  return out;
}
