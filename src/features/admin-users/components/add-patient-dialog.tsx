"use client";

import { CheckCircle2, Phone, Send, UserPlus } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Modal } from "../../shared/components/ui";

export type NewPatient = {
  id?: string | number;
  patient_code?: string;
  name?: string;
  phone?: string;
  email?: string;
  age?: number | null;
  gender?: string;
  city?: string;
  created_at?: string;
};

type ApiEnvelope = { message?: string; data?: unknown; error?: { message?: string } };

async function postJson(path: string, body: Record<string, unknown>): Promise<ApiEnvelope> {
  const response = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  const payload: unknown = await response.json().catch(() => ({}));
  const result = payload && typeof payload === "object" && !Array.isArray(payload)
    ? payload as ApiEnvelope
    : {};
  if (!response.ok) {
    throw new Error(result.message || result.error?.message || "The request could not be completed.");
  }
  return result;
}

export function AddPatientDialog({
  onClose,
  onCreated,
  onToast,
}: {
  onClose: () => void;
  onCreated: (patient: NewPatient) => void;
  onToast: (message: string) => void;
}) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [age, setAge] = useState("");
  const [gender, setGender] = useState("");
  const city = "Jaipur";
  const [otp, setOtp] = useState("");
  const [verificationToken, setVerificationToken] = useState("");
  const [codeSent, setCodeSent] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const otpStepContentRef = useRef<HTMLDivElement>(null);
  const [otpStepHeight, setOtpStepHeight] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setTimeout(() => setCooldown((value) => Math.max(0, value - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);

  const normalizedPhone = phone.replace(/\D/g, "").replace(/^91(?=[6-9]\d{9}$)/, "");
  const validPhone = /^[6-9]\d{9}$/.test(normalizedPhone);
  const validName = name.trim().replace(/\s+/g, " ").length >= 2;
  const validEmail = !email.trim() || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  const validAge = /^\d{1,3}$/.test(age) && Number(age) >= 1 && Number(age) <= 120;
  const validGender = ["female", "male", "other"].includes(gender);
  const validCity = city === "Jaipur";

  useLayoutEffect(() => {
    const content = otpStepContentRef.current;
    if (!content || !codeSent) {
      setOtpStepHeight(0);
      return;
    }

    const updateHeight = () => setOtpStepHeight(content.scrollHeight);
    updateHeight();
    if (typeof ResizeObserver === "undefined") return;

    const observer = new ResizeObserver(updateHeight);
    observer.observe(content);
    return () => observer.disconnect();
  }, [codeSent, verificationToken, error, notice]);

  const sendCode = async () => {
    if (!validPhone || sending || cooldown > 0) return;
    setSending(true);
    setError("");
    setNotice("");
    try {
      const result = await postJson("/api/admin/users/otp", { phone: normalizedPhone });
      setCodeSent(true);
      setOtp("");
      setCooldown(60);
      setNotice(result.message || "Verification code sent. Enter the code to verify this number.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Verification code could not be sent.");
    } finally {
      setSending(false);
    }
  };

  const verifyCode = async () => {
    if (!validPhone || !/^\d{6}$/.test(otp) || verifying) return;
    setVerifying(true);
    setError("");
    setNotice("");
    try {
      const result = await postJson("/api/admin/users/otp/verify", { phone: normalizedPhone, otp });
      const data = result.data && typeof result.data === "object" && !Array.isArray(result.data)
        ? result.data as Record<string, unknown>
        : {};
      const token = typeof data.verification_token === "string" ? data.verification_token : "";
      if (!token) throw new Error("Phone verification did not return a confirmation. Please try again.");
      setVerificationToken(token);
      setOtp("");
      setNotice("Phone number verified. You can create the patient account now.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "That code could not be verified.");
    } finally {
      setVerifying(false);
    }
  };

  const createPatient = async () => {
    if (!verificationToken || !validName || !validPhone || !validEmail || !validAge || !validGender || !validCity || saving) return;
    setSaving(true);
    setError("");
    try {
      const result = await postJson("/api/admin/users", {
        name: name.trim().replace(/\s+/g, " "),
        phone: normalizedPhone,
        ...(email.trim() ? { email: email.trim() } : {}),
        age: Number(age),
        gender,
        city,
        verification_token: verificationToken,
      });
      const created = result.data && typeof result.data === "object" && !Array.isArray(result.data)
        ? result.data as NewPatient
        : {};
      onCreated(created);
      onToast("Patient account created successfully.");
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Patient account could not be created.");
    } finally {
      setSaving(false);
    }
  };

  const phoneChanged = (value: string) => {
    setPhone(value.replace(/[^\d+ ]/g, "").slice(0, 16));
    setOtp("");
    setCodeSent(false);
    setVerificationToken("");
    setCooldown(0);
    setError("");
    setNotice("");
  };

  return (
    <Modal
      title={<span className="inline-flex items-center gap-2"><UserPlus size={18} /> Add New Patient</span>}
      description="Create a patient account after verifying their mobile number."
      submitLabel={saving ? "Creating patient…" : "Create Patient"}
      submitLoading={saving}
      submitDisabled={!verificationToken || !validName || !validPhone || !validEmail || !validAge || !validGender || !validCity || saving}
      onClose={onClose}
      onSubmit={() => void createPatient()}
      className="add-patient-modal w-full max-w-xl"
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="grid gap-1.5 text-xs font-semibold text-slate-700 sm:col-span-2">
          Patient name <span className="text-rose-600">*</span>
            <input autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} maxLength={120} required className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-normal" placeholder="Full name" />
        </label>
        <label className="grid gap-1.5 text-xs font-semibold text-slate-700">
          Mobile number <span className="text-rose-600">*</span>
          <span className="flex gap-2">
            <input autoComplete="tel" inputMode="tel" value={phone} onChange={(event) => phoneChanged(event.target.value)} maxLength={16} required className="min-w-0 flex-1 rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-normal" placeholder="10-digit mobile" />
            <button type="button" className="button button-secondary shrink-0" onClick={() => void sendCode()} disabled={!validPhone || sending || cooldown > 0 || Boolean(verificationToken)} aria-controls="admin-patient-otp-step" aria-expanded={codeSent}>
              <Send size={14} />{sending ? "Sending…" : cooldown > 0 ? `Resend ${cooldown}s` : codeSent ? "Resend OTP" : "Send OTP"}
            </button>
          </span>
        </label>
        <label className="grid gap-1.5 text-xs font-semibold text-slate-700">
          Email address <span className="text-slate-400">(optional)</span>
          <input autoComplete="email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} maxLength={254} className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-normal" placeholder="name@example.com" />
        </label>
        <div
          id="admin-patient-otp-step"
          className={`patient-otp-expansion sm:col-span-2 ${codeSent ? "is-open" : ""}`}
          style={{ height: `${otpStepHeight}px` }}
          aria-hidden={!codeSent}
          aria-live="polite"
        >
          <div ref={otpStepContentRef}>
            {codeSent && (verificationToken ? (
              <p className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-sm font-semibold text-emerald-700">
                <CheckCircle2 size={16} /> Number verified
              </p>
            ) : (
              <div className="grid gap-2 rounded-xl border border-teal-100 bg-teal-50/60 p-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
                <label htmlFor="admin-patient-otp" className="grid gap-1.5 text-xs font-semibold text-slate-700">
                  Six-digit verification code
                  <input id="admin-patient-otp" inputMode="numeric" autoComplete="one-time-code" value={otp} onChange={(event) => setOtp(event.target.value.replace(/\D/g, "").slice(0, 6))} className="w-full max-w-56 rounded-xl border border-slate-200 bg-white px-3 py-2.5 font-mono text-base tracking-[0.25em]" placeholder="••••••" />
                </label>
                <button type="button" className="button button-teal w-full sm:w-auto" onClick={() => void verifyCode()} disabled={!/^\d{6}$/.test(otp) || verifying}>
                  <Phone size={14} />{verifying ? "Verifying…" : "Verify Number"}
                </button>
              </div>
            ))}
          </div>
        </div>
        <label className="grid gap-1.5 text-xs font-semibold text-slate-700">
          Age <span className="text-rose-600">*</span>
          <input type="number" inputMode="numeric" min={1} max={120} value={age} onChange={(event) => setAge(event.target.value)} required className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-normal" placeholder="Age" />
        </label>
        <label className="grid gap-1.5 text-xs font-semibold text-slate-700">
          Gender <span className="text-rose-600">*</span>
          <select value={gender} onChange={(event) => setGender(event.target.value)} required className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-normal">
            <option value="" disabled>Select gender</option><option value="female">Female</option><option value="male">Male</option><option value="other">Other</option>
          </select>
        </label>
        <label className="grid gap-1.5 text-xs font-semibold text-slate-700 sm:col-span-2">
          City <span className="text-rose-600">*</span>
          <input autoComplete="address-level2" value={city} readOnly required aria-describedby="admin-patient-city-note" className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-normal text-slate-600" />
          <span id="admin-patient-city-note" className="text-[11px] font-normal text-slate-500">Jaipur is the only available city for now.</span>
        </label>
      </div>
      {(error || notice) && <p className={`mt-4 text-sm ${error ? "text-rose-700" : "text-slate-600"}`} role={error ? "alert" : "status"} aria-live="polite">{error || notice}</p>}
      {!verificationToken && <p className="mt-3 text-xs leading-5 text-slate-500">Ask the patient to read you the SMS code. The panel does not reveal the code or return it from the API.</p>}
    </Modal>
  );
}
