"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Building2,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  Clock,
  DollarSign,
  Download,
  Eye,
  FileText,
  Filter,
  Plus,
  Printer,
  Sparkles,
  Stethoscope,
  UsersRound,
  ZoomIn,
} from "lucide-react";
import { Avatar, Modal, PageHeader, Skeleton, StatusPill, TableToolbar } from "../../shared/components/ui";
import type { BookingRecord, PatientRecord } from "../../shared/types";
import type { AdminPermissionId } from "../../shared/types";
import { OrdersPage } from "./orders-page";
import { AppointmentBillingControl } from "./appointment-billing-control";
import { cachedFetch, invalidateCache, TTL_PROFILES } from "../../shared/lib/api-cache";
import { AppointmentScheduleControl } from "./appointment-schedule-control";

type CareOperationsKind = "patients" | "bookings";
type BookingDateRange = "upcoming" | "past" | "all";
type ClinicSession = { label: string; opens_at: string; closes_at: string };
type ClinicSchedule = { timezone?: string; booking_window_days: number | null; slot_interval_minutes: number | null; weekly_closed_weekdays: number[]; sessions: ClinicSession[]; appointment_duration_minutes?: number | null; appointment_services?: string[]; clinic_name?: string; clinic_address?: string; doctor_name?: string; room?: string; is_configured: boolean };
const weekdayLabels = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

export function OperationsPage({
  kind,
  globalSearch,
  onToast,
  permissions = [],
  onAudit = () => {},
  initialDateFilter = "",
  onOpenPatient,
}: {
  kind: "patients" | "orders" | "bookings";
  globalSearch: string;
  onToast: (message: string) => void;
  permissions?: AdminPermissionId[];
  onAudit?: (action: string, target: string) => void;
  initialDateFilter?: string;
  onOpenPatient?: (id: string) => void;
}) {
  if (kind === "orders") return <OrdersPage globalSearch={globalSearch} onToast={onToast} onAudit={onAudit} canExport={permissions.includes("commerce.export")} />;
  return <CareOperationsPage kind={kind} globalSearch={globalSearch} onToast={onToast} permissions={permissions} onAudit={onAudit} initialDateFilter={initialDateFilter} onOpenPatient={onOpenPatient} />;
}

