import test from "node:test";
import assert from "node:assert/strict";
import { parseRefundAmount, resolveOrderActionReason } from "../src/features/operations/utils/order-transaction-validation.mjs";

test("cancellation and refund actions require a trimmed reason of at most 300 characters", () => {
  assert.equal(resolveOrderActionReason("Address issue"), "Address issue");
  assert.equal(resolveOrderActionReason("Other", "  Carrier issue  "), "Carrier issue");
  assert.equal(resolveOrderActionReason("Other", "  "), null);
  assert.equal(resolveOrderActionReason("Other", "x".repeat(301)), null);
});

test("Cashfree refund amount accepts paise and rejects invalid precision or exceeding the remaining balance", () => {
  assert.equal(parseRefundAmount("12.50", 20), 12.5);
  assert.equal(parseRefundAmount("0.99", 20), null);
  assert.equal(parseRefundAmount("1.01", 20), 1.01);
  assert.equal(parseRefundAmount("12.345", 20), null);
  assert.equal(parseRefundAmount("0", 20), null);
  assert.equal(parseRefundAmount("20.01", 20), null);
  assert.equal(parseRefundAmount("-1", 20), null);
});
