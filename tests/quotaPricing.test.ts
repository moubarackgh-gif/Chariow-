import assert from "node:assert/strict";
import {
  QUOTA_PRICING,
  isQuotaPurchaseAmountValid,
  quotaCostForAction,
  quotasForAmount,
} from "../src/lib/quotaPricing.ts";

assert.equal(quotasForAmount(499), 0);
assert.equal(quotasForAmount(500), 500);
assert.equal(quotasForAmount(1000), 1000);
assert.equal(quotasForAmount(2500), 2500);
assert.equal(quotasForAmount(5000), 5000);
assert.equal(isQuotaPurchaseAmountValid(500), true);
assert.equal(isQuotaPurchaseAmountValid(499), false);
assert.equal(quotaCostForAction("text_light"), 2);
assert.equal(quotaCostForAction("text_medium"), 5);
assert.equal(quotaCostForAction("text_long"), 10);
assert.equal(quotaCostForAction("image_generate"), 25);
assert.equal(quotaCostForAction("image_ocr"), 3);
assert.equal(QUOTA_PRICING.freeTextRequestsPer24h, 3);
assert.equal(QUOTA_PRICING.validityDays, 30);
assert.equal(QUOTA_PRICING.noWatermarkPriceXof, 1000);

console.log("All quota pricing tests passed.");
