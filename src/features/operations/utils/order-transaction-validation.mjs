export function resolveOrderActionReason(selectedReason, customReason = "") {
  const reason = (selectedReason === "Other" ? customReason : selectedReason).trim();
  return reason.length > 0 && reason.length <= 300 ? reason : null;
}

export function parseRefundAmount(input, remainingAmount) {
  const value = String(input).trim();
  if (!/^\d+(?:\.\d{1,2})?$/.test(value)) return null;
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount < 1 || amount > remainingAmount) return null;
  return amount;
}
