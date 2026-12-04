"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { Activity, ArrowLeft, CalendarDays, ChevronDown, ClipboardList, Copy, Download, Eye, EyeOff, FileCheck2, FileText, History, LoaderCircle, LockKeyhole, Mail, Pencil, Phone, Pill, Plus, RotateCcw, Search, Share2, ShieldCheck, Trash2, UploadCloud, UserRound, X } from "lucide-react";
import type { AdminPermissionId, Role } from "../../shared/types";
import { Modal } from "../../shared/components/ui";
import { CareArtwork, ImageChoice, dietOptions, routineOptions, type CareProductOption, type CareArt } from "./patient-care-options";
import { FullSizeImageViewer, type ViewerImage } from "../../shared/components/full-size-image-viewer";
import { cachedFetch, TTL_PROFILES } from "../../shared/lib/api-cache";
import { prepareMediaUploadFile } from "../../shared/lib/smart-image-upload";

type Patient = { id: number | string; patient_code?: string; name: string; email?: string; phone?: string; age?: number | null; gender?: string | null; city?: string | null; occupation?: string | null; profile_url?: string | null; platform?: string; created_at?: string; updated_at?: string };
type Assessment = Record<string, unknown> & { id: string | number; reference_no?: string; created_at?: string; scalp_photos?: { file_name?: string; url?: string }[] };
type Medication = { catalog_id?: string; name: string; category?: string; form?: string; dose: string; frequency: string; duration?: string; instructions?: string };
type RoutineStep = { title: string; subtitle?: string; category?: string; time_of_day?: string };
type DietMeal = { type: string; name: string; nutrients?: string; benefit?: string };
type PatientDietSuggestion = { id: string; name: string; frequency: "daily" | "alternate_days" | "weekly"; weekdays?: number[]; start_date: string; assessment_reference?: string; source?: string; active?: boolean };
type Treatment = { id: string | number; reference_no?: string; treatment_name: string; duration?: string; instructions?: string; doctor_name?: string; diagnosis?: string; stage?: string; next_review_date?: string; medications?: Medication[]; routine_steps?: RoutineStep[]; diet_meals?: DietMeal[]; patient_diet_suggestions?: PatientDietSuggestion[]; date?: string; status?: string; updated_at?: string; withdrawn_reason?: string; withdrawn_by?: string };
type Report = { id: string; notification_delivery?: { inboxCreated?: boolean; pushSent?: number; pushFailed?: number; pushStatus?: "sent" | "failed" | "no_devices" | "unavailable" | "not_created" }; title: string; file_name: string; mime_type: string; format: string; bytes: number; stored_bytes?: number; compressed?: boolean; uploaded_by?: string; visibility?: "Private" | "Shared"; scanning_status?: "not_scanned" | "clean" | "infected" | "failed" | string; shared_at?: string | null; deleted_at?: string | null; purge_after?: string | null; visibility_history?: { action?: "uploaded" | "shared" | "hidden" | "archived" | "restored"; visibility: "Private" | "Shared"; changed_by?: string; changed_at?: string | null; patient_consent_confirmed?: boolean }[]; created_at: string };
type PatientActivity = { id: string; type: string; title: string; summary?: string; actor?: string; occurred_at: string };
type PatientAppointment = { id: string; starts_at: string; reason?: string; status: string; opd_token?: string; consultation_fee?: number; payment_status?: string; payment_method?: string };
type ProgressCheckIn = { id: string; date: string; scalp_region?: string; shedding_level?: string; notes?: string; density_rating?: number; is_doctor_reviewed?: boolean; doctor_note?: string; photos?: { angle?: string; url?: string; file_name?: string; mime_type?: string; bytes?: number }[] };
type PatientDetails = { patient: Patient; assessments: Assessment[]; treatments: Treatment[]; reports: Report[]; appointments: PatientAppointment[]; activity: PatientActivity[]; progressCheckIns: ProgressCheckIn[] };

const profileFields = [
  { key: "name", label: "Full name", type: "text" },
  { key: "age", label: "Age", type: "number" },
  { key: "gender", label: "Gender", type: "text" },
  { key: "city", label: "City", type: "text" },
  { key: "occupation", label: "Occupation", type: "text" },
] as const;

const assessmentFields: { key: string; label: string }[] = [
  { key: "hair_fall_start", label: "Hair fall started" }, { key: "hair_fall_pattern", label: "Pattern noticed" },
  { key: "duration", label: "Hair loss duration" },
  { key: "daily_hair_fall", label: "Daily hair fall" }, { key: "hair_fall_increasing", label: "Increasing recently" },
  { key: "dandruff", label: "Dandruff" }, { key: "scalp_condition", label: "Scalp condition" },
  { key: "scalp_symptoms", label: "Scalp symptoms" }, { key: "hair_type", label: "Hair type" },
  { key: "medical_conditions", label: "Medical conditions" }, { key: "recent_events", label: "Recent events" },
  { key: "allergy_status", label: "Allergy status" }, { key: "allergy_details", label: "Known allergies" },
  { key: "current_medications_status", label: "Current medicines status" }, { key: "current_medications", label: "Current medicines & supplements" },
  { key: "stress_level", label: "Stress level" }, { key: "gut_health", label: "Gut health" }, { key: "sleep_quality", label: "Sleep" },
  { key: "diet_type", label: "Diet" }, { key: "protein_intake", label: "Protein intake" },
  { key: "family_history", label: "Family history" }, { key: "have_taken_treatment", label: "Prior treatment" },
  { key: "previous_treatments", label: "Previous treatments" }, { key: "treatment_results", label: "Previous results" },
  { key: "main_concern", label: "Main concern" }, { key: "looking_for", label: "Looking for" },
  { key: "hair_loss_stage", label: "Hair loss stage" },
];

function messageFrom(result: unknown, fallback: string) {
  return result && typeof result === "object" && "message" in result && typeof result.message === "string" ? result.message : fallback;
}
function getStageImage(stageStr?: unknown): { src: string; label: string } | null {
  if (!stageStr || typeof stageStr !== "string") return null;
  const s = stageStr.toLowerCase();
  if (s.includes("stage 1") || s.includes("stage1")) {
    return { src: "/images/hair_assessment/stage_1.png", label: "Stage 1 — Minimal Hairline Thinning" };
  }
  if (s.includes("stage 2") || s.includes("stage2")) {
    return { src: "/images/hair_assessment/stage_2.png", label: "Stage 2 — Receding Hairline & Temples" };
  }
  if (s.includes("stage 3") || s.includes("stage3")) {
    return { src: "/images/hair_assessment/stage_3.png", label: "Stage 3 — Deep Frontal Receding & Crown Thinning" };
  }
  if (s.includes("stage 4") || s.includes("stage4")) {
    return { src: "/images/hair_assessment/stage_4.png", label: "Stage 4 — Extensive Crown & Frontal Loss" };
  }
  if (s.includes("stage 5") || s.includes("stage5")) {
    return { src: "/images/hair_assessment/stage_5.png", label: "Stage 5 — Advanced Follicular Miniaturization" };
  }
  if (s.includes("patchy") || s.includes("areata")) {
    return { src: "/images/hair_assessment/patchy_loss.png", label: "Patchy Hair Loss (Alopecia Areata Pattern)" };
  }
  if (s.includes("shedding") || s.includes("telogen") || s.includes("fall")) {
    return { src: "/images/hair_assessment/hair_fall.png", label: "Diffuse Hair Shedding / Fall" };
  }
  return null;
}
function displayValue(value: unknown) {
  if (Array.isArray(value)) return value.map((item) => String(item)).join(", ") || "Not provided";
  if (typeof value === "string" && value.trim()) return value;
  if (typeof value === "number") return String(value);
  if (typeof value === "boolean") return value ? "Yes" : "No";
  return "Not provided";
}
function hasValue(value: unknown) { return value !== null && value !== undefined && value !== "" && (!Array.isArray(value) || value.length > 0); }
function formatDate(value?: string) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat("en-IN", { dateStyle: "medium" }).format(date);
}
function isRecord(value: unknown): value is Record<string, unknown> { return Boolean(value && typeof value === "object"); }

