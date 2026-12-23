"use client";
import { readAdminObject } from "../../shared/lib/admin-json";

import { useEffect, useRef, useState } from "react";
import { AlertTriangle, Building2, CreditCard, DollarSign, Info, RefreshCw, Save, Sparkles } from "lucide-react";
import { cachedFetch, invalidateCache, TTL_PROFILES } from "../../shared/lib/api-cache";

export function AppointmentBillingControl({
  onToast,
  onAudit = () => {},
}: {
  onToast: (message: string) => void;
  onAudit?: (action: string, target: string) => void;
}) {
  const [payAtClinicEnabled, setPayAtClinicEnabled] = useState(true);
  const [onlinePayEnabled, setOnlinePayEnabled] = useState(true);
  const [firstAppointmentFree, setFirstAppointmentFree] = useState(false);
  const [fee, setFee] = useState<number | null>(null);
  const [isConfigured, setIsConfigured] = useState(false);
  const [zeroFeeWaiverConfirmed, setZeroFeeWaiverConfirmed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [billingLoadError, setBillingLoadError] = useState("");
  const [reloadBilling, setReloadBilling] = useState(0);
  const [saving, setSaving] = useState(false);
  const [feeError, setFeeError] = useState("");
  const feeInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let active = true;
    cachedFetch("/api/admin/appointments/billing", undefined, TTL_PROFILES.schedule, { forceRefresh: reloadBilling > 0 })
      .then(async (res) => {
        if (!res.ok) throw new Error("Could not load appointment billing settings.");
        const json = await readAdminObject(res);
        if (!json.data || typeof json.data !== "object" || Array.isArray(json.data) ||
            !("configured" in json.data || "consultation_fee" in json.data || "payment_required" in json.data)) {
          throw new Error("Invalid appointment billing response.");
        }
        return json;
      })
      .then((json) => {
        if (!active) return;
        setBillingLoadError("");
        const data = json.data || {};
        const payAtClinic = data.pay_at_clinic_enabled != null
          ? Boolean(data.pay_at_clinic_enabled)
          : (data.payment_required != null ? !data.payment_required : true);
        const onlinePay = data.online_pay_enabled != null
          ? Boolean(data.online_pay_enabled)
          : (data.payment_required != null ? Boolean(data.payment_required) : true);
        setPayAtClinicEnabled(payAtClinic || !onlinePay);
        setOnlinePayEnabled(onlinePay);
        setFirstAppointmentFree(Boolean(data.first_appointment_free));

        const rawFee = data.consultation_fee;
        const reportedConfigured = data.configured !== undefined
          ? Boolean(data.configured)
          : (rawFee !== null && rawFee !== undefined && rawFee !== "");
        const parsedFee = rawFee !== null && rawFee !== undefined && rawFee !== ""
          ? Number(rawFee)
          : null;
        const safeFee = parsedFee !== null && Number.isFinite(parsedFee) && parsedFee >= 0
          ? parsedFee
          : null;
        const configured = reportedConfigured && safeFee !== null;
        setIsConfigured(configured);

        if (configured && safeFee !== null) {
          setFee(safeFee);
          if (safeFee === 0) setZeroFeeWaiverConfirmed(true);
        } else {
          setFee(null);
        }
      })
      .catch(() => {
        if (!active) return;
        setIsConfigured(false);
        setFee(null);
        setBillingLoadError("Billing settings could not be loaded. Appointment booking stays disabled until the policy is confirmed.");
        onToast("Could not load appointment billing settings.");
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [onToast, reloadBilling]);

  const billingReady = isConfigured && fee != null;

  const handleSave = async () => {
    setFeeError("");
    if (!payAtClinicEnabled && !onlinePayEnabled) {
      onToast("At least one payment option (Pay at Clinic or Online Payment) must be active.");
      return;
    }
    if (fee == null || !Number.isFinite(fee) || fee < 0) {
      setFeeError("Enter a valid consultation fee (₹0 or greater).");
      feeInputRef.current?.focus();
      onToast("Enter a valid consultation fee before saving appointment billing.");
      return;
    }
    if (fee === 0 && !zeroFeeWaiverConfirmed) {
      setFeeError("A ₹0 fee requires checking the explicit zero-fee waiver.");
      feeInputRef.current?.focus();
      onToast("Confirm the explicit ₹0 waiver before saving a free consultation policy.");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/admin/appointments/billing", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pay_at_clinic_enabled: payAtClinicEnabled,
          online_pay_enabled: onlinePayEnabled,
          payment_required: onlinePayEnabled && !payAtClinicEnabled,
          consultation_fee: fee,
          first_appointment_free: firstAppointmentFree,
          zero_fee_waiver: fee === 0 ? true : undefined,
        }),
      });

      if (res.ok) {
        setBillingLoadError("");
        invalidateCache("/api/admin/appointments/billing");
        setIsConfigured(true);
        const modeDesc = payAtClinicEnabled && onlinePayEnabled
          ? "Dual modes (Pay at Clinic & Online Pay active)"
          : onlinePayEnabled
          ? "Online Pay (Cashfree)"
          : "Pay at Clinic only";
        onToast(`Appointment billing updated: ${modeDesc}, Fee ₹${fee}, 1st Visit ${firstAppointmentFree ? "FREE (ON)" : "Paid (OFF)"}.`);
        onAudit(
          `updated appointment payment modes (${modeDesc}, fee: ₹${fee}, 1st free: ${firstAppointmentFree})`,
          "Appointment Billing",
        );
      } else {
        const err = await readAdminObject(res);
        onToast(err.message || "Failed to save appointment billing.");
      }
    } catch {
      onToast("Network error saving appointment billing.");
    } finally {
      setSaving(false);
    }
  };

  const statusBadge = () => {
    if (loading) return null;
    if (!isConfigured || fee == null) {
      return (
        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-300">
          <AlertTriangle size={11} className="text-amber-600" />
          Billing Unconfigured · Action Required
        </span>
      );
    }
    if (payAtClinicEnabled && onlinePayEnabled) {
      return (
        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-teal-50 text-teal-700 border border-teal-200">
          <span className="w-1.5 h-1.5 rounded-full bg-teal-500 animate-pulse" />
          Dual Modes Active (Clinic & Online) · ₹{fee}
        </span>
      );
    }
    if (onlinePayEnabled) {
      return (
        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
          <span className="w-1.5 h-1.5 rounded-full bg-blue-500" />
          Online Pay Only (Cashfree) · ₹{fee}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
        <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
        Pay at Clinic Only (Desk) · ₹{fee}
      </span>
    );
  };

  const summaryText = () => {
    if (loading) return "Loading billing policy…";
    if (!isConfigured || fee == null) {
      return "Billing policy is not configured yet. Configure consultation fee and payment methods below.";
    }
    const modes = [
      payAtClinicEnabled ? "Pay at clinic (Pending status)" : null,
      onlinePayEnabled ? "Online pay via Cashfree" : null,
    ].filter(Boolean).join(" & ");
    return `${modes || "No payment option"} · Consultation fee ₹${fee}${firstAppointmentFree ? " · First visit free" : ""}`;
  };

  return (
    <details className="group bg-white rounded-2xl border border-slate-200/80 shadow-sm p-3.5 sm:p-5 transition-all overflow-hidden w-full min-w-0">
      <summary className="flex cursor-pointer list-none flex-col gap-2 sm:flex-row sm:items-center sm:justify-between [&::-webkit-details-marker]:hidden">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="p-1.5 bg-teal-50 text-teal-700 rounded-lg shrink-0">
              <DollarSign size={16} />
            </span>
            <h3 className="text-sm font-bold text-slate-800 break-words">
              Appointment Payment Options & Consultation Fee
            </h3>
            {statusBadge()}
          </div>
          <p className="text-xs text-slate-500 mt-1 break-words">{summaryText()}</p>
        </div>
        <span className="text-xs font-semibold text-teal-700 hover:text-teal-800 transition-colors shrink-0">Edit options</span>
      </summary>

      <div className="space-y-4 pt-4">
        {billingLoadError && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-900" role="alert">
            <p>{billingLoadError}</p>
            <button type="button" className="button button-secondary button-small mt-2" onClick={() => {
              setLoading(true);
              setBillingLoadError("");
              setReloadBilling((value) => value + 1);
            }} disabled={loading}>
              <RefreshCw size={12} /> Try again
            </button>
          </div>
        )}
        {(!isConfigured || fee == null) && (
          <div className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-900 flex items-start gap-2.5" role="alert">
            <AlertTriangle size={16} className="text-amber-600 shrink-0 mt-0.5" />
            <div>
              <strong className="font-bold">Clinic billing policy is unconfigured.</strong>
              <p className="mt-0.5 text-amber-800 leading-relaxed">
                Set the consultation fee and active payment options below, then click &quot;Save payment options&quot; to allow paid and pending appointment bookings.
              </p>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
          {/* Toggle Card 1: Pay at Clinic */}
          <div className={`p-4 rounded-xl border transition-all ${
            payAtClinicEnabled && billingReady
              ? "border-teal-200/90 bg-teal-50/20"
              : "border-slate-200/80 bg-slate-50/50"
          } flex flex-col justify-between min-w-0`}>
            <div>
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-1.5 font-bold text-xs text-slate-800">
                  <Building2 size={14} className="text-teal-600" />
                  <span>Pay at Clinic</span>
                </div>
                <label className="relative inline-flex items-center cursor-pointer" htmlFor="billing-toggle-clinic">
                  <span className="sr-only">Enable Pay at Clinic</span>
                  <input
                    id="billing-toggle-clinic"
                    type="checkbox"
                    checked={payAtClinicEnabled}
                    aria-label="Enable Pay at Clinic"
                    onChange={(e) => {
                      if (!e.target.checked && !onlinePayEnabled) {
                        onToast("At least one payment option must remain active.");
                        return;
                      }
                      setPayAtClinicEnabled(e.target.checked);
                    }}
                    className="sr-only peer"
                  />
                  <div className="w-10 h-5 bg-slate-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-teal-600"></div>
                </label>
              </div>
              <div className="text-[11px] text-slate-500 leading-4">
                {payAtClinicEnabled && billingReady
                  ? "Active: Patients can book slot and pay at clinic desk. Recorded as Pending in appointments list."
                  : payAtClinicEnabled
                  ? "Selected, but unavailable until a valid billing policy is saved."
                  : "Inactive: Patients cannot choose clinic desk payment."}
              </div>
            </div>
            <div className="mt-2 text-[10px] font-semibold text-teal-700">
              {payAtClinicEnabled && billingReady ? "Shows 'Payment Pending' in admin & patient app" : payAtClinicEnabled ? "Selected · not active" : "OFF"}
            </div>
          </div>

          {/* Toggle Card 2: Online Pay via Cashfree */}
          <div className={`p-4 rounded-xl border transition-all ${
            onlinePayEnabled && billingReady
              ? "border-blue-200/90 bg-blue-50/20"
              : "border-slate-200/80 bg-slate-50/50"
          } flex flex-col justify-between min-w-0`}>
            <div>
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-1.5 font-bold text-xs text-slate-800">
                  <CreditCard size={14} className="text-blue-600" />
                  <span>Online Pay (Cashfree)</span>
                </div>
                <label className="relative inline-flex items-center cursor-pointer" htmlFor="billing-toggle-online">
                  <span className="sr-only">Enable Online Pay via Cashfree</span>
                  <input
                    id="billing-toggle-online"
                    type="checkbox"
                    checked={onlinePayEnabled}
                    aria-label="Enable Online Pay via Cashfree"
                    onChange={(e) => {
                      if (!e.target.checked && !payAtClinicEnabled) {
                        onToast("At least one payment option must remain active.");
                        return;
                      }
                      setOnlinePayEnabled(e.target.checked);
                    }}
                    className="sr-only peer"
                  />
                  <div className="w-10 h-5 bg-slate-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-blue-600"></div>
                </label>
              </div>
              <div className="text-[11px] text-slate-500 leading-4">
                {onlinePayEnabled && billingReady
                  ? "Active: Patients can pay online instantly via UPI, Cards, Netbanking."
                  : onlinePayEnabled
                  ? "Selected, but unavailable until a valid billing policy is saved."
                  : "Inactive: Online payment checkout is disabled."}
              </div>
            </div>
            <div className="mt-2 text-[10px] font-semibold text-blue-700">
              {onlinePayEnabled && billingReady ? "Instant Verified Checkout with Cashfree" : onlinePayEnabled ? "Selected · not active" : "OFF"}
            </div>
          </div>

          {/* Toggle Card 3: First Appointment Free */}
          <div className={`p-4 rounded-xl border transition-all ${
            firstAppointmentFree
              ? "border-emerald-200/90 bg-emerald-50/20"
              : "border-slate-200/80 bg-slate-50/50"
          } flex flex-col justify-between min-w-0`}>
            <div>
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-1.5 font-bold text-xs text-slate-800">
                  <Sparkles size={14} className="text-emerald-600" />
                  <span>First Visit Free</span>
                </div>
                <label className="relative inline-flex items-center cursor-pointer" htmlFor="billing-toggle-first-free">
                  <span className="sr-only">Enable First Visit Free</span>
                  <input
                    id="billing-toggle-first-free"
                    type="checkbox"
                    checked={firstAppointmentFree}
                    aria-label="Enable First Visit Free for new patients"
                    onChange={(e) => setFirstAppointmentFree(e.target.checked)}
                    className="sr-only peer"
                  />
                  <div className="w-10 h-5 bg-slate-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-emerald-600"></div>
                </label>
              </div>
              <div className="text-[11px] text-slate-500 leading-4">
                {firstAppointmentFree
                  ? "Active: 1st clinic consultation is ₹0 Free for all new patients."
                  : "Inactive: Standard consultation fee applies to first visit."}
              </div>
            </div>
            <div className="mt-2 text-[10px] font-semibold text-emerald-700">
              {firstAppointmentFree && billingReady ? "100% Free 1st OPD Visit" : firstAppointmentFree ? "Selected · not active" : "Standard Fee Applies"}
            </div>
          </div>

          {/* Consultation Fee Card */}
          <div className="p-4 rounded-xl border border-slate-200/80 bg-slate-50/50 flex flex-col justify-between min-w-0">
            <div>
              <div className="flex items-center justify-between mb-2">
                <label htmlFor="consultation-fee-input" className="font-bold text-xs text-slate-800">
                  Consultation Fee (₹)
                </label>
                <div className="flex items-center gap-1">
                  <span className="text-xs font-bold text-teal-700">₹</span>
                  <input
                    ref={feeInputRef}
                    id="consultation-fee-input"
                    type="number"
                    min={0}
                    step={50}
                    value={fee ?? ""}
                    aria-label="Consultation Fee in Rupees"
                    aria-invalid={feeError ? "true" : "false"}
                    aria-describedby={feeError ? "consultation-fee-error" : undefined}
                    onChange={(e) => {
                      setFeeError("");
                      setFee(e.target.value === "" ? null : Math.max(0, Number(e.target.value)));
                    }}
                    className={`w-20 px-2 py-1 text-xs font-bold border rounded-lg text-right bg-white shadow-xs focus:outline-teal-600 ${
                      feeError ? "border-rose-400 ring-1 ring-rose-400" : "border-slate-300"
                    }`}
                    placeholder="500"
                  />
                </div>
              </div>
              <div className="text-[11px] text-slate-500 leading-4">
                Doctor consultation fee charged either online via Cashfree or collected at clinic reception.
              </div>
              {fee === 0 && (
                <div className="mt-2.5 p-2 bg-amber-50 border border-amber-200 rounded-lg text-[10px] text-amber-900">
                  <label className="flex items-start gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={zeroFeeWaiverConfirmed}
                      aria-label="Explicit waiver for ₹0 consultation fee"
                      onChange={(e) => setZeroFeeWaiverConfirmed(e.target.checked)}
                      className="mt-0.5 accent-amber-600 shrink-0"
                    />
                    <span>Explicit waiver: confirm ₹0 fee for all non-waived bookings.</span>
                  </label>
                </div>
              )}
              {feeError && (
                <p id="consultation-fee-error" className="mt-1.5 text-[10px] text-rose-600 font-semibold" role="alert">
                  {feeError}
                </p>
              )}
            </div>
            <div className="mt-2 text-[10px] font-semibold text-slate-600">
              Standard fee: {fee != null ? `₹${fee}` : "Unconfigured"}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
          <span className="inline-flex items-center gap-2 text-[11px] text-slate-600">
            <Info size={14} className="shrink-0" />
            Both options can be active simultaneously so patients can choose to Pay at Clinic or Pay Online.
          </span>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving || loading || fee == null || (!payAtClinicEnabled && !onlinePayEnabled) || (fee === 0 && !zeroFeeWaiverConfirmed)}
            className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-teal-700 disabled:opacity-50 w-full sm:w-auto justify-center"
          >
            {saving ? <RefreshCw size={13} className="animate-spin" /> : <Save size={13} />}
            <span>{saving ? "Saving…" : "Save payment options"}</span>
          </button>
        </div>
      </div>
    </details>
  );
}


