import assert from "node:assert/strict";
import {
  createInitialEngineState,
  applySubscriptionRenewal,
  applyPackPurchase,
  cancelSubscriptionVoluntarily,
  enterLatePaymentGrace,
  reserveCredits,
  settleReservedLedger,
  refundCredits,
  expireDueCredits,
  serializeWallet,
} from "../src/server/creditEngine.ts";

const DAY_MS = 86_400_000;

function run(name: string, fn: () => void) {
  try {
    fn();
    console.log(`PASS: ${name}`);
  } catch (err) {
    console.error(`FAIL: ${name}`);
    throw err;
  }
}

run("Standard renewal caps TOTAL balance at 200: MIN(140+100, 200)=200", () => {
  const s = createInitialEngineState();
  s.textSubscription = 140;
  const r = applySubscriptionRenewal(s, "standard", "ev_std_1");
  assert.equal(r.newBalance, 200);
  assert.equal(r.clipped, 40);
  assert.equal(s.textSubscription, 200);
});

run("Standard renewal keeps full balance below cap: MIN(60+100, 200)=160", () => {
  const s = createInitialEngineState();
  s.textSubscription = 60;
  const r = applySubscriptionRenewal(s, "standard", "ev_std_2");
  assert.equal(r.newBalance, 160);
  assert.equal(r.clipped, 0);
});

run("Premium renewal caps TOTAL balance at 500: MIN(380+250, 500)=500", () => {
  const s = createInitialEngineState();
  s.planCode = "premium";
  s.textSubscription = 380;
  const r = applySubscriptionRenewal(s, "premium", "ev_pre_1");
  assert.equal(r.newBalance, 500);
  assert.equal(r.clipped, 130);
});

run("Premium renewal keeps full balance below cap: MIN(100+250, 500)=350", () => {
  const s = createInitialEngineState();
  s.planCode = "premium";
  s.textSubscription = 100;
  const r = applySubscriptionRenewal(s, "premium", "ev_pre_2");
  assert.equal(r.newBalance, 350);
  assert.equal(r.clipped, 0);
});

run("Zero free image credits included in both Standard and Premium", () => {
  const s = createInitialEngineState();
  assert.equal(s.imageSubscription, 0);
  applySubscriptionRenewal(s, "premium", "ev_img_0");
  assert.equal(s.imageSubscription, 0);
});

run("Renewal event deduplication prevents double grant", () => {
  const s = createInitialEngineState();
  s.textSubscription = 20;
  const r1 = applySubscriptionRenewal(s, "standard", "ev_dup");
  const r2 = applySubscriptionRenewal(s, "standard", "ev_dup");
  assert.equal(r1.duplicate, false);
  assert.equal(r2.duplicate, true);
  assert.equal(s.textSubscription, 120);
});

run("Consumption debits subscription FIRST, then FEFO purchased lots (earliest expiry first)", () => {
  const now = Date.now();
  const s = createInitialEngineState();
  s.lots = [];
  s.textSubscription = 3;
  // Add later-expiring lot first to verify FEFO sorting
  applyPackPurchase(s, "text", 10, "Lot tardif", "ev_lot_late", now);
  applyPackPurchase(s, "text", 4, "Lot précoce", "ev_lot_early", now - 200 * DAY_MS);

  const res = reserveCredits(s, "text", 9, "idem_1", "ebook_forge", "draft", now);
  assert.equal(res.ok, true);
  if (!res.ok) return;

  assert.equal(res.fromSub, 3);
  assert.equal(s.textSubscription, 0);
  assert.equal(res.lotAllocations.length, 2);
  // First 4 from earlier lot, next 2 from later lot
  assert.equal(res.lotAllocations[0].amount, 4);
  assert.equal(res.lotAllocations[1].amount, 2);
  assert.equal(s.lots.find((l) => l.label === "Lot précoce")?.remainingAmount, 0);
  assert.equal(s.lots.find((l) => l.label === "Lot précoce")?.status, "exhausted");
  assert.equal(s.lots.find((l) => l.label === "Lot tardif")?.remainingAmount, 8);

  settleReservedLedger(s, res.reservedLedgerIds);
  const settledCount = s.ledger.filter(
    (l) => res.reservedLedgerIds.includes(l.id) && l.status === "settled"
  ).length;
  assert.equal(settledCount, res.reservedLedgerIds.length);
});

run("Exact refund restores original subscription bucket and FEFO lots", () => {
  const now = Date.now();
  const s = createInitialEngineState();
  s.lots = [];
  s.textSubscription = 2;
  applyPackPurchase(s, "text", 5, "Lot A", "ev_ref_a", now);
  const res = reserveCredits(s, "text", 4, "idem_ref", "viral_content", "post", now);
  assert.equal(res.ok, true);
  if (!res.ok) return;

  refundCredits(s, "text", res.fromSub, res.lotAllocations, "viral_content", "post", "429", now);
  assert.equal(s.textSubscription, 2);
  assert.equal(s.lots[0].remainingAmount, 5);
  assert.equal(s.lots[0].status, "active");
  assert.equal(s.dailyTextUsed, 0);
});

