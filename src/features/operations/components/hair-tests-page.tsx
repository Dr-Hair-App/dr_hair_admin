"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Calendar, Check, ClipboardCheck, EyeOff, FileCheck2, FileText, FileUp, RefreshCw, Share2 } from "lucide-react";
import { Button, FormFileInput, FormInput, FormSelect, Modal, PageHeader, StatusPill, TableToolbar } from "../../shared/components/ui";
import type { AdminPermissionId, PatientRecord } from "../../shared/types";
import type { HairTestRecord, HairTestStatus } from "../types";
import { cachedFetch, TTL_PROFILES } from "../../shared/lib/api-cache";
import { prepareMediaUploadFile } from "../../shared/lib/smart-image-upload";

function formatFileSize(bytes?: number): string | null {
  if (!bytes || !Number.isFinite(bytes) || bytes <= 0) return null;
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

const permissionLabels: Record<HairTestStatus, string> = {
  Draft: "Draft",
  "In review": "In review",
  Approved: "Approved",
  Shared: "Shared with patient",
  Private: "Private",
};

export function HairTestsPage({
  patients,
  permissions,
  actor,
  onToast,
  onAudit,
}: {
  patients: PatientRecord[];
  permissions: AdminPermissionId[];
  actor: string;
  onToast: (message: string) => void;
  onAudit: (action: string, target: string) => void;
}) {
  const router = useRouter();
  const [records, setRecords] = useState<HairTestRecord[]>([]);
  const [patientsList, setPatientsList] = useState<PatientRecord[]>(patients);
  const patientsListRef = useRef<PatientRecord[]>(patients);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [kindFilter, setKindFilter] = useState("all");
  const [patientId, setPatientId] = useState(patients[0]?.id ?? "");

  useEffect(() => {
    const controller = new AbortController();
    cachedFetch("/api/admin/users?page=1&limit=100", { signal: controller.signal }, TTL_PROFILES.navigationShort)
      .then((res) => (res.ok ? (res.json() as Promise<{ data?: { items?: Record<string, unknown>[] } }>) : null))
      .then((result) => {
        const items = result?.data?.items;
        if (Array.isArray(items) && items.length > 0) {
          const live: PatientRecord[] = items.map((u: Record<string, unknown>) => {
            const name = String(u.name || "Unnamed patient");
            return {
              id: String(u.id ?? ""),
              patientCode: typeof u.patient_code === "string" ? u.patient_code : undefined,
              name,
              initials: name.split(/\s+/).map((part) => part[0] || "").join("").slice(0, 2).toUpperCase(),
              email: String(u.email || ""),
              phone: String(u.phone || ""),
              assessment: "",
              submitted: "",
              status: "Active",
            };
          });
          patientsListRef.current = live;
          setPatientsList(live);
          setPatientId((curr) => (curr && live.some((p) => p.id === curr) ? curr : live[0]?.id || ""));
        }
      })
      .catch(() => {});
    return () => controller.abort();
  }, []);
  const [testName, setTestName] = useState("Scalp analysis");
  const [testDate, setTestDate] = useState(new Date().toISOString().slice(0, 10));
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [shareOnUpload, setShareOnUpload] = useState(false);
  const [uploadConsentConfirmed, setUploadConsentConfirmed] = useState(false);

  const [reportToConfirmVisibility, setReportToConfirmVisibility] = useState<{
    record: HairTestRecord;
    targetVisibility: "Shared" | "Private";
  } | null>(null);
  const [patientConsentConfirmed, setPatientConsentConfirmed] = useState(false);
  const [updatingReportVisibility, setUpdatingReportVisibility] = useState(false);

  const canUpload = permissions.includes("hair-tests.upload");
  const canSubmit = permissions.includes("hair-tests.submit");
  const canApprove = permissions.includes("reports.approve") || permissions.includes("assessments.review");
  const canShare = permissions.includes("reports.share") || permissions.includes("documents.share");
  const canViewAllReports = permissions.includes("documents.view") || canApprove || canShare;
  const reportListEndpoint = canViewAllReports ? "/api/admin/reports" : "/api/admin/reports/mine";
  const canView = permissions.includes("hair-tests.view") || canUpload || canApprove || canShare;

  const loadRecords = useCallback(async (signal?: AbortSignal) => {
    try {
      const [testsRes, reportsRes] = await Promise.all([
        cachedFetch("/api/admin/hair-tests?limit=50", { signal }, TTL_PROFILES.navigationShort)
          .then((res) => (res.ok ? (res.json() as Promise<{ data?: { items?: Record<string, unknown>[] }; items?: Record<string, unknown>[] }>) : null))
          .catch(() => null),
        cachedFetch(reportListEndpoint, { signal }, TTL_PROFILES.navigationShort)
          .then((res) => (res.ok ? (res.json() as Promise<{ data?: { reports?: Record<string, unknown>[] } }>) : null))
          .catch(() => null),
      ]);

      const combined: HairTestRecord[] = [];

      const rawTests = testsRes?.data?.items || testsRes?.items;
      if (Array.isArray(rawTests) && rawTests.length > 0) {
        rawTests.forEach((t: Record<string, unknown>) => {
          if (String(t.status || "").toLowerCase() === "archived") return;
          const patient = patientsListRef.current.find((p) => String(p.id) === String(t.userId));
          const stage = String(t.hair_loss_stage || t.stage || t.main_concern || "Scalp screening");
          const photos = Array.isArray(t.scalp_photos)
            ? t.scalp_photos.filter((photo): photo is Record<string, unknown> => Boolean(photo) && typeof photo === "object")
            : [];
          const photoCount = photos.length;
          const photoBytes = photos.reduce((total, photo) => {
            const bytes = Number(photo.bytes);
            return total + (Number.isFinite(bytes) && bytes > 0 ? bytes : 0);
          }, 0);
          const photoTypes = [...new Set(photos.map((photo) => {
            const mimeType = typeof photo.mime_type === "string" ? photo.mime_type : "";
            const format = typeof photo.format === "string" ? photo.format : "";
            return mimeType || (format ? `image/${format.toLowerCase()}` : "");
          }).filter(Boolean))];
          const status = String(t.status || "submitted").toLowerCase();
          const isApproved = Boolean(t.reviewed) || status === "reviewed";
          const isInReview = !isApproved && (status === "under_review" || status === "submitted" || status === "review" || status === "pending");
          combined.push({
            id: String(t.reference_no || t.id),
            patientId: String(t.userId),
            patientName: patient?.name || String(t.name || `Patient #${t.userId}`),
            testName: `Hair assessment · ${stage}`,
            testDate: t.created_at ? new Date(String(t.created_at)).toISOString().slice(0, 10) : "—",
            fileName: photoCount > 0 ? `${photoCount} scalp photos attached` : "Clinical questionnaire",
            fileType: photoCount > 0 ? (photoTypes.length === 1 ? photoTypes[0] : photoTypes.length > 1 ? "Multiple image formats" : "") : "",
            fileSize: photoBytes || undefined,
            status: isApproved ? "Approved" : isInReview ? "In review" : "Draft",
            aiAssessmentStatus: String(
              (t.ai_assessment && typeof t.ai_assessment === "object"
                ? (t.ai_assessment as Record<string, unknown>).ai_status
                : undefined) === "unavailable"
                ? "unavailable"
                : t.ai_assessment_status || (t.ai_assessment ? "ready" : "not_available")
            ) as NonNullable<HairTestRecord["aiAssessmentStatus"]>,
            createdAt: t.created_at ? new Intl.DateTimeFormat("en-IN", { dateStyle: "medium" }).format(new Date(String(t.created_at))) : "Recently",
            uploadedBy: "Patient via app",
            recordKind: "assessment",
          });
        });
      }

      const reportItems = reportsRes?.data?.reports;
      if (Array.isArray(reportItems) && reportItems.length > 0) {
        reportItems.forEach((r: Record<string, unknown>) => {
          const patient = patientsListRef.current.find((p) => String(p.id) === String(r.userId));
          combined.push({
            id: String(r.id),
            patientId: String(r.userId),
            patientName: patient?.name || `Patient #${r.userId}`,
            testName: String(r.title || "Clinical Report"),
            testDate: r.created_at ? new Date(String(r.created_at)).toISOString().slice(0, 10) : "—",
            fileName: String(r.file_name || "report.pdf"),
            fileType: String(r.mime_type || ""),
            fileSize: Number(r.bytes) > 0 ? Number(r.bytes) : undefined,
            status: r.visibility === "Shared" ? "Shared" : "Private",
            createdAt: r.created_at ? new Intl.DateTimeFormat("en-IN", { dateStyle: "medium" }).format(new Date(String(r.created_at))) : "Recently",
            uploadedBy: String(r.uploaded_by || actor),
            recordKind: "report",
          });
        });
      }

      setRecords(combined);
    } catch {
      // Keep previous records on fetch error
    }
  }, [actor, reportListEndpoint]);

  useEffect(() => {
    const controller = new AbortController();
    const deferredLoad = window.setTimeout(() => { void loadRecords(controller.signal); }, 0);
    return () => { window.clearTimeout(deferredLoad); controller.abort(); };
  }, [loadRecords]);

  const recordsWithPatientNames = useMemo(() => {
    if (patientsList.length === 0) return records;
    const patientNames = new Map(patientsList.map((patient) => [String(patient.id), patient.name]));
    return records.map((record) => {
      if (!record.patientName || record.patientName.startsWith("Patient #")) {
        const patientName = patientNames.get(String(record.patientId));
        if (patientName) return { ...record, patientName };
      }
      return record;
    });
  }, [patientsList, records]);

  const filtered = useMemo(() => recordsWithPatientNames.filter((record) => {
    const matchesQuery = `${record.id} ${record.patientId} ${record.patientName} ${record.testName} ${record.fileName} ${record.status} ${record.aiAssessmentStatus || ""}`.toLowerCase().includes(query.toLowerCase());
    const matchesStatus = statusFilter === "all" || record.status === statusFilter;
    const matchesKind = kindFilter === "all" || record.recordKind === kindFilter;
    return matchesQuery && matchesStatus && matchesKind;
  }), [recordsWithPatientNames, query, statusFilter, kindFilter]);
  const inReviewCount = recordsWithPatientNames.filter((record) => record.recordKind === "assessment" && record.status === "In review").length;
  const approvedCount = recordsWithPatientNames.filter((record) => record.status === "Approved").length;
  const sharedCount = recordsWithPatientNames.filter((record) => record.status === "Shared").length;
  const pendingAiCount = recordsWithPatientNames.filter((record) => record.recordKind === "assessment" && ["queued", "processing"].includes(record.aiAssessmentStatus || "")).length;
  const failedAiCount = recordsWithPatientNames.filter((record) => record.recordKind === "assessment" && record.aiAssessmentStatus === "failed").length;
  const unavailableAiCount = recordsWithPatientNames.filter((record) => record.recordKind === "assessment" && record.aiAssessmentStatus === "unavailable").length;

  const addFile = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canUpload || uploading) return;
    const patient = patientsList.find((item) => item.id === patientId);
    if (!patient || !testName.trim() || !file || (shareOnUpload && !uploadConsentConfirmed)) {
      onToast("Choose a patient, test name, date, and result file.");
      return;
    }

    setUploading(true);
    try {
      const uploadFile = await prepareMediaUploadFile(file);
      const formData = new FormData();
      formData.append("file", uploadFile, uploadFile.name);
      formData.append("title", testName.trim());
      if (shareOnUpload) {
        formData.append("visibility", "Shared");
        formData.append("patient_consent_confirmed", "true");
      }

      const res = await fetch(`/api/admin/users/${encodeURIComponent(patient.id)}/reports`, {
        method: "POST",
        body: formData,
      });

      if (res.ok) {
        const body = (await res.json()) as { data?: Record<string, unknown> };
        const r = body.data || {};
        const newRecord: HairTestRecord = {
          id: String(r.id || `rpt_${Date.now().toString().slice(-6)}`),
          patientId: patient.id,
          patientName: patient.name,
          testName: String(r.title || testName.trim()),
          testDate,
          fileName: String(r.file_name || uploadFile.name),
          fileType: String(r.mime_type || uploadFile.type || "application/pdf"),
          fileSize: Number(r.bytes) || uploadFile.size,
          status: r.visibility === "Shared" ? "Shared" : "Private",
          createdAt: new Intl.DateTimeFormat("en-IN", { dateStyle: "medium" }).format(new Date()),
          uploadedBy: actor,
          recordKind: "report",
        };
        setRecords((current) => [newRecord, ...current]);
        setFile(null);
        setShareOnUpload(false);
        setUploadConsentConfirmed(false);
        event.currentTarget.reset();
        onAudit("uploaded patient report", `${patient.id} · ${newRecord.testName}`);
        const storedBytes = Number(r.stored_bytes);
        const saved = r.compressed === true && storedBytes > 0 && storedBytes < uploadFile.size
          ? ` Lossless storage saved ${Math.round((1 - storedBytes / uploadFile.size) * 100)}%.`
          : "";
        const delivery = (r.notification_delivery && typeof r.notification_delivery === "object"
          ? r.notification_delivery
          : {}) as { inboxCreated?: boolean; pushStatus?: string; pushSent?: number; pushFailed?: number };
        const notificationMessage = delivery.inboxCreated
          ? delivery.pushStatus === "sent"
            ? `In-app notification saved and push sent to ${delivery.pushSent} device${delivery.pushSent === 1 ? "" : "s"}.`
            : delivery.pushStatus === "failed"
              ? `In-app notification saved, but push delivery failed for ${delivery.pushFailed} device${delivery.pushFailed === 1 ? "" : "s"}.`
              : delivery.pushStatus === "no_devices"
                ? "In-app notification saved; no push-enabled device is registered."
                : "In-app notification saved; push delivery status is unavailable."
          : "Report shared, but its in-app notification could not be saved.";
        onToast(shareOnUpload
          ? `Clinical report uploaded and shared. ${notificationMessage}${saved}`
          : `Clinical report uploaded privately.${saved} Share with patient when ready.`);
      } else {
        const err = (await res.json().catch(() => ({}))) as { message?: string };
        onToast(err.message || "Failed to upload report.");
      }
    } catch {
      onToast("Could not upload report. Check network connection.");
    } finally {
      setUploading(false);
    }
  };

  const updateAssessmentStatus = async (record: HairTestRecord, nextStatus: HairTestStatus) => {
    const allowed = nextStatus === "In review" ? canSubmit : nextStatus === "Approved" ? canApprove : false;
    if (!allowed) return;

    const backendStatus = nextStatus === "In review" ? "under_review" : "reviewed";
    try {
      const res = await fetch(`/api/admin/hair-tests/${encodeURIComponent(record.id)}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: backendStatus }),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { message?: string };
        onToast(err.message || "Failed to update assessment status.");
        return;
      }
      setRecords((current) => current.map((item) => (item.id === record.id ? { ...item, status: nextStatus } : item)));
      onAudit(
        nextStatus === "In review" ? "submitted for doctor review" : "approved hair test",
        `${record.id} · ${record.patientName}`
      );
      onToast(`${record.id} marked ${permissionLabels[nextStatus].toLowerCase()}.`);
    } catch {
      onToast("Could not update assessment status. Check network connection.");
    }
  };

  const confirmReportVisibility = async () => {
    if (!reportToConfirmVisibility) return;
    const { record, targetVisibility } = reportToConfirmVisibility;
    setUpdatingReportVisibility(true);
    try {
      const res = await fetch(
        `/api/admin/users/${encodeURIComponent(record.patientId)}/reports/${encodeURIComponent(record.id)}/visibility`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            visibility: targetVisibility,
            ...(targetVisibility === "Shared" ? { patient_consent_confirmed: patientConsentConfirmed } : {}),
          }),
        }
      );
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { message?: string };
        throw new Error(err.message || "Failed to update report visibility.");
      }
      const json = (await res.json().catch(() => ({}))) as { data?: { visibility?: string } };
      const updatedVis = (json?.data?.visibility as HairTestStatus) || targetVisibility;
      setRecords((curr) =>
        curr.map((item) => (item.id === record.id ? { ...item, status: updatedVis } : item))
      );
      onAudit(
        targetVisibility === "Shared" ? "shared patient report" : "hid patient report",
        `${record.patientId} · ${record.testName}`
      );
      onToast(
        targetVisibility === "Shared"
          ? `${record.testName} is now visible to the patient.`
          : `${record.testName} is now hidden from the patient.`
      );
      setReportToConfirmVisibility(null);
      setPatientConsentConfirmed(false);
    } catch (cause) {
      onToast(cause instanceof Error ? cause.message : "Failed to update report visibility.");
    } finally {
      setUpdatingReportVisibility(false);
    }
  };

  if (!canView) return <div className="page-wrap w-full min-w-0"><section className="card empty-state">You don’t have permission to view hair test records.</section></div>;

  return (
    <div className="page-wrap w-full min-w-0">
      <PageHeader eyebrow="Clinical workspace" title="Hair tests & reports" description="Keep patient test files in one review queue, then approve and share results when they are ready." />
      <div className="notice" style={{ marginBottom: 15 }}>
        <FileCheck2 size={14} />
        <span>Malware scanning is not configured. Reports can stay private, but patient sharing is blocked until a clean scan is available.</span>
      </div>
      {canUpload && (
        <form className="card hair-test-upload w-full overflow-hidden" onSubmit={addFile}>
          <div className="flex flex-col gap-2 border-b border-slate-100 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
            <div className="min-w-0">
              <h2 className="card-title">Add a patient test result</h2>
              <p className="card-note">PDF, DOC/DOCX, XLS/XLSX, PPT/PPTX, TXT, and supported images · up to 25 MiB</p>
            </div>
            <span className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-700 sm:inline-flex" aria-hidden="true">
              <FileUp size={17} />
            </span>
          </div>
          <div className="grid grid-cols-1 gap-4 p-4 md:grid-cols-2 sm:p-5">
            <FormSelect
              label="Patient"
              required
              value={patientId}
              onChange={(event) => setPatientId(event.target.value)}
              placeholder="Select a patient..."
              options={patientsList.map((patient) => ({
                value: patient.id,
                label: `${patient.name} · ${patient.patientCode || patient.id}`,
              }))}
            />
            <FormInput
              label="Test name"
              required
              value={testName}
              onChange={(event) => setTestName(event.target.value)}
              placeholder="e.g. Hair density test"
            />
            <FormInput
              label="Test date"
              type="date"
              required
              value={testDate}
              onChange={(event) => setTestDate(event.target.value)}
            />
            <FormFileInput
              label="Result file"
              required
              file={file}
              accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt"
              placeholder="Choose PDF, document, or image..."
              hint="Private by default. Small reports are losslessly compressed when beneficial."
              onFileSelect={(next, input) => {
                if (next && next.size > 25 * 1024 * 1024) {
                  onToast("Choose a file smaller than 25 MiB.");
                  input.value = "";
                  return;
                }
                setFile(next);
              }}
            />
          </div>
          {canShare && (
            <div className="space-y-2 px-4 pb-4 sm:px-5">
              <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-slate-200 bg-[#FAFBFD] p-3 text-xs leading-5 text-slate-700">
                <input
                  type="checkbox"
                  checked={shareOnUpload}
                  onChange={(event) => {
                    setShareOnUpload(event.target.checked);
                    setUploadConsentConfirmed(false);
                  }}
                  className="mt-1 accent-teal-700"
                  disabled={uploading}
                />
                <span>Share with the selected patient and send an app notification after upload.</span>
              </label>
              {shareOnUpload && (
                <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-teal-100 bg-teal-50/60 p-3 text-xs leading-5 text-teal-950">
                  <input
                    type="checkbox"
                    checked={uploadConsentConfirmed}
                    onChange={(event) => setUploadConsentConfirmed(event.target.checked)}
                    className="mt-1 accent-teal-700"
                    disabled={uploading}
                  />
                  <span>I confirmed this patient agrees to receive the report in their signed-in app.</span>
                </label>
              )}
            </div>
          )}
          <div className="flex flex-col-reverse gap-2 border-t border-slate-100 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-end sm:px-5">
            <Button
              type="submit"
              variant="primary"
              className="w-full sm:w-auto"
              isLoading={uploading}
              loadingText="Uploading..."
              disabled={uploading || (shareOnUpload && (!canShare || !uploadConsentConfirmed))}
              icon={<FileUp size={14} />}
            >
              {shareOnUpload ? "Upload & notify patient" : "Add test record"}
            </Button>
          </div>
        </form>
      )}

      <section className="card hair-test-queue w-full overflow-hidden">
        <div className="flex flex-col gap-3 px-4 pt-4 pb-3 sm:flex-row sm:items-start sm:justify-between sm:px-5 sm:pt-5">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="card-title">Test review queue</h2>
              <span className="hair-test-count">{records.length} records</span>
            </div>
            <p className="card-note mt-1">
              Review patient hair assessments, approve diagnostics, and manage clinical report visibility.
            </p>
          </div>
          <Button
            type="button"
            variant="secondary"
            size="small"
            className="w-full shrink-0 sm:w-auto"
            onClick={() => void loadRecords()}
            icon={<RefreshCw size={13} />}
            aria-label="Refresh assessment and AI queue status"
          >
            Refresh status
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-2 px-4 pb-3 sm:px-5">
          <button
            type="button"
            onClick={() => setStatusFilter("all")}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold transition-colors ${
              statusFilter === "all"
                ? "border-slate-800 bg-slate-800 text-white"
                : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
            }`}
          >
            All <span className="opacity-75">{recordsWithPatientNames.length}</span>
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter(statusFilter === "In review" ? "all" : "In review")}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold transition-colors ${
              statusFilter === "In review"
                ? "border-amber-300 bg-amber-50 text-amber-900"
                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            }`}
          >
            In review <span className="opacity-75">{inReviewCount}</span>
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter(statusFilter === "Approved" ? "all" : "Approved")}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold transition-colors ${
              statusFilter === "Approved"
                ? "border-emerald-300 bg-emerald-50 text-emerald-900"
                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            }`}
          >
            Approved <span className="opacity-75">{approvedCount}</span>
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter(statusFilter === "Shared" ? "all" : "Shared")}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold transition-colors ${
              statusFilter === "Shared"
                ? "border-teal-300 bg-teal-50 text-teal-900"
                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            }`}
          >
            Shared <span className="opacity-75">{sharedCount}</span>
          </button>
          {(pendingAiCount > 0 || failedAiCount > 0 || unavailableAiCount > 0) && (
            <span className="ml-auto hidden text-[11px] text-slate-400 sm:inline-flex sm:items-center sm:gap-2">
              {pendingAiCount > 0 && <span>{pendingAiCount} AI pending</span>}
              {failedAiCount > 0 && <span className="text-rose-600">{failedAiCount} AI failed</span>}
              {unavailableAiCount > 0 && <span>{unavailableAiCount} AI unavailable</span>}
            </span>
          )}
        </div>

        <TableToolbar
          value={query}
          onChange={setQuery}
          placeholder="Search by patient, test, ID, or file name..."
          right={
            <div className="grid w-full grid-cols-1 gap-2 sm:flex sm:w-auto sm:items-center">
              <FormSelect
                aria-label="Filter by status"
                value={statusFilter}
                onChange={(event) => setStatusFilter(event.target.value)}
                containerClassName="w-full sm:w-40"
                options={[
                  { value: "all", label: "All statuses" },
                  { value: "In review", label: "In review" },
                  { value: "Approved", label: "Approved" },
                  { value: "Shared", label: "Shared" },
                  { value: "Private", label: "Private" },
                  { value: "Draft", label: "Draft" },
                ]}
              />
              <FormSelect
                aria-label="Filter by record type"
                value={kindFilter}
                onChange={(event) => setKindFilter(event.target.value)}
                containerClassName="w-full sm:w-40"
                options={[
                  { value: "all", label: "All record types" },
                  { value: "assessment", label: "Hair assessments" },
                  { value: "report", label: "Clinical reports" },
                ]}
              />
            </div>
          }
        />

        {/* Mobile & Tablet Card View (< lg) */}
        <div className="grid gap-3 px-4 pb-4 lg:hidden">
          {filtered.map((record) => {
            const isReport = record.recordKind === "report";
            const sizeLabel = formatFileSize(record.fileSize);
            return (
              <article
                key={record.id}
                className="rounded-xl border border-slate-200/90 bg-white p-3.5 transition-colors hover:border-slate-300"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <h3 className="truncate text-sm font-bold text-[#1A365D]">{record.patientName}</h3>
                    <p className="mt-0.5 truncate text-[11px] text-slate-400">
                      {record.patientId} · {record.id}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <StatusPill status={record.status} />
                    {record.recordKind === "assessment" && record.aiAssessmentStatus && (
                      <StatusPill status={`AI ${record.aiAssessmentStatus}`} />
                    )}
                  </div>
                </div>

                <div className="mt-3 grid gap-2 rounded-lg bg-[#F8FAFC] p-2.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-700">{record.testName}</span>
                    <span className="inline-flex shrink-0 items-center gap-1 text-[11px] text-slate-500">
                      <Calendar size={12} aria-hidden="true" />
                      {record.testDate}
                    </span>
                  </div>
                  <div className="flex items-start gap-2 text-[11px] text-slate-600">
                    <FileText size={13} className="mt-0.5 shrink-0 text-slate-400" aria-hidden="true" />
                    <div className="min-w-0">
                      <div className="truncate font-medium text-slate-700">{record.fileName}</div>
                      <div className="text-[10px] text-slate-400">
                        {sizeLabel ?? (record.fileName === "Clinical questionnaire" ? "Questionnaire only" : "File size unavailable")} · added by {record.uploadedBy}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {record.recordKind === "assessment" && (
                    <Button
                      type="button"
                      variant="secondary"
                      size="small"
                      className="flex-1 sm:flex-none"
                      onClick={() => router.push(`/patients/${encodeURIComponent(record.patientId)}/assessments/${encodeURIComponent(record.id)}`)}
                    >
                      View assessment
                    </Button>
                  )}
                  {!isReport && record.status === "Draft" && canSubmit && (
                    <Button
                      type="button"
                      variant="secondary"
                      size="small"
                      className="flex-1 sm:flex-none"
                      icon={<ClipboardCheck size={13} />}
                      onClick={() => void updateAssessmentStatus(record, "In review")}
                    >
                      Submit
                    </Button>
                  )}
                  {!isReport && record.status === "In review" && canApprove && (
                    <Button
                      type="button"
                      variant="primary"
                      size="small"
                      className="flex-1 sm:flex-none"
                      icon={<Check size={13} />}
                      onClick={() => void updateAssessmentStatus(record, "Approved")}
                    >
                      Approve
                    </Button>
                  )}
                  {isReport && record.status === "Private" && canShare && (
                    <Button
                      type="button"
                      variant="primary"
                      size="small"
                      className="flex-1 sm:flex-none"
                      icon={<Share2 size={13} />}
                      onClick={() => {
                        setPatientConsentConfirmed(false);
                        setReportToConfirmVisibility({ record, targetVisibility: "Shared" });
                      }}
                    >
                      Share with patient
                    </Button>
                  )}
                  {isReport && record.status === "Shared" && canShare && (
                    <Button
                      type="button"
                      variant="secondary"
                      size="small"
                      className="flex-1 sm:flex-none"
                      icon={<EyeOff size={13} />}
                      onClick={() => {
                        setReportToConfirmVisibility({ record, targetVisibility: "Private" });
                      }}
                    >
                      Hide from patient
                    </Button>
                  )}
                  {isReport && record.status === "Private" && !canShare && (
                    <span className="text-[11px] text-slate-400">Private · Super Admin can share</span>
                  )}
                  {isReport && record.status === "Shared" && !canShare && (
                    <span className="text-[11px] text-slate-400">Visible in patient app</span>
                  )}
                </div>
              </article>
            );
          })}
          {filtered.length === 0 && (
            <div className="empty-state">
              {records.length === 0
                ? "No hair assessment submissions or clinical reports yet."
                : "No hair test records match this search or filter."}
            </div>
          )}
        </div>

        {/* Desktop Table View (>= lg) */}
        <div className="table-wrap hidden lg:block">
          <table>
            <thead>
              <tr>
                <th>Patient</th>
                <th>Test</th>
                <th>File</th>
                <th>Test date</th>
                <th>Status</th>
                <th className="text-right">Workflow</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((record) => {
                const isReport = record.recordKind === "report";
                const sizeLabel = formatFileSize(record.fileSize);
                return (
                  <tr key={record.id}>
                    <td>
                      <strong className="text-[#1A365D]">{record.patientName}</strong>
                      <div className="person-sub">{record.patientId} · {record.id}</div>
                    </td>
                    <td>
                      <span className="font-medium text-slate-700">{record.testName}</span>
                    </td>
                    <td>
                      <div className="hair-test-file">
                        <span className="font-medium text-slate-700">{record.fileName}</span>
                        <small>{sizeLabel ?? (record.fileName === "Clinical questionnaire" ? "Questionnaire only" : "File size unavailable")} · added by {record.uploadedBy}</small>
                      </div>
                    </td>
                    <td className="whitespace-nowrap text-slate-600">{record.testDate}</td>
                    <td>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <StatusPill status={record.status} />
                        {record.recordKind === "assessment" && record.aiAssessmentStatus && (
                          <StatusPill status={`AI ${record.aiAssessmentStatus}`} />
                        )}
                      </div>
                    </td>
                    <td>
                      <div className="hair-test-actions justify-end">
                        {record.recordKind === "assessment" && (
                          <Button
                            type="button"
                            variant="secondary"
                            size="small"
                            onClick={() => router.push(`/patients/${encodeURIComponent(record.patientId)}/assessments/${encodeURIComponent(record.id)}`)}
                          >
                            View assessment
                          </Button>
                        )}
                        {!isReport && record.status === "Draft" && canSubmit && (
                          <Button
                            type="button"
                            variant="secondary"
                            size="small"
                            icon={<ClipboardCheck size={13} />}
                            onClick={() => void updateAssessmentStatus(record, "In review")}
                          >
                            Submit
                          </Button>
                        )}
                        {!isReport && record.status === "In review" && canApprove && (
                          <Button
                            type="button"
                            variant="primary"
                            size="small"
                            icon={<Check size={13} />}
                            onClick={() => void updateAssessmentStatus(record, "Approved")}
                          >
                            Approve
                          </Button>
                        )}
                        {isReport && record.status === "Private" && canShare && (
                          <Button
                            type="button"
                            variant="primary"
                            size="small"
                            icon={<Share2 size={13} />}
                            onClick={() => {
                              setPatientConsentConfirmed(false);
                              setReportToConfirmVisibility({ record, targetVisibility: "Shared" });
                            }}
                          >
                            Share with patient
                          </Button>
                        )}
                        {isReport && record.status === "Shared" && canShare && (
                          <Button
                            type="button"
                            variant="secondary"
                            size="small"
                            icon={<EyeOff size={13} />}
                            onClick={() => {
                              setReportToConfirmVisibility({ record, targetVisibility: "Private" });
                            }}
                          >
                            Hide from patient
                          </Button>
                        )}
                        {isReport && record.status === "Private" && !canShare && (
                          <span className="person-sub">Private · Super Admin can share</span>
                        )}
                        {isReport && record.status === "Shared" && !canShare && (
                          <span className="person-sub">Visible in patient app</span>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={6}>
                    <div className="empty-state">
                      {records.length === 0
                        ? "No hair assessment submissions or clinical reports yet."
                        : "No hair test records match this search or filter."}
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="table-footer flex-col items-start gap-1.5 sm:flex-row sm:items-center sm:justify-between">
          <span>Showing {filtered.length} of {records.length} test records</span>
          <span>Stored in secure Cloudflare R2 clinical storage</span>
        </div>
      </section>

      {reportToConfirmVisibility && (
        <Modal
          title={reportToConfirmVisibility.targetVisibility === "Shared" ? "Share report with patient?" : "Hide report from patient?"}
          description={
            reportToConfirmVisibility.targetVisibility === "Shared"
              ? "Only this patient’s signed-in app account can view the report. The DHP patient ID alone does not grant access."
              : "The patient will no longer see this report in their signed-in clinical record."
          }
          submitLabel={
            updatingReportVisibility
              ? "Updating…"
              : reportToConfirmVisibility.targetVisibility === "Shared"
              ? "Share report"
              : "Hide report"
          }
          submitDisabled={
            updatingReportVisibility ||
            (reportToConfirmVisibility.targetVisibility === "Shared" && !patientConsentConfirmed)
          }
          onClose={() => {
            if (!updatingReportVisibility) {
              setReportToConfirmVisibility(null);
              setPatientConsentConfirmed(false);
            }
          }}
          onSubmit={() => {
            void confirmReportVisibility();
          }}
        >
          <div className="rounded-xl border border-slate-200 bg-[#FAFBFD] p-3">
            <p className="text-sm font-semibold text-[#1A365D]">
              {reportToConfirmVisibility.record.testName}
            </p>
            <p className="mt-1 break-all text-xs text-slate-500">
              {reportToConfirmVisibility.record.fileName} · Patient {reportToConfirmVisibility.record.patientName} ({reportToConfirmVisibility.record.patientId})
            </p>
          </div>
          {reportToConfirmVisibility.targetVisibility === "Shared" && (
            <label className="mt-3 flex cursor-pointer items-start gap-2 rounded-xl border border-teal-100 bg-teal-50/60 p-3 text-xs leading-5 text-teal-950">
              <input
                type="checkbox"
                checked={patientConsentConfirmed}
                onChange={(e) => setPatientConsentConfirmed(e.target.checked)}
                className="mt-1 accent-teal-700"
              />
              <span>I confirmed with the patient that this report may be shared to their signed-in app account.</span>
            </label>
          )}
          <p className="mt-3 text-xs leading-5 text-slate-500">
            This grants access only inside the patient’s authenticated app.
          </p>
        </Modal>
      )}
    </div>
  );
}