export function PatientDetailPage({ patientId, role, permissions, onToast, onAudit, onBack }: { patientId: string; role: Role; permissions: AdminPermissionId[]; onToast: (message: string) => void; onAudit: (action: string, target: string) => void; onBack?: () => void }) {
  const router = useRouter();
  const [details, setDetails] = useState<PatientDetails | null>(null);
  const [pageNow, setPageNow] = useState<number | null>(null);
  const [loadState, setLoadState] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState("");
  const [profile, setProfile] = useState<Partial<Patient>>({});
  const [editOpen, setEditOpen] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileValidationAttempted, setProfileValidationAttempted] = useState(false);
  const [selectedAssessment, setSelectedAssessment] = useState("");
  const [viewedAssessmentId, setViewedAssessmentId] = useState("");
  const [treatmentOpen, setTreatmentOpen] = useState(false);
  const [routineOpen, setRoutineOpen] = useState(false);
  const [dietOpen, setDietOpen] = useState(false);
  const [medicineSearch, setMedicineSearch] = useState("");
  const [routineSearch, setRoutineSearch] = useState("");
  const [dietSearch, setDietSearch] = useState("");
  const [treatmentInstructions, setTreatmentInstructions] = useState("");
  const [doctorName, setDoctorName] = useState("");
  const [nextReviewDate, setNextReviewDate] = useState("");
  const [safetyReviewed, setSafetyReviewed] = useState(false);
  const [medications, setMedications] = useState<Medication[]>([]);
  const [selectedRoutineIds, setSelectedRoutineIds] = useState<string[]>([]);
  const [customRoutineSteps, setCustomRoutineSteps] = useState<RoutineStep[]>([]);
  const [selectedDietIds, setSelectedDietIds] = useState<string[]>([]);
  const [customDietMeals, setCustomDietMeals] = useState<DietMeal[]>([]);
  const [dietScheduleEditor, setDietScheduleEditor] = useState<Treatment | null>(null);
  const [dietScheduleOpen, setDietScheduleOpen] = useState(false);
  const [editingFoodId, setEditingFoodId] = useState<string | null>(null);
  const [foodName, setFoodName] = useState("");
  const [foodFrequency, setFoodFrequency] = useState<PatientDietSuggestion["frequency"]>("daily");
  const [foodWeekdays, setFoodWeekdays] = useState<number[]>([1, 3, 5]);
  const [savingCare, setSavingCare] = useState(false);
  const [editingCarePlan, setEditingCarePlan] = useState<Treatment | null>(null);
  const [withdrawalTarget, setWithdrawalTarget] = useState<Treatment | null>(null);
  const [withdrawalReason, setWithdrawalReason] = useState("");
  const [reportOpen, setReportOpen] = useState(false);
  const [reportTitle, setReportTitle] = useState("");
  const [shareReportOnUpload, setShareReportOnUpload] = useState(false);
  const [uploadConsentConfirmed, setUploadConsentConfirmed] = useState(false);
  const [reportFile, setReportFile] = useState<File | null>(null);
  const [uploadingReport, setUploadingReport] = useState(false);
  const [downloadingReport, setDownloadingReport] = useState<string | null>(null);
  const [updatingReportVisibility, setUpdatingReportVisibility] = useState<string | null>(null);
  const [deletingReport, setDeletingReport] = useState<string | null>(null);
  const [reportToDelete, setReportToDelete] = useState<Report | null>(null);
  const [reportToConfirmVisibility, setReportToConfirmVisibility] = useState<Report | null>(null);
  const [patientConsentConfirmed, setPatientConsentConfirmed] = useState(false);
  const [archivedReports, setArchivedReports] = useState<Report[]>([]);
  const [restoringReport, setRestoringReport] = useState<string | null>(null);
  const [reportPreview, setReportPreview] = useState<{ report: Report; url: string } | null>(null);
  const [imageToView, setImageToView] = useState<ViewerImage | null>(null);
  const [previewingReport, setPreviewingReport] = useState<string | null>(null);
  const [photoToDelete, setPhotoToDelete] = useState<{ assessmentId: string; photoIndex: number; fileName: string } | null>(null);
  const [deletingScalpPhoto, setDeletingScalpPhoto] = useState<string | null>(null);
  const [reviewingCheckIn, setReviewingCheckIn] = useState<ProgressCheckIn | null>(null);
  const [reviewNote, setReviewNote] = useState("");
  const [savingReview, setSavingReview] = useState(false);
  const [liveProducts, setLiveProducts] = useState<CareProductOption[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState("");
  const [reloadCatalog, setReloadCatalog] = useState(0);
  const canWrite = role === "super-admin";
  const canEditPatients = canWrite || permissions.includes("patients.edit");
  const canEditCarePlans = canWrite || permissions.includes("care-plans.edit");
  const canReviewProgress = canWrite || permissions.includes("progress.review") || permissions.includes("care-plans.edit");
  const canUploadReports = canWrite || permissions.includes("documents.upload") || permissions.includes("reports.approve") || permissions.includes("hair-tests.upload");
  const canShareReports = canWrite || permissions.includes("documents.share") || permissions.includes("reports.share");

  useEffect(() => {
    const controller = new AbortController();
    cachedFetch("/api/admin/products", { signal: controller.signal }, TTL_PROFILES.products)
      .then(async (res) => {
        if (!res.ok) throw new Error("The product catalog could not be loaded.");
        const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
        const data = json.data;
        const payload = data && typeof data === "object" && !Array.isArray(data)
          ? data as Record<string, unknown>
          : {};
        const items = Array.isArray(payload.items) ? payload.items : Array.isArray(data) ? data : [];
        if (!Array.isArray(items)) throw new Error("The product catalog response is invalid.");
        const mapped: CareProductOption[] = items
          .filter((p: unknown): p is Record<string, unknown> => Boolean(p) && typeof p === "object")
          .filter((p: Record<string, unknown>) => p.status == null || String(p.status).toLowerCase() === "active")
          .map((p: Record<string, unknown>) => {
            const cat = String(p.category || p.type || "").trim();
            const name = String(p.name || p.title || "").trim();
            const form = String(p.form || p.dosage_form || cat).trim();
            const nameLower = name.toLowerCase();
            const art: CareArt = nameLower.includes("shampoo") ? "shampoo" : nameLower.includes("supplement") || nameLower.includes("tablet") || nameLower.includes("capsule") ? "supplement" : nameLower.includes("roller") ? "roller" : nameLower.includes("conditioner") ? "conditioner" : "serum";
            return { id: String(p.id || p._id || p.sku || ""), name, category: cat, form, art };
          })
          .filter((product: CareProductOption) => Boolean(product.id && product.name));
        if (!controller.signal.aborted) {
          setLiveProducts(mapped);
          setCatalogError("");
          setCatalogLoading(false);
        }
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setCatalogError(error instanceof Error ? error.message : "The product catalog could not be loaded.");
          setCatalogLoading(false);
        }
      });
    return () => controller.abort();
  }, [reloadCatalog]);

  const loadPatient = useCallback(async (signal?: AbortSignal) => {
    setLoadState("loading");
    setError("");
    try {
      const response = await fetch(`/api/admin/users/${encodeURIComponent(patientId)}`, { cache: "no-store", signal });
      const result: unknown = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(messageFrom(result, "Patient details could not be loaded."));
      const data = isRecord(result) && isRecord(result.data) ? result.data : null;
      if (!data || !isRecord(data.patient)) throw new Error("The patient record is incomplete.");
      const next: PatientDetails = {
        patient: data.patient as Patient,
        assessments: Array.isArray(data.assessments) ? [...data.assessments as Assessment[]].sort((a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime()) : [],
        treatments: Array.isArray(data.treatments) ? data.treatments as Treatment[] : [],
        reports: Array.isArray(data.reports) ? data.reports as Report[] : [],
        appointments: Array.isArray(data.appointments) ? data.appointments as PatientAppointment[] : [],
        activity: Array.isArray(data.activity) ? data.activity as PatientActivity[] : [],
        progressCheckIns: Array.isArray(data.progress_checkins) ? data.progress_checkins as ProgressCheckIn[] : [],
      };
      setDetails(next);
      setArchivedReports(Array.isArray(data.archived_reports) ? data.archived_reports as Report[] : []);
      setProfile(next.patient);
      setSelectedAssessment((current) => current || String(next.assessments[0]?.reference_no ?? ""));
      setViewedAssessmentId((current) => current || String(next.assessments[0]?.id ?? ""));
      setLoadState("ready");
    } catch (cause) {
      if (signal?.aborted) return;
      setError(cause instanceof Error ? cause.message : "Patient details could not be loaded.");
      setLoadState("error");
    }
  }, [patientId]);

  useEffect(() => {
    const timer = window.setTimeout(() => setPageNow(Date.now()), 0);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => { void loadPatient(controller.signal); }, 0);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [loadPatient]);

  const saveProfile = async () => {
    if (!canEditPatients || !details) return;
    setProfileValidationAttempted(true);
    if (!String(profile.name ?? "").trim()) {
      onToast("Patient name is required.");
      return;
    }
    const rawAge = profile.age == null ? "" : String(profile.age).trim();
    let parsedAge: number | null = null;
    if (rawAge !== "") {
      parsedAge = Number(rawAge);
      if (!Number.isInteger(parsedAge) || parsedAge < 1 || parsedAge > 120) {
        onToast("Enter a valid patient age between 1 and 120.");
        return;
      }
    }
    setSavingProfile(true);
    try {
      const body = { name: String(profile.name).trim(), age: parsedAge, gender: profile.gender || null, city: profile.city || null, occupation: profile.occupation || null };
      const response = await fetch(`/api/admin/users/${encodeURIComponent(patientId)}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), cache: "no-store" });
      const result: unknown = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(messageFrom(result, "Patient profile could not be saved."));
      const updated = isRecord(result) && isRecord(result.data) ? result.data as unknown as Partial<Patient> : body;
      setDetails((current) => current ? { ...current, patient: { ...current.patient, ...updated } } : current);
      setProfile((current) => ({ ...current, ...updated }));
      setEditOpen(false);
      onAudit("updated patient profile", `Patient ${patientId}`);
      onToast("Patient profile updated.");
    } catch (cause) {
      onToast(cause instanceof Error ? cause.message : "Patient profile could not be saved.");
    } finally { setSavingProfile(false); }
  };

  const openTreatmentBuilder = () => {
    setEditingCarePlan(null);
    setMedicineSearch("");
    setMedications([]);
    setTreatmentInstructions("");
    setDoctorName("Dr. Jai Bansal");
    setNextReviewDate("");
    setSafetyReviewed(false);
    setTreatmentOpen(true);
  };

  const openRoutineBuilder = (plan?: Treatment) => {
    setRoutineSearch("");
    setEditingCarePlan(plan ?? null);
    const steps = plan?.routine_steps ?? [];
    setSelectedRoutineIds(routineOptions.filter((option) => steps.some((step) => step.title === option.title)).map((option) => option.id));
    setCustomRoutineSteps(steps.filter((step) => !routineOptions.some((option) => step.title === option.title)).map((step) => ({ ...step })));
    setRoutineOpen(true);
  };

  const openDietBuilder = (plan?: Treatment) => {
    setDietSearch("");
    setEditingCarePlan(plan ?? null);
    const meals = plan?.diet_meals ?? [];
    setSelectedDietIds(dietOptions.filter((option) => meals.some((meal) => meal.name === option.name && meal.type === option.type)).map((option) => option.id));
    setCustomDietMeals(meals.filter((meal) => !dietOptions.some((option) => meal.name === option.name && meal.type === option.type)).map((meal) => ({ ...meal })));
    setDietOpen(true);
  };

  const saveCareSuggestion = async (kind: "medicine" | "routine" | "diet", payload: Partial<Pick<Treatment, "treatment_name" | "duration" | "instructions" | "doctor_name" | "next_review_date" | "medications" | "routine_steps" | "diet_meals">>) => {
    if (!canEditCarePlans || !selectedAssessment) {
      onToast("Select a patient assessment before adding a suggestion.");
      return;
    }
    setSavingCare(true);
    try {
      const editing = editingCarePlan;
      const url = editing ? `/api/admin/treatments/${encodeURIComponent(String(editing.id))}` : "/api/admin/treatments";
      const body = editing
        ? payload
        : { reference_no: selectedAssessment, treatment_name: payload.treatment_name, duration: payload.duration || "", instructions: payload.instructions || "", doctor_name: payload.doctor_name || "", next_review_date: payload.next_review_date || "", medications: payload.medications || [], routine_steps: payload.routine_steps || [], diet_meals: payload.diet_meals || [] };
      const response = await fetch(url, { method: editing ? "PATCH" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), cache: "no-store" });
      const result: unknown = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(messageFrom(result, "Suggestion could not be saved."));
      const data = isRecord(result) && isRecord(result.data) ? result.data : null;
      if (data) setDetails((current) => current ? { ...current, treatments: editing ? current.treatments.map((item) => String(item.id) === String(editing.id) ? { ...item, ...data } as unknown as Treatment : item) : [data as unknown as Treatment, ...current.treatments] } : current);
      if (kind === "medicine") setTreatmentOpen(false);
      if (kind === "routine") setRoutineOpen(false);
      if (kind === "diet") setDietOpen(false);
      const action = editing ? "updated care plan" : kind === "medicine" ? "added medication suggestion" : kind === "routine" ? "added routine suggestion" : "added diet suggestion";
      const message = editing ? "Care plan updated." : kind === "medicine" ? "Medication suggestion saved." : kind === "routine" ? "Routine suggestions saved." : "Diet suggestions saved.";
      onAudit(action, `Patient ${patientId} · ${selectedAssessment}`);
      onToast(message);
      setEditingCarePlan(null);
    } catch (cause) {
      onToast(cause instanceof Error ? cause.message : "Suggestion could not be saved.");
    } finally { setSavingCare(false); }
  };

  const savePatientFoodSchedule = async (removeId?: string, target: Treatment | null = dietScheduleEditor, editingId: string | null = editingFoodId) => {
    const assessmentReference = target?.reference_no || selectedAssessment;
    if (!canEditCarePlans || !assessmentReference || !details) {
      return;
    }
    const existing = target?.patient_diet_suggestions ?? [];
    const editing = editingId ? existing.find((item) => item.id === editingId) : undefined;
    const id = editing?.id ?? `admin_${crypto.randomUUID()}`;
    const next = existing.filter((item) => item.id !== (removeId ?? editingId));
    if (!removeId) next.push({
      id, name: foodName.trim(), frequency: foodFrequency,
      weekdays: foodFrequency === "weekly" ? foodWeekdays : [],
      start_date: editing?.start_date ?? new Date().toISOString().slice(0, 10),
      assessment_reference: assessmentReference, source: "assessment_ai", active: true,
    });
    if (!removeId && (!foodName.trim() || (foodFrequency === "weekly" && foodWeekdays.length === 0))) return;
    setSavingCare(true);
    try {
      const treatment = target;
      const response = await fetch(treatment ? `/api/admin/treatments/${encodeURIComponent(String(treatment.id))}` : "/api/admin/treatments", {
        method: treatment ? "PATCH" : "POST", headers: { "Content-Type": "application/json" }, cache: "no-store",
        body: JSON.stringify(treatment ? { patient_diet_suggestions: next } : {
          reference_no: assessmentReference, treatment_name: "Patient food schedule", patient_diet_suggestions: next,
          medications: [], routine_steps: [], diet_meals: [],
        }),
      });
      const result: unknown = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(messageFrom(result, "Food schedule could not be saved."));
      const data = isRecord(result) && isRecord(result.data) ? result.data as unknown as Treatment : null;
      if (data) setDetails((current) => current ? { ...current, treatments: treatment ? current.treatments.map((item) => String(item.id) === String(treatment.id) ? { ...item, ...data } : item) : [data, ...current.treatments] } : current);
      onAudit(removeId ? "removed patient food schedule item" : editing ? "updated patient food schedule item" : "added patient food schedule item", `Patient ${patientId} · ${assessmentReference}`);
      onToast(removeId ? "Food item removed." : "Food schedule saved.");
      setDietScheduleEditor(null); setDietScheduleOpen(false); setEditingFoodId(null); setFoodName("");
    } catch (cause) {
      onToast(cause instanceof Error ? cause.message : "Food schedule could not be saved.");
    } finally { setSavingCare(false); }
  };

  const withdrawCarePlan = async () => {
    if (!withdrawalTarget || !canEditCarePlans) return;
    if (withdrawalReason.trim().length < 5) {
      onToast("Add a short reason before withdrawing this plan.");
      return;
    }
    setSavingCare(true);
    try {
      const response = await fetch(`/api/admin/treatments/${encodeURIComponent(String(withdrawalTarget.id))}/withdraw`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: withdrawalReason.trim() }),
        cache: "no-store",
      });
      const result: unknown = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(messageFrom(result, "Care plan could not be withdrawn."));
      const data = isRecord(result) && isRecord(result.data) ? result.data as unknown as Treatment : null;
      if (data) setDetails((current) => current ? { ...current, treatments: current.treatments.map((item) => String(item.id) === String(withdrawalTarget.id) ? { ...item, ...data } : item) } : current);
      onAudit("withdrew care plan", `Patient ${patientId} · ${withdrawalTarget.id}`);
      onToast("Care plan withdrawn. Its history is retained.");
      setWithdrawalTarget(null);
      setWithdrawalReason("");
    } catch (cause) {
      onToast(cause instanceof Error ? cause.message : "Care plan could not be withdrawn.");
    } finally {
      setSavingCare(false);
    }
  };

  const submitMedicationSuggestion = () => {
    if (!safetyReviewed) {
      onToast("Review and confirm the patient's medication safety details first.");
      return;
    }
    if (!medications.length || medications.some((medicine) => !medicine.name.trim() || !medicine.dose.trim() || !medicine.frequency.trim())) {
      onToast("Select a care item and complete its dose and frequency.");
      return;
    }
    const names = medications.map((medicine) => medicine.name).slice(0, 2).join(" + ");
    void saveCareSuggestion("medicine", { treatment_name: `Medication plan · ${names}`.slice(0, 160), medications, instructions: treatmentInstructions.trim(), doctor_name: doctorName.trim(), next_review_date: nextReviewDate });
  };

  const submitRoutineSuggestion = () => {
    const routineSteps = [...routineOptions.filter((step) => selectedRoutineIds.includes(step.id)), ...customRoutineSteps]
      .map(({ title, subtitle = "", category = "", time_of_day = "" }) => ({ title, subtitle, category, time_of_day }));
    if (!routineSteps.length) {
      onToast("Select a routine option or add a custom routine step.");
      return;
    }
    const invalidIndex = customRoutineSteps.findIndex((step) => !step.title.trim());
    if (invalidIndex !== -1) {
      onToast("Complete the title for each custom routine step.");
      document.getElementById(`custom-routine-title-${invalidIndex}`)?.focus();
      return;
    }
    void saveCareSuggestion("routine", { treatment_name: "Daily routine suggestion", routine_steps: routineSteps, doctor_name: doctorName.trim() });
  };

  const submitDietSuggestion = () => {
    const dietMeals = [...dietOptions.filter((meal) => selectedDietIds.includes(meal.id)), ...customDietMeals]
      .map(({ type, name, nutrients = "", benefit = "" }) => ({ type, name, nutrients, benefit }));
    if (!dietMeals.length) {
      onToast("Select a meal suggestion or add a custom meal.");
      return;
    }
    const invalidIndex = customDietMeals.findIndex((meal) => !meal.name.trim());
    if (invalidIndex !== -1) {
      onToast("Complete the meal name for each custom meal.");
      document.getElementById(`custom-diet-name-${invalidIndex}`)?.focus();
      return;
    }
    void saveCareSuggestion("diet", { treatment_name: "Diet suggestion", diet_meals: dietMeals, doctor_name: doctorName.trim() });
  };

  const uploadReport = async () => {
    if (!canUploadReports) {
      onToast("Your account does not have permission to upload patient reports.");
      return;
    }
    if (!reportTitle.trim()) {
      onToast("Enter a report name before uploading.");
      return;
    }
    if (!reportFile) {
      onToast("Choose a report file before uploading.");
      return;
    }
    if (shareReportOnUpload && !canShareReports) {
      onToast("Your account does not have permission to share patient reports.");
      return;
    }
    if (shareReportOnUpload && !uploadConsentConfirmed) {
      onToast("Confirm patient consent before sharing this report.");
      return;
    }
    setUploadingReport(true);
    try {
      const uploadFile = await prepareMediaUploadFile(reportFile);
      const body = new FormData();
      body.set("title", reportTitle.trim());
      body.set("file", uploadFile, uploadFile.name);
      if (shareReportOnUpload) {
        body.set("visibility", "Shared");
        body.set("patient_consent_confirmed", "true");
      }
      const response = await fetch(`/api/admin/users/${encodeURIComponent(patientId)}/reports`, { method: "POST", body, cache: "no-store" });
      const result: unknown = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(messageFrom(result, "Report upload failed."));
      const data = isRecord(result) && isRecord(result.data) ? result.data as unknown as Report : null;
      if (data) setDetails((current) => current ? { ...current, reports: [data, ...current.reports] } : current);
      setReportTitle(""); setReportFile(null);
      setShareReportOnUpload(false); setUploadConsentConfirmed(false);
      setReportOpen(false);
      const input = document.getElementById("patient-report-file") as HTMLInputElement | null; if (input) input.value = "";
      onAudit("uploaded patient report", `Patient ${patientId}`);
      const saved = data?.compressed && data.bytes > 0 && data.stored_bytes && data.stored_bytes < data.bytes
        ? ` Lossless storage saved ${Math.round((1 - data.stored_bytes / data.bytes) * 100)}%.`
        : "";
      const delivery = data?.notification_delivery;
      const notificationMessage = delivery?.inboxCreated
        ? delivery.pushStatus === "sent"
          ? `In-app notification saved and push sent to ${delivery.pushSent} device${delivery.pushSent === 1 ? "" : "s"}.`
          : delivery.pushStatus === "failed"
            ? `In-app notification saved, but push delivery failed for ${delivery.pushFailed} device${delivery.pushFailed === 1 ? "" : "s"}.`
            : delivery.pushStatus === "no_devices"
              ? "In-app notification saved; no push-enabled device is registered."
              : "In-app notification saved; push delivery status is unavailable."
        : "Report shared, but its in-app notification could not be saved.";
      onToast(shareReportOnUpload
        ? `Report uploaded and shared. ${notificationMessage}${saved}`
        : `Report uploaded privately.${saved} Share it with the patient when it is ready.`);
    } catch (cause) {
      onToast(cause instanceof Error ? cause.message : "Report upload failed.");
    } finally { setUploadingReport(false); }
  };

  const downloadReport = async (report: Report) => {
    setDownloadingReport(report.id);
    try {
      const response = await fetch(`/api/admin/users/${encodeURIComponent(patientId)}/reports/${encodeURIComponent(report.id)}/download`, { cache: "no-store" });
      const result: unknown = await response.json().catch(() => ({}));
      if (!response.ok || !isRecord(result) || !isRecord(result.data) || typeof result.data.url !== "string") throw new Error(messageFrom(result, "Report download could not be prepared."));
      const link = document.createElement("a"); link.href = result.data.url; link.target = "_blank"; link.rel = "noopener noreferrer"; link.click();
    } catch (cause) { onToast(cause instanceof Error ? cause.message : "Report download could not be prepared."); }
    finally { setDownloadingReport(null); }
  };

  const previewPatientReport = async (report: Report) => {
    setPreviewingReport(report.id);
    try {
      const response = await fetch(`/api/admin/users/${encodeURIComponent(patientId)}/reports/${encodeURIComponent(report.id)}/download?inline=true`, { cache: "no-store" });
      const result: unknown = await response.json().catch(() => ({}));
      if (!response.ok || !isRecord(result) || !isRecord(result.data) || typeof result.data.url !== "string") throw new Error(messageFrom(result, "Report preview could not be prepared."));
      if (report.mime_type.startsWith("image/")) {
        const downloadResponse = await fetch(`/api/admin/users/${encodeURIComponent(patientId)}/reports/${encodeURIComponent(report.id)}/download`, { cache: "no-store" });
        const downloadResult: unknown = await downloadResponse.json().catch(() => ({}));
        const downloadHref = downloadResponse.ok && isRecord(downloadResult) && isRecord(downloadResult.data) && typeof downloadResult.data.url === "string" ? downloadResult.data.url : undefined;
        setImageToView({ src: result.data.url, alt: report.title, fileName: report.file_name, caption: "Patient report", downloadHref });
      } else {
        setReportPreview({ report, url: result.data.url });
      }
    } catch (cause) { onToast(cause instanceof Error ? cause.message : "Report preview could not be prepared."); }
    finally { setPreviewingReport(null); }
  };

  const removePatientReport = async (report: Report) => {
    if (!canWrite) return;
    setDeletingReport(report.id);
    try {
      const response = await fetch(`/api/admin/users/${encodeURIComponent(patientId)}/reports/${encodeURIComponent(report.id)}`, { method: "DELETE", cache: "no-store" });
      const result: unknown = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(messageFrom(result, "Report could not be removed."));
      setDetails((current) => current ? { ...current, reports: current.reports.filter((item) => item.id !== report.id) } : current);
      const archived = isRecord(result) && isRecord(result.data) ? result.data as unknown as Report : null;
      if (archived) setArchivedReports((current) => [archived, ...current.filter((item) => item.id !== archived.id)]);
      setReportPreview((current) => current?.report.id === report.id ? null : current);
      setReportToDelete(null);
      onAudit("archived patient report for 30 days", `${patient.patient_code || patientId} · ${report.title}`);
      onToast("Report archived. A Super Admin can restore it within 30 days.");
    } catch (cause) {
      onToast(cause instanceof Error ? cause.message : "Report could not be removed.");
    } finally { setDeletingReport(null); }
  };

  const restorePatientReport = async (report: Report) => {
    if (!canWrite) return;
    setRestoringReport(report.id);
    try {
      const response = await fetch(`/api/admin/users/${encodeURIComponent(patientId)}/reports/${encodeURIComponent(report.id)}/restore`, { method: "POST", cache: "no-store" });
      const result: unknown = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(messageFrom(result, "Report could not be restored."));
      const restored = isRecord(result) && isRecord(result.data) ? result.data as unknown as Report : null;
      if (!restored) throw new Error("The restored report response was incomplete.");
      setDetails((current) => current ? { ...current, reports: [restored, ...current.reports.filter((item) => item.id !== restored.id)] } : current);
      setArchivedReports((current) => current.filter((item) => item.id !== restored.id));
      onAudit("restored archived patient report", `${patient.patient_code || patientId} · ${report.title}`);
      onToast("Report restored as private. Share it again if the patient should see it.");
    } catch (cause) {
      onToast(cause instanceof Error ? cause.message : "Report could not be restored.");
    } finally { setRestoringReport(null); }
  };

  const removePatientScalpPhoto = async (target: { assessmentId: string; photoIndex: number; fileName: string }) => {
    if (!canWrite || !viewedAssessment) return;
    const removalKey = `${target.assessmentId}:${target.photoIndex}`;
    setDeletingScalpPhoto(removalKey);
    try {
      const response = await fetch(`/api/admin/users/${encodeURIComponent(patientId)}/assessments/${encodeURIComponent(target.assessmentId)}/photos/${target.photoIndex}`, { method: "DELETE", cache: "no-store" });
      const result: unknown = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(messageFrom(result, "Scalp photo could not be removed."));
      setDetails((current) => current ? { ...current, assessments: current.assessments.map((assessment) => String(assessment.id) === target.assessmentId ? { ...assessment, scalp_photos: (assessment.scalp_photos ?? []).filter((_, index) => index !== target.photoIndex) } : assessment) } : current);
      setPhotoToDelete(null);
      onAudit("deleted patient scalp photo and stored file", `${patient.patient_code || patientId} · ${target.fileName}`);
      onToast("Scalp photo and stored file removed.");
    } catch (cause) {
      onToast(cause instanceof Error ? cause.message : "Scalp photo could not be removed.");
    } finally { setDeletingScalpPhoto(null); }
  };

  const submitCheckInReview = async () => {
    if (!reviewingCheckIn || !canReviewProgress) return;
    if (!reviewNote.trim()) {
      onToast("Enter a clinician observation before saving.");
      return;
    }
    setSavingReview(true);
    try {
      const response = await fetch(`/api/admin/users/${encodeURIComponent(patientId)}/progress-checkins/${encodeURIComponent(reviewingCheckIn.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ doctor_note: reviewNote.trim(), is_doctor_reviewed: true }),
        cache: "no-store",
      });
      const result: unknown = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(messageFrom(result, "Could not save clinician review."));
      onToast("Progress check-in review saved.");
      onAudit("reviewed patient progress check-in", `${patient.patient_code || patientId} · Check-in ${reviewingCheckIn.id}`);
      setReviewingCheckIn(null);
      await loadPatient();
    } catch (cause) {
      onToast(cause instanceof Error ? cause.message : "Could not save clinician review.");
    } finally {
      setSavingReview(false);
    }
  };

  const updateReportVisibility = async (report: Report) => {
    if (!canWrite) return;
    const visibility = report.visibility === "Shared" ? "Private" : "Shared";
    setUpdatingReportVisibility(report.id);
    try {
      const response = await fetch(`/api/admin/users/${encodeURIComponent(patientId)}/reports/${encodeURIComponent(report.id)}/visibility`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ visibility, ...(visibility === "Shared" ? { patient_consent_confirmed: patientConsentConfirmed } : {}) }),
        cache: "no-store",
      });
      const result: unknown = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(messageFrom(result, "Report visibility could not be updated."));
      const data: Report = isRecord(result) && isRecord(result.data) ? result.data as unknown as Report : { ...report, visibility };
      setDetails((current) => current ? { ...current, reports: current.reports.map((item) => item.id === report.id ? { ...item, ...data } : item) } : current);
      const action = visibility === "Shared" ? "shared patient report" : "hid patient report";
      onAudit(action, `Patient ${patientId} · ${report.title}`);
      onToast(visibility === "Shared" ? "Report is now visible to the patient." : "Report is now hidden from the patient.");
      setPatientConsentConfirmed(false);
      setReportToConfirmVisibility(null);
    } catch (cause) {
      onToast(cause instanceof Error ? cause.message : "Report visibility could not be updated.");
    } finally {
      setUpdatingReportVisibility(null);
    }
  };

  if (loadState === "loading") return <div className="page-wrap w-full min-w-0"><div className="card flex min-h-64 items-center justify-center gap-3 text-sm text-slate-500"><LoaderCircle className="animate-spin" size={18} />Loading patient record…</div></div>;
  if (loadState === "error" || !details) return <div className="page-wrap w-full min-w-0"><div className="card border border-rose-200 bg-rose-50 p-5 text-sm text-rose-800" role="alert">{error}<button className="button button-secondary ml-3" onClick={() => void loadPatient()}>Retry</button></div></div>;

  const patient = details.patient;
  const patientCode = patient.patient_code || String(patient.id);
  const initials = patient.name.split(/\s+/).map((part) => part[0] || "").join("").slice(0, 2).toUpperCase();
  const viewedAssessment = details.assessments.find((assessment) => String(assessment.id) === viewedAssessmentId) ?? details.assessments[0];
  const medicationSafetyAssessment = details.assessments.find((assessment) => String(assessment.reference_no ?? "") === selectedAssessment);
  const assessmentAnswers = assessmentFields.filter(({ key }) => hasValue(viewedAssessment?.[key]));
  const assessmentProfile = [{ key: "full_name", label: "Name" }, { key: "email", label: "Email" }, { key: "phone", label: "Phone" }, { key: "age", label: "Age" }, { key: "gender", label: "Gender" }, { key: "city", label: "City" }, { key: "occupation", label: "Occupation" }].filter(({ key }) => hasValue(viewedAssessment?.[key]));
  const savedRoutineSteps = details.treatments.flatMap((treatment) => (treatment.routine_steps ?? []).map((step, index) => ({ treatment, step, index })));
  const savedDietMeals = details.treatments.flatMap((treatment) => (treatment.diet_meals ?? []).map((meal, index) => ({ treatment, meal, index })));
  const savedPatientFoodSuggestions = details.treatments.filter((treatment) => treatment.status !== "withdrawn").flatMap((treatment) => (treatment.patient_diet_suggestions ?? []).map((suggestion) => ({ treatment, suggestion })));
  const recentActivity = [...details.activity].sort((a, b) => new Date(b.occurred_at).getTime() - new Date(a.occurred_at).getTime()).slice(0, 20);
  const productOptions = liveProducts;
  const filteredMedicineOptions = productOptions.filter((option) => [option.name, option.category, option.form].join(" ").toLowerCase().includes(medicineSearch.trim().toLowerCase()));
  const filteredRoutineOptions = routineOptions.filter((option) => [option.title, option.subtitle, option.category, option.time_of_day].join(" ").toLowerCase().includes(routineSearch.trim().toLowerCase()));
  const filteredDietOptions = dietOptions.filter((option) => [option.type, option.name, option.nutrients, option.benefit].join(" ").toLowerCase().includes(dietSearch.trim().toLowerCase()));

  const toggleMedicine = (option: CareProductOption) => {
    setMedications((current) => current.some((medicine) => medicine.catalog_id === option.id)
      ? current.filter((medicine) => medicine.catalog_id !== option.id)
      : [...current, { catalog_id: option.id, name: option.name, category: option.category, form: option.form, dose: "", frequency: "", duration: "", instructions: "" }]);
  };
  const updateMedicine = (index: number, patch: Partial<Medication>) => setMedications((current) => current.map((medicine, itemIndex) => itemIndex === index ? { ...medicine, ...patch } : medicine));

  return <div className="page-wrap w-full min-w-0 space-y-5">
    {onBack && (
      <div>
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 shadow-xs transition hover:border-teal-300 hover:text-teal-700 hover:bg-teal-50/50"
        >
          <ArrowLeft size={14} /> Back to patients
        </button>
      </div>
    )}
    {!canWrite && <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-900"><LockKeyhole size={15} className="mt-0.5 shrink-0" />This account can view patient records. Additional report upload or care edit permissions may be required for those actions.</div>}

    <div className="grid min-w-0 grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(320px,0.95fr)_minmax(0,1.35fr)]">
      <div className="min-w-0 space-y-5">
        <section className="patient-identity-card overflow-hidden rounded-[24px] border border-slate-200 bg-white shadow-sm">
          <div className="h-1.5 bg-gradient-to-r from-teal-500 via-cyan-500 to-blue-600" />
          <div className="p-5 sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3.5">
                {patient.profile_url?.startsWith("https://") ? <button type="button" className="shrink-0 rounded-[20px] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-teal-200" aria-label="View patient profile photo full size" onClick={() => setImageToView({ src: patient.profile_url!, alt: `${patient.name} profile photo`, fileName: `${patientCode}-profile.jpg` })}><Image src={patient.profile_url} alt="" width={68} height={68} unoptimized className="h-[68px] w-[68px] rounded-[20px] object-cover ring-4 ring-teal-50" /></button> : <div className="grid h-[68px] w-[68px] shrink-0 place-items-center rounded-[20px] bg-[#E9F5F4] text-xl font-bold text-[#0F766E] ring-4 ring-teal-50">{initials || <UserRound size={25} />}</div>}
                <div className="min-w-0"><span className="inline-flex items-center gap-1 rounded-full bg-teal-50 px-2 py-1 text-[10px] font-bold uppercase tracking-wide text-teal-800"><ShieldCheck size={11} />Patient</span><h2 className="mt-1.5 break-words text-xl font-bold leading-tight tracking-tight text-[#1A365D]">{patient.name}</h2><div className="mt-1 flex items-center gap-1.5 text-xs text-slate-500"><span>Patient ID</span><span className="font-mono font-semibold text-slate-700">{patientCode}</span><button type="button" className="grid h-6 w-6 place-items-center rounded-md text-slate-400 transition hover:bg-teal-50 hover:text-teal-700" title="Copy patient ID" aria-label="Copy patient ID" onClick={() => { void navigator.clipboard.writeText(patientCode).then(() => onToast("Patient ID copied.")).catch(() => onToast("Could not copy patient ID.")); }}><Copy size={13} /></button></div></div>
              </div>
              {canEditPatients && <button type="button" className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-slate-200 text-slate-500 transition hover:border-teal-300 hover:text-teal-700" aria-label="Edit patient profile" title="Edit patient profile" onClick={() => { setProfile(patient); setProfileValidationAttempted(false); setEditOpen(true); }}><Pencil size={16} /></button>}
            </div>

            <div className="mt-6 space-y-4 border-y border-slate-100 py-4">
              <IdentityLine icon={<Mail size={15} />} label="Email" value={patient.email} />
              <IdentityLine icon={<Phone size={15} />} label="Phone" value={patient.phone} />
              <div className="grid grid-cols-2 gap-x-4 gap-y-4 pt-1">
                <IdentityValue label="Age" value={patient.age == null ? undefined : `${patient.age} years`} />
                <IdentityValue label="Gender" value={patient.gender} />
                <IdentityValue label="City" value={patient.city} />
                <IdentityValue label="Occupation" value={patient.occupation} />
              </div>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3">
              <IdentityValue label="Registered via" value={patient.platform} />
              <IdentityValue label="Joined" value={formatDate(patient.created_at)} />
              <IdentityValue label="Profile updated" value={formatDate(patient.updated_at)} />
            </div>
            <div className="mt-5 grid grid-cols-3 divide-x divide-slate-200 rounded-2xl bg-[#F5F8FC] py-3 text-center">
              <CompactMetric label="Assessments" value={details.assessments.length} />
              <CompactMetric label="Care plans" value={details.treatments.length} />
              <CompactMetric label="Reports" value={details.reports.length} />
            </div>
          </div>
        </section>

        <section className="min-w-0 rounded-[24px] border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <SectionHeading icon={<CalendarDays size={17} />} title="Appointments" subtitle="Upcoming and recent clinic visits linked to this patient ID." />
          {details.appointments.length ? (
            <div className="mt-4 space-y-2.5">
              {[...details.appointments]
                .sort((a, b) => new Date(b.starts_at).getTime() - new Date(a.starts_at).getTime())
                .slice(0, 4)
                .map((appointment) => {
                  const isPaid = appointment.payment_status === "Paid";
                  const isFree = appointment.payment_status === "Waived" || (appointment.consultation_fee != null && appointment.consultation_fee === 0);
                  const isRefunded = appointment.payment_status === "Refunded";
                  const feeText = appointment.consultation_fee != null ? `₹${appointment.consultation_fee}` : "Fee not recorded";

                  return (
                    <article key={appointment.id} className="flex min-w-0 items-center gap-3 rounded-2xl bg-[#FAFBFD] p-3">
                      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white text-teal-700">
                        <CalendarDays size={17} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold text-[#1A365D]">
                          {appointment.reason || "Clinic consultation"}
                        </p>
                        <p className="mt-1 text-[10px] text-slate-500">
                          {new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short" }).format(new Date(appointment.starts_at))} · {appointment.id}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <span className="rounded-full bg-white px-2 py-1 text-[10px] font-semibold text-slate-600">
                          {appointment.status}
                        </span>
                        {isPaid ? (
                          <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                            Paid{appointment.consultation_fee != null ? ` · ${feeText}` : ""}
                          </span>
                        ) : isFree ? (
                          <span className="rounded-full bg-teal-50 border border-teal-200 px-2 py-0.5 text-[10px] font-bold text-teal-700">
                            Free 1st Visit · ₹0
                          </span>
                        ) : isRefunded ? (
                          <span className="rounded-full bg-rose-50 border border-rose-200 px-2 py-0.5 text-[10px] font-bold text-rose-700">
                            Refunded
                          </span>
                        ) : (
                          <span className="rounded-full bg-amber-50 border border-amber-200 px-2 py-0.5 text-[10px] font-bold text-amber-700">
                            Payment Pending · {feeText} (Pay at clinic)
                          </span>
                        )}
                      </div>
                    </article>
                  );
                })}
            </div>
          ) : (
            <EmptyState icon={<CalendarDays size={19} />} title="No appointments yet" detail="Patient appointment requests and clinic bookings will appear here." />
          )}
        </section>

        <section className="min-w-0 rounded-[24px] border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <SectionHeading icon={<Pill size={17} />} title="Treatment history" subtitle="Medication plans previously shared with this patient." />
            {canEditCarePlans && <button type="button" className="button button-primary shrink-0 w-full sm:w-auto" disabled={!details.assessments.length} onClick={openTreatmentBuilder}><Plus size={15} />Add medication</button>}
          </div>
          {!details.assessments.length && <p className="mt-4 rounded-xl bg-amber-50 px-4 py-3 text-xs leading-5 text-amber-900">A suggestion needs a patient assessment first.</p>}
          {details.treatments.some((treatment) => (treatment.medications?.length ?? 0) > 0 || (!treatment.routine_steps?.length && !treatment.diet_meals?.length && treatment.treatment_name.toLowerCase().includes("medication"))) ? <div className="mt-4 space-y-3">
            {details.treatments.filter((treatment) => (treatment.medications?.length ?? 0) > 0 || (!treatment.routine_steps?.length && !treatment.diet_meals?.length && treatment.treatment_name.toLowerCase().includes("medication"))).map((treatment, index) => <article key={treatment.id} className="rounded-2xl border border-slate-100 bg-[#FAFBFD] p-3.5">
              <div className="flex items-start justify-between gap-2"><div className="min-w-0"><p className="text-[10px] font-bold uppercase tracking-wide text-teal-700">{index === 0 ? "Latest medication plan" : "Previous plan"}{treatment.reference_no ? ` · ${treatment.reference_no}` : ""}</p><h3 className="mt-1 break-words text-sm font-bold text-[#1A365D]">{treatment.treatment_name}</h3><p className="mt-1 text-[10px] text-slate-500">{formatDate(treatment.date)}{treatment.duration ? ` · ${treatment.duration}` : ""}</p></div>{treatment.next_review_date && <span className="shrink-0 rounded-full bg-white px-2 py-1 text-[10px] font-semibold text-slate-500">Review {formatDate(treatment.next_review_date)}</span>}</div>
              {(treatment.medications?.length ?? 0) > 0 && <div className="mt-3 space-y-2">{treatment.medications?.map((medicine, medicineIndex) => <div key={`${medicine.catalog_id || medicine.name}-${medicineIndex}`} className="flex items-center gap-2 rounded-xl bg-white p-2"><CareArtwork kind={medicine.form?.toLowerCase().includes("shampoo") ? "shampoo" : medicine.category?.toLowerCase().includes("supplement") ? "supplement" : "serum"} className="h-10 w-12 shrink-0 rounded-lg" /><div className="min-w-0 flex-1"><p className="truncate text-xs font-semibold text-slate-700">{medicine.name}</p><p className="mt-0.5 text-[10px] text-slate-500">{[medicine.category, medicine.form, medicine.dose, medicine.frequency, medicine.duration].filter(Boolean).join(" · ")}</p></div></div>)}</div>}
              {treatment.instructions && <p className="mt-3 border-t border-slate-100 pt-2 text-xs leading-5 text-slate-600">{treatment.instructions}</p>}
            </article>)}
          </div> : <EmptyState icon={<Pill size={20} />} title="No medication history" detail="Medication suggestions saved for this patient will appear here." />}
        </section>
        <section className="min-w-0 rounded-[24px] border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3"><SectionHeading icon={<ClipboardList size={17} />} title="Daily routine" subtitle="Selected care steps from this patient's saved plans." />{canEditCarePlans && <button type="button" className="button button-secondary shrink-0 w-full sm:w-auto" disabled={!details.assessments.length} onClick={() => openRoutineBuilder()}><Plus size={14} />Add routine</button>}</div>
          {savedRoutineSteps.length ? <div className="mt-4 grid grid-cols-1 gap-3 lg:grid-cols-2">{savedRoutineSteps.map(({ treatment, step, index }) => {
            const option = routineOptions.find((item) => item.title === step.title);
            return <article key={`${treatment.id}-${step.title}-${index}`} className="flex min-w-0 items-center gap-3 rounded-2xl border border-slate-100 bg-[#FAFBFD] p-3"><CareArtwork kind={option?.art ?? "scalp"} className="h-[56px] w-[66px] shrink-0 rounded-xl" /><div className="min-w-0 flex-1"><p className="text-xs font-semibold text-[#1A365D]">{step.title}</p><p className="mt-1 text-[10px] leading-4 text-slate-500">{[step.time_of_day, step.category, step.subtitle].filter(Boolean).join(" · ")}</p><p className="mt-1 text-[9px] text-slate-400">{treatment.treatment_name} · Updated {formatDate(treatment.updated_at || treatment.date)}</p>{treatment.status === "withdrawn" && <p className="mt-1 text-[10px] font-semibold text-amber-700">Withdrawn · {treatment.withdrawn_reason || "No reason provided"}</p>}</div>{index === 0 && canEditCarePlans && treatment.status !== "withdrawn" && <div className="flex shrink-0 flex-col gap-1"><button type="button" className="rounded-lg p-2 text-slate-500 hover:bg-white hover:text-teal-700" aria-label={`Edit ${treatment.treatment_name}`} onClick={() => openRoutineBuilder(treatment)}><Pencil size={14} /></button><button type="button" className="rounded-lg p-2 text-slate-500 hover:bg-rose-50 hover:text-rose-700" aria-label={`Withdraw ${treatment.treatment_name}`} onClick={() => { setWithdrawalTarget(treatment); setWithdrawalReason(""); }}><Trash2 size={14} /></button></div>}</article>;
          })}</div> : <EmptyState icon={<ClipboardList size={19} />} title="No routine suggestions yet" detail="Create separate morning, evening or weekly care steps for the patient." />}
        </section>

        <section className="min-w-0 rounded-[24px] border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex flex-col gap-3"><SectionHeading icon={<FileCheck2 size={17} />} title="Diet suggestions" subtitle="Clinician meal guidance and patient-selected food schedules." />{canEditCarePlans && <div className="flex flex-wrap gap-2"><button type="button" className="button button-secondary w-full sm:w-auto" disabled={!details.assessments.length} onClick={() => openDietBuilder()}><Plus size={14} />Add diet suggestion</button><button type="button" className="button button-secondary w-full sm:w-auto" disabled={!details.assessments.length} onClick={() => { const plan = details.treatments.find((item) => item.patient_diet_suggestions?.length && item.status !== "withdrawn") ?? null; setDietScheduleEditor(plan); setDietScheduleOpen(true); setEditingFoodId(null); setFoodName(""); setFoodFrequency("daily"); setFoodWeekdays([1, 3, 5]); }}><Plus size={14} />Add patient food schedule</button></div>}</div>
          {savedDietMeals.length ? <div className="mt-4 grid grid-cols-1 gap-3 lg:grid-cols-2">{savedDietMeals.map(({ treatment, meal, index }) => {
            const option = dietOptions.find((item) => item.name === meal.name);
            return <article key={`${treatment.id}-${meal.type}-${meal.name}-${index}`} className="flex min-w-0 items-center gap-3 rounded-2xl border border-slate-100 bg-[#FAFBFD] p-3"><CareArtwork kind={option?.art ?? (meal.type.toLowerCase() === "snack" ? "snack" : "lunch")} className="h-[56px] w-[66px] shrink-0 rounded-xl" /><div className="min-w-0 flex-1"><p className="text-[10px] font-bold uppercase tracking-wide text-teal-700">{meal.type}</p><p className="mt-0.5 text-xs font-semibold text-[#1A365D]">{meal.name}</p><p className="mt-1 text-[10px] leading-4 text-slate-500">{[meal.nutrients, meal.benefit].filter(Boolean).join(" · ")}</p><p className="mt-1 text-[9px] text-slate-400">{treatment.treatment_name} · Updated {formatDate(treatment.updated_at || treatment.date)}</p>{treatment.status === "withdrawn" && <p className="mt-1 text-[10px] font-semibold text-amber-700">Withdrawn · {treatment.withdrawn_reason || "No reason provided"}</p>}</div>{index === 0 && canEditCarePlans && treatment.status !== "withdrawn" && <div className="flex shrink-0 flex-col gap-1"><button type="button" className="rounded-lg p-2 text-slate-500 hover:bg-white hover:text-teal-700" aria-label={`Edit ${treatment.treatment_name}`} onClick={() => openDietBuilder(treatment)}><Pencil size={14} /></button><button type="button" className="rounded-lg p-2 text-slate-500 hover:bg-rose-50 hover:text-rose-700" aria-label={`Withdraw ${treatment.treatment_name}`} onClick={() => { setWithdrawalTarget(treatment); setWithdrawalReason(""); }}><Trash2 size={14} /></button></div>}</article>;
          })}</div> : <EmptyState icon={<FileCheck2 size={19} />} title="No diet suggestions yet" detail="Add meal ideas that match the patient's assessment and dietary needs." />}
          {savedPatientFoodSuggestions.length > 0 && <div className="mt-5 border-t border-slate-100 pt-4"><p className="text-xs font-bold text-[#1A365D]">Patient-selected AI food schedule</p><p className="mt-1 text-[10px] text-slate-500">These are optional general food ideas. Changes sync through the patient’s existing diet-plan request.</p><div className="mt-3 grid grid-cols-1 gap-2 lg:grid-cols-2">{savedPatientFoodSuggestions.map(({ treatment, suggestion }) => <article key={`${treatment.id}-${suggestion.id}`} className="flex min-w-0 items-center gap-3 rounded-xl border border-teal-100 bg-teal-50/50 p-3"><div className="min-w-0 flex-1"><p className="text-xs font-semibold text-[#1A365D]">{suggestion.name}</p><p className="mt-1 text-[10px] text-slate-500">{suggestion.frequency === "alternate_days" ? "Every other day" : suggestion.frequency === "weekly" ? `Weekly · ${(suggestion.weekdays ?? []).map((day) => ["", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"][day]).join(", ")}` : "Daily"} · Assessment {suggestion.assessment_reference || treatment.reference_no || selectedAssessment}</p></div>{canEditCarePlans && <div className="flex shrink-0 gap-1"><button type="button" className="rounded-lg p-2 text-slate-500 hover:bg-white hover:text-teal-700" aria-label={`Edit ${suggestion.name}`} onClick={() => { setDietScheduleEditor(treatment); setDietScheduleOpen(true); setEditingFoodId(suggestion.id); setFoodName(suggestion.name); setFoodFrequency(suggestion.frequency); setFoodWeekdays(suggestion.weekdays ?? []); }}><Pencil size={14} /></button><button type="button" className="rounded-lg p-2 text-slate-500 hover:bg-rose-50 hover:text-rose-700" aria-label={`Remove ${suggestion.name}`} onClick={() => { void savePatientFoodSchedule(suggestion.id, treatment, suggestion.id); }}><Trash2 size={14} /></button></div>}</article>)}</div></div>}
        </section>
      </div>

      <div className="min-w-0 space-y-5">
        {(details.reports.length > 0 || archivedReports.length > 0 || canUploadReports || canWrite) && <section className="min-w-0 rounded-[24px] border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex items-start justify-between gap-3 sm:block">
              <SectionHeading icon={<FileCheck2 size={17} />} title="Reports & documents" subtitle="Private by default. Share a file when it is ready for the patient." />
              <span className="shrink-0 rounded-full bg-[#F4F8FB] px-2.5 py-1 text-[10px] font-semibold text-slate-500 sm:hidden">{details.reports.length}</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="hidden rounded-full bg-[#F4F8FB] px-2.5 py-1 text-[10px] font-semibold text-slate-500 sm:inline-flex">{details.reports.length} files</span>
              {canUploadReports && <button type="button" className="button button-secondary w-full sm:w-auto" onClick={() => { setReportTitle(""); setReportFile(null); setShareReportOnUpload(false); setUploadConsentConfirmed(false); setReportOpen(true); }}><UploadCloud size={15} />Upload report</button>}
            </div>
          </div>
          {details.reports.length ? <div className="mt-5 space-y-3">{details.reports.map((report) => {
            const isShared = report.visibility === "Shared";
            const patientCanView = isShared && report.scanning_status === "clean" && !report.deleted_at;
            const reportVisibilityLabel = patientCanView
              ? "Visible to patient"
              : isShared
                ? `Shared · not visible (${report.scanning_status || "scan status unknown"})`
                : "Private";
            const visibilityHistory = report.visibility_history ?? [];
            return <article key={report.id} className="min-w-0 rounded-2xl border border-slate-100 bg-[#FAFBFD] p-3.5">
              <div className="flex min-w-0 items-start gap-3">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white text-teal-700 shadow-sm"><FileText size={18} /></span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2"><p className="min-w-0 break-words text-sm font-semibold text-slate-800">{report.title}</p><span className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-[10px] font-semibold ${patientCanView ? "bg-teal-50 text-teal-800" : "bg-amber-50 text-amber-800"}`}>{patientCanView ? <Eye size={11} /> : <EyeOff size={11} />}{reportVisibilityLabel}</span></div>
                  <p className="mt-1 break-all text-[11px] text-slate-500">{report.file_name} · {(report.bytes / 1024).toFixed(0)} KB</p>
                  <p className="mt-1 text-[10px] text-slate-400">{formatDate(report.created_at)} · {report.uploaded_by || "Clinic"}{isShared && report.shared_at ? ` · Shared ${formatDate(report.shared_at)}` : ""}</p>
                </div>
              </div>
              <details className="mt-3 border-t border-slate-100 pt-3">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-[11px] font-semibold text-slate-500 [&::-webkit-details-marker]:hidden"><span>Visibility history</span><ChevronDown size={14} className="text-slate-400" /></summary>
                {visibilityHistory.length ? <ol className="mt-3 space-y-2">{[...visibilityHistory].reverse().map((event, index) => {
                  const isInitialPrivate = event.visibility === "Private" && index === visibilityHistory.length - 1;
                  const label = event.action === "uploaded" || (!event.action && isInitialPrivate) ? "Uploaded as private" : event.action === "archived" ? "Archived for 30 days" : event.action === "restored" ? "Restored as private" : event.action === "hidden" || (!event.action && event.visibility === "Private") ? "Hidden from patient" : "Shared with patient";
                  return <li key={`${event.changed_at ?? "event"}-${index}`} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-lg bg-white px-3 py-2 text-[10px] text-slate-500"><span className="font-semibold text-slate-700">{label}{event.patient_consent_confirmed ? " · permission confirmed" : ""}</span><span>{event.changed_by || "Clinic"} · {formatDate(event.changed_at ?? undefined)}</span></li>;
                })}</ol> : <p className="mt-2 text-[10px] text-slate-400">No visibility changes recorded for this report.</p>}
              </details>
              <div className="mt-3 flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-3">
                <button type="button" className="button button-secondary !min-h-9 !px-3 !py-2 text-xs disabled:opacity-50" disabled={previewingReport === report.id} onClick={() => void previewPatientReport(report)}>{previewingReport === report.id ? <LoaderCircle size={14} className="animate-spin" /> : <Eye size={14} />}Preview</button>
                {canWrite && <>
                  <button type="button" title={`Download ${report.title}`} aria-label={`Download ${report.title}`} className="button button-secondary !min-h-9 !px-3 !py-2 text-xs disabled:opacity-50" disabled={downloadingReport === report.id} onClick={() => void downloadReport(report)}>{downloadingReport === report.id ? <LoaderCircle size={14} className="animate-spin" /> : <Download size={14} />}Download</button>
                  <button type="button" className={`button !min-h-9 !px-3 !py-2 text-xs ${isShared ? "button-secondary" : "button-primary"}`} disabled={Boolean(updatingReportVisibility)} onClick={() => { setPatientConsentConfirmed(false); setReportToConfirmVisibility(report); }}>{isShared ? <EyeOff size={14} /> : <Share2 size={14} />}{isShared ? "Hide from patient" : "Share with patient"}</button>
                  <button type="button" title={`Remove ${report.title}`} aria-label={`Remove ${report.title}`} className="button button-secondary !min-h-9 !px-3 !py-2 text-xs !text-rose-700 hover:!border-rose-200 hover:!bg-rose-50 disabled:opacity-50" disabled={Boolean(deletingReport)} onClick={() => setReportToDelete(report)}><Trash2 size={14} />Remove</button>
                </>}
              </div>
            </article>;
          })}</div> : <p className="mt-4 rounded-xl border border-dashed border-slate-200 bg-[#FAFBFD] px-4 py-6 text-center text-xs text-slate-500">No active reports. Upload a report here; it stays private until you share it.</p>}
          {canWrite && archivedReports.length > 0 && <div className="mt-5 border-t border-slate-100 pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2"><div><h3 className="text-xs font-bold text-[#1A365D]">Deleted reports · recoverable for 30 days</h3><p className="mt-1 text-[10px] text-slate-500">Expired reports are permanently removed by the backend.</p></div><span className="rounded-full bg-amber-50 px-2.5 py-1 text-[10px] font-semibold text-amber-800">{archivedReports.length} archived</span></div>
            <div className="mt-3 space-y-2.5">{archivedReports.map((report) => {
              const daysLeft = report.purge_after && pageNow !== null ? Math.max(0, Math.ceil((new Date(report.purge_after).getTime() - pageNow) / 86400000)) : null;
              return <article key={report.id} className="flex min-w-0 flex-col gap-3 rounded-2xl border border-amber-100 bg-amber-50/50 p-3 sm:flex-row sm:items-center"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white text-amber-700"><FileText size={18} /></span><div className="min-w-0 flex-1"><p className="break-words text-xs font-semibold text-[#1A365D]">{report.title}</p><p className="mt-1 break-all text-[10px] text-slate-500">{report.file_name} · Deleted {formatDate(report.deleted_at || undefined)} · {daysLeft === null ? "Checking recovery window" : `${daysLeft} day${daysLeft === 1 ? "" : "s"} left`}</p></div><button type="button" className="button button-secondary w-full !min-h-9 !px-3 !py-2 text-xs sm:w-auto" disabled={restoringReport === report.id || daysLeft === 0} onClick={() => void restorePatientReport(report)}>{restoringReport === report.id ? <LoaderCircle size={14} className="animate-spin" /> : <RotateCcw size={14} />}Restore report</button></article>;
            })}</div>
          </div>}
        </section>}
        <section className="min-w-0 rounded-[24px] border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <SectionHeading icon={<ClipboardList size={17} />} title="Hair assessment" subtitle="App answers and scalp photos, with previous submissions available." />
            <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
              {viewedAssessment?.reference_no && <button type="button" className="button button-secondary w-full sm:w-auto" onClick={() => router.push(`/patients/${encodeURIComponent(patientId)}/assessments/${encodeURIComponent(String(viewedAssessment.reference_no))}`)}>Open full assessment</button>}
              {details.assessments.length > 1 && <label className="block w-full sm:max-w-[260px]"><span className="sr-only">Choose assessment</span><select value={viewedAssessmentId} onChange={(event) => { const assessment = details.assessments.find((item) => String(item.id) === event.target.value); setViewedAssessmentId(event.target.value); setSelectedAssessment(String(assessment?.reference_no ?? "")); }} className="w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 py-2.5 text-xs font-semibold text-[#1A365D]">{details.assessments.map((assessment, index) => <option key={assessment.id} value={String(assessment.id)}>{index === 0 ? "Latest" : `Previous ${index}`} · {assessment.reference_no || assessment.id}</option>)}</select></label>}
            </div>
          </div>
          {viewedAssessment ? <>
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#F4F8FB] px-4 py-3.5">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{details.assessments[0]?.id === viewedAssessment.id ? "Latest submission" : "Assessment record"}</p>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <p className="font-mono text-sm font-bold text-[#1A365D]">{viewedAssessment.reference_no || `Assessment ${viewedAssessment.id}`}</p>
                  {(() => {
                    const status = String(viewedAssessment.status || "submitted");
                    const isReviewed = status === "reviewed";
                    const isUnderReview = status === "under_review";
                    const isArchived = status === "archived";
                    const nestedAiStatus = isRecord(viewedAssessment.ai_assessment)
                      ? String(viewedAssessment.ai_assessment.ai_status || "")
                      : "";
                    const aiStatus = nestedAiStatus === "unavailable"
                      ? "unavailable"
                      : nestedAiStatus || String(viewedAssessment.ai_assessment_status || (viewedAssessment.ai_assessment ? "ready" : "not_available"));
                    const aiStatusLabel: Record<string, string> = { queued: "AI queued", processing: "AI processing", ready: "AI ready", failed: "AI needs retry", unavailable: "AI unavailable", clinician_review_required: "Clinical review required", not_available: "AI status unavailable" };
                    return (
                      <>
                        <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ${isArchived ? "bg-slate-100 text-slate-700" : isReviewed ? "bg-emerald-100 text-emerald-800" : isUnderReview ? "bg-blue-100 text-blue-800" : "bg-amber-100 text-amber-800"
                          }`}>
                          {isArchived ? "Archived" : isReviewed ? "Reviewed" : isUnderReview ? "Under Review" : "Awaiting Doctor Review"}
                        </span>
                        <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ${aiStatus === "ready" ? "bg-emerald-50 text-emerald-700" : aiStatus === "failed" ? "bg-rose-50 text-rose-700" : aiStatus === "queued" || aiStatus === "processing" ? "bg-blue-50 text-blue-700" : "bg-slate-100 text-slate-600"
                          }`}>
                          {aiStatusLabel[aiStatus] || "AI status unavailable"}
                        </span>
                      </>
                    );
                  })()}
                </div>
              </div>
              <div className="text-right"><p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Submitted</p><p className="mt-1 text-sm font-medium text-slate-700">{formatDate(viewedAssessment.created_at)}</p></div>
            </div>
            {(() => {
              const stageVal = String(viewedAssessment.hair_loss_stage || (viewedAssessment as Record<string, unknown>).stage || viewedAssessment.main_concern || "");
              const stageInfo = getStageImage(stageVal);
              const isSevere = stageVal.toLowerCase().includes("stage 4") || stageVal.toLowerCase().includes("stage 5") || stageVal.toLowerCase().includes("patchy");
              if (!stageInfo) return null;
              return (
                <div className="mt-4 flex flex-col gap-3 rounded-2xl border border-teal-100 bg-[#F0FDF4]/60 p-4">
                  <div className="flex flex-col sm:flex-row items-center gap-4">
                    <div className="relative h-24 w-24 shrink-0 overflow-hidden rounded-xl border border-teal-200 bg-white p-1 shadow-sm">
                      <Image src={stageInfo.src} alt={stageInfo.label} fill unoptimized className="object-contain" />
                    </div>
                    <div className="min-w-0 flex-1 text-center sm:text-left">
                      <span className="inline-block rounded-full bg-teal-100 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-teal-800">
                        Hair Loss Stage Selected In App
                      </span>
                      <h4 className="mt-1 text-sm font-bold text-[#1A365D]">
                        {displayValue(stageVal)}
                      </h4>
                      <p className="mt-0.5 text-xs font-medium text-slate-600">
                        {stageInfo.label}
                      </p>
                      <p className="mt-1 text-[11px] text-slate-500">
                        Illustration chosen by patient during the mobile hair screening assessment.
                      </p>
                    </div>
                  </div>
                  {isSevere ? (
                    <div className="rounded-xl border border-blue-200 bg-blue-50/80 px-3 py-2 text-xs text-blue-900">
                      <p className="font-bold">Doctor Guidance · In-Person OPD Consultation Recommended</p>
                      <p className="mt-0.5 text-[11px] text-blue-800">
                        For advanced thinning (Stage 4/5) or patchy loss, in-person digital trichoscopy and clinical examination at Dr. Hair clinic is recommended. Patient app highlights in-clinic booking.
                      </p>
                    </div>
                  ) : (
                    <div className="rounded-xl border border-teal-200 bg-white/80 px-3 py-2 text-xs text-teal-900">
                      <p className="font-bold">Clinical Care Regimen Suggested</p>
                      <p className="mt-0.5 text-[11px] text-teal-800">
                        Patient has preliminary care kit enabled. Use &quot;Add medication&quot; below to review, approve, and send custom clinical instructions directly to the patient app.
                      </p>
                    </div>
                  )}
                </div>
              );
            })()}
            {assessmentAnswers.length > 0 ? <div className="mt-5 grid grid-cols-1 gap-x-6 lg:grid-cols-2">{assessmentAnswers.map(({ key, label }) => <div key={key} className="min-w-0 border-b border-slate-100 py-3"><p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">{label}</p><p className="mt-1.5 break-words text-sm leading-5 text-slate-700">{displayValue(viewedAssessment[key])}</p></div>)}</div> : <EmptyState icon={<ClipboardList size={20} />} title="No assessment answers" detail="There are no answers saved on this assessment." />}
            {assessmentProfile.length > 0 && <details className="mt-4 rounded-xl border border-slate-100 bg-[#FAFBFD] px-4 py-3"><summary className="flex cursor-pointer list-none items-center justify-between text-xs font-semibold text-slate-600 [&::-webkit-details-marker]:hidden">Patient details captured with this submission<ChevronDown size={15} className="text-slate-400" /></summary><div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 lg:grid-cols-3">{assessmentProfile.map(({ key, label }) => <IdentityValue key={key} label={label} value={displayValue(viewedAssessment[key])} />)}</div></details>}
            {(viewedAssessment.scalp_photos?.length ?? 0) > 0 && <div className="mt-5"><div className="mb-2.5 flex items-center justify-between"><h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">Scalp photos</h3><span className="rounded-full bg-teal-50 px-2.5 py-1 text-[10px] font-semibold text-teal-800">{viewedAssessment.scalp_photos?.length} images</span></div><div className="grid grid-cols-2 gap-3 lg:grid-cols-3">{viewedAssessment.scalp_photos?.map((photo, index) => {
              const photoUrl = photo.url?.startsWith("https://") ? photo.url : undefined;
              const removalKey = `${viewedAssessment.id}:${index}`;
              return <article key={`${photo.url}-${index}`} className="relative min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
                <button type="button" className="block w-full text-left hover:border-teal-400 disabled:cursor-default" disabled={!photoUrl} onClick={() => photoUrl && setImageToView({ src: photoUrl, alt: photo.file_name || `Scalp photo ${index + 1}`, fileName: photo.file_name || `${patientCode}-scalp-${index + 1}.jpg`, caption: `Hair assessment · ${formatDate(viewedAssessment.created_at)}` })}>
                  <div className="relative grid aspect-[4/3] place-items-center bg-slate-100 text-slate-400">{photoUrl ? <Image src={photoUrl} alt={photo.file_name || `Scalp photo ${index + 1}`} fill unoptimized className="object-cover" /> : <FileText size={22} />}</div>
                  <p className="truncate px-2 py-2 text-[11px] text-slate-600">{photo.file_name || `Scalp image ${index + 1}`} · View full size</p>
                </button>
                {canWrite && <button type="button" title="Remove scalp photo" aria-label={`Remove scalp photo ${index + 1}`} disabled={Boolean(deletingScalpPhoto)} onClick={() => setPhotoToDelete({ assessmentId: String(viewedAssessment.id), photoIndex: index, fileName: photo.file_name || `Scalp photo ${index + 1}` })} className="absolute right-2 top-2 grid h-8 w-8 place-items-center rounded-full border border-white/80 bg-white/95 text-rose-700 shadow-sm transition hover:bg-rose-50 disabled:opacity-50">{deletingScalpPhoto === removalKey ? <LoaderCircle size={14} className="animate-spin" /> : <Trash2 size={14} />}</button>}
              </article>;
            })}</div></div>}
          </> : <EmptyState icon={<ClipboardList size={20} />} title="No assessment submitted" detail="The patient has not submitted a hair assessment in the mobile app yet." />}
        </section>

        <section className="min-w-0 rounded-[24px] border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <SectionHeading icon={<Activity size={17} />} title="Daily progress" subtitle="Patient check-ins and progress photos from the mobile app." />
          {details.progressCheckIns.length ? <div className="mt-4 space-y-3">{details.progressCheckIns.map((checkIn) => <article key={checkIn.id} className="rounded-2xl border border-slate-100 bg-[#FAFBFD] p-3.5 sm:p-4">
            <div className="flex flex-wrap items-start justify-between gap-2"><div><h3 className="text-sm font-semibold text-[#1A365D]">{formatDate(checkIn.date)}</h3><p className="mt-1 text-[11px] text-slate-500">{[checkIn.scalp_region || "Scalp", checkIn.shedding_level || "Shedding not recorded"].join(" · ")}</p></div><span className="rounded-full bg-teal-50 px-2.5 py-1 text-[10px] font-semibold text-teal-800">Density {checkIn.density_rating ?? "—"}/5</span></div>
            {checkIn.notes && <p className="mt-3 whitespace-pre-wrap break-words text-xs leading-5 text-slate-700">{checkIn.notes}</p>}
            {checkIn.doctor_note && <div className="mt-3 rounded-xl border border-teal-100 bg-teal-50/60 px-3 py-2.5"><p className="text-[9px] font-bold uppercase tracking-wide text-teal-800">Clinician note{checkIn.is_doctor_reviewed ? " · Reviewed" : ""}</p><p className="mt-1 whitespace-pre-wrap break-words text-xs leading-5 text-teal-950">{checkIn.doctor_note}</p></div>}
            {canReviewProgress && (
              <div className="mt-2.5 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => {
                    setReviewingCheckIn(checkIn);
                    setReviewNote(checkIn.doctor_note || "");
                  }}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700 hover:text-teal-800"
                >
                  <FileText size={13} /> {checkIn.doctor_note ? "Edit clinician note" : "Add clinician note"}
                </button>
              </div>
            )}
            {checkIn.photos?.length ? <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">{checkIn.photos.map((photo, index) => {
              const photoUrl = photo.url?.startsWith("https://") ? photo.url : undefined;
              const name = photo.file_name || `${patientCode}-progress-${checkIn.id}-${photo.angle || index + 1}.jpg`;
              return <button key={`${photo.url || photo.angle}-${index}`} type="button" disabled={!photoUrl} onClick={() => photoUrl && setImageToView({ src: photoUrl, alt: `${photo.angle || "Progress"} progress photo`, fileName: name, caption: `${formatDate(checkIn.date)} · ${photo.angle || "Daily progress"}` })} className="group relative min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-slate-100 text-left disabled:cursor-default">
                <span className="relative block aspect-[4/3]">{photoUrl ? <Image src={photoUrl} alt={`${photo.angle || "Progress"} progress photo`} fill unoptimized className="object-cover transition duration-200 group-hover:scale-[1.02]" /> : <span className="grid h-full place-items-center text-xs text-slate-400">Photo unavailable</span>}</span>
                <span className="block truncate px-2.5 py-2 text-[10px] font-semibold capitalize text-slate-600">{photo.angle || `Photo ${index + 1}`} · Full size</span>
              </button>;
            })}</div> : <p className="mt-3 rounded-lg bg-white px-3 py-2 text-[11px] text-slate-500">No photos were attached to this check-in.</p>}
          </article>)}</div> : <EmptyState icon={<Activity size={19} />} title="No daily progress yet" detail="Patient photo check-ins saved from the mobile app will appear here." />}
        </section>

        <section className="min-w-0 rounded-[24px] border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <SectionHeading icon={<History size={17} />} title="Patient care timeline" subtitle="Recent clinical changes and appointment activity, with the staff member and time." />
          {recentActivity.length ? <ol className="mt-5 space-y-0">{recentActivity.map((event, index) => <li key={event.id || `${event.type}-${event.occurred_at}-${index}`} className="relative flex gap-3 pb-5 last:pb-0"><span className="relative z-10 grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#EFF7F8] text-teal-700"><Activity size={16} /></span>{index < recentActivity.length - 1 && <span aria-hidden="true" className="absolute bottom-0 left-[17px] top-9 w-px bg-slate-200" />}<div className="min-w-0 flex-1 rounded-xl bg-[#FAFBFD] px-3 py-2.5"><div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1"><p className="text-xs font-semibold text-[#1A365D]">{event.title}</p><time className="text-[10px] text-slate-400">{formatDate(event.occurred_at)}</time></div>{event.summary && <p className="mt-1 break-words text-[11px] leading-5 text-slate-600">{event.summary}</p>}<p className="mt-1 text-[10px] text-slate-400">{event.actor || "Clinic"} · {event.type.replaceAll("_", " ")}</p></div></li>)}</ol> : <EmptyState icon={<History size={19} />} title="No activity recorded yet" detail="Profile updates, care plans, reports and appointments will appear here as the clinic works on this record." />}
        </section>

      </div>
    </div>



    {editOpen && <Modal title="Edit patient profile" description="Update the personal details used across the clinic workspace." submitLabel={savingProfile ? "Saving…" : "Save profile"} submitDisabled={savingProfile} onClose={() => setEditOpen(false)} onSubmit={() => { void saveProfile(); }}>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">{profileFields.map((field) => {
        const missingName = field.key === "name" && !String(profile.name ?? "").trim();
        const showNameError = missingName && profileValidationAttempted;
        return <label key={field.key} className="block text-xs font-semibold text-slate-600">{field.label}{field.key === "name" && <span className="ml-1 text-rose-600" aria-hidden="true">*</span>}<input autoFocus={field.key === "name"} required={field.key === "name"} aria-required={field.key === "name" ? true : undefined} aria-invalid={showNameError || undefined} aria-describedby={showNameError ? "patient-name-error" : undefined} className={`mt-1.5 w-full rounded-lg border bg-white px-3 py-2.5 text-sm font-normal text-slate-800 transition-colors ${showNameError ? "border-rose-400" : "border-slate-200"}`} type={field.type} min={field.type === "number" ? 1 : undefined} max={field.type === "number" ? 120 : undefined} maxLength={field.type === "text" ? 120 : undefined} value={String(profile[field.key] ?? "")} disabled={savingProfile} onChange={(event) => setProfile((current) => ({ ...current, [field.key]: field.key === "age" ? (event.target.value ? Number(event.target.value) : null) : event.target.value }))} />{showNameError && <span id="patient-name-error" className="mt-1 block text-[11px] font-medium text-rose-700" role="alert">Enter the full name of the patient.</span>}</label>;
      })}</div>
      <div className="mt-4 rounded-xl bg-slate-50 px-3 py-2.5 text-xs leading-5 text-slate-500">Email and phone are displayed here for reference. They can’t be edited from the admin profile form.</div>
    </Modal>}

    {treatmentOpen && <Modal className="care-plan-modal" title="Add medication suggestion" description="Select a patient assessment, then add approved medicine and instructions." submitLabel={savingCare ? "Saving…" : "Save medication"} submitDisabled={savingCare || !details.assessments.length || !safetyReviewed} onClose={() => setTreatmentOpen(false)} onSubmit={submitMedicationSuggestion}>
      <p className="mb-3 rounded-xl bg-[#F4F8FB] px-3 py-2 text-xs text-slate-600">Linked assessment: <span className="font-semibold text-[#1A365D]">{selectedAssessment || "Select an assessment in the Hair assessment card"}</span></p>
      <section className="mb-4 rounded-2xl border border-amber-200 bg-amber-50/70 p-4">
        <div className="flex items-start gap-2"><LockKeyhole size={15} className="mt-0.5 shrink-0 text-amber-800" /><div><h3 className="text-xs font-bold text-amber-950">Medication safety review</h3><p className="mt-1 text-[11px] leading-5 text-amber-900">Confirm allergies, current medicines and relevant health conditions with the patient before adding a medication.</p></div></div>
        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
          <SafetyFact label="Allergies" value={displayValue(medicationSafetyAssessment?.allergy_details || medicationSafetyAssessment?.allergy_status)} />
          <SafetyFact label="Current medicines / supplements" value={displayValue(medicationSafetyAssessment?.current_medications || medicationSafetyAssessment?.current_medications_status)} />
          <SafetyFact label="Medical conditions" value={displayValue(medicationSafetyAssessment?.medical_conditions)} />
          <SafetyFact label="Previous treatments" value={displayValue(medicationSafetyAssessment?.previous_treatments)} />
        </div>
        <label className="mt-3 flex cursor-pointer items-start gap-2 rounded-xl border border-amber-200 bg-white/80 p-3 text-[11px] leading-5 text-amber-950"><input type="checkbox" checked={safetyReviewed} onChange={(event) => setSafetyReviewed(event.target.checked)} className="mt-1 accent-teal-700" /><span>I reviewed this information with the patient and confirmed any details that were missing or unclear.</span></label>
      </section>
      <CareSearch value={medicineSearch} onChange={setMedicineSearch} placeholder="Search medicines or care products…" />
      <p className="mb-2 mt-4 text-[10px] font-bold uppercase tracking-wide text-slate-400">Suggested catalog items · Search and select, then set clinician-approved dose</p>
      {catalogLoading ? <p className="rounded-xl bg-slate-50 p-4 text-center text-xs text-slate-500">Loading the active product catalog…</p>
        : catalogError ? <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-center text-xs text-amber-900" role="alert">{catalogError}<button type="button" className="ml-2 font-semibold underline" onClick={() => { setCatalogLoading(true); setReloadCatalog((value) => value + 1); }}>Retry</button></div>
          : filteredMedicineOptions.length ? <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">{filteredMedicineOptions.map((option) => <ImageChoice key={option.id} selected={medications.some((medicine) => medicine.catalog_id === option.id)} title={option.name} detail={`${option.category} · ${option.form}`} art={option.art} onClick={() => toggleMedicine(option)} />)}</div>
            : <p className="rounded-xl bg-slate-50 p-4 text-center text-xs text-slate-500">{liveProducts.length ? "No matching catalog items." : "No active products are available in the Admin catalog yet. Add a custom medication only when clinically appropriate."}</p>}
      <button type="button" onClick={() => setMedications((current) => [...current, { name: "", category: "", form: "", dose: "", frequency: "", duration: "", instructions: "" }])} className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700 hover:text-teal-800" disabled={savingCare}><Plus size={14} />Add custom medication</button>
      {medications.length > 0 && <div className="mt-4 space-y-3">{medications.map((medicine, index) => <div key={`${medicine.catalog_id ?? "custom"}-${index}`} className="rounded-2xl border border-slate-200 bg-[#FAFBFD] p-3.5">
        <div className="mb-3 flex items-center justify-between gap-2"><p className="text-xs font-semibold text-[#1A365D]">{medicine.name || `Custom medication ${index + 1}`}</p><button type="button" className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600" aria-label={`Remove medication ${index + 1}`} onClick={() => setMedications((current) => current.filter((_, itemIndex) => itemIndex !== index))}><Trash2 size={15} /></button></div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {!medicine.catalog_id && <label className="block text-[11px] font-semibold text-slate-600 sm:col-span-2">Medication name<input maxLength={240} value={medicine.name} onChange={(event) => updateMedicine(index, { name: event.target.value })} placeholder="Enter medication or product name" className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-normal" /></label>}
          {!medicine.catalog_id && <label className="block text-[11px] font-semibold text-slate-600">Type<select value={medicine.category} onChange={(event) => updateMedicine(index, { category: event.target.value })} className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-normal"><option value="">Choose type</option><option>Topical</option><option>Shampoo</option><option>Oral medicine</option><option>Supplement</option><option>Other</option></select></label>}
          <label className="block text-[11px] font-semibold text-slate-600">Dose<input maxLength={240} value={medicine.dose} onChange={(event) => updateMedicine(index, { dose: event.target.value })} placeholder="Dose advised by clinician" className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-normal" /></label>
          <label className="block text-[11px] font-semibold text-slate-600">Frequency<input maxLength={240} value={medicine.frequency} onChange={(event) => updateMedicine(index, { frequency: event.target.value })} placeholder="e.g. Once daily" className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-normal" /></label>
          <label className="block text-[11px] font-semibold text-slate-600">Duration<input maxLength={120} value={medicine.duration} onChange={(event) => updateMedicine(index, { duration: event.target.value })} placeholder="e.g. 8 weeks" className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-normal" /></label>
          <label className="block text-[11px] font-semibold text-slate-600">Patient instructions<input maxLength={1000} value={medicine.instructions} onChange={(event) => updateMedicine(index, { instructions: event.target.value })} placeholder="Optional usage notes" className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-normal" /></label>
        </div>
      </div>)}</div>}
      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2"><label className="block text-xs font-semibold text-slate-600">Clinician name<input maxLength={120} value={doctorName} onChange={(event) => setDoctorName(event.target.value)} placeholder="Name shown in the patient app" className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-normal" /></label><label className="block text-xs font-semibold text-slate-600">Next review date<input type="date" value={nextReviewDate} onChange={(event) => setNextReviewDate(event.target.value)} className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-normal" /></label></div>
      <label className="mt-3 block text-xs font-semibold text-slate-600">Clinician instructions<textarea rows={3} maxLength={2000} value={treatmentInstructions} onChange={(event) => setTreatmentInstructions(event.target.value)} placeholder="Add instructions to share with the patient" className="mt-1.5 w-full resize-y rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-normal" /></label>
    </Modal>}

    {reportToConfirmVisibility && <Modal title={reportToConfirmVisibility.visibility === "Shared" ? "Hide report from patient?" : "Share report with patient?"} description={reportToConfirmVisibility.visibility === "Shared" ? "The patient will no longer see this report in their signed-in clinical record." : "Only this patient’s signed-in app account can view the report. The DHP patient ID alone does not grant access."} submitLabel={updatingReportVisibility ? "Updating…" : reportToConfirmVisibility.visibility === "Shared" ? "Hide report" : "Share report"} submitDisabled={Boolean(updatingReportVisibility) || (reportToConfirmVisibility.visibility !== "Shared" && !patientConsentConfirmed)} onClose={() => { if (!updatingReportVisibility) { setReportToConfirmVisibility(null); setPatientConsentConfirmed(false); } }} onSubmit={() => { void updateReportVisibility(reportToConfirmVisibility); }}>
      <div className="rounded-xl border border-slate-200 bg-[#FAFBFD] p-3"><p className="text-sm font-semibold text-[#1A365D]">{reportToConfirmVisibility.title}</p><p className="mt-1 break-all text-xs text-slate-500">{reportToConfirmVisibility.file_name}</p></div>
      {reportToConfirmVisibility.visibility !== "Shared" && <label className="mt-3 flex cursor-pointer items-start gap-2 rounded-xl border border-teal-100 bg-teal-50/60 p-3 text-xs leading-5 text-teal-950"><input type="checkbox" checked={patientConsentConfirmed} onChange={(event) => setPatientConsentConfirmed(event.target.checked)} className="mt-1 accent-teal-700" /><span>I confirmed with the patient that this report may be shared to their signed-in app account.</span></label>}
      <p className="mt-3 text-xs leading-5 text-slate-500">This grants access only inside the patient’s authenticated app. The DHP code is used to find the record, not to authorize access.</p>
    </Modal>}

    {reportToDelete && <Modal title="Move report to recovery archive?" description="The report and its file will be kept for 30 days. A Super Admin can restore it during that period; after expiry, the backend permanently deletes the database record and stored file." submitLabel={deletingReport ? "Archiving…" : "Archive report"} submitVariant="danger" submitDisabled={Boolean(deletingReport)} onClose={() => { if (!deletingReport) setReportToDelete(null); }} onSubmit={() => { void removePatientReport(reportToDelete); }}>
      <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3"><p className="text-sm font-semibold text-amber-950">{reportToDelete.title}</p><p className="mt-1 break-all text-xs text-amber-900/80">{reportToDelete.file_name} · Patient {patient.patient_code || patientId}</p><p className="mt-2 text-xs leading-5 text-amber-900">Recovery window: 30 days. This report will be hidden from the patient immediately.</p></div>
    </Modal>}

    {photoToDelete && <Modal title="Permanently delete scalp photo?" description="This photo is not kept in the 30-day report archive. It will be removed from this assessment and the stored media file will be permanently deleted." submitLabel={deletingScalpPhoto ? "Deleting…" : "Permanently delete"} submitVariant="danger" submitDisabled={Boolean(deletingScalpPhoto)} onClose={() => { if (!deletingScalpPhoto) setPhotoToDelete(null); }} onSubmit={() => { void removePatientScalpPhoto(photoToDelete); }}>
      <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-3"><p className="text-sm font-semibold text-rose-900">{photoToDelete.fileName}</p><p className="mt-1 text-xs text-rose-800/80">Patient {patient.patient_code || patientId} · Assessment {photoToDelete.assessmentId}</p><p className="mt-2 text-xs font-semibold text-rose-900">This cannot be recovered after confirmation.</p></div>
    </Modal>}

    {reportPreview && <Modal title={reportPreview.report.title} description={`${reportPreview.report.file_name} · ${reportPreview.report.mime_type}`} submitLabel="Open in new tab" hideCancel onClose={() => setReportPreview(null)} onSubmit={() => window.open(reportPreview.url, "_blank", "noopener,noreferrer")}>
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-100"><iframe title={`Preview: ${reportPreview.report.title}`} src={reportPreview.url} className="h-[min(68vh,720px)] w-full bg-white" /></div>
    </Modal>}

    <FullSizeImageViewer image={imageToView} onClose={() => setImageToView(null)} />

    {routineOpen && <Modal className="care-plan-modal" title={editingCarePlan ? "Edit routine plan" : "Add routine suggestions"} description="Choose the care steps to share with the patient." submitLabel={savingCare ? "Saving…" : editingCarePlan ? "Save routine changes" : "Save routine"} submitDisabled={savingCare || (!editingCarePlan && !details.assessments.length)} onClose={() => { setRoutineOpen(false); setEditingCarePlan(null); }} onSubmit={submitRoutineSuggestion}>
      <p className="mb-3 rounded-xl bg-[#F4F8FB] px-3 py-2 text-xs text-slate-600">Linked assessment: <span className="font-semibold text-[#1A365D]">{selectedAssessment || "Select an assessment in the Hair assessment card"}</span></p>
      <CareSearch value={routineSearch} onChange={setRoutineSearch} placeholder="Search routine steps…" />
      {filteredRoutineOptions.length ? <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">{filteredRoutineOptions.map((option) => <ImageChoice key={option.id} selected={selectedRoutineIds.includes(option.id)} title={option.title} detail={`${option.time_of_day} · ${option.category}`} art={option.art} onClick={() => setSelectedRoutineIds((current) => current.includes(option.id) ? current.filter((id) => id !== option.id) : [...current, option.id])} />)}</div> : <p className="mt-3 rounded-xl bg-slate-50 p-4 text-center text-xs text-slate-500">No matching routine options.</p>}
      {customRoutineSteps.map((step, index) => <div key={`custom-routine-${index}`} className="mt-3 grid grid-cols-[minmax(0,1fr)_auto] gap-2 rounded-xl border border-teal-100 bg-teal-50/40 p-3"><div className="grid gap-2 sm:grid-cols-2"><input id={`custom-routine-title-${index}`} aria-label={`Custom step ${index + 1} title`} maxLength={160} value={step.title} onChange={(event) => setCustomRoutineSteps((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, title: event.target.value } : item))} placeholder="Custom step title" className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs" /><select id={`custom-routine-time-${index}`} aria-label={`Custom step ${index + 1} time of day`} value={step.time_of_day} onChange={(event) => setCustomRoutineSteps((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, time_of_day: event.target.value } : item))} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"><option>Morning</option><option>Evening</option><option>Night</option><option>Daily</option><option>Weekly</option></select><input id={`custom-routine-instructions-${index}`} aria-label={`Custom step ${index + 1} instructions`} maxLength={500} value={step.subtitle} onChange={(event) => setCustomRoutineSteps((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, subtitle: event.target.value } : item))} placeholder="Patient instructions" className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs sm:col-span-2" /></div><button type="button" onClick={() => setCustomRoutineSteps((current) => current.filter((_, itemIndex) => itemIndex !== index))} className="h-9 w-9 rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600" aria-label="Remove custom routine step"><X size={15} /></button></div>)}
      <button type="button" className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700 hover:text-teal-800" onClick={() => setCustomRoutineSteps((current) => [...current, { title: "", subtitle: "", category: "Custom", time_of_day: "Morning" }])}><Plus size={14} />Add custom routine step</button>
    </Modal>}

    {dietScheduleOpen && <Modal className="care-plan-modal" title={editingFoodId ? "Edit patient food schedule" : "Add patient food schedule"} description="Manage the same optional schedule the patient sees in the app." submitLabel={savingCare ? "Saving…" : "Save food schedule"} submitDisabled={savingCare || !foodName.trim() || (foodFrequency === "weekly" && !foodWeekdays.length)} onClose={() => { if (!savingCare) { setDietScheduleOpen(false); setDietScheduleEditor(null); setEditingFoodId(null); } }} onSubmit={() => { void savePatientFoodSchedule(); }}>
      <p className="mb-3 rounded-xl bg-[#F4F8FB] px-3 py-2 text-xs text-slate-600">Linked assessment: <span className="font-semibold text-[#1A365D]">{selectedAssessment || "Select an assessment in the Hair assessment card"}</span></p>
      <label className="block text-xs font-semibold text-slate-600">Food item<input value={foodName} onChange={(event) => setFoodName(event.target.value)} maxLength={160} className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-normal" placeholder="e.g. lentils" /></label>
      <label className="mt-3 block text-xs font-semibold text-slate-600">Frequency<select value={foodFrequency} onChange={(event) => setFoodFrequency(event.target.value as PatientDietSuggestion["frequency"])} className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-normal"><option value="daily">Daily</option><option value="alternate_days">Every other day</option><option value="weekly">Weekly</option></select></label>
      {foodFrequency === "weekly" && <div className="mt-3"><p className="text-xs font-semibold text-slate-600">Repeat on</p><div className="mt-2 flex flex-wrap gap-2">{[1, 2, 3, 4, 5, 6, 7].map((day) => { const label = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"][day - 1]; const checked = foodWeekdays.includes(day); return <button key={day} type="button" aria-pressed={checked} onClick={() => setFoodWeekdays((current) => checked ? current.filter((value) => value !== day) : [...current, day].sort())} className={`rounded-full border px-3 py-1.5 text-xs ${checked ? "border-teal-700 bg-teal-700 text-white" : "border-slate-200 bg-white text-slate-600"}`}>{label}</button>; })}</div></div>}
    </Modal>}
    {dietOpen && <Modal className="care-plan-modal" title={editingCarePlan ? "Edit diet plan" : "Add diet suggestions"} description="Choose meal options that fit the patient's assessment and needs." submitLabel={savingCare ? "Saving…" : editingCarePlan ? "Save diet changes" : "Save diet suggestions"} submitDisabled={savingCare || (!editingCarePlan && !details.assessments.length)} onClose={() => { setDietOpen(false); setEditingCarePlan(null); }} onSubmit={submitDietSuggestion}>
      <p className="mb-3 rounded-xl bg-[#F4F8FB] px-3 py-2 text-xs text-slate-600">Linked assessment: <span className="font-semibold text-[#1A365D]">{selectedAssessment || "Select an assessment in the Hair assessment card"}</span></p>
      <CareSearch value={dietSearch} onChange={setDietSearch} placeholder="Search meals or nutrients…" />
      {filteredDietOptions.length ? <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">{filteredDietOptions.map((option) => <ImageChoice key={option.id} selected={selectedDietIds.includes(option.id)} title={`${option.type} · ${option.name}`} detail={[option.nutrients, option.benefit].filter(Boolean).join(" · ")} art={option.art} onClick={() => setSelectedDietIds((current) => current.includes(option.id) ? current.filter((id) => id !== option.id) : [...current, option.id])} />)}</div> : <p className="mt-3 rounded-xl bg-slate-50 p-4 text-center text-xs text-slate-500">No matching meal suggestions.</p>}
      {customDietMeals.map((meal, index) => <div key={`custom-meal-${index}`} className="mt-3 grid grid-cols-[minmax(0,1fr)_auto] gap-2 rounded-xl border border-teal-100 bg-teal-50/40 p-3"><div className="grid gap-2 sm:grid-cols-[130px_minmax(0,1fr)]"><select id={`custom-diet-type-${index}`} aria-label={`Custom meal ${index + 1} type`} value={meal.type} onChange={(event) => setCustomDietMeals((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, type: event.target.value } : item))} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"><option>Breakfast</option><option>Lunch</option><option>Snack</option><option>Dinner</option></select><input id={`custom-diet-name-${index}`} aria-label={`Custom meal ${index + 1} meal suggestion`} maxLength={160} value={meal.name} onChange={(event) => setCustomDietMeals((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, name: event.target.value } : item))} placeholder="Meal suggestion" className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs" /><input id={`custom-diet-nutrients-${index}`} aria-label={`Custom meal ${index + 1} nutrients and ingredients`} maxLength={300} value={meal.nutrients} onChange={(event) => setCustomDietMeals((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, nutrients: event.target.value } : item))} placeholder="Nutrients / ingredients" className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs sm:col-span-2" /></div><button type="button" onClick={() => setCustomDietMeals((current) => current.filter((_, itemIndex) => itemIndex !== index))} className="h-9 w-9 rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600" aria-label="Remove custom meal"><X size={15} /></button></div>)}
      <button type="button" className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700 hover:text-teal-800" onClick={() => setCustomDietMeals((current) => [...current, { type: "Breakfast", name: "", nutrients: "", benefit: "" }])}><Plus size={14} />Add custom meal</button>
    </Modal>}

    {withdrawalTarget && <Modal className="care-plan-modal" title="Withdraw care plan" description="The plan will be marked withdrawn and kept in the patient record for audit history." submitLabel={savingCare ? "Withdrawing…" : "Withdraw plan"} submitVariant="danger" submitDisabled={savingCare || withdrawalReason.trim().length < 5} onClose={() => { if (!savingCare) { setWithdrawalTarget(null); setWithdrawalReason(""); } }} onSubmit={() => { void withdrawCarePlan(); }}>
      <p className="rounded-xl bg-amber-50 px-3 py-2.5 text-xs leading-5 text-amber-900">{withdrawalTarget.treatment_name}{withdrawalTarget.reference_no ? ` · ${withdrawalTarget.reference_no}` : ""}</p>
      <label className="mt-3 block text-xs font-semibold text-slate-600">Reason for withdrawal<textarea autoFocus rows={3} maxLength={500} value={withdrawalReason} onChange={(event) => setWithdrawalReason(event.target.value)} placeholder="Explain why this care plan should stop" className="mt-1.5 w-full resize-y rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-normal" disabled={savingCare} aria-required="true" /></label>
      <p className="mt-1 text-[10px] text-slate-400">Enter at least 5 characters. This action preserves the plan and records the reason.</p>
    </Modal>}

    {reportOpen && <Modal title="Upload patient report" description="The file and report name are sent together. It stays private unless you choose to share it now." submitLabel={uploadingReport ? "Uploading…" : shareReportOnUpload ? "Upload & notify patient" : "Upload private report"} submitDisabled={uploadingReport || !reportFile || !reportTitle.trim() || (shareReportOnUpload && (!canShareReports || !uploadConsentConfirmed))} onClose={() => { if (!uploadingReport) setReportOpen(false); }} onSubmit={() => { void uploadReport(); }}>
      <label className="block text-xs font-semibold text-slate-600">Report name<input autoFocus maxLength={160} value={reportTitle} onChange={(event) => setReportTitle(event.target.value)} placeholder="e.g. Blood test results" className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-normal" disabled={uploadingReport} /></label>
      {canShareReports && <label className="mt-3 flex cursor-pointer items-start gap-2 rounded-xl border border-slate-200 bg-[#FAFBFD] p-3 text-xs leading-5 text-slate-700"><input type="checkbox" checked={shareReportOnUpload} onChange={(event) => { setShareReportOnUpload(event.target.checked); setUploadConsentConfirmed(false); }} className="mt-1 accent-teal-700" disabled={uploadingReport} /><span>Share with the patient and send an app notification after upload.</span></label>}
      {canShareReports && shareReportOnUpload && <label className="mt-2 flex cursor-pointer items-start gap-2 rounded-xl border border-teal-100 bg-teal-50/60 p-3 text-xs leading-5 text-teal-950"><input type="checkbox" checked={uploadConsentConfirmed} onChange={(event) => setUploadConsentConfirmed(event.target.checked)} className="mt-1 accent-teal-700" disabled={uploadingReport} /><span>I confirmed that this patient agrees to receive this report in their signed-in app.</span></label>}
      <label className="mt-4 flex cursor-pointer items-center gap-3 rounded-2xl border border-dashed border-slate-300 bg-[#FAFBFD] p-4 transition hover:border-teal-400"><input id="patient-report-file" type="file" accept="application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-powerpoint,application/vnd.openxmlformats-officedocument.presentationml.presentation,text/plain,image/*" className="sr-only" disabled={uploadingReport} onChange={(event) => { const selected = event.target.files?.[0] ?? null; if (selected && selected.size > 25 * 1024 * 1024) { setReportFile(null); onToast("Choose a file smaller than 25 MiB."); event.target.value = ""; return; } setReportFile(selected); }} /><span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-white text-teal-700 shadow-sm"><UploadCloud size={19} /></span><span className="min-w-0 flex-1"><span className="block truncate text-xs font-semibold text-slate-700">{reportFile?.name || "Choose a report file"}</span><span className="mt-1 block text-[10px] text-slate-400">PDF, DOC/DOCX, XLS/XLSX, PPT/PPTX, TXT, or images · up to 25 MiB</span></span>{reportFile && <button type="button" className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:bg-white hover:text-slate-700" onClick={(event) => { event.preventDefault(); event.stopPropagation(); setReportFile(null); const input = document.getElementById("patient-report-file") as HTMLInputElement | null; if (input) input.value = ""; }} aria-label="Remove selected file"><X size={15} /></button>}</label>
      {(!reportTitle.trim() || !reportFile || (shareReportOnUpload && (!canShareReports || !uploadConsentConfirmed))) && <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-900" role="status">{!reportTitle.trim() && !reportFile ? "Enter a report name and choose a file to enable upload." : !reportTitle.trim() ? "Enter a report name to enable upload." : !reportFile ? "Choose a report file to enable upload." : !canShareReports ? "Your account cannot share reports; this upload must stay private." : "Confirm patient consent to enable sharing."}</p>}
    </Modal>}

    {reviewingCheckIn && (
      <Modal
        title="Clinician progress review"
        description={`Add clinical observation or advice for check-in on ${formatDate(reviewingCheckIn.date)}.`}
        submitLabel={savingReview ? "Saving…" : "Save review"}
        submitDisabled={savingReview}
        onClose={() => setReviewingCheckIn(null)}
        onSubmit={() => { void submitCheckInReview(); }}
      >
        <label className="block text-xs font-semibold text-slate-600">
          Clinician note
          <textarea
            autoFocus
            rows={4}
            maxLength={2000}
            className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white p-3 text-sm font-normal text-slate-800 transition-colors"
            placeholder="e.g. Scalp density improved. Maintain minoxidil application routine as advised."
            value={reviewNote}
            disabled={savingReview}
            onChange={(e) => setReviewNote(e.target.value)}
          />
        </label>
        <p className="mt-2 text-[11px] text-slate-400">This clinician note will be saved to the patient record and displayed in the patient timeline.</p>
      </Modal>
    )}
  </div>;
}

function SectionHeading({ icon, title, subtitle }: { icon: React.ReactNode; title: string; subtitle: string }) { return <div className="flex items-start gap-3"><span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#EFF7F8] text-teal-700">{icon}</span><div><h2 className="text-base font-bold text-[#1A365D]">{title}</h2><p className="mt-1 text-xs leading-5 text-slate-500">{subtitle}</p></div></div>; }
function SafetyFact({ label, value }: { label: string; value: string }) { return <div className="rounded-xl border border-amber-100 bg-white/70 px-3 py-2"><p className="text-[9px] font-bold uppercase tracking-wide text-amber-700/70">{label}</p><p className="mt-1 break-words text-[11px] font-medium leading-4 text-amber-950">{value}</p></div>; }
function IdentityLine({ icon, label, value }: { icon: React.ReactNode; label: string; value?: string | number | null }) { return <div className="flex min-w-0 items-start gap-3"><span className="mt-0.5 shrink-0 text-teal-700">{icon}</span><div className="min-w-0"><p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">{label}</p><p className="mt-1 break-words text-sm font-medium text-slate-700">{value === null || value === undefined || value === "" ? "Not provided" : value}</p></div></div>; }
function IdentityValue({ label, value }: { label: string; value?: string | number | null }) { return <div className="min-w-0"><p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">{label}</p><p className="mt-1 break-words text-xs font-medium leading-5 text-slate-700">{value === null || value === undefined || value === "" ? "Not provided" : value}</p></div>; }
function CompactMetric({ label, value }: { label: string; value: number }) { return <div className="px-2"><p className="text-base font-bold text-[#1A365D]">{value}</p><p className="mt-0.5 text-[10px] font-medium text-slate-500">{label}</p></div>; }
function CareSearch({ value, onChange, placeholder }: { value: string; onChange: (value: string) => void; placeholder: string }) { return <label className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-slate-400"><Search size={15} className="shrink-0" /><span className="sr-only">Search options</span><input value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} className="min-w-0 flex-1 border-0 bg-transparent text-sm text-slate-700 shadow-none placeholder:text-slate-400" /></label>; }
function EmptyState({ icon, title, detail }: { icon: React.ReactNode; title: string; detail: string }) { return <div className="mt-4 grid justify-items-center rounded-xl border border-dashed border-slate-200 px-5 py-7 text-center"><span className="text-slate-300">{icon}</span><p className="mt-2 text-sm font-semibold text-slate-600">{title}</p><p className="mt-1 max-w-sm text-xs leading-5 text-slate-400">{detail}</p></div>; }