function CareOperationsPage({
  kind,
  globalSearch,
  onToast,
  permissions,
  onAudit,
  initialDateFilter,
  onOpenPatient,
}: {
  kind: CareOperationsKind;
  globalSearch: string;
  onToast: (message: string) => void;
  permissions: AdminPermissionId[];
  onAudit: (action: string, target: string) => void;
  initialDateFilter: string;
  onOpenPatient?: (id: string) => void;
}) {
  const router = useRouter();
  const isPatient = kind === "patients";
  const [apiPatients, setApiPatients] = useState<PatientRecord[]>([]);
  const [apiPatientTotal, setApiPatientTotal] = useState(0);
  const [patientPageState, setPatientPageState] = useState({ search: "", page: 1 });
  const [apiPatientState, setApiPatientState] = useState<"loading" | "ready" | "error">("loading");
  const [apiPatientError, setApiPatientError] = useState("");
  const [reloadPatients, setReloadPatients] = useState(0);
  const [exportingPatients, setExportingPatients] = useState(false);
  const patients = apiPatients;

  const [apiBookings, setApiBookings] = useState<BookingRecord[]>([]);
  const [reloadBookings, setReloadBookings] = useState(0);
  const bookings = apiBookings;

  const [query, setQuery] = useState("");
  const [dialog, setDialog] = useState<BookingRecord | null>(null);
  const [showAppointmentForm, setShowAppointmentForm] = useState(false);
  const [submittingAppointment, setSubmittingAppointment] = useState(false);
  const [editingAppointmentId, setEditingAppointmentId] = useState<string | null>(null);
  const [appointmentPatientId, setAppointmentPatientId] = useState("");
  const [appointmentService, setAppointmentService] = useState("");
  const [appointmentSource, setAppointmentSource] = useState<NonNullable<BookingRecord["source"]>>("Phone");
  const [statusFilter, setStatusFilter] = useState("All status");
  const [paymentFilter, setPaymentFilter] = useState("All payments");
  const [paymentModalBooking, setPaymentModalBooking] = useState<BookingRecord | null>(null);
  const [paymentActionStatus, setPaymentActionStatus] = useState<"Paid" | "Pending" | "Waived" | "Refunded">("Paid");
  const [paymentMethodChoice, setPaymentMethodChoice] = useState("Cash");
  const [paymentTxnInput, setPaymentTxnInput] = useState("");
  const [paymentFeeInput, setPaymentFeeInput] = useState<number | null>(null);
  const [submittingPayment, setSubmittingPayment] = useState(false);

  // New Appointment Form payment fields
  const [appointmentFee, setAppointmentFee] = useState<number | null>(null);
  const [appointmentPaymentStatus, setAppointmentPaymentStatus] = useState<"Pending" | "Paid" | "Waived">("Pending");
  const [appointmentPaymentMethod, setAppointmentPaymentMethod] = useState("Pay at clinic");
  const [appointmentTransactionId, setAppointmentTransactionId] = useState("");
  const [bookingDateRange, setBookingDateRange] = useState<BookingDateRange>(initialDateFilter ? "all" : "upcoming");
  const [bookingDateFilter, setBookingDateFilter] = useState(initialDateFilter);
  const [printingSlipBooking, setPrintingSlipBooking] = useState<BookingRecord | null>(null);
  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [holidayToReopen, setHolidayToReopen] = useState<string | null>(null);
  const [clinicHolidays, setClinicHolidays] = useState<string[]>([]);
  const [reloadHolidays, setReloadHolidays] = useState(0);

  const exportPatientRecords = async () => {
    if (!permissions.includes("patients.export") || exportingPatients) return;
    setExportingPatients(true);
    try {
      const response = await fetch("/api/admin/exports/patients", { cache: "no-store" });
      const payload: unknown = await response.json().catch(() => ({}));
      if (!response.ok) {
        const message = payload && typeof payload === "object" && "message" in payload && typeof payload.message === "string"
          ? payload.message
          : "Patient records could not be exported.";
        throw new Error(message);
      }
      const data = payload && typeof payload === "object" && "data" in payload && payload.data && typeof payload.data === "object"
        ? payload.data as { items?: unknown[]; count?: number }
        : null;
      const rows = Array.isArray(data?.items) ? data.items.filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object" && !Array.isArray(item))) : [];
      const columns = ["id", "patientCode", "name", "email", "phone", "age", "gender", "city", "occupation", "created_at"] as const;
      const csvCell = (value: unknown) => {
        let text = value == null ? "" : String(value);
        if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
        return `"${text.replaceAll('"', '""')}"`;
      };
      const csv = [columns.map(csvCell).join(","), ...rows.map((row) => columns.map((column) => csvCell(row[column])).join(","))].join("\r\n");
      const url = URL.createObjectURL(new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = `dr-hair-patient-records-${new Date().toISOString().slice(0, 10)}.csv`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      const count = Number(data?.count ?? rows.length);
      onAudit("exported patient records", `${count} patient records`);
      onToast(`${count} patient record${count === 1 ? "" : "s"} exported.`);
    } catch (cause) {
      onToast(cause instanceof Error ? cause.message : "Patient records could not be exported.");
    } finally {
      setExportingPatients(false);
    }
  };
  const [newHolidayDate, setNewHolidayDate] = useState("");
  const [appointmentDate, setAppointmentDate] = useState("");
  const [appointmentSlot, setAppointmentSlot] = useState("");
  const [appointmentRescheduleReason, setAppointmentRescheduleReason] = useState("");
  const [cancelBookingTarget, setCancelBookingTarget] = useState<BookingRecord | null>(null);
  const [cancellationPreset, setCancellationPreset] = useState("Doctor unavailable / Emergency surgery");
  const [customCancellationReason, setCustomCancellationReason] = useState("");
  const [submittingCancel, setSubmittingCancel] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [clinicSchedule, setClinicSchedule] = useState<ClinicSchedule | null>(null);
  const [clinicBillingFee, setClinicBillingFee] = useState<number | null>(null);
  const [reloadClinicSettings, setReloadClinicSettings] = useState(0);
  const clinicSlotGroups = useMemo(() => makeClinicSlotGroups(clinicSchedule), [clinicSchedule]);
  const clinicName = clinicSchedule?.clinic_name || "Clinic";
  const clinicDoctor = clinicSchedule?.doctor_name || "Clinic team";
  const clinicRoom = clinicSchedule?.room || "Location to be confirmed";
  const clinicAddress = clinicSchedule?.clinic_address || "Address not configured";
  const isClinicClosedWeekday = (dateKey: string) => isClosedWeekday(dateKey, clinicSchedule?.weekly_closed_weekdays || []);
  const apiSearch = `${globalSearch} ${query}`.trim();
  const patientPage = patientPageState.search === apiSearch ? patientPageState.page : 1;

  useEffect(() => {
    if (isPatient) return;
    const controller = new AbortController();
    Promise.all([
      cachedFetch("/api/admin/appointments/schedule", { signal: controller.signal }, TTL_PROFILES.schedule),
      cachedFetch("/api/admin/appointments/billing", { signal: controller.signal }, TTL_PROFILES.schedule),
    ]).then(async ([scheduleResponse, billingResponse]) => {
      const [scheduleBody, billingBody] = await Promise.all([
        scheduleResponse.json().catch(() => ({})), billingResponse.json().catch(() => ({})),
      ]);
      if (!controller.signal.aborted && scheduleResponse.ok) {
        const schedule = scheduleBody.data && typeof scheduleBody.data === "object"
          ? scheduleBody.data as Partial<ClinicSchedule>
          : null;
        setClinicSchedule(schedule ? {
          ...schedule,
          weekly_closed_weekdays: Array.isArray(schedule.weekly_closed_weekdays) ? schedule.weekly_closed_weekdays : [],
          sessions: Array.isArray(schedule.sessions) ? schedule.sessions : [],
        } as ClinicSchedule : null);
      }
      if (!controller.signal.aborted && billingResponse.ok) {
        const rawFee = billingBody.data?.consultation_fee;
        const isConfigured = Boolean(billingBody.data?.configured ?? (rawFee !== null && rawFee !== undefined));
        const parsedFee = (rawFee !== null && rawFee !== undefined && rawFee !== "") ? Number(rawFee) : null;
        setClinicBillingFee(isConfigured && parsedFee !== null && Number.isFinite(parsedFee) ? parsedFee : null);
      }
    }).catch(() => {});
    return () => controller.abort();
  }, [isPatient, reloadClinicSettings]);

  useEffect(() => {
    if (isPatient) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const response = await cachedFetch(
          "/api/admin/appointments",
          { signal: controller.signal },
          TTL_PROFILES.navigationShort,
        );
        const result = await response.json().catch(() => ({}));
        if (controller.signal.aborted || !response.ok) return;
        const data = result.data && typeof result.data === "object" ? result.data : {};
        const items = Array.isArray(data.items) ? data.items : [];
        setApiBookings(items.map((item: Record<string, unknown>) => ({
          id: String(item.id ?? ""),
          customer: String(item.customer || item.name || "Patient"),
          patientId: String(item.patientId || item.patient_code || item.userId || ""),
          patientCode: typeof item.patient_code === "string" ? item.patient_code : undefined,
          service: String(item.service || item.reason || ""),
          date: String(item.date || ""),
          startsAt: typeof item.startsAt === "string" ? item.startsAt : (typeof item.starts_at === "string" ? item.starts_at : undefined),
          timezone: typeof item.timezone === "string" ? item.timezone : undefined,
          status: (item.status || item.opdStatus || "Requested") as BookingRecord["status"],
          source: (item.source || "App") as BookingRecord["source"],
          doctorName: String(item.doctorName || item.doctor_name || ""),
          room: typeof item.room === "string" ? item.room : "",
          tokenNumber: typeof item.tokenNumber === "string" ? item.tokenNumber : (typeof item.opd_token === "string" ? item.opd_token : undefined),
          opdStatus: (item.status || item.opdStatus || "Confirmed") as BookingRecord["opdStatus"],
          consultationFee: typeof item.consultationFee === "number" ? item.consultationFee : (typeof item.consultation_fee === "number" ? item.consultation_fee : undefined),
          paymentStatus: typeof item.paymentStatus === "string" ? item.paymentStatus : (typeof item.payment_status === "string" ? item.payment_status : "Pending"),
          paymentMethod: typeof item.paymentMethod === "string" ? item.paymentMethod : (typeof item.payment_method === "string" ? item.payment_method : "Pay at clinic"),
          paymentTransactionId: typeof item.paymentTransactionId === "string" ? item.paymentTransactionId : (typeof item.payment_transaction_id === "string" ? item.payment_transaction_id : undefined),
          refundStatus: typeof item.refund_status === "string" ? item.refund_status as BookingRecord["refundStatus"] : undefined,
          refundAmount: typeof item.refund_amount === "number" ? item.refund_amount : undefined,
          refundPendingAmount: typeof item.refund_pending_amount === "number" ? item.refund_pending_amount : undefined,
          cancellationReason: typeof item.cancellationReason === "string" ? item.cancellationReason : (typeof item.cancellation_reason === "string" ? item.cancellation_reason : undefined),
          cancellation_reason: typeof item.cancellation_reason === "string" ? item.cancellation_reason : (typeof item.cancellationReason === "string" ? item.cancellationReason : undefined),
          cancelledBy: typeof item.cancelledBy === "string" ? item.cancelledBy : (typeof item.cancelled_by === "string" ? item.cancelled_by : undefined),
          rescheduleReason: typeof item.rescheduleReason === "string" ? item.rescheduleReason : (typeof item.reschedule_reason === "string" ? item.reschedule_reason : undefined),
          reschedule_reason: typeof item.reschedule_reason === "string" ? item.reschedule_reason : (typeof item.rescheduleReason === "string" ? item.rescheduleReason : undefined),
        })));
      } catch {
        // Retain current bookings state
      }
    }, 250);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [isPatient, reloadBookings]);

  useEffect(() => {
    if (isPatient) return;
    const controller = new AbortController();
    cachedFetch("/api/admin/appointments/closed-dates", { signal: controller.signal }, TTL_PROFILES.closedDates)
      .then((res) => res.json())
      .then((result) => {
        const items = result?.data?.items;
        if (Array.isArray(items)) {
          setClinicHolidays(items.map((item: Record<string, unknown>) => String(item.date || "")));
        }
      })
      .catch(() => {});
    return () => controller.abort();
  }, [isPatient, reloadHolidays]);

  useEffect(() => {
    // Only fetch patient list if on patients triage screen or if opening appointment booking form
    if (!isPatient && !showAppointmentForm) return;

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      if (isPatient) {
        setApiPatientState("loading");
        setApiPatientError("");
      }
      const params = new URLSearchParams({ page: String(isPatient ? patientPage : 1), limit: isPatient ? "50" : "100" });
      if (isPatient && apiSearch) params.set("search", apiSearch);
      try {
        const response = await cachedFetch(`/api/admin/users?${params.toString()}`, {
          signal: controller.signal,
        }, TTL_PROFILES.navigationShort);
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(result.message || "Patient profiles could not be loaded.");
        const data = result.data && typeof result.data === "object" ? result.data : {};
        const items = Array.isArray(data.items) ? data.items : [];
        setApiPatients(items.map((user: Record<string, unknown>) => {
          const name = String(user.name || "Unnamed patient");
          const createdAt = user.created_at ? new Date(String(user.created_at)) : null;
          return {
            id: String(user.id ?? ""),
            patientCode: typeof user.patient_code === "string" ? user.patient_code : undefined,
            name,
            initials: name.split(/\s+/).map((part) => part[0] || "").join("").slice(0, 2).toUpperCase(),
            email: String(user.email || ""),
            phone: String(user.phone || ""),
            age: typeof user.age === "number" ? user.age : null,
            gender: typeof user.gender === "string" ? user.gender : null,
            city: typeof user.city === "string" ? user.city : null,
            occupation: typeof user.occupation === "string" ? user.occupation : null,
            photoUrl: typeof user.profile_url === "string" ? user.profile_url : null,
            assessment: typeof user.latest_assessment === "string" ? user.latest_assessment : "",
            submitted: createdAt && !Number.isNaN(createdAt.valueOf()) ? createdAt.toLocaleDateString("en-IN") : "—",
            status: user.is_blocked || user.status === "blocked" ? "Suspended" as const : user.status === "inactive" ? "Inactive" as const : "Active" as const,
          };
        }));
        setApiPatientTotal(typeof data.total === "number" ? data.total : items.length);
        if (isPatient) setApiPatientState("ready");
      } catch (error) {
        if (controller.signal.aborted) return;
        if (isPatient) {
          setApiPatientError(error instanceof Error ? error.message : "Patient profiles could not be loaded.");
          setApiPatientState("error");
        }
      }
    }, 250);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [apiSearch, isPatient, patientPage, reloadPatients, showAppointmentForm]);

  const addClinicHoliday = async () => {
    if (!newHolidayDate) {
      onToast("Please select a date to add as an official clinic holiday.");
      return;
    }
    if (clinicHolidays.includes(newHolidayDate)) {
      onToast("Bookings are already closed for this date.");
      return;
    }
    try {
      const response = await fetch("/api/admin/appointments/closed-dates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date: newHolidayDate, reason: "Clinic closed" }),
        cache: "no-store",
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        onToast(result.message || "Could not close this clinic date.");
        return;
      }
      invalidateCache("/api/admin/appointments/closed-dates");
      onAudit("added clinic holiday", newHolidayDate);
      onToast(result.message || `New bookings are blocked for ${formatDateKey(newHolidayDate)}.`);
      setNewHolidayDate("");
      setReloadHolidays((c) => c + 1);
    } catch {
      onToast("Could not close this clinic date.");
    }
  };

  const removeClinicHoliday = async (date: string) => {
    try {
      const response = await fetch(`/api/admin/appointments/closed-dates/${encodeURIComponent(date)}`, {
        method: "DELETE",
        cache: "no-store",
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        onToast(result.message || `Could not reopen clinic date: ${date}`);
        return;
      }
      invalidateCache("/api/admin/appointments/closed-dates");
      onAudit("removed clinic holiday", date);
      onToast(result.message || `Clinic holiday removed: ${date}`);
      setReloadHolidays((c) => c + 1);
    } catch {
      onToast(`Could not reopen clinic date: ${date}`);
    }
  };

  const updateOpdStatus = async (bookingId: string, nextOpdStatus: NonNullable<BookingRecord["opdStatus"]>) => {
    try {
      const response = await fetch(`/api/admin/appointments/${encodeURIComponent(bookingId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextOpdStatus }),
        cache: "no-store",
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        onToast(result.message || "Could not update OPD status.");
        return;
      }
      invalidateCache("/api/admin/appointments");
      const mainStatus: BookingRecord["status"] = nextOpdStatus === "Completed" ? "Completed" : nextOpdStatus === "No show" ? "No show" : "Active";
      setDialog((current) => current?.id === bookingId ? { ...current, opdStatus: nextOpdStatus, status: mainStatus } : current);
      onAudit(`updated OPD status to ${nextOpdStatus}`, `Booking ${bookingId}`);
      onToast(`Patient OPD status updated: ${nextOpdStatus}`);
      setReloadBookings((c) => c + 1);
    } catch {
      onToast("Network error updating OPD status.");
    }
  };

  const openPaymentModal = (booking: BookingRecord) => {
    setPaymentModalBooking(booking);
    setPaymentActionStatus(booking.paymentStatus === "Paid" ? "Paid" : "Paid");
    setPaymentMethodChoice(booking.paymentMethod && booking.paymentMethod !== "Pay at clinic" ? booking.paymentMethod : "Cash");
    setPaymentTxnInput(booking.paymentTransactionId || "");
    setPaymentFeeInput(booking.consultationFee ?? clinicBillingFee);
  };

  const handleSavePaymentRecord = async () => {
    if (!paymentModalBooking) return;
    setSubmittingPayment(true);
    try {
      if (paymentActionStatus === "Refunded" && paymentModalBooking.paymentMethod?.toLowerCase() === "cashfree") {
        const response = await fetch(`/api/admin/appointments/${encodeURIComponent(paymentModalBooking.id)}/refund`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ reason: "Clinic-approved appointment refund" }),
          cache: "no-store",
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) {
          onToast(result.message || "Could not request the Cashfree appointment refund.");
          return;
        }
        invalidateCache("/api/admin/appointments");
        const refundStatus = result.data?.refund_status || "pending";
        onAudit(`requested Cashfree appointment refund (${refundStatus})`, `Appointment ${paymentModalBooking.id}`);
        onToast(refundStatus === "processed" ? "Cashfree processed the appointment refund." : "Cashfree accepted the appointment refund request; confirmation is pending.");
        setPaymentModalBooking(null);
        setReloadBookings((c) => c + 1);
        return;
      }
      const isPaid = paymentActionStatus === "Paid";
      const isWaived = paymentActionStatus === "Waived";
      if (!isWaived && paymentFeeInput == null) {
        onToast("Enter the consultation fee before recording payment.");
        return;
      }
      const finalFee = isWaived ? 0 : (paymentFeeInput ?? undefined);
      const finalMethod = isPaid ? paymentMethodChoice : (isWaived ? "Free / Waived" : (paymentActionStatus === "Refunded" ? "Refund" : "Pay at clinic"));
      const finalTxn = isPaid ? paymentTxnInput.trim() || undefined : undefined;

      const response = await fetch(`/api/admin/appointments/${encodeURIComponent(paymentModalBooking.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          payment_status: paymentActionStatus,
          payment_method: finalMethod,
          payment_transaction_id: finalTxn,
          consultation_fee: finalFee,
        }),
        cache: "no-store",
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        onToast(result.message || "Could not update payment status.");
        return;
      }
      invalidateCache("/api/admin/appointments");
      setDialog((current) => current?.id === paymentModalBooking.id ? {
        ...current,
        paymentStatus: paymentActionStatus,
        paymentMethod: finalMethod,
        paymentTransactionId: finalTxn,
        consultationFee: finalFee,
      } : current);
      onAudit(`updated payment to ${paymentActionStatus} (${finalMethod})`, `Booking ${paymentModalBooking.id}`);
      onToast(`Payment record updated: ${paymentActionStatus} · ₹${finalFee} (${finalMethod})`);
      setPaymentModalBooking(null);
      setReloadBookings((c) => c + 1);
    } catch {
      onToast("Network error updating payment record.");
    } finally {
      setSubmittingPayment(false);
    }
  };

  const canViewClinicalPatients = permissions.some((permission) => ["patients.view", "assessments.review", "progress.review", "care-plans.edit"].includes(permission));
  const config = isPatient
    ? {
        title: "Trichology & Patient Care",
        desc: "Review patient assessments, care plans, records, and progress check-ins.",
        eyebrow: "Clinical Workspace",
      }
      : {
        title: "Clinic appointments",
        desc: "Review appointment requests and manage clinic visits.",
        eyebrow: "Clinic operations",
      };

  const search = `${globalSearch} ${query}`.trim().toLowerCase();

  const filteredPatients = useMemo(() => {
    return patients.filter((item) => {
      const searchText = `${item.name} ${item.patientCode ?? ""} ${item.email} ${item.phone ?? ""} ${item.id}`;
      const matchesSearch = searchText
        .toLowerCase()
        .includes(search);

      const matchesStatus = !canViewClinicalPatients || statusFilter === "All status" || item.status === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [canViewClinicalPatients, patients, search, statusFilter]);

  const filteredBookings = useMemo(() => {
    const now = new Date();
    const todayKey = zonedDateKey(now, clinicSchedule?.timezone);
    return bookings.filter(
      (item) => {
        const matchesSearch = `${item.customer} ${item.service} ${item.id} ${item.tokenNumber ?? ""} ${item.source ?? ""} ${item.paymentStatus ?? ""} ${item.paymentMethod ?? ""}`.toLowerCase().includes(search);
        const matchesStatus = statusFilter === "All status" || item.status === statusFilter || item.opdStatus === statusFilter;
        const matchesPayment = paymentFilter === "All payments"
          || (paymentFilter === "Paid" && item.paymentStatus === "Paid")
          || (paymentFilter === "Pending" && (item.paymentStatus === "Pending" || !item.paymentStatus))
          || (paymentFilter === "Waived / Free" && (item.paymentStatus === "Waived" || item.consultationFee === 0 || item.paymentMethod === "Free First Consultation"))
          || (paymentFilter === "Refunded" && item.paymentStatus === "Refunded");
        const dateKey = bookingDateKey(item);
        const matchesDate = bookingDateFilter ? dateKey === bookingDateFilter : bookingDateRange === "all" || (bookingDateRange === "upcoming" ? dateKey >= todayKey : dateKey < todayKey);
        return matchesSearch && matchesStatus && matchesPayment && matchesDate;
      }
    ).sort((left, right) => {
      const difference = bookingTimestamp(left) - bookingTimestamp(right);
      return bookingDateFilter || bookingDateRange === "upcoming" ? difference : -difference;
    });
  }, [bookingDateFilter, bookingDateRange, bookings, clinicSchedule?.timezone, paymentFilter, search, statusFilter]);

  const isSlotBooked = (date: string, slot: string) => {
    if (!date || !slot) return false;
    const startsAt = appointmentSlotStart(date, slot, clinicSchedule?.timezone).valueOf();
    return bookings.some((booking) => booking.id !== editingAppointmentId && booking.startsAt
      && new Date(booking.startsAt).valueOf() === startsAt && !["Cancelled", "No show"].includes(booking.status));
  };

  if (isPatient) {
    return <PatientDirectory
      patients={apiPatients}
      total={apiPatientTotal}
      page={patientPage}
      pageSize={50}
      loading={apiPatientState === "loading"}
      error={apiPatientState === "error" ? apiPatientError : ""}
      query={query}
      onQueryChange={setQuery}
      onPageChange={(page) => setPatientPageState({ search: apiSearch, page })}
      onRetry={() => setReloadPatients((value) => value + 1)}
      canExport={permissions.includes("patients.export")}
      exporting={exportingPatients}
      onExport={() => void exportPatientRecords()}
      onOpenPatient={(id) => onOpenPatient ? onOpenPatient(String(id)) : router.push(`/patients/${encodeURIComponent(id)}`)}
    />;
  }

  const updateBookingStatus = async (status: "Completed" | "Active" | "Cancelled" | "No show") => {
    if (!dialog) return;
    if (["Cancelled", "Completed", "No show"].includes(dialog.status)) return;
    if (status === "No show" && dialog.startsAt && new Date(dialog.startsAt).getTime() > Date.now()) {
      onToast("A future appointment cannot be marked as no show.");
      return;
    }
    try {
      const response = await fetch(`/api/admin/appointments/${encodeURIComponent(dialog.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
        cache: "no-store",
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        onToast(result.message || "Could not update appointment status.");
        return;
      }
      invalidateCache("/api/admin/appointments");
      onAudit("updated clinic appointment", `${dialog.id} · ${status}`);
      onToast(`Appointment updated to ${status}.`);
      setDialog(null);
      setReloadBookings((c) => c + 1);
    } catch {
      onToast("Network error updating appointment status.");
    }
  };

  const handleOpenPatientFromBooking = (appointment: BookingRecord) => {
    if (!permissions.includes("patients.view")) {
      onToast("Patient chart access is not assigned to this admin account.");
      return;
    }
    const matched = patients.find((patient) => patient.id === appointment.patientId || patient.patientCode === appointment.patientId);
    if (!matched) {
      onToast("No linked patient record was found for this appointment.");
      return;
    }
    setDialog(null);
    router.push(`/patients/${encodeURIComponent(matched.patientCode || matched.id)}`);
  };

  const handleCreateAppointment = async () => {
    const patient = patients.find((item) => item.id === appointmentPatientId);
    if (!patient || !appointmentDate || !appointmentSlot) {
      onToast("Choose a patient, visit date and sitting time slot.");
      return;
    }
    if (!clinicSchedule?.is_configured) {
      onToast("Configure clinic hours before scheduling an appointment.");
      return;
    }
    if (clinicBillingFee == null && appointmentPaymentStatus !== "Waived") {
      onToast("Appointment billing is unconfigured. Set the consultation fee in billing settings before scheduling paid or pending visits.");
      return;
    }
    if (appointmentPaymentStatus !== "Waived" && appointmentFee == null) {
      onToast("Set the consultation fee in appointment billing settings first.");
      return;
    }
    if (appointmentFee === 0 && appointmentPaymentStatus !== "Waived") {
      onToast("A ₹0 fee requires selecting the 'Waived / Free 1st visit' payment status.");
      return;
    }

    if (isClinicClosedWeekday(appointmentDate)) {
      onToast("The clinic is closed on this weekday. Choose another date.");
      return;
    }
    if (clinicHolidays.includes(appointmentDate)) {
      onToast("Bookings are closed for this date. Choose another date or reopen it in Manage availability.");
      return;
    }

    const start = appointmentSlotStart(appointmentDate, appointmentSlot, clinicSchedule?.timezone);

    if (currentTime && start.getTime() <= currentTime) {
      onToast("Selected sitting slot has already passed.");
      return;
    }

    const reason = appointmentService.trim() || clinicSchedule?.appointment_services?.[0] || "";
    if (!reason) {
      onToast("Configure an appointment service before scheduling a visit.");
      return;
    }
    setSubmittingAppointment(true);

    try {
      if (editingAppointmentId) {
        const response = await fetch(`/api/admin/appointments/${encodeURIComponent(editingAppointmentId)}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "reschedule",
            starts_at: start.toISOString(),
            reason: appointmentRescheduleReason.trim(),
          }),
          cache: "no-store",
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) {
          onToast(result.message || "Could not reschedule appointment.");
          return;
        }
        invalidateCache("/api/admin/appointments");
        onAudit("rescheduled clinic appointment", `${editingAppointmentId} · ${patient.id}`);
        onToast("Appointment rescheduled and push notification sent to patient.");
      } else {
        const response = await fetch("/api/admin/appointments", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            patient_id: patient.id,
            starts_at: start.toISOString(),
            reason,
            source: appointmentSource,
            consultation_fee: appointmentPaymentStatus === "Waived" ? 0 : appointmentFee,
            payment_status: appointmentPaymentStatus,
            payment_method: appointmentPaymentMethod,
            payment_transaction_id: appointmentPaymentStatus === "Paid" ? appointmentTransactionId.trim() || undefined : undefined,
          }),
          cache: "no-store",
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) {
          onToast(result.message || "Could not schedule appointment.");
          return;
        }
        invalidateCache("/api/admin/appointments");
        const createdId = result?.data?.id || "new";
        onAudit("created clinic appointment", `${createdId} · ${patient.id} · Payment: ${appointmentPaymentStatus}`);
        onToast(`OPD appointment scheduled (Payment: ${appointmentPaymentStatus} · ₹${appointmentPaymentStatus === "Waived" ? 0 : appointmentFee}).`);
      }

      setReloadBookings((c) => c + 1);
      closeAppointmentForm();
      setBookingDateRange("upcoming");
      setBookingDateFilter("");
      setStatusFilter("All status");
    } catch {
      onToast("Network error scheduling appointment.");
    } finally {
      setSubmittingAppointment(false);
    }
  };

  const openAppointmentForm = () => {
    setCurrentTime(Date.now());
    setEditingAppointmentId(null);
    setAppointmentPatientId("");
    setAppointmentDate("");
    setAppointmentSlot(clinicSlotGroups.flatMap((group) => group.slots)[0] || "");
    setAppointmentService(clinicSchedule?.appointment_services?.[0] || "");
    setAppointmentSource("Phone");
    setAppointmentFee(clinicBillingFee);
    setAppointmentPaymentStatus("Pending");
    setAppointmentPaymentMethod("Pay at clinic");
    setAppointmentTransactionId("");
    setShowAppointmentForm(true);
  };

  const closeAppointmentForm = () => {
    setShowAppointmentForm(false);
    setEditingAppointmentId(null);
    setAppointmentPatientId("");
    setAppointmentDate("");
    setAppointmentSlot(clinicSlotGroups.flatMap((group) => group.slots)[0] || "");
    setAppointmentService(clinicSchedule?.appointment_services?.[0] || "");
    setAppointmentSource("Phone");
    setAppointmentRescheduleReason("");
    setAppointmentFee(clinicBillingFee);
    setAppointmentPaymentStatus("Pending");
    setAppointmentPaymentMethod("Pay at clinic");
    setAppointmentTransactionId("");
  };

  const rescheduleAppointment = (appointment: BookingRecord) => {
    setCurrentTime(Date.now());
    setEditingAppointmentId(appointment.id);
    setAppointmentPatientId(appointment.patientId ?? "");
    setAppointmentService(appointment.service);
    setAppointmentRescheduleReason("");
    const timestamp = bookingTimestamp(appointment);
    if (timestamp) {
      const d = new Date(timestamp);
      setAppointmentDate(localDateKey(d));
      const hours = d.getHours();
      const mins = d.getMinutes();
      const period = hours >= 12 ? "PM" : "AM";
      const displayHours = hours % 12 || 12;
      const formattedSlot = `${displayHours.toString().padStart(2, "0")}:${mins.toString().padStart(2, "0")} ${period}`;
      setAppointmentSlot(formattedSlot);
    }
    setAppointmentSource(appointment.source ?? "Phone");
    setDialog(null);
    setShowScheduleModal(false);
    setShowAppointmentForm(true);
  };

  const handleCancelClick = (appointment: BookingRecord) => {
    setCancelBookingTarget(appointment);
    setCancellationPreset("Doctor unavailable / Emergency surgery");
    setCustomCancellationReason("");
  };

  const handleConfirmCancellation = async () => {
    if (!cancelBookingTarget) return;
    const finalReason = (
      cancellationPreset === "Other"
        ? customCancellationReason
        : customCancellationReason.trim()
        ? `${cancellationPreset}: ${customCancellationReason.trim()}`
        : cancellationPreset
    ).trim() || "Cancelled by clinic administration";

    setSubmittingCancel(true);
    try {
      const response = await fetch(`/api/admin/appointments/${encodeURIComponent(cancelBookingTarget.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: "Cancelled",
          cancellation_reason: finalReason,
        }),
        cache: "no-store",
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        onToast(result.message || "Could not cancel appointment.");
        return;
      }
      invalidateCache("/api/admin/appointments");
      onAudit("cancelled clinic appointment", `${cancelBookingTarget.id} · Reason: ${finalReason}`);
      onToast("Appointment cancelled. Push notification sent to patient.");
      setCancelBookingTarget(null);
      setDialog(null);
      setReloadBookings((c) => c + 1);
    } catch {
      onToast("Network error cancelling appointment.");
    } finally {
      setSubmittingCancel(false);
    }
  };

  return (
    <div className={`page-wrap w-full min-w-0 ${kind === "bookings" ? "workspace-page clinic-bookings-page" : ""}`}>
      <PageHeader
        eyebrow={config.eyebrow}
        title={config.title}
        description={config.desc}
        action={!isPatient ? (
          <>
            <button className="button button-secondary" onClick={() => setShowScheduleModal(true)}>
              <CalendarDays size={14} />
              Manage availability
            </button>
            <button className="button button-primary" onClick={openAppointmentForm}>
              <Plus size={14} />
              Add appointment
            </button>
          </>
        ) : undefined}
      />

      {isPatient && <div className="notice operations-notice">
        <Eye size={14} />
        <span>Private patient workspace. Patient records and visit actions load from the connected clinic services.</span>
      </div>}

      {isPatient ? (
        <PatientSummary patients={patients} clinicalAccess={canViewClinicalPatients} />
      ) : (
        <>
          <BookingSummary bookings={bookings} clinicDoctor={clinicDoctor} />
          <div className="mt-4">
            <AppointmentBillingControl onToast={onToast} onAudit={onAudit} />
            <div className="mt-3"><AppointmentScheduleControl onToast={onToast} onAudit={onAudit} onUpdated={() => setReloadClinicSettings((count) => count + 1)} /></div>
          </div>
        </>
      )}

      <section className="card operations-table-card mt-4">
        <div className="section-row flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="card-title">{isPatient ? "Patient Triage & Clinical Charts" : "Appointment schedule"}</h2>
            <p className="card-note">
              {isPatient
                ? "Click any patient row to open their clinical chart, inspect scalp photos, or prescribe regimens"
                : "Switch between upcoming and past visits, or choose an exact date."}
            </p>
          </div>

          {!isPatient && <div className="booking-range-tabs w-full sm:w-auto" role="group" aria-label="Appointment date range">
            {([
              ["upcoming", "Upcoming"],
              ["past", "Past"],
              ["all", "All"],
            ] as const).map(([range, label]) => <button
              key={range}
              type="button"
              className={`flex-1 sm:flex-none ${bookingDateRange === range && !bookingDateFilter ? "active" : ""}`}
              aria-pressed={bookingDateRange === range && !bookingDateFilter}
              onClick={() => { setBookingDateRange(range); setBookingDateFilter(""); }}
            >{label}</button>)}
          </div>}
        </div>

        <TableToolbar
          value={query}
          onChange={setQuery}
          placeholder={
            isPatient
              ? canViewClinicalPatients ? "Search by patient name, email, ID, or diagnosis..." : "Find a patient by name or ID..."
              : "Search patient, reason, or ID..."
          }
          right={
            <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto sm:flex-nowrap">
              {!isPatient && <label className="booking-date-filter min-w-0 w-full shrink-0 sm:w-auto sm:flex-none">
                <span>Date</span>
                <input
                  className="min-w-0 flex-1 sm:flex-none sm:w-[132px]"
                  type="date"
                  aria-label="Show appointments on a specific date"
                  value={bookingDateFilter}
                  onChange={(event) => { setBookingDateFilter(event.target.value); setBookingDateRange("all"); }}
                />
              </label>}
              {(canViewClinicalPatients || !isPatient) && <select
                className="period-select min-w-0 flex-1 sm:flex-none"
                aria-label="Filter by status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <option>All status</option>
                {(isPatient ? ["Review", "Pending", "Completed"] : ["Pending", "Active", "Requested", "Confirmed", "Arrived", "In Consultation", "Completed", "Cancelled", "No show"]).map((status) => (
                  <option key={status}>{status}</option>
                ))}
              </select>}
              {!isPatient && (
                <select
                  className="period-select min-w-0 flex-1 sm:flex-none"
                  aria-label="Filter by payment status"
                  value={paymentFilter}
                  onChange={(e) => setPaymentFilter(e.target.value)}
                >
                  <option>All payments</option>
                  <option value="Paid">Paid</option>
                  <option value="Pending">Pay at clinic</option>
                  <option value="Waived / Free">Waived / Free</option>
                  <option value="Refunded">Refunded</option>
                </select>
              )}
              {(query || statusFilter !== "All status" || paymentFilter !== "All payments" || bookingDateFilter || bookingDateRange !== "upcoming") && <button
                className="filter-button min-w-[82px] flex-1 sm:flex-none"
                onClick={() => {
                  setQuery("");
                  setStatusFilter("All status");
                  setPaymentFilter("All payments");
                  setBookingDateFilter("");
                  setBookingDateRange("upcoming");
                }}
              >
                <Filter size={13} />
                Reset
              </button>}
            </div>
          }
        />

        <div className="table-wrap">
          {isPatient ? canViewClinicalPatients ? (
            <table className="clinical-patient-table">
              <thead>
                <tr>
                  <th>Patient</th>
                  <th>Verified Diagnosis & Stage</th>
                  <th>Scalp Photos</th>
                  <th>Active Protocol</th>
                  <th>Check-In Review</th>
                  <th>Queue Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {filteredPatients.map((patient) => {
                  const latestDiagnosis = patient.assessment;

                  return (
                    <tr
                      key={patient.id}
                      className="hover:bg-slate-50/80 cursor-pointer"
                      onClick={() => onOpenPatient ? onOpenPatient(String(patient.patientCode || patient.id)) : router.push(`/patients/${encodeURIComponent(patient.patientCode || patient.id)}`)}
                    >
                      <td>
                        <div className="person">
                          <Avatar initials={patient.initials} />
                          <div>
                            <div className="person-name font-semibold text-slate-800">{patient.name}</div>
                            <div className="person-sub text-[11px] text-slate-500">
                              {patient.patientCode || patient.id} · {patient.age ? `${patient.age} yrs` : "Age —"} · {patient.email}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td>
                        <strong className="text-slate-800 block text-xs">
                          {latestDiagnosis || "No assessment recorded"}
                        </strong>
                        <small className="text-teal-700 font-medium">
                          {patient.city || "Location not provided"}
                        </small>
                      </td>

                      <td>
                        <div className="inline-flex items-center gap-1.5 text-xs text-slate-700 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded">
                          <ZoomIn size={12} className="text-teal-600" />
                          <span>{patient.photoUrl ? "Profile photo available" : "No profile photo"}</span>
                        </div>
                      </td>

                      <td>
                        <span>{patient.gender || "Gender not provided"}</span>
                      </td>

                      <td>
                        <span className="text-[11px] text-slate-500">Registered {patient.submitted}</span>
                      </td>

                      <td>
                        <StatusPill status={patient.status} />
                      </td>

                      <td>
                        <button
                          className="row-action"
                          aria-label={`Open clinical record for ${patient.name}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            if (onOpenPatient) {
                              onOpenPatient(String(patient.patientCode || patient.id));
                            } else {
                              router.push(`/patients/${encodeURIComponent(patient.patientCode || patient.id)}`);
                            }
                          }}
                        >
                          <ArrowRight size={15} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
                {filteredPatients.length === 0 && (
                  <tr>
                    <td colSpan={7}>
                      <div className="empty-state py-8 text-center text-slate-400 text-xs">
                        No patient records match the selected filters.
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          ) : (
            <table>
              <thead><tr><th>Patient</th><th>Contact</th><th /></tr></thead>
              <tbody>{filteredPatients.map((patient) => {
                return <tr key={patient.id}>
                  <td><div className="person"><Avatar initials={patient.initials} /><div><div className="person-name">{patient.name}</div><div className="person-sub">{patient.patientCode || patient.id}</div></div></div></td>
                  <td>{patient.email || patient.phone || "Contact not provided"}</td>
                  <td><button className="button button-secondary button-small" onClick={() => onOpenPatient ? onOpenPatient(String(patient.patientCode || patient.id)) : router.push(`/patients/${encodeURIComponent(patient.patientCode || patient.id)}`)}>Open patient record</button></td>
                </tr>;
              })}{filteredPatients.length === 0 && <tr><td colSpan={3}><div className="empty-state">No patient matches that name or ID.</div></td></tr>}</tbody>
            </table>
          ) : (
            <AppointmentList
              bookings={filteredBookings}
              onOpen={setDialog}
              onRecordPayment={openPaymentModal}
              onAdvance={(booking) => {
                const next = nextAppointmentAction(booking);
                if (next) updateOpdStatus(booking.id, next.status);
              }}
            />
          )}
        </div>

        <div className="table-footer flex items-center justify-between p-3 border-t border-slate-200 text-xs text-slate-500">
          <span>
            {isPatient
              ? `Showing ${filteredPatients.length} of ${patients.length} patient records`
              : `${filteredBookings.length} ${bookingDateFilter ? `appointment${filteredBookings.length === 1 ? "" : "s"} · ${formatDateKey(bookingDateFilter)}` : bookingDateRange === "past" ? "past appointment" : bookingDateRange === "upcoming" ? "upcoming appointment" : "appointment"}${!bookingDateFilter && filteredBookings.length !== 1 ? "s" : ""}`}
          </span>
          <span>{isPatient ? "Trichology EMR Portal" : "Live Clinic Operations"}</span>
        </div>
      </section>

      {/* Staff-managed clinic appointment */}
      {dialog && (
        <Modal
          title={`Clinic appointment · ${dialog.id}`}
          description={`${dialog.customer} · ${dialog.service}`}
          submitLabel={nextAppointmentAction(dialog)?.label ?? "Close"}
          hideCancel
          onClose={() => setDialog(null)}
          onSubmit={() => {
            const next = nextAppointmentAction(dialog);
            if (next) updateOpdStatus(dialog.id, next.status);
            else setDialog(null);
          }}
        >
          <div className="space-y-3 text-xs">
            <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 space-y-2">
              <div className="flex justify-between">
                <span className="text-slate-500">Patient:</span>
                <strong className="text-slate-800">{dialog.customer}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Service:</span>
                <span className="font-medium text-slate-700">{dialog.service}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Source:</span>
                <span className="font-medium text-slate-700">{dialog.source ?? "Clinic"}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Doctor:</span>
                <span className="font-medium text-slate-700">{dialog.doctorName || clinicDoctor}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Scheduled:</span>
                <span className="font-medium text-slate-700">{dialog.date}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">OPD token:</span>
                <span className="font-semibold text-slate-800">{dialog.tokenNumber || "Not assigned"}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Consultation fee:</span>
                <span className="font-medium text-slate-700">{dialog.consultationFee == null ? "Not set" : `₹${dialog.consultationFee}`}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Payment:</span>
                <span className="font-medium text-slate-700">
                  {dialog.paymentStatus ?? "Pending"}{dialog.paymentMethod ? ` · ${dialog.paymentMethod}` : ""}
                </span>
              </div>
              <div className="flex justify-between items-center pt-1 border-t border-slate-200">
                <span className="text-slate-500">Status:</span>
                <StatusPill status={bookingStatusLabel(dialog)} />
              </div>

              {(dialog.cancellationReason || dialog.cancellation_reason) && (
                <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-900">
                  <div className="font-bold flex items-center gap-1.5 text-rose-700">
                    <AlertCircle size={14} />
                    Cancellation Reason:
                  </div>
                  <div className="mt-1 text-slate-700 font-medium">
                    {dialog.cancellationReason || dialog.cancellation_reason}
                  </div>
                  {dialog.cancelledBy && (
                    <div className="mt-1 text-[10px] text-slate-400">
                      Cancelled by: {dialog.cancelledBy}
                    </div>
                  )}
                </div>
              )}

              {(dialog.rescheduleReason || dialog.reschedule_reason) && (
                <div className="p-2.5 bg-blue-50 border border-blue-200 rounded-lg text-xs text-blue-900">
                  <div className="font-bold flex items-center gap-1.5 text-blue-700">
                    <CalendarClock size={14} />
                    Reschedule Note:
                  </div>
                  <div className="mt-1 text-slate-700 font-medium">
                    {dialog.rescheduleReason || dialog.reschedule_reason}
                  </div>
                </div>
              )}
            </div>

            <div className="appointment-detail-actions [&>.button]:flex-[1_1_auto]">
              {permissions.includes("patients.view") && <button type="button" onClick={() => handleOpenPatientFromBooking(dialog)} className="button button-secondary"><FileText size={14} /> Open patient chart</button>}
              {!['Cancelled', 'Completed', 'No show'].includes(dialog.status) && <button type="button" onClick={() => handleCancelClick(dialog)} className="button button-danger">Cancel visit</button>}
              {!['Cancelled', 'Completed', 'No show'].includes(dialog.status) && <button type="button" onClick={() => updateBookingStatus("No show")} className="button button-secondary">Mark no-show</button>}
              {!['Cancelled', 'Completed', 'No show'].includes(dialog.status) && <button type="button" onClick={() => rescheduleAppointment(dialog)} className="button button-secondary">Reschedule</button>}
              {!['Cancelled', 'No show'].includes(dialog.status) && (
                <button
                  type="button"
                  onClick={() => openPaymentModal(dialog)}
                  className="button button-primary"
                >
                  <DollarSign size={14} />
                  {dialog.paymentStatus === "Paid" ? "Update payment" : `Collect fee (${dialog.consultationFee == null ? "fee not set" : `₹${dialog.consultationFee}`})`}
                </button>
              )}
              <button type="button" onClick={() => setPrintingSlipBooking(dialog)} className="button button-secondary"><Printer size={14} /> Print slip</button>
            </div>
          </div>
        </Modal>
      )}
      {showAppointmentForm && (
        <Modal
          title={editingAppointmentId ? "Reschedule In-Clinic Appointment" : "Add Physical Clinic Appointment"}
          description={`Book an in-person visit with ${clinicDoctor} at ${clinicRoom}.`}
          submitLabel={editingAppointmentId ? (submittingAppointment ? "Saving…" : "Save New OPD Slot") : (submittingAppointment ? "Booking…" : "Confirm Visit & Issue Token")}
          submitDisabled={submittingAppointment || !clinicSchedule?.is_configured || !appointmentPatientId || !appointmentDate || !appointmentSlot || isClinicClosedWeekday(appointmentDate) || clinicHolidays.includes(appointmentDate) || isSlotBooked(appointmentDate, appointmentSlot) || appointmentSlotStart(appointmentDate, appointmentSlot, clinicSchedule?.timezone).getTime() <= currentTime}
          onClose={closeAppointmentForm}
          onSubmit={handleCreateAppointment}
        >
          <div className="space-y-3">
            <div className="p-2.5 bg-[#F0F7FF] border border-[#D6E0FC] rounded-lg flex items-center gap-2 text-xs text-[#1A365D]">
              <Stethoscope size={16} className="text-[#0D9488] shrink-0" />
              <div>
                <strong>Clinician:</strong> {clinicDoctor} ({clinicRoom} · {clinicAddress})
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="field">
                <span>Patient *</span>
                <select value={appointmentPatientId} onChange={(event) => setAppointmentPatientId(event.target.value)}>
                  <option value="">Choose a patient</option>
                  {patients.map((patient) => (
                    <option key={patient.id} value={patient.id}>
                      {patient.name} · {patient.id}
                    </option>
                  ))}
                </select>
              </label>

              <label className="field">
                <span>Booking Channel</span>
                <select value={appointmentSource} onChange={(event) => setAppointmentSource(event.target.value as typeof appointmentSource)}>
                  {appointmentSource === "App" && <option>App</option>}
                  <option>Reception</option>
                  <option>Phone</option>
                  <option>WhatsApp</option>
                </select>
              </label>

              <label className="field sm:col-span-2">
                <span>Description / Reason for Visit (Optional)</span>
                <input
                  placeholder="e.g. Scalp examination, hair thinning review, graft assessment"
                  value={appointmentService}
                  onChange={(event) => setAppointmentService(event.target.value)}
                  maxLength={80}
                />
              </label>

              <label className="field">
                <span>Consultation Date *</span>
                <input
                  type="date"
                  min={currentTime ? localDateKey(new Date(currentTime)) : undefined}
                  max={clinicSchedule?.booking_window_days && currentTime ? localDateKey(new Date(currentTime + clinicSchedule.booking_window_days * 86400000)) : undefined}
                  value={appointmentDate}
                  onChange={(event) => setAppointmentDate(event.target.value)}
                />
              </label>

              <label className="field">
                <span>Doctor Sitting Slot *</span>
                <select value={appointmentSlot} onChange={(event) => setAppointmentSlot(event.target.value)}>
                  {clinicSlotGroups.map((group) => <optgroup label={group.label} key={group.label}>
                    {group.slots.map((slot) => {
                      const unavailable = Boolean(appointmentDate) && (isSlotBooked(appointmentDate, slot) || appointmentSlotStart(appointmentDate, slot, clinicSchedule?.timezone).getTime() <= currentTime);
                      return <option value={slot} key={slot} disabled={unavailable}>{slot}{isSlotBooked(appointmentDate, slot) ? " · Booked" : unavailable ? " · Passed" : ""}</option>;
                    })}
                  </optgroup>)}
                </select>
              </label>

              {!editingAppointmentId && (
                <>
                  {clinicBillingFee == null && (
                    <div className="sm:col-span-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900" role="alert">
                      <p className="font-bold">Clinic appointment billing is unconfigured.</p>
                      <p className="mt-0.5 text-amber-800 leading-relaxed">
                        Configure consultation fee in billing settings to book Paid or Pending visits, or select &quot;Waived / Free 1st visit&quot;.
                      </p>
                    </div>
                  )}

                  <label className="field">
                    <span>Consultation Fee (₹)</span>
                    <input
                      type="number"
                      min={0}
                      step={50}
                      aria-label="Consultation Fee in Rupees"
                      value={appointmentFee ?? ""}
                      onChange={(e) => setAppointmentFee(e.target.value === "" ? null : Math.max(0, Number(e.target.value)))}
                      placeholder={clinicBillingFee == null ? "Set billing policy first" : String(clinicBillingFee)}
                    />
                  </label>

                  <label className="field">
                    <span>Payment Status</span>
                    <select
                      aria-label="Appointment Payment Status"
                      value={appointmentPaymentStatus}
                      onChange={(e) => {
                        const status = e.target.value as typeof appointmentPaymentStatus;
                        setAppointmentPaymentStatus(status);
                        if (status === "Paid" && appointmentPaymentMethod === "Pay at clinic") {
                          setAppointmentPaymentMethod("Cash");
                        } else if (status === "Pending") {
                          setAppointmentPaymentMethod("Pay at clinic");
                        }
                      }}
                    >
                      <option value="Pending">Pay at clinic (Pending)</option>
                      <option value="Paid">Paid at reception</option>
                      <option value="Waived">Waived / Free 1st visit</option>
                    </select>
                  </label>

                  {appointmentPaymentStatus === "Paid" && (
                    <>
                      <label className="field">
                        <span>Payment Method</span>
                        <select
                          value={appointmentPaymentMethod}
                          onChange={(e) => setAppointmentPaymentMethod(e.target.value)}
                        >
                          <option value="Cash">Cash at reception</option>
                          <option value="UPI / QR">UPI / QR (GPay/PhonePe/Paytm)</option>
                          <option value="Card">Card / POS Terminal</option>
                        </select>
                      </label>

                      <label className="field">
                        <span>Receipt / Txn Reference (Optional)</span>
                        <input
                          placeholder="e.g. REC-1082 or UPI UTR"
                          value={appointmentTransactionId}
                          onChange={(e) => setAppointmentTransactionId(e.target.value)}
                          maxLength={50}
                        />
                      </label>
                    </>
                  )}
                </>
              )}

              {editingAppointmentId && (
                <label className="field sm:col-span-2">
                  <span>Reschedule Note / Reason (Sent via push notification to patient)</span>
                  <input
                    placeholder="e.g. Doctor schedule adjusted due to surgical emergency"
                    value={appointmentRescheduleReason}
                    onChange={(event) => setAppointmentRescheduleReason(event.target.value)}
                    maxLength={150}
                  />
                </label>
              )}
            </div>

            {appointmentDate && isClinicClosedWeekday(appointmentDate) && (
              <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-300 text-amber-900 text-xs flex items-center gap-2">
                <AlertTriangle size={15} className="shrink-0 text-amber-600" />
                <span><strong>Clinic closed:</strong> This weekday is marked closed in the current schedule.</span>
              </div>
            )}

            {appointmentDate && clinicHolidays.includes(appointmentDate) && (
              <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-300 text-rose-900 text-xs flex items-center gap-2">
                <AlertTriangle size={15} className="shrink-0 text-rose-600" />
                <span><strong>Date closed:</strong> New appointments cannot be added on this date. Reopen it in Manage availability to accept bookings again.</span>
              </div>
            )}
          </div>
        </Modal>
      )}

      {/* Appointment Payment Management Modal */}
      {paymentModalBooking && (
        <Modal
          title={`Appointment Payment · ${paymentModalBooking.tokenNumber ?? paymentModalBooking.id}`}
          description={`${paymentModalBooking.customer} · ${paymentModalBooking.doctorName || clinicDoctor} (${paymentModalBooking.date})`}
          submitLabel={submittingPayment ? "Saving payment…" : paymentActionStatus === "Refunded" && paymentModalBooking.paymentMethod?.toLowerCase() === "cashfree" ? "Request Cashfree refund" : "Save payment record"}
          submitDisabled={submittingPayment}
          onClose={() => setPaymentModalBooking(null)}
          onSubmit={handleSavePaymentRecord}
        >
          <div className="space-y-4 text-xs">
            {/* Patient & appointment brief */}
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5">
              <div className="flex justify-between">
                <span className="text-slate-500">Patient:</span>
                <strong className="text-slate-900">{paymentModalBooking.customer}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Sitting Slot:</span>
                <span className="font-semibold text-teal-700">{paymentModalBooking.date}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Current Status:</span>
                <span className="font-medium text-slate-700">{paymentModalBooking.paymentStatus ?? "Pending"} · {paymentModalBooking.paymentMethod ?? "Pay at clinic"}</span>
              </div>
            </div>

            {/* Payment Action Selector */}
            <div className="space-y-1.5">
              <span className="font-bold text-slate-700 block">Select Payment Action *</span>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: "Paid", label: "Mark as Paid", desc: "Cash / UPI collected" },
                  { id: "Pending", label: "Pay at Clinic", desc: "Awaiting payment" },
                  { id: "Waived", label: "Waive Fee", desc: "Complimentary / Free" },
                ].map((action) => (
                  <button
                    key={action.id}
                    type="button"
                    onClick={() => {
                      setPaymentActionStatus(action.id as typeof paymentActionStatus);
                      if (action.id === "Paid" && paymentMethodChoice === "Pay at clinic") {
                        setPaymentMethodChoice("Cash");
                      }
                    }}
                    className={`p-2.5 rounded-xl border text-left transition-all ${
                      paymentActionStatus === action.id
                        ? "border-teal-500 bg-teal-50/70 text-teal-900 shadow-xs ring-1 ring-teal-500 font-semibold"
                        : "border-slate-200 bg-white hover:bg-slate-50 text-slate-700"
                    }`}
                  >
                    <div className="font-bold text-xs">{action.label}</div>
                    <div className="text-[10px] text-slate-500 mt-0.5">{action.desc}</div>
                  </button>
                ))}
              </div>
            </div>

            {/* Fee Amount */}
            <label className="field">
              <span>Consultation Fee (₹)</span>
              <div className="relative">
                <span className="absolute left-3 top-2.5 text-slate-400 font-bold">₹</span>
                <input
                  type="number"
                  min={0}
                  step={50}
                  disabled={paymentActionStatus === "Waived"}
                  value={paymentActionStatus === "Waived" ? 0 : (paymentFeeInput ?? "")}
                  onChange={(e) => setPaymentFeeInput(e.target.value === "" ? null : Math.max(0, Number(e.target.value)))}
                  className="pl-7"
                />
              </div>
            </label>

            {paymentActionStatus === "Paid" && (
              <>
                <label className="field">
                  <span>Payment Collection Method *</span>
                  <select
                    value={paymentMethodChoice}
                    onChange={(e) => setPaymentMethodChoice(e.target.value)}
                  >
                    <option value="Cash">Cash at clinic desk</option>
                    <option value="UPI / QR">UPI / QR (GPay / PhonePe / Paytm / BHIM)</option>
                    <option value="Card">Credit / Debit Card (POS Machine)</option>
                    <option value="Netbanking">Netbanking / Bank Transfer</option>
                    <option value="Other">Other</option>
                  </select>
                </label>

                <label className="field">
                  <span>Transaction ID / Receipt No. (Optional)</span>
                  <input
                    placeholder="e.g. REC-9481 or UPI Reference UTR"
                    value={paymentTxnInput}
                    onChange={(e) => setPaymentTxnInput(e.target.value)}
                    maxLength={80}
                  />
                </label>
              </>
            )}

            {paymentModalBooking.paymentStatus === "Paid" && (
              <div className="pt-2 border-t border-slate-200">
                <button
                  type="button"
                  disabled={(paymentModalBooking.refundPendingAmount ?? 0) > 0 || paymentModalBooking.refundAmount != null && (paymentModalBooking.refundAmount >= (paymentModalBooking.consultationFee ?? 0))}
                  onClick={() => setPaymentActionStatus("Refunded")}
                  className={`w-full p-2 rounded-lg border text-xs font-semibold transition-all ${
                    paymentActionStatus === "Refunded"
                      ? "border-rose-400 bg-rose-50 text-rose-800"
                      : "border-slate-200 text-slate-600 hover:text-rose-600 hover:border-rose-200"
                  }`}
                >
                  {paymentModalBooking.paymentMethod?.toLowerCase() === "cashfree"
                    ? (paymentModalBooking.refundPendingAmount ?? 0) > 0 ? "Cashfree refund pending" : "Request a Cashfree refund"
                    : "Record an offline refund"}
                </button>
              </div>
            )}
          </div>
        </Modal>
      )}

      {/* Admin Appointment Cancellation Modal */}
      {cancelBookingTarget && (
        <Modal
          title={`Cancel Appointment · ${cancelBookingTarget.id}`}
          description={`Patient: ${cancelBookingTarget.customer} · Scheduled: ${cancelBookingTarget.date}`}
          submitLabel={submittingCancel ? "Cancelling…" : "Confirm Cancellation & Notify Patient"}
          submitDisabled={submittingCancel || (cancellationPreset === "Other" && !customCancellationReason.trim())}
          onClose={() => setCancelBookingTarget(null)}
          onSubmit={handleConfirmCancellation}
        >
          <div className="space-y-3 text-xs">
            <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-lg text-amber-900 flex items-start gap-2">
              <AlertCircle size={16} className="text-amber-600 shrink-0 mt-0.5" />
              <div>
                <strong>Cancellation Notice:</strong> A push notification and in-app message will automatically be dispatched to the patient with the reason provided below.
              </div>
            </div>

            <label className="field">
              <span>Select Cancellation Reason *</span>
              <select
                value={cancellationPreset}
                onChange={(e) => setCancellationPreset(e.target.value)}
              >
                <option value="Doctor unavailable / Emergency surgery">Doctor unavailable / Emergency surgery</option>
                <option value="Clinic holiday / Facility maintenance">Clinic holiday / Facility maintenance</option>
                <option value="Patient requested cancellation">Patient requested cancellation</option>
                <option value="Doctor schedule conflict / Re-slotting required">Doctor schedule conflict / Re-slotting required</option>
                <option value="Severe weather / Transport disruption">Severe weather / Transport disruption</option>
                <option value="Other">Other / Custom reason</option>
              </select>
            </label>

            <label className="field">
              <span>Additional Note / Custom Reason {cancellationPreset === "Other" ? "*" : "(Optional)"}</span>
              <textarea
                rows={3}
                placeholder="Enter specific details to display on patient's app and push notification..."
                value={customCancellationReason}
                onChange={(e) => setCustomCancellationReason(e.target.value)}
                maxLength={300}
                className="w-full p-2 border border-slate-300 rounded-md text-xs resize-none"
              />
            </label>
          </div>
        </Modal>
      )}

      {showScheduleModal && (
        <Modal
          title="Manage appointment availability"
          description="Close a date to stop new bookings. Existing appointments stay visible until you reschedule them."
          submitLabel="Done"
          hideCancel
          className="availability-modal"
          onClose={() => setShowScheduleModal(false)}
          onSubmit={() => setShowScheduleModal(false)}
        >
          <div className="availability-content">
            <div className="availability-hours">
              <Clock size={15} />
              <span>{clinicSchedule?.is_configured && clinicSchedule.sessions.length ? `Clinic sessions: ${clinicSchedule.sessions.map((session) => `${session.label} · ${session.opens_at}–${session.closes_at}`).join("; ")}` : "Clinic hours are not configured yet."}</span>
              <span className="availability-weekly-off ml-0 sm:ml-auto">{clinicSchedule?.weekly_closed_weekdays.length ? `Weekly closed: ${clinicSchedule.weekly_closed_weekdays.map((weekday) => weekdayLabels[weekday - 1]).join(", ")}` : "No weekly closed days set"}</span>
            </div>

            <div className="availability-date-entry grid-cols-1 sm:grid-cols-[minmax(0,1fr)_auto]">
              <label className="field">
                <span>Date to close</span>
                <input
                  type="date"
                  min={currentTime ? localDateKey(new Date(currentTime)) : undefined}
                  value={newHolidayDate}
                  onChange={(event) => setNewHolidayDate(event.target.value)}
                />
              </label>
              <button type="button" className="button button-primary col-start-1 row-auto w-full justify-self-start sm:col-start-2 sm:row-start-1 sm:w-auto" disabled={!newHolidayDate || clinicHolidays.includes(newHolidayDate)} onClick={addClinicHoliday}>
                <CalendarDays size={14} /> Close date
              </button>
              {newHolidayDate && <p className={bookings.some((booking) => bookingDateKey(booking) === newHolidayDate && !["Cancelled", "Completed", "No show"].includes(booking.status)) ? "availability-warning" : "availability-hint"}>
                {clinicHolidays.includes(newHolidayDate)
                  ? "Bookings are already closed for this date."
                  : (() => {
                    const count = bookings.filter((booking) => bookingDateKey(booking) === newHolidayDate && !["Cancelled", "Completed", "No show"].includes(booking.status)).length;
                    return count ? `${count} existing appointment${count === 1 ? "" : "s"} will remain. Reschedule them below after closing the date.` : "No existing appointments on this date.";
                  })()}
              </p>}
            </div>

            <div className="availability-list-heading">
              <div><h3>Closed dates</h3><p>Reopen a date to accept appointments again.</p></div>
              <span>{clinicHolidays.length}</span>
            </div>

            {clinicHolidays.length ? <div className="closed-date-list">
              {clinicHolidays.map((closedDate) => {
                const affected = bookings
                  .filter((booking) => bookingDateKey(booking) === closedDate && !["Cancelled", "Completed", "No show"].includes(booking.status))
                  .sort((left, right) => bookingTimestamp(left) - bookingTimestamp(right));
                return <section className="closed-date-card" key={closedDate}>
                  <div className="closed-date-heading flex-col items-start sm:flex-row sm:items-center">
                    <div><strong>{formatDateKey(closedDate)}</strong><span>Closed to new bookings</span></div>
                    <button type="button" className="button button-secondary button-small w-full sm:w-auto" onClick={() => setHolidayToReopen(closedDate)}>Reopen date</button>
                  </div>
                  {affected.length > 0 && <div className="closed-date-appointments">
                    <p>{affected.length} existing appointment{affected.length === 1 ? "" : "s"} to review</p>
                    {affected.map((booking) => <div className="closed-date-appointment flex-col items-start sm:flex-row sm:items-center" key={booking.id}>
                      <span><strong>{booking.customer}</strong><small>{booking.tokenNumber ?? booking.id} · {formatBookingDateTime(booking)}</small></span>
                      <button type="button" className="button button-secondary button-small w-full sm:w-auto" onClick={() => rescheduleAppointment(booking)}>Reschedule</button>
                    </div>)}
                  </div>}
                </section>;
              })}
            </div> : <div className="empty-state">No dates are closed. Choose a date above to stop new bookings.</div>}
          </div>
        </Modal>
      )}

      {holidayToReopen && <Modal
        title="Reopen this clinic date?"
        description="New patient appointments will be accepted on this date again. Please confirm this schedule change."
        submitLabel="Reopen date"
        submitVariant="danger"
        onClose={() => setHolidayToReopen(null)}
        onSubmit={() => { removeClinicHoliday(holidayToReopen); setHolidayToReopen(null); }}
      >
        <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-950">
          <p className="font-semibold">{formatDateKey(holidayToReopen)}</p>
          <p className="mt-1 leading-5">Removing this closure immediately makes the clinic available for new bookings.</p>
        </div>
      </Modal>}

      {/* Printable In-Clinic OPD Consultation Slip */}
      {printingSlipBooking && (
        <Modal
          title={`OPD Consultation Slip · ${printingSlipBooking.tokenNumber ?? "OPD"}`}
          description="Dr. Hair Restoration & Trichology Center · Physical Visit"
          submitLabel="Print Consultation Slip"
          onClose={() => setPrintingSlipBooking(null)}
          onSubmit={() => {
            if (typeof window !== "undefined") window.print();
          }}
        >
          <div className="p-4 bg-white border border-slate-300 rounded-xl space-y-4 text-slate-800">
            {/* Slip Header */}
            <div className="text-center pb-3 border-b-2 border-slate-800">
              <h3 className="font-extrabold text-base tracking-wide text-slate-900">{clinicName}</h3>
              <p className="text-[11px] text-slate-600">{clinicAddress}</p>
              <div className="mt-2 inline-flex items-center gap-2 px-3 py-1 bg-slate-100 rounded-full font-bold text-xs text-slate-800">
                <span>OPD TOKEN: {printingSlipBooking.tokenNumber ?? "OPD-01"}</span>
                <span>·</span>
                <span>{printingSlipBooking.room || clinicRoom}</span>
              </div>
            </div>

            {/* Slip Patient & Doctor Info */}
            <div className="grid grid-cols-2 gap-3 text-xs bg-slate-50 p-3 rounded-lg border border-slate-200">
              <div>
                <span className="text-slate-500 block text-[10px]">PATIENT DETAILS</span>
                <strong className="text-sm text-slate-900 block">{printingSlipBooking.customer}</strong>
                <span className="text-slate-600">ID: {printingSlipBooking.patientId ?? printingSlipBooking.id}</span>
              </div>
              <div>
                <span className="text-slate-500 block text-[10px]">CLINICIAN</span>
                <strong className="text-sm text-slate-900 block">{printingSlipBooking.doctorName || clinicDoctor}</strong>
              </div>
            </div>

            {/* Visit Details */}
            <div className="space-y-1.5 text-xs">
              <div className="flex justify-between py-1 border-b border-slate-200">
                <span className="text-slate-500">Service / Reason:</span>
                <span className="font-semibold text-slate-900">{printingSlipBooking.service}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-200">
                <span className="text-slate-500">Scheduled Date & Time:</span>
                <span className="font-semibold text-slate-900">{printingSlipBooking.date}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-200">
                <span className="text-slate-500">Chamber Venue:</span>
                <span className="font-medium text-slate-700">{printingSlipBooking.room || clinicRoom} · {clinicName}</span>
              </div>
            </div>

            {/* Clinical Space for In-Person Notes */}
            <div className="pt-2 border-t border-slate-200">
              <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-1.5">DOCTOR&apos;S CLINICAL FINDINGS &amp; Rx</span>
              <div className="min-h-[90px] border border-dashed border-slate-300 rounded-lg p-2.5 text-[11px] text-slate-400">
                Record visit findings and the prescribed care protocol.
              </div>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

function PatientDirectory({
  patients,
  total,
  page,
  pageSize,
  loading,
  error,
  query,
  onQueryChange,
  onPageChange,
  onRetry,
  canExport,
  exporting,
  onExport,
  onOpenPatient,
}: {
  patients: PatientRecord[];
  total: number;
  page: number;
  pageSize: number;
  loading: boolean;
  error: string;
  query: string;
  onQueryChange: (value: string) => void;
  onPageChange: (page: number) => void;
  onRetry: () => void;
  canExport: boolean;
  exporting: boolean;
  onExport: () => void;
  onOpenPatient: (id: string) => void;
}) {
  return <div className="page-wrap w-full min-w-0">
    <PageHeader
      eyebrow="Patient Directory"
      title="Registered users"
      description="Browse patient profiles from the mobile app. Select a patient to open their full profile, submitted assessments, reports, and treatment suggestions."
      action={canExport ? <button type="button" className="button button-secondary" onClick={onExport} disabled={exporting}>
        <Download size={14} />
        {exporting ? "Exporting…" : "Export Records"}
      </button> : undefined}
    />
    <section className="card">
      <div className="card-head"><div><h2 className="card-title">Patient profiles</h2><p className="card-note">Search is debounced and results are paginated by the backend.</p></div></div>
      <TableToolbar value={query} onChange={onQueryChange} placeholder="Search by patient ID, name, email, or phone..." />
      <div className="table-wrap">
        <table>
          <thead><tr><th>Patient</th><th>Email</th><th>Phone</th><th>Age & location</th><th>Registered</th><th>Photo</th><th /></tr></thead>
          <tbody>
            {loading && patients.length === 0 && Array.from({ length: 6 }).map((_, idx) => (
              <tr key={`skeleton-${idx}`} className="animate-pulse">
                <td>
                  <div className="person">
                    <Skeleton variant="circular" className="h-8 w-8 shrink-0" />
                    <div className="space-y-1">
                      <Skeleton variant="text" className="h-3.5 w-28" />
                      <Skeleton variant="text" className="h-2.5 w-16" />
                    </div>
                  </div>
                </td>
                <td><Skeleton variant="text" className="h-3.5 w-32" /></td>
                <td><Skeleton variant="text" className="h-3.5 w-24" /></td>
                <td><Skeleton variant="text" className="h-3.5 w-28" /></td>
                <td><Skeleton variant="text" className="h-3.5 w-20" /></td>
                <td><Skeleton variant="text" className="h-3.5 w-16" /></td>
                <td><Skeleton variant="rectangular" className="h-7 w-20 rounded-lg" /></td>
              </tr>
            ))}
            {!loading && !error && patients.map((patient) => <tr key={patient.id} className="cursor-pointer hover:bg-teal-50/50" onClick={() => onOpenPatient(patient.patientCode || patient.id)}>
              <td><div className="person"><Avatar initials={patient.initials} /><div><div className="person-name">{patient.name}</div><div className="person-sub">ID {patient.patientCode || patient.id}</div></div></div></td>
              <td>{patient.email || "—"}</td>
              <td>{patient.phone || "—"}</td>
              <td>{patient.age ?? "—"}{patient.gender ? ` · ${patient.gender}` : ""}{patient.city ? ` · ${patient.city}` : ""}</td>
              <td>{patient.submitted}</td>
              <td>{patient.photoUrl?.startsWith("https://") ? <a className="text-teal-700 underline" href={patient.photoUrl} target="_blank" rel="noreferrer" onClick={(event) => event.stopPropagation()}>Open photo</a> : "—"}</td>
              <td><button className="button button-secondary button-small" onClick={(event) => { event.stopPropagation(); onOpenPatient(patient.patientCode || patient.id); }}>Open record</button></td>
            </tr>)}
            {!loading && !error && patients.length === 0 && <tr><td colSpan={7}><div className="empty-state">No patient profiles match this search.</div></td></tr>}
            {error && <tr><td colSpan={7}><div className="empty-state"><p role="alert">{error}</p><button className="button button-secondary button-small mt-3" onClick={onRetry}>Try again</button></div></td></tr>}
          </tbody>
        </table>
      </div>
      <div className="table-footer flex items-center justify-between p-3 border-t border-slate-200 text-xs text-slate-500">
        <span>{loading ? "Refreshing…" : `Showing ${patients.length} of ${total} patient profiles · Page ${page} of ${Math.max(1, Math.ceil(total / pageSize))}`}</span>
        <div className="flex gap-2">
          <button className="button button-secondary button-small" disabled={loading || page <= 1} onClick={() => onPageChange(page - 1)}>Previous</button>
          <button className="button button-secondary button-small" disabled={loading || page >= Math.ceil(total / pageSize)} onClick={() => onPageChange(page + 1)}>Next</button>
        </div>
      </div>
    </section>
  </div>;
}

function PatientSummary({ patients, clinicalAccess }: { patients: PatientRecord[]; clinicalAccess: boolean }) {
  const active = patients.filter((patient) => patient.status === "Active").length;
  const inactive = patients.filter((patient) => patient.status === "Inactive").length;
  const suspended = patients.filter((patient) => patient.status === "Suspended").length;
  return (
    <div className="kpi-grid clinical-metrics grid grid-cols-2 gap-3 lg:grid-cols-4">
      <ClinicalMetric
        icon={<UsersRound size={15} />}
        label="Total Patients"
        value={String(patients.length)}
        foot={clinicalAccess ? "Records on this page" : "Records available for permitted tasks"}
        tone="blue"
      />
      <ClinicalMetric
        icon={<CheckCircle2 size={15} />}
        label="Active accounts"
        value={String(active)}
        foot="From current patient records"
        tone="amber"
      />
      <ClinicalMetric
        icon={<Clock size={15} />}
        label="Inactive accounts"
        value={String(inactive)}
        foot="From current patient records"
        tone="violet"
      />
      <ClinicalMetric
        icon={<AlertCircle size={15} />}
        label="Suspended accounts"
        value={String(suspended)}
        foot="From current patient records"
        tone="teal"
      />
    </div>
  );
}

function BookingSummary({ bookings, clinicDoctor }: { bookings: BookingRecord[]; clinicDoctor: string }) {
  const totalBookings = bookings.length;
  const inWaitingRoom = bookings.filter((b) => b.opdStatus === "Arrived").length;
  const inChamber = bookings.filter((b) => b.opdStatus === "In Consultation").length;
  const completed = bookings.filter((b) => b.opdStatus === "Completed" || b.status === "Completed").length;

  const paidBookings = bookings.filter((b) => b.paymentStatus === "Paid");
  const paidTotal = paidBookings.reduce((sum, b) => sum + (b.consultationFee ?? 0), 0);

  const pendingBookings = bookings.filter((b) => (b.paymentStatus === "Pending" || !b.paymentStatus) && !["Cancelled", "No show"].includes(b.status));
  const pendingTotal = pendingBookings.reduce((sum, b) => sum + (b.consultationFee ?? 0), 0);

  return (
    <div className="kpi-grid clinical-metrics grid grid-cols-2 gap-3 lg:grid-cols-4">
      <ClinicalMetric
        icon={<Building2 size={15} />}
        label={`${clinicDoctor} · appointment queue`}
        value={String(totalBookings)}
        foot={`${inWaitingRoom} waiting · ${inChamber} in chamber`}
        tone="blue"
      />
      <ClinicalMetric
        icon={<DollarSign size={15} />}
        label="Consultation Fees Paid"
        value={`₹${paidTotal.toLocaleString("en-IN")}`}
        foot={`${paidBookings.length} bookings paid online/cash`}
        tone="teal"
      />
      <ClinicalMetric
        icon={<Clock size={15} />}
        label="Pay-at-Clinic Pending"
        value={`₹${pendingTotal.toLocaleString("en-IN")}`}
        foot={`${pendingBookings.length} to collect at reception`}
        tone="amber"
      />
      <ClinicalMetric
        icon={<CheckCircle2 size={15} />}
        label="Completed Consultations"
        value={String(completed)}
        foot="Clinical records updated"
        tone="violet"
      />
    </div>
  );
}

function localDateKey(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function bookingDateKey(booking: BookingRecord) {
  if (booking.startsAt) {
    const date = new Date(booking.startsAt);
    if (!Number.isNaN(date.valueOf())) return zonedDateKey(date, booking.timezone);
  }
  if (/\btoday\b/i.test(booking.date)) return localDateKey(new Date());
  if (/\btomorrow\b/i.test(booking.date)) {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    return localDateKey(tomorrow);
  }
  const parsed = new Date(booking.date);
  return Number.isNaN(parsed.valueOf()) ? "" : localDateKey(parsed);
}

function bookingTimestamp(booking: BookingRecord) {
  if (booking.startsAt) {
    const timestamp = new Date(booking.startsAt).valueOf();
    if (!Number.isNaN(timestamp)) return timestamp;
  }
  const dateKey = bookingDateKey(booking);
  if (!dateKey) return 0;
  const date = new Date(`${dateKey}T00:00:00`);
  const time = booking.date.match(/(\d{1,2}):(\d{2})\s*(AM|PM)/i);
  if (time) {
    let hour = Number(time[1]) % 12;
    if (time[3].toUpperCase() === "PM") hour += 12;
    date.setHours(hour, Number(time[2]), 0, 0);
  }
  return date.valueOf();
}

function formatDateKey(value: string) {
  if (!value) return "";
  const [year, month, day] = value.split("-").map(Number);
  if (!year || !month || !day) return value;
  return new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric" }).format(new Date(year, month - 1, day, 12));
}

function formatBookingDateTime(booking: BookingRecord) {
  const timestamp = bookingTimestamp(booking);
  if (!timestamp) return booking.date;
  const date = new Date(timestamp);
  const options = { timeZone: booking.timezone || "Asia/Kolkata" };
  return `${new Intl.DateTimeFormat("en-IN", { ...options, weekday: "short", day: "numeric", month: "short" }).format(date)} · ${new Intl.DateTimeFormat("en-IN", { ...options, hour: "numeric", minute: "2-digit" }).format(date)}`;
}

function zonedDateKey(date: Date, timeZone = "Asia/Kolkata") {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(date);
    const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
    return `${values.year}-${values.month}-${values.day}`;
  } catch {
    return localDateKey(date);
  }
}

function bookingStatusLabel(booking: BookingRecord) {
  if (["Cancelled", "Completed", "No show"].includes(booking.status)) return booking.status;
  if (booking.opdStatus === "Arrived") return "Waiting room";
  if (booking.opdStatus === "In Consultation") return "In consultation";
  if (booking.opdStatus === "Requested") return booking.status === "Pending" ? "Needs confirmation" : "Requested";
  return booking.opdStatus ?? booking.status;
}

function bookingStatusTone(booking: BookingRecord) {
  if (booking.status === "Cancelled" || booking.status === "No show") return "closed";
  if (booking.status === "Completed" || booking.opdStatus === "Completed") return "complete";
  if (booking.opdStatus === "Arrived") return "waiting";
  if (booking.opdStatus === "In Consultation") return "consulting";
  if (booking.status === "Pending" || booking.opdStatus === "Requested") return "pending";
  return "confirmed";
}

function appointmentSlotStart(dateKey: string, slot: string, timeZone = "Asia/Kolkata") {
  const [year, month, day] = dateKey.split("-").map(Number);
  const [clock, period] = slot.split(" ");
  const [rawHour, minute] = clock.split(":").map(Number);
  let hour = rawHour % 12;
  if (period === "PM") hour += 12;
  const target = Date.UTC(year, month - 1, day, hour, minute);
  let candidate = target;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const parts = new Intl.DateTimeFormat("en-GB", { timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(candidate));
    const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
    const represented = Date.UTC(Number(values.year), Number(values.month) - 1, Number(values.day), Number(values.hour), Number(values.minute));
    const correction = target - represented;
    candidate += correction;
    if (correction === 0) break;
  }
  return new Date(candidate);
}

function isClosedWeekday(dateKey: string, closedWeekdays: number[]) {
  const [year, month, day] = dateKey.split("-").map(Number);
  const weekday = new Date(year, month - 1, day).getDay() || 7;
  return closedWeekdays.includes(weekday);
}

function makeClinicSlotGroups(schedule: ClinicSchedule | null) {
  const interval = schedule?.slot_interval_minutes;
  if (!schedule?.is_configured || interval == null || interval <= 0) return [];
  const duration = schedule.appointment_duration_minutes ?? interval;
  return schedule.sessions.map((session) => {
    const opensAt = clockMinutes(session.opens_at);
    const closesAt = clockMinutes(session.closes_at);
    if (opensAt == null || closesAt == null || closesAt < opensAt) return { label: session.label, slots: [] as string[] };
    const slots: string[] = [];
    for (let minute = opensAt; minute + duration <= closesAt; minute += interval) slots.push(formatClinicTime(minute));
    return { label: `${session.label} · ${session.opens_at}–${session.closes_at}`, slots };
  });
}

function clockMinutes(value: string) {
  const match = /^(\d{2}):(\d{2})$/.exec(value);
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}

function formatClinicTime(minutes: number) {
  const hour24 = Math.floor(minutes / 60);
  const hour12 = hour24 % 12 || 12;
  return `${String(hour12).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")} ${hour24 < 12 ? "AM" : "PM"}`;
}

function nextAppointmentAction(booking: BookingRecord) {
  if (["Completed", "Cancelled", "No show"].includes(booking.status) || booking.opdStatus === "Completed" || booking.opdStatus === "No show") return null;
  if (booking.status === "Pending" && booking.opdStatus === "Requested") return { label: "Confirm visit", status: "Confirmed" as const };
  if (booking.opdStatus === "Arrived") return { label: "Call to chamber", status: "In Consultation" as const };
  if (booking.opdStatus === "In Consultation") return { label: "Complete visit", status: "Completed" as const };
  return { label: "Mark arrived", status: "Arrived" as const };
}

function AppointmentList({ bookings, onOpen, onRecordPayment, onAdvance }: {
  bookings: BookingRecord[];
  onOpen: (booking: BookingRecord) => void;
  onRecordPayment: (booking: BookingRecord) => void;
  onAdvance: (booking: BookingRecord) => void;
}) {
  if (bookings.length === 0) return <div className="empty-state py-8 text-center">No appointments match this date and filter.</div>;

  return <div className="appointment-list space-y-3">
    {bookings.map((booking) => {
      const primaryAction = nextAppointmentAction(booking);

      return <article className="appointment-card transition-all duration-200 hover:-translate-y-0.5 hover:shadow-xs grid-cols-1 min-[461px]:grid-cols-2 min-[761px]:grid-cols-[minmax(0,1fr)_minmax(150px,.8fr)_auto] min-[1101px]:grid-cols-[minmax(180px,1.05fr)_minmax(185px,1.25fr)_minmax(145px,.85fr)_minmax(135px,.75fr)_auto]" key={booking.id}>
        <div className="appointment-card-patient min-[461px]:col-span-2 min-[761px]:col-span-1 min-[761px]:col-start-1 min-[761px]:row-start-1 min-[1101px]:col-auto min-[1101px]:row-auto">
          <span className="appointment-token">{booking.tokenNumber ?? "OPD"}</span>
          <Avatar initials={booking.customer.split(/\s+/).map((part) => part[0]).join("")} />
          <div className="appointment-patient-copy">
            <strong>{booking.customer}</strong>
            <span>{booking.id}</span>
          </div>
        </div>
        <div className="appointment-card-service min-[461px]:col-span-2 min-[761px]:col-span-1 min-[761px]:col-start-2 min-[761px]:row-start-1 min-[1101px]:col-auto min-[1101px]:row-auto">
          <strong>{booking.service}</strong>
          <span><Building2 size={12} />{booking.room || "Location to be confirmed"} · {booking.doctorName || "Clinic team"}</span>
          {(booking.cancellationReason || booking.cancellation_reason) && (
            <span className="text-[11px] font-medium text-rose-600 block mt-0.5">
              Reason: {booking.cancellationReason || booking.cancellation_reason}
            </span>
          )}
          {(booking.rescheduleReason || booking.reschedule_reason) && (
            <span className="text-[11px] font-medium text-blue-600 block mt-0.5">
              Note: {booking.rescheduleReason || booking.reschedule_reason}
            </span>
          )}
        </div>
        <div className="appointment-card-time min-[461px]:col-start-1 min-[761px]:row-start-2 min-[1101px]:col-auto min-[1101px]:row-auto">
          <strong>{formatBookingDateTime(booking)}</strong>
          <span>{booking.source ?? "Clinic"} booking</span>
        </div>
        <div className="appointment-card-status min-[461px]:col-start-2 min-[461px]:justify-self-end min-[761px]:row-start-2 min-[1101px]:col-auto min-[1101px]:row-auto min-[1101px]:justify-self-stretch flex flex-col gap-1 items-start">
          <span className={`booking-status-chip ${bookingStatusTone(booking)}`}>{bookingStatusLabel(booking)}</span>
          {booking.paymentStatus === "Paid" ? (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
              <CheckCircle2 size={11} className="text-emerald-600" />
              Paid · {booking.consultationFee == null ? "fee not set" : `₹${booking.consultationFee}`} {booking.paymentMethod ? `(${booking.paymentMethod})` : ""}
            </span>
          ) : booking.paymentStatus === "Waived" || booking.consultationFee === 0 || booking.paymentMethod === "Free First Consultation" ? (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-teal-50 text-teal-700 border border-teal-200">
              <Sparkles size={11} className="text-teal-600" />
              Free 1st Visit · ₹0
            </span>
          ) : booking.paymentStatus === "Refunded" ? (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
              <AlertCircle size={11} className="text-rose-600" />
              Refunded
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
              <Clock size={11} className="text-amber-600" />
              Payment Pending · {booking.consultationFee == null ? "fee not set" : `₹${booking.consultationFee}`} (Pay at clinic)
            </span>
          )}
        </div>
        <div className="appointment-card-actions flex-wrap justify-start border-t border-slate-100 pt-2 min-[461px]:col-span-2 min-[461px]:[&>.button]:flex-1 min-[761px]:col-span-1 min-[761px]:col-start-3 min-[761px]:row-span-2 min-[761px]:row-start-1 min-[761px]:flex-col min-[761px]:justify-center min-[761px]:border-t-0 min-[761px]:pt-0 min-[1101px]:col-auto min-[1101px]:row-auto min-[1101px]:flex-row min-[1101px]:justify-end min-[1101px]:[&>.button]:flex-none">
          {primaryAction && <button type="button" className="button button-primary button-small" onClick={() => onAdvance(booking)}>{primaryAction.label}</button>}
          {booking.paymentStatus !== "Paid" && !["Cancelled", "Completed"].includes(booking.status) && (
            <button
              type="button"
              className="button button-secondary button-small text-teal-700 border-teal-300 hover:bg-teal-50"
              onClick={(e) => { e.stopPropagation(); onRecordPayment(booking); }}
            >
              <DollarSign size={12} />
              Collect fee
            </button>
          )}
          <button type="button" className="button button-secondary button-small" onClick={() => onOpen(booking)}>Details</button>
        </div>
      </article>;
    })}
  </div>;
}

function ClinicalMetric({
  icon,
  label,
  value,
  foot,
  tone,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  foot: string;
  tone: "blue" | "teal" | "amber" | "violet";
}) {
  const tones = {
    blue: "text-[#1A365D] bg-[#F0F7FF] border-[#D6E0FC]",
    teal: "text-[#0D9488] bg-[#F0FDFA] border-[#CCFBF1]",
    amber: "text-[#B45309] bg-[#FFFBEB] border-[#FEF3C7]",
    violet: "text-[#1A365D] bg-[#F0F7FF] border-[#B4BFCD]",
  };

  return (
    <article className={`clinical-metric clinical-metric-${tone} card min-w-0 p-3 border border-slate-200 rounded-[22px] bg-white shadow-sm flex flex-col justify-between`}>
      <div className="flex items-center justify-between mb-1.5">
        <span className="text-xs text-slate-500 font-medium">{label}</span>
        <span className={`p-1.5 rounded-lg border ${tones[tone]}`}>{icon}</span>
      </div>
      <div className="text-xl font-bold text-slate-800">{value}</div>
      <div className="text-[10px] text-slate-400 mt-1">{foot}</div>
    </article>
  );
}