run("Duplicate idempotency key is rejected without double debit", () => {
  const s = createInitialEngineState();
  const r1 = reserveCredits(s, "text", 2, "idem_same", "assistant", "q");
  const r2 = reserveCredits(s, "text", 2, "idem_same", "assistant", "q");
  assert.equal(r1.ok, true);
  assert.equal(r2.ok, false);
  if (!r2.ok) assert.equal(r2.code, "DUPLICATE_REQUEST");
  assert.equal(s.textSubscription, 83);
});

run("Voluntary cancellation freezes included credits immediately while purchased lots stay usable", () => {
  const now = Date.now();
  const s = createInitialEngineState();
  s.lots = [];
  s.textSubscription = 50;
  applyPackPurchase(s, "text", 10, "Lot perso", "ev_cancel_lot", now);

  cancelSubscriptionVoluntarily(s, now);
  const w = serializeWallet(s, now);
  assert.equal(w.subCreditsFrozen, true);
  assert.equal(w.text.usableSubscription, 0);
  assert.equal(w.text.purchased, 10);
  assert.equal(w.text.totalUsable, 10);

  // Reactivating inside 30 days preserves the 50 frozen included credits via MIN(50+100,200)
  const rReactivate = applySubscriptionRenewal(s, "standard", "ev_react", now + 15 * DAY_MS);
  assert.equal(rReactivate.keptBeforeRenewal, 50);
  assert.equal(rReactivate.newBalance, 150);
});

run("Voluntary cancellation expires frozen included credits after 30 days, keeping purchased lots", () => {
  const now = Date.now();
  const s = createInitialEngineState();
  s.lots = [];
  s.textSubscription = 40;
  applyPackPurchase(s, "text", 12, "Lot 12m", "ev_keep", now);

  cancelSubscriptionVoluntarily(s, now);
  const exp = expireDueCredits(s, now + 31 * DAY_MS);
  assert.equal(exp.expiredSubCredits, 40);
  assert.equal(s.textSubscription, 0);
  assert.equal(s.subscriptionStatus, "expired");
  assert.equal(s.lots[0].remainingAmount, 12);
});

run("Late payment grants 7d access grace, then read_only at J+8 (distinct from 30d retention)", () => {
  const now = Date.now();
  const s = createInitialEngineState();
  s.textSubscription = 30;
  enterLatePaymentGrace(s, now);

  // Day 5: still grace_period, included credits still usable
  const wDay5 = serializeWallet(s, now + 5 * DAY_MS);
  assert.equal(wDay5.subscriptionStatus, "grace_period");
  assert.equal(wDay5.subCreditsFrozen, false);

  // Day 8: read_only, included credits frozen (not expired yet until day 30!)
  const exp8 = expireDueCredits(s, now + 8 * DAY_MS);
  assert.equal(exp8.movedToReadOnly, true);
  assert.equal(exp8.expiredSubCredits, 0);
  assert.equal(s.subscriptionStatus, "read_only");
  assert.equal(s.textSubscription, 30);

  // Day 31: retention expired -> included credits cleared
  const exp31 = expireDueCredits(s, now + 31 * DAY_MS);
  assert.equal(exp31.expiredSubCredits, 30);
  assert.equal(s.textSubscription, 0);
});

run("12-month purchased lot expires cleanly after 365 days", () => {
  const now = Date.now();
  const s = createInitialEngineState();
  s.lots = [];
  applyPackPurchase(s, "text", 20, "Lot vieux", "ev_old", now);
  const exp = expireDueCredits(s, now + 366 * DAY_MS);
  assert.equal(exp.expiredLots, 1);
  assert.equal(s.lots[0].remainingAmount, 0);
  assert.equal(s.lots[0].status, "expired");
});

run("Triple budget circuit breakers block daily user, daily global, and monthly global caps", () => {
  const s1 = createInitialEngineState({ dailyBudgetMicroUsd: 1000, monthlyBudgetMicroUsd: 5000 });
  s1.dailyMicroUsdSpent = 1000;
  const rDaily = reserveCredits(s1, "text", 1, "id_d", "assistant", "q");
  assert.equal(rDaily.ok, false);
  if (!rDaily.ok) assert.equal(rDaily.code, "DAILY_CIRCUIT_BREAKER");

  const s2 = createInitialEngineState({ dailyBudgetMicroUsd: 5000, monthlyBudgetMicroUsd: 5000 });
  s2.monthlyMicroUsdSpent = 5000;
  const rMonth = reserveCredits(s2, "text", 1, "id_m", "assistant", "q");
  assert.equal(rMonth.ok, false);
  if (!rMonth.ok) assert.equal(rMonth.code, "MONTHLY_CIRCUIT_BREAKER");
  assert.equal(serializeWallet(s2).monthlyAlertLevel, "cap_100");

  const s3 = createInitialEngineState();
  s3.dailyTextUsed = s3.config.dailyUserTextCreditCap;
  const rUser = reserveCredits(s3, "text", 1, "id_u", "assistant", "q");
  assert.equal(rUser.ok, false);
  if (!rUser.ok) assert.equal(rUser.code, "DAILY_USER_CAP");
});

console.log("\nAll 14 credit engine V2 audit tests passed!");
