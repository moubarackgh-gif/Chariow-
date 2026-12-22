export type ModuleId =
  | "dashboard"
  | "product_genius"
  | "viral_content"
  | "ebook_forge"
  | "course_builder"
  | "image_studio"
  | "client_loop"
  | "student_track"
  | "profit_board"
  | "billing"
  | "about";

export type CountryCode = string;

export type SubscriptionStatus =
  | "active"
  | "grace_period"
  | "cancelled"
  | "read_only"
  | "expired";

export interface CreditLot {
  id: string;
  creditType: "text" | "image";
  initialAmount: number;
  remainingAmount: number;
  label: string;
  purchasedAt: string;
  expiresAt: string;
  status: "active" | "exhausted" | "expired";
}

export interface LedgerEntry {
  id: string;
  creditType: "text" | "image";
  bucket: "subscription" | "purchased";
  delta: number;
  movementType:
    | "grant_sub"
    | "grant_pack"
    | "reserve"
    | "refund"
    | "rollover_cap_expiry"
    | "pack_expiry"
    | "subscription_post_cancel_expiry"
    | "admin_adjust";
  status: "reserved" | "settled" | "refunded";
  lotId?: string;
  module: string;
  action: string;
  note: string;
  createdAt: string;
}

export interface UsageLogEntry {
  id: string;
  module: string;
  action: string;
  provider?: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
  costMicroUsd: number;
  costXofEst: number;
  creditsCharged: number;
  status: "succeeded" | "failed" | "refunded";
  latencyMs: number;
  createdAt: string;
}

export interface WalletState {
  planCode: "standard" | "premium";
  planName: string;
  priceXof: number;
  monthlyTextCredits: number;
  rolloverCap: number;
  storageQuotaMb: number;
  subscriptionStatus: SubscriptionStatus;
  currentPeriodEnd: string;
  accessGraceEnd: string | null;
  creditsRetentionEnd: string | null;
  cancelledAt: string | null;
  subCreditsFrozen: boolean;
  imageAiEnabled: boolean;
  noWatermarkUntil?: string | null;
  aiProvider: string;
  text: {
    subscription: number;
    usableSubscription: number;
    purchased: number;
    totalUsable: number;
    total: number;
  };
  image: {
    subscription: number;
    purchased: number;
    total: number;
  };
  lots: CreditLot[];
  dailyTextUsed: number;
  dailyTextCap: number;
  dailyImageUsed: number;
  dailyImageCap: number;
  dailyBudgetMicroUsdUsed: number;
  dailyBudgetMicroUsdCap: number;
  monthlyBudgetMicroUsdUsed: number;
  monthlyBudgetMicroUsdCap: number;
  monthlyAlertLevel: "none" | "warn_50" | "warn_80" | "cap_100";
  ledger: LedgerEntry[];
  usageLogs: UsageLogEntry[];
}

export interface ProductIdea {
  id: string;
  title: string;
  niche: string;
  targetCountry: CountryCode;
  format: "ebook" | "course" | "template";
  priceXof: number;
  adBudgetXof: number;
  demandScore: number; // 1-5
  easeScore: number; // 1-5
  marginScore: number; // 1-5
  competitionScore: number; // 1-5 (5 = faible concurrence)
  angle: string;
  notes: string;
  status: "exploration" | "validee" | "convertie";
  createdAt: string;
}

export type SocialChannel = "facebook" | "tiktok" | "instagram" | "whatsapp";

export interface ContentPost {
  id: string;
  channel: SocialChannel;
  framework: string;
  title: string;
  body: string;
  chariowLink: string;
  scheduledDate: string;
  status: "brouillon" | "pret" | "publie";
  createdAt: string;
}

export interface EbookChapter {
  id: string;
  title: string;
  body: string;
}

export interface EbookProject {
  id: string;
  title: string;
  subtitle: string;
  author: string;
  theme: "emerald" | "slate" | "ink";
  priceXof: number;
  chariowUrl: string;
  backCover: string;
  chapters: EbookChapter[];
  updatedAt: string;
}

export interface CourseLesson {
  id: string;
  title: string;
  durationMinutes: number;
  script: string;
  recorded: boolean;
}

export interface CourseModule {
  id: string;
  title: string;
  lessons: CourseLesson[];
}

export interface CourseProject {
  id: string;
  title: string;
  audience: string;
  priceXof: number;
  chariowUrl: string;
  modules: CourseModule[];
  updatedAt: string;
}

export interface StudioAsset {
  id: string;
  title: string;
  dataUrl: string;
  format: "3:4" | "1:1" | "9:16" | "16:9";
  source: "editor" | "ai";
  createdAt: string;
}

export interface ContactOrder {
  id: string;
  productName: string;
  amountXof: number;
  feesXof: number;
  source: "manual" | "csv_import" | "chariow_pulse";
  purchasedAt: string;
}

export interface Contact {
  id: string;
  fullName: string;
  whatsappPhone: string;
  email: string;
  country: CountryCode;
  tags: string[];
  notes: string;
  orders: ContactOrder[];
  createdAt: string;
}

export interface Enrollment {
  id: string;
  contactId: string;
  courseId: string;
  completedModuleIds: string[];
  coachNotes: string;
  lastFollowupAt: string;
}

export interface FinanceEntry {
  id: string;
  entryType: "income" | "expense";
  category: string;
  label: string;
  amountXof: number;
  feesXof: number;
  entryDate: string;
  linkedOrderId?: string;
}

export interface WorkspaceProfile {
  displayName: string;
  country: CountryCode;
  chariowStoreUrl: string;
}

export interface StudioDraftPayload {
  title?: string;
  subtitle?: string;
  priceLabel?: string;
  backgroundUrl?: string;
  targetTab?: "editor" | "ai" | "gallery";
}

export interface AppData {
  profile: WorkspaceProfile;
  ideas: ProductIdea[];
  posts: ContentPost[];
  ebooks: EbookProject[];
  courses: CourseProject[];
  studioAssets: StudioAsset[];
  contacts: Contact[];
  enrollments: Enrollment[];
  financeEntries: FinanceEntry[];
}


export interface QuotaCreditLot {
  id: string;
  purchaseAmountXof: number;
  creditsTotal: number;
  remainingCredits: number;
  purchasedAt: string;
  expiresAt: string;
  status: "active" | "exhausted" | "expired";
}

export interface QuotaLedgerEntry {
  id: string;
  delta: number;
  movementType: string;
  action: string | null;
  note: string;
  createdAt: string;
}

export interface QuotaUsageEntry {
  id: string;
  action: string;
  creditsCharged: number;
  status: "reserved" | "succeeded" | "refunded";
  model: string | null;
  actualNeurons: number | null;
  costXofEst: number;
  createdAt: string;
  errorCode: string | null;
}

export interface QuotaWalletState {
  balance: number;
  noWatermarkUntil: string | null;
  freeTextUsed: number;
  freeTextLimit: number;
  freeTextRemaining: number;
  freeTextResetAt: string | null;
  lots: QuotaCreditLot[];
  ledger: QuotaLedgerEntry[];
  usageLogs: QuotaUsageEntry[];
}
