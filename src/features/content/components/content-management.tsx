"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  EyeOff,
  FolderPlus,
  Globe,
  Heart,
  ImageIcon,
  LayoutGrid,
  List,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Star,
  Trash2,
  UploadCloud,
  Video,
  X,
} from "lucide-react";
import { Avatar, Button, FormInput, FormSelect, Modal, PageHeader, StatusPill, TableToolbar } from "../../shared/components/ui";
import { FullSizeImageViewer, type ViewerImage } from "../../shared/components/full-size-image-viewer";
import { prepareSmartImage } from "../../shared/lib/smart-image-upload";
import { initialVideos } from "../lib/demo-data";
import type {
  BannerContentItem,
  BannerLayerId,
  BannerLayerLayout,
  ContentTab,
  ReviewContentItem,
  VideoContentItem,
} from "../types";
import type { Status } from "../../shared/types";
import type { AdminPermissionId } from "../../shared/types";
import type { CouponRecord } from "../../commerce/types";
import { destinationFromRoute } from "../lib/app-destinations";
import {
  BannerLayersPanel,
  BannerPreviewEditor,
  BannerTransformInspector,
  buildBannerBackgroundCss,
  createDefaultBannerLayers,
  normalizeBannerLayers,
} from "./banner-preview-editor";
import { homeItemFingerprint } from "../lib/home-draft-transaction";
import { scheduleInput, scheduleValue, scheduleValid } from "../lib/sdui-schedule";
import { saveOverlayDraft } from "../lib/save-overlay-draft";
import { saveBannerDraft } from "../lib/save-banner-draft";
import { uploadHomeImage } from "../lib/upload-home-image";
import { FigmaGradientControls } from "./figma-gradient-controls";
import { FigmaColorControl } from "./figma-color-control";
import { BannerAppearanceControls } from "./banner-appearance-controls";
import { defaultBannerAppearance, normalizeBannerAppearance } from "../lib/banner-appearance";
import { SduiTextControl } from "./sdui-text-control";
import { SduiInspectorSection } from "./sdui-inspector-section";
import { SduiMotionControls } from "./sdui-motion-controls";
import { SduiTypographyControls } from "./sdui-typography-controls";
import { SduiNumberControl } from "./sdui-number-control";
import { SduiLayerList } from "./sdui-layer-list";
import { normalizeTextStyles, type SduiTextStyles } from "../lib/sdui-typography";
import { HomeLayoutPublishingPanel, type EditableOverlay } from "./home-layout-publishing-panel";

function isSafeLayerImageUrl(value?: string) {
  const src = value?.trim() ?? "";
  if (src.startsWith("/") && !src.startsWith("//") && !src.includes("\\")) return true;
  try {
    const url = new URL(src);
    return url.protocol === "https:" && !url.username && !url.password;
  } catch { return false; }
}

function openSduiImagePicker(layerId = "image") {
  const input = document.getElementById(layerId === "image" ? "sdui-main-image-input" : "sdui-extra-image-input");
  if (!(input instanceof HTMLInputElement)) return;
  if (layerId !== "image") input.dataset.layerId = layerId;
  input.click();
}

const appBannerRoutes = [
  { path: "/hair-test", label: "Hair assessment" },
  { path: "/products", label: "Shop all products" },
  { path: "/videos", label: "Videos" },
  { path: "/reviews", label: "Patient stories" },
  { path: "/clinic-appointment", label: "Clinic appointment" },
  { path: "/wallet", label: "Wallet" },
  { path: "/referrals", label: "Referrals" },
  { path: "/orders", label: "Orders" },
  { path: "/notifications", label: "Notifications" },
];

const OVERLAY_EVENT_PRESETS = [
  { value: "home.entered", label: "Home entered (home.entered)" },
  { value: "booking.confirmed", label: "Booking confirmed (booking.confirmed)" },
  { value: "order.placed", label: "Order placed (order.placed)" },
  { value: "wallet.topped_up", label: "Wallet topped up (wallet.topped_up)" },
  { value: "assessment.completed", label: "Assessment completed (assessment.completed)" },
];

type BannerProductOption = { id: string; name: string; status: string };

type ContentApiResponse = {
  message?: string;
  data?: Record<string, unknown> & {
    items?: Record<string, unknown>[];
    videos?: unknown[];
  };
};

async function readContentApiResponse(response: Response): Promise<ContentApiResponse> {
  try {
    const body: unknown = await response.json();
    return body && typeof body === "object" && !Array.isArray(body)
      ? body as ContentApiResponse
      : {};
  } catch {
    return {};
  }
}

function makeContentMultipartBody(payload: unknown, files: File[]): FormData {
  const body = new FormData();
  body.append("payload", JSON.stringify(payload));
  files.forEach((file) => body.append("files", file));
  return body;
}

function extractYouTubeId(url: string): string | null {
  if (!url || typeof url !== "string") return null;
  const trimmed = url.trim();
  const match = trimmed.match(/(?:youtu\.be\/|youtube\.com\/(?:embed\/|v\/|watch\?v=|shorts\/))([\w-]{11})/);
  if (match) return match[1];
  if (/^[\w-]{11}$/.test(trimmed)) return trimmed;
  return null;
}

function mapSavedVideo(item: Record<string, unknown>): VideoContentItem {
  const seconds = typeof item.duration === "number" ? Math.round(item.duration) : 0;
  const durationStr =
    typeof item.duration === "string" && item.duration.trim()
      ? item.duration.trim()
      : seconds
        ? `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`
        : item.provider === "youtube"
          ? "YouTube"
          : "1:00";
  const ytId = typeof item.youtube_video_id === "string" ? item.youtube_video_id : extractYouTubeId(String(item.secure_url || ""));
  const thumbFallback = ytId ? `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg` : "";
  return {
    id: String(item.public_id || item.youtube_video_id || ""),
    publicId: typeof item.public_id === "string" ? item.public_id : undefined,
    provider: "youtube",
    title: String(item.title || "Untitled video"),
    category: String(item.category || "Hair Care"),
    duration: durationStr,
    views: typeof item.views === "number" ? item.views : 0,
    likes: typeof item.likes === "number" ? item.likes : 0,
    creatorName: String(item.author_name || "Dr. Hair Clinic"),
    thumbnail: String(item.thumbnail_url || thumbFallback),
    videoUrl: String(item.secure_url || (ytId ? `https://www.youtube.com/watch?v=${ytId}` : "")),
    caption: String(item.description || ""),
    treatmentTag: String(item.treatment || "Hair Care"),
    placement: item.placement === "home" || item.placement === "both" ? item.placement : "reels",
    apiManaged: true,
    status: item.status === "published" ? "Published" : item.status === "hidden" ? "Inactive" : "Draft",
    updated: item.updated_at ? new Date(String(item.updated_at)).toLocaleDateString("en-IN") : "Saved",
  };
}

function mapSavedReview(item: Record<string, unknown>): ReviewContentItem {
  const status = item.status === "active"
    ? "Published"
    : item.status === "rejected"
      ? "Inactive"
      : item.status === "draft"
        ? "Draft"
        : "Review";
  return {
    id: String(item.id || ""),
    patientName: String(item.name || item.patientName || "Patient name unavailable"),
    rating: typeof item.rating === "number" ? item.rating : 0,
    category: String(item.category || "General"),
    treatment: String(item.treatment || ""),
    duration: String(item.duration || ""),
    comment: String(item.message || item.comment || ""),
    avatar: String(item.avatar || ""),
    mediaAssets: item.media_assets as ReviewContentItem["mediaAssets"],
    verified: item.is_verified === true,
    consentVerified: item.consent_verified === true,
    status,
    updated: item.updated_at || item.created_at ? new Date(String(item.updated_at || item.created_at)).toLocaleDateString("en-IN") : "Saved",
  };
}

function mapSavedBanner(item: Record<string, unknown>): BannerContentItem {
  const metadata = item.metadata && typeof item.metadata === "object" && !Array.isArray(item.metadata)
    ? item.metadata as Record<string, unknown>
    : {};
  const targetRoute = String(item.actionUrl || "/");
  const mappedStatus = item.status === "published"
    ? "Published"
    : item.status === "review"
      ? "Review"
      : item.status === "draft"
        ? "Draft"
        : "Inactive";
  return {
    typography: normalizeTextStyles(metadata.typography),
    id: String(item.id || ""),
    title: String(item.title || "Untitled banner"),
    subtitle: String(item.subtitle || ""),
    category: String(metadata.badge || metadata.category || ""),
    badge: String(metadata.badge || metadata.category || ""),
    imageUrl: String(item.imageUrl || ""),
    mediaAssets: metadata.mediaAssets as BannerContentItem["mediaAssets"],
    appearance: normalizeBannerAppearance(metadata.appearance),
    ctaText: String(metadata.ctaText || ""),
    targetRoute,
    destination: destinationFromRoute(targetRoute) ?? undefined,
    featuredOfferCode: typeof metadata.featuredOfferCode === "string" ? metadata.featuredOfferCode : undefined,
    startsAt: typeof metadata.startsAt === "string" ? metadata.startsAt : undefined,
    endsAt: typeof metadata.endsAt === "string" ? metadata.endsAt : undefined,
    placement: metadata.bannerPlacement === "Home card" ? "Home card" : "Home hero",
    platforms: Array.isArray(metadata.platforms) ? metadata.platforms as BannerContentItem["platforms"] : undefined,
    backgroundColor: typeof metadata.backgroundColor === "string" ? metadata.backgroundColor : "#fff7ed",
    backgroundType: metadata.backgroundType === "linear" || metadata.backgroundType === "radial" ? metadata.backgroundType : "solid",
    backgroundColorEnd: typeof metadata.backgroundColorEnd === "string" && /^#[0-9A-Fa-f]{6}$/.test(metadata.backgroundColorEnd) ? metadata.backgroundColorEnd : "#fde68a",
    gradientAngle: typeof metadata.gradientAngle === "number" && Number.isFinite(metadata.gradientAngle) ? Math.max(0, Math.min(360, metadata.gradientAngle)) : 135,
    gradientStopStart: typeof metadata.gradientStopStart === "number" && Number.isFinite(metadata.gradientStopStart) ? Math.max(0, Math.min(100, metadata.gradientStopStart)) : 0,
    gradientStopEnd: typeof metadata.gradientStopEnd === "number" && Number.isFinite(metadata.gradientStopEnd) ? Math.max(0, Math.min(100, metadata.gradientStopEnd)) : 100,
    gradientCenterX: typeof metadata.gradientCenterX === "number" && Number.isFinite(metadata.gradientCenterX) ? Math.max(0, Math.min(100, metadata.gradientCenterX)) : 50,
    gradientCenterY: typeof metadata.gradientCenterY === "number" && Number.isFinite(metadata.gradientCenterY) ? Math.max(0, Math.min(100, metadata.gradientCenterY)) : 50,
    contentAlignment: metadata.contentAlignment === "center" || metadata.contentAlignment === "right" ? metadata.contentAlignment : "left",
    ctaPosition: ["below_text", "bottom_left", "bottom_center", "bottom_right", "custom"].includes(String(metadata.ctaPosition)) ? metadata.ctaPosition as BannerContentItem["ctaPosition"] : "below_text",
    sortOrder: Number(item.sortOrder || 0),
    heightPercent: typeof metadata.heightPercent === "number" && Number.isFinite(metadata.heightPercent) ? Math.max(18, Math.min(52, metadata.heightPercent)) : undefined,
    richTextTitle: metadata.richTextTitle === true,
    titleColor: typeof metadata.titleColor === "string" && /^#[0-9A-Fa-f]{6}$/.test(metadata.titleColor) ? metadata.titleColor : metadata.bannerPlacement === "Home card" ? "#ffffff" : "#19375e",
    titleAccentText: typeof metadata.titleAccentText === "string" ? metadata.titleAccentText : "",
    titleAccentColor: typeof metadata.titleAccentColor === "string" && /^#[0-9A-Fa-f]{6}$/.test(metadata.titleAccentColor) ? metadata.titleAccentColor : "#0b8980",
    subtitleColor: typeof metadata.subtitleColor === "string" && /^#[0-9A-Fa-f]{6}$/.test(metadata.subtitleColor) ? metadata.subtitleColor : metadata.bannerPlacement === "Home card" ? "#ffffff" : "#465a70",
    badgeColor: typeof metadata.badgeColor === "string" && /^#[0-9A-Fa-f]{6}$/.test(metadata.badgeColor) ? metadata.badgeColor : "#ffffff",
    badgeTextColor: typeof metadata.badgeTextColor === "string" && /^#[0-9A-Fa-f]{6}$/.test(metadata.badgeTextColor) ? metadata.badgeTextColor : "#1d5661",
    ctaColor: typeof metadata.ctaColor === "string" && /^#[0-9A-Fa-f]{6}$/.test(metadata.ctaColor) ? metadata.ctaColor : "#1a365d",
    ctaTextColor: typeof metadata.ctaTextColor === "string" && /^#[0-9A-Fa-f]{6}$/.test(metadata.ctaTextColor) ? metadata.ctaTextColor : "#ffffff",
    secondaryCtaLabel: typeof metadata.secondaryCtaLabel === "string" ? metadata.secondaryCtaLabel : "",
    secondaryActionUrl: typeof metadata.secondaryActionUrl === "string" ? metadata.secondaryActionUrl : "",
    layers: normalizeBannerLayers(metadata.layers, metadata.bannerPlacement === "Home card" ? "Home card" : "Home hero"),
    animationPreset: ["none", "fade", "slide_up", "scale", "fade_slide"].includes(String(metadata.animationPreset)) ? metadata.animationPreset as BannerContentItem["animationPreset"] : "none",
    animationDurationMs: typeof metadata.animationDurationMs === "number" ? Math.max(0, Math.min(1200, metadata.animationDurationMs)) : 320,
    animationDelayMs: typeof metadata.animationDelayMs === "number" ? Math.max(0, Math.min(1500, metadata.animationDelayMs)) : 0,
    status: mappedStatus,
    updated: item.updated_at ? new Date(String(item.updated_at)).toLocaleDateString("en-IN") : "Saved",
  };
}

export function ContentManagement({
  mode,
  onToast,
  permissions,
  onAudit,
  scope = "all",
  embedded = false,
  availableOffers = [],
}: {
  mode: "content" | "catalog";
  onToast: (message: string) => void;
  permissions: AdminPermissionId[];
  onAudit: (action: string, target: string) => void;
  scope?: "all" | "content" | "home";
  embedded?: boolean;
  availableOffers?: CouponRecord[];
}) {
  const canPublish = permissions.includes("content.publish");
  const canEdit = permissions.includes("content.edit");
  const canUploadMedia = permissions.includes("media.upload");
  const [activeTab, setActiveTab] = useState<ContentTab>(scope === "home" ? "banners" : "videos");
  const [categories, setCategories] = useState<string[]>([]);
  const [videos, setVideos] = useState<VideoContentItem[]>(initialVideos);
  const [savingVideo, setSavingVideo] = useState(false);
  const [isDeletingItem, setIsDeletingItem] = useState(false);
  const [updatingBannerStatusId, setUpdatingBannerStatusId] = useState<string | null>(null);
  const [videoToPreview, setVideoToPreview] = useState<VideoContentItem | null>(null);
  const [videoLoadError, setVideoLoadError] = useState("");
  const [reviews, setReviews] = useState<ReviewContentItem[]>([]);
  const [banners, setBanners] = useState<BannerContentItem[]>([]);
  const [bannerProducts, setBannerProducts] = useState<BannerProductOption[]>([]);
  const [bannerProductLoadError, setBannerProductLoadError] = useState("");
  const [managedContentLoading, setManagedContentLoading] = useState(scope === "home" && (canEdit || canPublish));
  const [managedContentError, setManagedContentError] = useState("");
  const [isRefreshingManagedContent, setIsRefreshingManagedContent] = useState(false);
  const bannerRoutes = useMemo(() => [
    ...appBannerRoutes,
    ...bannerProducts.map((product) => ({ path: `/products/${encodeURIComponent(product.id)}`, label: `Product · ${product.name}` })),
  ], [bannerProducts]);

  const selectContentTab = (tab: ContentTab) => {
    setManagedContentError("");
    setManagedContentLoading(tab !== "videos" && (canEdit || canPublish));
    setActiveTab(tab);
    setSelectedCategory("All");
  };

  useEffect(() => {
    if (scope !== "content" || activeTab !== "videos" || (!canUploadMedia && !canEdit)) return;
    const controller = new AbortController();
    fetch("/api/admin/media/videos", { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        const result = await readContentApiResponse(response);
        if (!response.ok) throw new Error(result.message || "Saved videos could not be loaded.");
        const items = Array.isArray(result?.data?.items) ? result.data.items : [];
        const mapped: VideoContentItem[] = items.map(mapSavedVideo);
        setVideos(mapped);
        setVideoLoadError("");
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setVideoLoadError(error instanceof Error ? error.message : "Saved videos could not be loaded.");
      });
    return () => controller.abort();
  }, [activeTab, canEdit, canUploadMedia, scope, setVideos]);

  const [isRefreshingVideos, setIsRefreshingVideos] = useState(false);

  useEffect(() => {
    if (activeTab === "banners") return;
    const controller = new AbortController();
    fetch("/api/admin/categories?type=video", { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        const result = await readContentApiResponse(response);
        if (!response.ok) throw new Error(result.message || "Categories could not be loaded.");
        const list = Array.isArray(result?.data?.videos)
          ? result.data.videos
          : Array.isArray(result?.data)
            ? result.data
            : [];
        const names = list
          .map((category) => {
            if (!category || typeof category !== "object" || Array.isArray(category)) return "";
            return String((category as Record<string, unknown>).name || "").trim();
          })
          .filter((name: string) => name.length > 0 && name.toLowerCase() !== "all" && name.toLowerCase() !== "all stories");
        setCategories(Array.from(new Set(names)));
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setManagedContentError(error instanceof Error ? error.message : "Categories could not be loaded.");
      });
    return () => controller.abort();
  }, [activeTab]);

  const refreshVideos = async () => {
    setIsRefreshingVideos(true);
    try {
      const response = await fetch("/api/admin/media/videos", { cache: "no-store" });
      const result = await readContentApiResponse(response);
      if (!response.ok) throw new Error(result.message || "Failed to refresh videos.");
      const items = Array.isArray(result?.data?.items) ? result.data.items : [];
      setVideos(items.map(mapSavedVideo));
      setVideoLoadError("");
      onToast("Videos refreshed from database.");
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Failed to refresh videos.");
    } finally {
      setIsRefreshingVideos(false);
    }
  };

  useEffect(() => {
    if (activeTab !== "reviews" || (!canEdit && !canPublish)) return;
    const controller = new AbortController();
    fetch("/api/admin/reviews", { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        const result = await readContentApiResponse(response);
        if (!response.ok) throw new Error(result.message || "Patient stories could not be loaded.");
        const items = Array.isArray(result?.data?.items) ? result.data.items : [];
        queueMicrotask(() => {
          if (!controller.signal.aborted) setReviews(items.map(mapSavedReview));
        });
      })
      .catch((error: unknown) => {
        queueMicrotask(() => {
          if (!controller.signal.aborted) setManagedContentError(error instanceof Error ? error.message : "Patient stories could not be loaded.");
        });
      })
      .finally(() => {
        queueMicrotask(() => {
          if (!controller.signal.aborted) setManagedContentLoading(false);
        });
      });
    return () => controller.abort();
  }, [activeTab, canEdit, canPublish, setReviews]);

  useEffect(() => {
    if (activeTab !== "banners" || (!canEdit && !canPublish)) return;
    const controller = new AbortController();
    fetch("/api/admin/content?type=banner&limit=100", { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        const result = await readContentApiResponse(response);
        if (!response.ok) throw new Error(result.message || "Home banners could not be loaded.");
        const items = Array.isArray(result?.data?.items) ? result.data.items : [];
        queueMicrotask(() => {
          if (!controller.signal.aborted) setBanners(items.map(mapSavedBanner));
        });
      })
      .catch((error: unknown) => {
        queueMicrotask(() => {
          if (!controller.signal.aborted) setManagedContentError(error instanceof Error ? error.message : "Home banners could not be loaded.");
        });
      })
      .finally(() => {
        queueMicrotask(() => {
          if (!controller.signal.aborted) setManagedContentLoading(false);
        });
      });
    return () => controller.abort();
  }, [activeTab, canEdit, canPublish]);

  useEffect(() => {
    if (activeTab !== "banners" || (!canEdit && !canPublish)) return;
    const controller = new AbortController();
    fetch("/api/admin/products?limit=100&status=all", { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        const result = await readContentApiResponse(response);
        if (!response.ok) throw new Error(result.message || "Products could not be loaded.");
        const rawItems = Array.isArray(result?.data?.items)
          ? result.data.items
          : Array.isArray(result?.data)
            ? result.data as unknown as Record<string, unknown>[]
            : [];
        const activeItems = rawItems.flatMap((item) => {
          const id = String(item.id || "").trim();
          const status = String(item.status || "active").toLowerCase();
          const name = String(item.name || "Untitled product").trim();
          return id && status !== "archived" && status !== "draft" && destinationFromRoute(`/products/${encodeURIComponent(id)}`)
            ? [{ id, name, status }]
            : [];
        });
        setBannerProducts(activeItems);
        setBannerProductLoadError("");
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setBannerProductLoadError(error instanceof Error ? error.message : "Products could not be loaded.");
      });
    return () => controller.abort();
  }, [activeTab, canEdit, canPublish]);

  const toggleReviewModerationStatus = async (review: ReviewContentItem) => {
    const nextStatus = review.status === "Published" ? "rejected" : "active";
    const numericId = parseInt(review.id.replace(/\D/g, ""), 10);
    if (!Number.isInteger(numericId)) {
      onToast("This review does not have a valid server ID and cannot be moderated.");
      return;
    }
    if (nextStatus === "active" && !review.consentVerified) {
      onToast("Confirm documented patient consent in Edit before publishing this story.");
      return;
    }
    let updatedReviewFromApi: Record<string, unknown> | null = null;
    try {
      const response = await fetch("/api/admin/reviews", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: numericId, status: nextStatus }),
      });
      const result = await readContentApiResponse(response);
      if (!response.ok) throw new Error(result?.message || "Review moderation failed.");
      updatedReviewFromApi = result?.data && typeof result.data === "object" ? result.data as Record<string, unknown> : null;
    } catch (error) {
      onToast(error instanceof Error ? error.message : "Review moderation failed.");
      return;
    }
    if (updatedReviewFromApi) {
      const mappedReview = mapSavedReview(updatedReviewFromApi);
      setReviews((prev) => prev.map((item) => item.id === review.id ? mappedReview : item));
    } else {
      setReviews((prev) => prev.map((item) => item.id === review.id ? { ...item, status: nextStatus === "active" ? "Published" : "Inactive" } : item));
    }
  };

  const [selectedCategory, setSelectedCategory] = useState<string>("All");
  const [statusFilter, setStatusFilter] = useState<string>("All status");
  const [query, setQuery] = useState("");
  const [viewMode, setViewMode] = useState<"grid" | "table">("grid");
  const [imageToView, setImageToView] = useState<ViewerImage | null>(null);

  // Dialog States
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState("");

  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [builderMode, setBuilderMode] = useState<"banner" | "dialog" | "bottom_sheet">("banner");
  const openingFingerprint = useRef<string | undefined>(undefined);
  const originalOverlaySchedule = useRef<{ startsAt: string; endsAt: string } | null>(null);
  const [editingOverlayId, setEditingOverlayId] = useState<string | undefined>();
  const [overlayTrigger, setOverlayTrigger] = useState<"home_entry" | "app_event">("home_entry");
  const [overlayEvent, setOverlayEvent] = useState("");
  const [overlayFrequency, setOverlayFrequency] = useState<"session" | "daily">("session");
  const [overlayAudience, setOverlayAudience] = useState<"all" | "assessment_pending" | "assessment_completed" | "no_orders">("all");
  const [overlayDismissible, setOverlayDismissible] = useState(true);
  const [formOverlayMessage, setFormOverlayMessage] = useState("");
  const [formTextStyles, setFormTextStyles] = useState<SduiTextStyles>({});
  const [selectedOverlayText, setSelectedOverlayText] = useState("title");
  const [hiddenOverlayLayers, setHiddenOverlayLayers] = useState<string[]>([]);
  const [overlayExtraLayers, setOverlayExtraLayers] = useState(() => createDefaultBannerLayers());
  const [sheetHeightPercent, setSheetHeightPercent] = useState(0);
  const [overlayOrder, setOverlayOrder] = useState(["image", "title", "subtitle", "message", "extra1", "extra2", "extra3", "cta"]);
  const [messageColor, setMessageColor] = useState("#19375e");
  const [selectedTextLayers, setSelectedTextLayers] = useState<string[]>([]);
  const [layoutRefresh, setLayoutRefresh] = useState(0);
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [originalItemStatus, setOriginalItemStatus] = useState<Status | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; kind: ContentTab; title: string } | null>(null);

  // Form State for Create / Edit
  const [formTitle, setFormTitle] = useState("");
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [formCategory, setFormCategory] = useState(categories[0] || "");
  const [formMediaUrl, setFormMediaUrl] = useState("");
  const [formMediaAssets, setFormMediaAssets] = useState<{
    originalUrl: string;
    originalPublicId: string;
    variants: { url: string; publicId: string; format: string; bytes: number }[];
    processingStatus: string;
  }>();
  const [formUploadFiles, setFormUploadFiles] = useState<File[]>([]);
  const [isUploadingFormMedia, setIsUploadingFormMedia] = useState(false);
  const formPreviewUrlRef = useRef<string | null>(null);
  const [formVideoUrl, setFormVideoUrl] = useState("");
  const [formVideoPlacement, setFormVideoPlacement] = useState<"home" | "reels" | "both">("reels");
  const [formSecondaryText, setFormSecondaryText] = useState(""); // caption / comment / subtitle
  const [formDetailTag, setFormDetailTag] = useState(""); // treatment / duration / cta
  const [formRating, setFormRating] = useState<number>(5);
  const [formStatus, setFormStatus] = useState<Status>("Draft");
  const [formTargetRoute, setFormTargetRoute] = useState("/hair-test");
  const [formOfferCode, setFormOfferCode] = useState("");
  const [formStartsAt, setFormStartsAt] = useState("");
  const [formEndsAt, setFormEndsAt] = useState("");
  const [formPlacement, setFormPlacement] = useState<"Home hero" | "Home card">("Home hero");
  const [formPlatforms, setFormPlatforms] = useState<("web" | "android" | "ios")[]>(["web", "android", "ios"]);
  const [formAppearance, setFormAppearance] = useState(defaultBannerAppearance);
  const [formBackgroundColor, setFormBackgroundColor] = useState("#fff7ed");
  const [formBackgroundType, setFormBackgroundType] = useState<"solid" | "linear" | "radial">("solid");
  const [formBackgroundColorEnd, setFormBackgroundColorEnd] = useState("#fde68a");
  const [formGradientAngle, setFormGradientAngle] = useState(135);
  const [formGradientStopStart, setFormGradientStopStart] = useState(0);
  const [formGradientStopEnd, setFormGradientStopEnd] = useState(100);
  const [formGradientCenterX, setFormGradientCenterX] = useState(50);
  const [formGradientCenterY, setFormGradientCenterY] = useState(50);
  const [formContentAlignment, setFormContentAlignment] = useState<"left" | "center" | "right">("left");
  const [formCtaPosition, setFormCtaPosition] = useState<"below_text" | "bottom_left" | "bottom_center" | "bottom_right" | "custom">("below_text");
  const [formRichTextTitle, setFormRichTextTitle] = useState(false);
  const [formTitleColor, setFormTitleColor] = useState("#19375e");
  const [formTitleAccentText, setFormTitleAccentText] = useState("");
  const [formTitleAccentColor, setFormTitleAccentColor] = useState("#0b8980");
  const [formSubtitleColor, setFormSubtitleColor] = useState("#465a70");
  const [formBadgeColor, setFormBadgeColor] = useState("#ffffff");
  const [formBadgeTextColor, setFormBadgeTextColor] = useState("#1d5661");
  const [formCtaColor, setFormCtaColor] = useState("#1a365d");
  const [formCtaTextColor, setFormCtaTextColor] = useState("#ffffff");
  const [formSecondaryCtaLabel, setFormSecondaryCtaLabel] = useState("");
  const [formSecondaryActionUrl, setFormSecondaryActionUrl] = useState("");
  const [formSortOrder, setFormSortOrder] = useState(0);
  const [formBannerLayers, setFormBannerLayers] = useState(() => createDefaultBannerLayers("Home hero"));
  const [selectedBannerLayer, setSelectedBannerLayer] = useState<BannerLayerId>("image");
  const [formBannerHeightPercent, setFormBannerHeightPercent] = useState(34);
  const [formAnimationPreset, setFormAnimationPreset] = useState<"none" | "fade" | "slide_up" | "scale" | "fade_slide">("none");
  const [formAnimationDurationMs, setFormAnimationDurationMs] = useState(320);
  const [formAnimationDelayMs, setFormAnimationDelayMs] = useState(0);
  const [discardRequested, setDiscardRequested] = useState(false);
  const initialEditorSnapshot = useRef("");
  const editorSnapshot = JSON.stringify([
    builderMode, formTitle, formSecondaryText, formOverlayMessage, formMediaUrl,
    formUploadFiles.map(file => [file.name, file.size, file.lastModified]), formDetailTag,
    formTargetRoute, formStartsAt, formEndsAt, formPlacement, formPlatforms, formOfferCode,
    formAppearance, formTextStyles, formBackgroundColor, formBackgroundType, formBackgroundColorEnd,
    formGradientAngle, formGradientStopStart, formGradientStopEnd, formGradientCenterX, formGradientCenterY,
    formTitleColor, formTitleAccentText, formTitleAccentColor, formSubtitleColor, formBadgeColor,
    formBadgeTextColor, formCtaColor, formCtaTextColor, formSecondaryCtaLabel, formSecondaryActionUrl,
    formSortOrder, formBannerLayers, formBannerHeightPercent, formContentAlignment, formCtaPosition,
    formRichTextTitle, formAnimationPreset, formAnimationDurationMs, formAnimationDelayMs,
    overlayTrigger, overlayEvent, overlayFrequency, overlayAudience, overlayDismissible,
    hiddenOverlayLayers, overlayExtraLayers, sheetHeightPercent, overlayOrder, messageColor,
  ]);
  const latestEditorSnapshot = useRef(editorSnapshot);
  latestEditorSnapshot.current = editorSnapshot;
  useEffect(() => {
    if (isCreateModalOpen) initialEditorSnapshot.current = latestEditorSnapshot.current;
    else setDiscardRequested(false);
  }, [isCreateModalOpen]);
  const requestEditorClose = () => {
    if (scope === "home" && activeTab === "banners" && latestEditorSnapshot.current !== initialEditorSnapshot.current) {
      setDiscardRequested(true);
    } else setIsCreateModalOpen(false);
  };

  const [previewDevice, setPreviewDevice] = useState<"mobile" | "tablet" | "web">("mobile");
  const [reviewConsentConfirmed, setReviewConsentConfirmed] = useState(false);

  const showFormError = (field: string, controlId: string, message: string) => {
    setFormErrors((current) => ({ ...current, [field]: message }));
    requestAnimationFrame(() => document.getElementById(controlId)?.focus());
  };

  const clearFormError = (field: string) => {
    setFormErrors((current) => {
      if (!current[field]) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
  };

  const applyCtaPosition = (position: "below_text" | "bottom_left" | "bottom_center" | "bottom_right") => {
    const defaults = createDefaultBannerLayers(formPlacement).cta;
    setFormCtaPosition(position);
    setFormBannerLayers((current) => {
      const cta = current.cta;
      const bottom = 100 - cta.height - 5;
      const x = position === "below_text"
        ? defaults.x
        : position === "bottom_center"
          ? (100 - cta.width) / 2
          : position === "bottom_right"
            ? 100 - cta.width - 6
            : 6;
      const y = position === "below_text" ? defaults.y : bottom;
      return { ...current, cta: { ...cta, x: Math.max(0, Math.min(100 - cta.width, x)), y: Math.max(0, Math.min(100 - cta.height, y)) } };
    });
  };

  const handleBannerLayersChange = (next: BannerLayerLayout) => {
    const previousCta = formBannerLayers.cta;
    const nextCta = next.cta;
    const ctaGeometryChanged = ["x", "y", "width", "height"].some((key) =>
      previousCta[key as keyof typeof previousCta] !== nextCta[key as keyof typeof nextCta],
    );
    setFormBannerLayers(next);
    if (!ctaGeometryChanged) return;
    const defaults = createDefaultBannerLayers(formPlacement).cta;
    const bottomY = 100 - nextCta.height - 5;
    const candidates = [
      ["below_text", defaults.x, defaults.y],
      ["bottom_left", 6, bottomY],
      ["bottom_center", (100 - nextCta.width) / 2, bottomY],
      ["bottom_right", 100 - nextCta.width - 6, bottomY],
    ] as const;
    const match = candidates.find(([, x, y]) => Math.abs(nextCta.x - x) < 1.25 && Math.abs(nextCta.y - y) < 1.25);
    setFormCtaPosition(match?.[0] ?? "custom");
  };

  const resetBannerLayout = () => {
    setFormBannerLayers(createDefaultBannerLayers(formPlacement));
    setFormBannerHeightPercent(formPlacement === "Home card" ? 26 : 34);
    setFormCtaPosition("below_text");
    setSelectedBannerLayer("image");
  };

  const selectBannerPlacement = (nextPlacement: "Home hero" | "Home card") => {
    setFormPlacement(nextPlacement);
    setFormBannerLayers(createDefaultBannerLayers(nextPlacement));
    setFormBannerHeightPercent(nextPlacement === "Home card" ? 26 : 34);
    setFormCtaPosition("below_text");
    setFormTitleColor(nextPlacement === "Home card" ? "#ffffff" : "#19375e");
    setFormSubtitleColor(nextPlacement === "Home card" ? "#ffffff" : "#465a70");
  };

  const clearPendingImageUpload = () => {
    if (formPreviewUrlRef.current) URL.revokeObjectURL(formPreviewUrlRef.current);
    formPreviewUrlRef.current = null;
    setFormUploadFiles([]);
  };

  useEffect(() => () => {
    if (formPreviewUrlRef.current) URL.revokeObjectURL(formPreviewUrlRef.current);
  }, []);

  const refreshManagedContent = async () => {
    if (activeTab === "videos") return refreshVideos();
    setIsRefreshingManagedContent(true);
    setManagedContentError("");
    try {
      const isReviewTab = activeTab === "reviews";
      const response = await fetch(isReviewTab ? "/api/admin/reviews?limit=100" : "/api/admin/content?type=banner&limit=100", { cache: "no-store" });
      const result = await readContentApiResponse(response);
      if (!response.ok) throw new Error(result.message || "Content could not be refreshed.");
      const items = Array.isArray(result?.data?.items) ? result.data.items : [];
      if (isReviewTab) setReviews(items.map(mapSavedReview));
      else setBanners(items.map(mapSavedBanner));
      onToast(isReviewTab ? "Patient stories refreshed from the API." : "Home banners refreshed from the API.");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Content could not be refreshed.";
      setManagedContentError(message);
      onToast(message);
    } finally {
      setIsRefreshingManagedContent(false);
    }
  };

  // Filtering Logic
  const filteredVideos = useMemo(() => {
    return videos.filter((v) => {
      const matchesSearch = `${v.title} ${v.caption} ${v.creatorName} ${v.category}`
        .toLowerCase()
        .includes(query.toLowerCase());
      const matchesCat = selectedCategory === "All" || v.category === selectedCategory;
      const matchesStatus = statusFilter === "All status" || v.status === statusFilter;
      return matchesSearch && matchesCat && matchesStatus;
    });
  }, [videos, query, selectedCategory, statusFilter]);
  const videoCategories = useMemo(() => Array.from(new Set([...categories, ...videos.map((video) => video.category)])).sort(), [categories, videos]);
  const reviewCategories = useMemo(() => Array.from(new Set([...categories, ...reviews.map((review) => review.category).filter(Boolean)])).sort(), [categories, reviews]);
  const bannerCategories = useMemo(() => Array.from(new Set(banners.map((banner) => banner.category).filter(Boolean))).sort(), [banners]);
  const categoryOptions = activeTab === "videos" ? videoCategories : activeTab === "reviews" ? reviewCategories : bannerCategories;

  const filteredReviews = useMemo(() => {
    return reviews.filter((r) => {
      const matchesSearch = `${r.patientName} ${r.comment} ${r.treatment} ${r.category}`
        .toLowerCase()
        .includes(query.toLowerCase());
      const matchesCat = selectedCategory === "All" || r.category === selectedCategory;
      const matchesStatus = statusFilter === "All status" || r.status === statusFilter;
      return matchesSearch && matchesCat && matchesStatus;
    });
  }, [reviews, query, selectedCategory, statusFilter]);

  const filteredBanners = useMemo(() => {
    return banners.filter((b) => {
      const matchesSearch = `${b.title} ${b.subtitle} ${b.category}`
        .toLowerCase()
        .includes(query.toLowerCase());
      const matchesCat = selectedCategory === "All" || b.category === selectedCategory;
      const matchesStatus = statusFilter === "All status" || b.status === statusFilter;
      return matchesSearch && matchesCat && matchesStatus;
    });
  }, [banners, query, selectedCategory, statusFilter]);

  // Prepare one upload-optimized image locally. The file travels with the
  // content save, avoiding a separate media request and duplicate source bytes.
  const prepareFormImage = (file: File) => {
    if (!canUploadMedia) return;
    setIsUploadingFormMedia(true);
    void (async () => {
      try {
        const prepared = await prepareSmartImage(file);
        const selectedFile = prepared.original;
        const previewUrl = URL.createObjectURL(selectedFile);
        if (formPreviewUrlRef.current) URL.revokeObjectURL(formPreviewUrlRef.current);
        formPreviewUrlRef.current = previewUrl;
        setFormUploadFiles([selectedFile]);
        setFormMediaAssets({
          originalUrl: "",
          originalPublicId: "",
          variants: [],
          processingStatus: prepared.processingStatus,
        });
        setFormMediaUrl(previewUrl);
        clearFormError("media");
        onToast("Lossless WebP image is ready and will upload when you save.");
      } catch (error) {
        onToast(error instanceof Error ? error.message : "Image preparation failed.");
      } finally {
        setIsUploadingFormMedia(false);
      }
    })();
  };
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (file) prepareFormImage(file);
  };

  // Add New Category
  const handleAddCategory = async () => {
    if (!canEdit) return;
    const trimmed = newCategoryName.trim();
    if (!trimmed) {
      onToast("Please enter a category name.");
      return;
    }
    if (categories.some((c) => c.toLowerCase() === trimmed.toLowerCase())) {
      onToast("Category already exists.");
      return;
    }

    try {
      const response = await fetch("/api/admin/categories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: trimmed, type: "video" }),
      });
      const result = await readContentApiResponse(response);
      if (!response.ok) throw new Error(result?.message || "Category could not be saved.");
    } catch (error) {
      onToast(error instanceof Error ? error.message : "Category could not be saved.");
      return;
    }

    setCategories([...categories, trimmed]);
    setSelectedCategory(trimmed);
    setFormCategory(trimmed);
    setNewCategoryName("");
    setIsCategoryModalOpen(false);
    onAudit("added app content category", trimmed);
  };

  // Open Create Modal
  const openCreateModal = () => {
    openingFingerprint.current = undefined;
    originalOverlaySchedule.current = null;
    setEditingOverlayId(undefined);
    setBuilderMode("banner");
    setOverlayTrigger("home_entry");
    setOverlayEvent("");
    setOverlayFrequency("session");
    setOverlayDismissible(true);
    setFormOverlayMessage("");
    setFormTextStyles({});
    setSelectedOverlayText("title");
    setHiddenOverlayLayers([]);
    setOverlayExtraLayers(createDefaultBannerLayers());
    setSheetHeightPercent(0);
    setOverlayOrder(["image", "title", "subtitle", "message", "extra1", "extra2", "extra3", "cta"]);
    setMessageColor("#19375e");
    setSelectedTextLayers([]);
    clearPendingImageUpload();
    setEditingItemId(null);
    setOriginalItemStatus(null);
    setFormTitle("");
    setFormErrors({});
    setFormCategory(categories[0] || "");
    setFormMediaUrl("");
    setFormMediaAssets(undefined);
    setFormVideoUrl("");
    setFormVideoPlacement("reels");
    setFormSecondaryText("");
    setFormDetailTag("");
    setFormRating(5);
    setFormStatus("Draft");
    setFormTargetRoute("/hair-test");
    setFormOfferCode("");
    setFormStartsAt("");
    setFormEndsAt("");
    setFormPlacement("Home hero");
    setFormAppearance(defaultBannerAppearance);
    setFormBackgroundColor("#fff7ed");
    setFormBackgroundType("solid");
    setFormBackgroundColorEnd("#fde68a");
    setFormGradientAngle(135);
    setFormGradientStopStart(0);
    setFormGradientStopEnd(100);
    setFormGradientCenterX(50);
    setFormGradientCenterY(50);
    setFormContentAlignment("left");
    setFormCtaPosition("below_text");
    setFormRichTextTitle(false);
    setFormTitleColor("#19375e");
    setFormTitleAccentText("");
    setFormTitleAccentColor("#0b8980");
    setFormSubtitleColor("#465a70");
    setFormBadgeColor("#ffffff");
    setFormBadgeTextColor("#1d5661");
    setFormCtaColor("#1a365d");
    setFormCtaTextColor("#ffffff");
    setFormSecondaryCtaLabel("");
    setFormSecondaryActionUrl("");
    setFormSortOrder(0);
    setFormBannerLayers(createDefaultBannerLayers("Home hero"));
    setSelectedBannerLayer("image");
    setFormBannerHeightPercent(34);
    setFormAnimationPreset("none");
    setFormAnimationDurationMs(320);
    setFormAnimationDelayMs(0);
    setPreviewDevice("mobile");
    setReviewConsentConfirmed(false);
    setIsCreateModalOpen(true);
  };

  const openOverlayEditor = (item: EditableOverlay) => {
    openCreateModal();
    openingFingerprint.current = homeItemFingerprint(item);
    setEditingOverlayId(item.id);
    setBuilderMode(item.type);
    setFormTitle(item.title);
    setFormSecondaryText(item.subtitle ?? "");
    setFormOverlayMessage(item.content ?? "");
    setFormMediaUrl(item.imageUrl ?? "");
    setFormTargetRoute(item.actionUrl ?? "");
    const meta = item.metadata ?? {};
    setFormTextStyles(normalizeTextStyles(meta.typography));
    setSelectedOverlayText("title");
    setHiddenOverlayLayers(Array.isArray(meta.hiddenLayers) ? meta.hiddenLayers.filter((id): id is string => typeof id === "string" && ["image", "title", "subtitle", "message", "cta"].includes(id)) : []);
    setOverlayExtraLayers(normalizeBannerLayers(meta.extraLayers));
    const defaultOrder = ["image", "title", "subtitle", "message", "extra1", "extra2", "extra3", "cta"];
    const savedOrder = Array.isArray(meta.layerOrder) ? [...new Set(meta.layerOrder.filter((id): id is string => typeof id === "string" && defaultOrder.includes(id)))] : [];
    setOverlayOrder([...savedOrder, ...defaultOrder.filter((id) => !savedOrder.includes(id))]);
    setMessageColor(/^#[0-9a-f]{6}$/i.test(String(meta.messageColor)) ? String(meta.messageColor) : String(meta.textColor || "#19375e"));
    setSheetHeightPercent(typeof meta.sheetHeightPercent === "number" ? Math.max(20, Math.min(90, meta.sheetHeightPercent)) : 0);
    setFormBackgroundType(meta.backgroundType === "linear" || meta.backgroundType === "radial" ? meta.backgroundType : "solid");
    if (/^#[0-9a-f]{6}$/i.test(String(meta.backgroundColorEnd))) setFormBackgroundColorEnd(String(meta.backgroundColorEnd));
    if (typeof meta.gradientAngle === "number") setFormGradientAngle(meta.gradientAngle);
    if (typeof meta.gradientStopStart === "number") setFormGradientStopStart(meta.gradientStopStart);
    if (typeof meta.gradientStopEnd === "number") setFormGradientStopEnd(meta.gradientStopEnd);
    if (typeof meta.gradientCenterX === "number") setFormGradientCenterX(meta.gradientCenterX);
    if (typeof meta.gradientCenterY === "number") setFormGradientCenterY(meta.gradientCenterY);
    const animation = meta.animation as { preset?: typeof formAnimationPreset; durationMs?: number; delayMs?: number } | undefined;
    setFormAnimationPreset(animation?.preset ?? "none");
    setFormAnimationDurationMs(animation?.durationMs ?? 320);
    setFormAnimationDelayMs(animation?.delayMs ?? 0);
    setFormDetailTag(item.actionUrl ? String(meta.ctaText ?? "Continue") : "");
    setOverlayTrigger(meta.triggerType === "app_event" ? "app_event" : "home_entry");
    setOverlayEvent(String(meta.triggerValue ?? ""));
    setOverlayFrequency(meta.frequencyCap === "daily" ? "daily" : "session");
    setOverlayAudience(
      ["assessment_pending", "assessment_completed", "no_orders"].includes(String(meta.targetAudience))
        ? (String(meta.targetAudience) as "assessment_pending" | "assessment_completed" | "no_orders")
        : "all",
    );
    setOverlayDismissible(meta.dismissible !== false);
    setFormPlatforms(Array.isArray(meta.platforms) ? meta.platforms.filter((p): p is "android" | "ios" | "web" => p === "android" || p === "ios" || p === "web") : ["android", "ios"]);
    originalOverlaySchedule.current = { startsAt: String(meta.startsAt ?? ""), endsAt: String(meta.endsAt ?? "") };
    setFormStartsAt(scheduleInput(String(meta.startsAt ?? "")));
    setFormEndsAt(scheduleInput(String(meta.endsAt ?? "")));
    setFormAppearance(normalizeBannerAppearance(meta.appearance));
    if (/^#[0-9a-f]{6}$/i.test(String(meta.backgroundColor))) setFormBackgroundColor(String(meta.backgroundColor));
    if (/^#[0-9a-f]{6}$/i.test(String(meta.textColor))) setFormTitleColor(String(meta.textColor));
    if (/^#[0-9a-f]{6}$/i.test(String(meta.subtitleColor))) setFormSubtitleColor(String(meta.subtitleColor));
    if (/^#[0-9a-f]{6}$/i.test(String(meta.ctaColor))) setFormCtaColor(String(meta.ctaColor));
    if (/^#[0-9a-f]{6}$/i.test(String(meta.ctaTextColor))) setFormCtaTextColor(String(meta.ctaTextColor));
  };

  // Open Edit Modal
  const openEditModal = (item: VideoContentItem | ReviewContentItem | BannerContentItem) => {
    originalOverlaySchedule.current = null;
    setEditingOverlayId(undefined);
    if (!canEdit || (!canPublish && item.status === "Published")) {
      onToast("Published app content is locked for this editor. Ask Dr. Jai Bansal to make a publishable revision.");
      return;
    }
    clearPendingImageUpload();
    setBuilderMode("banner");
    setFormErrors({});
    setEditingItemId(item.id);
    setOriginalItemStatus(item.status);
    setFormCategory(item.category);
    setFormStatus(item.status);

    if (activeTab === "videos") {
      const v = item as VideoContentItem;
      setFormTitle(v.title);
      setFormMediaUrl(v.thumbnail);
      setFormSecondaryText(v.caption);
      setFormDetailTag(v.duration);
      setFormVideoUrl(v.videoUrl || "");
      setFormVideoPlacement(v.placement || "reels");
    } else if (activeTab === "reviews") {
      const r = item as ReviewContentItem;
      setFormTitle(r.patientName);
      setFormMediaUrl(r.avatar);
      setFormMediaAssets(r.mediaAssets);
      setFormSecondaryText(r.comment);
      setFormDetailTag(r.treatment);
      setFormRating(r.rating);
      setReviewConsentConfirmed(false);
    } else {
      const b = item as BannerContentItem;
      setFormTextStyles(normalizeTextStyles(b.typography));
      setFormTitle(b.title);
      setFormMediaUrl(b.imageUrl);
      setFormMediaAssets(b.mediaAssets);
      setFormSecondaryText(b.subtitle);
      setFormDetailTag(b.ctaText);
      setFormTargetRoute(destinationFromRoute(b.targetRoute) ? b.targetRoute : "/hair-test");
      setFormOfferCode(b.featuredOfferCode ?? "");
      originalOverlaySchedule.current = { startsAt: b.startsAt ?? "", endsAt: b.endsAt ?? "" };
      setFormStartsAt(scheduleInput(b.startsAt ?? ""));
      setFormEndsAt(scheduleInput(b.endsAt ?? ""));
      setFormPlacement(b.placement ?? "Home hero");
      setFormPlatforms(b.platforms ?? ["web", "android", "ios"]);
      setFormAppearance(normalizeBannerAppearance(b.appearance));
      setFormBackgroundColor(b.backgroundColor ?? "#fff7ed");
      setFormBackgroundType(b.backgroundType ?? "solid");
      setFormBackgroundColorEnd(b.backgroundColorEnd ?? "#fde68a");
      setFormGradientAngle(b.gradientAngle ?? 135);
      setFormGradientStopStart(b.gradientStopStart ?? 0);
      setFormGradientStopEnd(b.gradientStopEnd ?? 100);
      setFormGradientCenterX(b.gradientCenterX ?? 50);
      setFormGradientCenterY(b.gradientCenterY ?? 50);
      setFormContentAlignment(b.contentAlignment ?? "left");
      setFormCtaPosition(b.ctaPosition ?? "below_text");
      setFormRichTextTitle(b.richTextTitle ?? false);
      setFormTitleColor(b.titleColor ?? (b.placement === "Home card" ? "#ffffff" : "#19375e"));
      setFormTitleAccentText(b.titleAccentText ?? "");
      setFormTitleAccentColor(b.titleAccentColor ?? "#0b8980");
      setFormSubtitleColor(b.subtitleColor ?? (b.placement === "Home card" ? "#ffffff" : "#465a70"));
      setFormBadgeColor(b.badgeColor ?? "#ffffff");
      setFormBadgeTextColor(b.badgeTextColor ?? "#1d5661");
      setFormCtaColor(b.ctaColor ?? "#1a365d");
      setFormCtaTextColor(b.ctaTextColor ?? "#ffffff");
      setFormSecondaryCtaLabel(b.secondaryCtaLabel ?? "");
      setFormSecondaryActionUrl(b.secondaryActionUrl ?? "");
      setFormSortOrder(b.sortOrder ?? 0);
      setFormBannerLayers(b.layers ?? createDefaultBannerLayers(b.placement ?? "Home hero"));
      setSelectedBannerLayer("image");
      setFormBannerHeightPercent(b.heightPercent ?? (b.placement === "Home card" ? 26 : 34));
      setFormAnimationPreset(b.animationPreset ?? "fade_slide");
      setFormAnimationDurationMs(b.animationDurationMs ?? 320);
      setFormAnimationDelayMs(b.animationDelayMs ?? 0);
      setPreviewDevice("mobile");
    }

    setIsCreateModalOpen(true);
  };

  // Save (Create or Update)
  const handleSaveContent = async () => {
    setFormErrors({});
    if (isUploadingFormMedia) {
      onToast("Wait for the image upload to finish before saving.");
      return;
    }
    if (!canEdit && !(canUploadMedia && !editingItemId)) {
      onToast("This account can’t edit app content.");
      return;
    }
    if (!canPublish && originalItemStatus === "Published") {
      onToast("Only Dr. Jai Bansal can change content that is already published.");
      return;
    }
    if (!formTitle.trim()) {
      showFormError("title", "content-title", "Enter a title before saving.");
      return;
    }
    if (activeTab === "videos" && !editingItemId) {
      if (!formVideoUrl.trim()) {
        onToast("Paste a YouTube video link first.");
        return;
      }
      if (!extractYouTubeId(formVideoUrl.trim())) {
        onToast("Please provide a valid YouTube watch link, Shorts link, or ID.");
        return;
      }
    }
    if (activeTab === "banners" && builderMode === "banner") {
      for (const [id, layer] of Object.entries(formBannerLayers)) {
        if (!id.startsWith("extra") || !layer.visible || !layer.kind) continue;
        if (layer.kind === "text" && !layer.text?.trim()) {
          onToast("Enter text for each visible text layer.");
          return;
        }
        if (layer.kind === "image" && !isSafeLayerImageUrl(layer.src)) {
          onToast("Upload an image or enter a secure image URL for each visible image layer.");
          return;
        }
      }
      if (formPlatforms.length === 0) {
        showFormError("platforms", "banner-platform-web", "Choose at least one platform for this banner.");
        return;
      }
      if (!formMediaUrl.trim()) {
        showFormError("media", "media-upload-trigger", "Add a banner image before saving this home placement.");
        return;
      }
      if (!formDetailTag.trim()) {
        showFormError("cta", "banner-cta-text", "Add a button label for the banner.");
        return;
      }
      if (!bannerRoutes.some((route) => route.path === formTargetRoute) || !destinationFromRoute(formTargetRoute)) {
        showFormError("route", "banner-target-route", "Choose a destination that exists in the Dr. Hair app.");
        return;
      }
      if (!scheduleValid(scheduleValue(formStartsAt, originalOverlaySchedule.current?.startsAt), scheduleValue(formEndsAt, originalOverlaySchedule.current?.endsAt))) {
        showFormError("date", "banner-ends-at", "The banner end date must be after its start date.");
        return;
      }
      if (!/^#[0-9A-Fa-f]{6}$/.test(formBackgroundColor)) {
        showFormError("background", "banner-background-color-text", "Enter a valid 6-digit hex color.");
        return;
      }
      if (formBackgroundType !== "solid" && !/^#[0-9A-Fa-f]{6}$/.test(formBackgroundColorEnd)) {
        showFormError("backgroundEnd", "banner-background-color-end-text", "Enter a valid 6-digit hex gradient end color.");
        return;
      }
      if (!/^#[0-9A-Fa-f]{6}$/.test(formTitleColor)) {
        showFormError("titleColor", "banner-title-color-text", "Enter a valid 6-digit hex title color.");
        return;
      }
      if (formRichTextTitle && !/^#[0-9A-Fa-f]{6}$/.test(formTitleAccentColor)) {
        showFormError("titleAccentColor", "banner-title-accent-color-text", "Enter a valid 6-digit hex highlight color.");
        return;
      }
      if (!/^#[0-9A-Fa-f]{6}$/.test(formSubtitleColor)) {
        showFormError("subtitleColor", "banner-subtitle-color-text", "Enter a valid 6-digit hex subtitle color.");
        return;
      }
      if (!/^#[0-9A-Fa-f]{6}$/.test(formBadgeColor)) {
        showFormError("badgeColor", "banner-badge-color-text", "Enter a valid 6-digit hex badge background color.");
        return;
      }
      if (!/^#[0-9A-Fa-f]{6}$/.test(formBadgeTextColor)) {
        showFormError("badgeTextColor", "banner-badge-text-color-text", "Enter a valid 6-digit hex badge text color.");
        return;
      }
      if (!/^#[0-9A-Fa-f]{6}$/.test(formCtaColor)) {
        showFormError("ctaColor", "banner-cta-color-text", "Enter a valid 6-digit hex CTA button color.");
        return;
      }
      if (!/^#[0-9A-Fa-f]{6}$/.test(formCtaTextColor)) {
        showFormError("ctaTextColor", "banner-cta-text-color-text", "Enter a valid 6-digit hex CTA text color.");
        return;
      }
      if (formRichTextTitle && formTitleAccentText.trim() && !formTitle.includes(formTitleAccentText.trim())) {
        showFormError("title-accent", "banner-title-accent-text", "Highlight text must appear in the banner heading.");
        return;
      }
      if (formOfferCode && !availableOffers.some((offer) => offer.code === formOfferCode && offer.status === "Active")) {
        onToast("Choose an active offer from Commerce → Coupons.");
        return;
      }
    }
    if (activeTab === "reviews" && formStatus === "Published" && !reviewConsentConfirmed) {
      onToast("Confirm the patient’s publishing consent before publishing this review.");
      return;
    }

    const defaultImage = formUploadFiles.length ? "" : formMediaUrl.trim();
    const savedStatus = !canPublish && formStatus === "Published" ? "Draft" : formStatus;

    if (activeTab === "banners" && scope === "home" && builderMode !== "banner") {
      const overlayPlatforms = formPlatforms.filter((platform): platform is "android" | "ios" | "web" => platform === "android" || platform === "ios" || platform === "web");
      if (formTargetRoute && formDetailTag.trim() && !/^\/(?:hair-test|products(?:\/[a-zA-Z0-9_-][a-zA-Z0-9._-]{0,127})?|videos|reviews|clinic-appointment|wallet|referrals|orders|notifications)$/.test(formTargetRoute)) {
        onToast("Choose a supported overlay destination."); return;
      }
      if (!overlayPlatforms.length) { showFormError("overlayPlatforms", "banner-platform-android", "Choose at least one platform for an overlay."); return; }
      for (const [id, layer] of Object.entries(overlayExtraLayers)) {
        if (!id.startsWith("extra") || !layer.kind || !layer.visible) continue;
        if (layer.kind === "image" && !isSafeLayerImageUrl(layer.src)) { onToast("Choose an image for each image layer."); return; }
        if (layer.kind === "text" && !layer.text?.trim()) { onToast("Enter text for each text layer."); return; }
      }
      if (overlayTrigger === "app_event" && !/^[a-z][a-z0-9_.-]{1,63}$/.test(overlayEvent.trim())) {
        showFormError("overlayEvent", "overlay-event-key", "Enter a valid app event key."); return;
      }
      if (!scheduleValid(scheduleValue(formStartsAt, originalOverlaySchedule.current?.startsAt), scheduleValue(formEndsAt, originalOverlaySchedule.current?.endsAt))) { showFormError("date", "banner-ends-at", "End time must be after the start time."); return; }
      if (![formBackgroundColor, formTitleColor, formCtaTextColor].every((color) => /^#[0-9a-fA-F]{6}$/.test(color))) {
        onToast("Enter valid six-digit colors."); return;
      }
      setSavingVideo(true);
      try {
        const imageUrl = formUploadFiles.length ? (await uploadHomeImage(formUploadFiles[0])).imageUrl : defaultImage;
        if (formUploadFiles.length) { clearPendingImageUpload(); setFormMediaUrl(imageUrl); }
        await saveOverlayDraft({
          id: editingOverlayId, type: builderMode, title: formTitle.trim(), subtitle: formSecondaryText.trim(), content: formOverlayMessage.trim(),
          imageUrl, actionUrl: formDetailTag.trim() ? formTargetRoute : "",
          metadata: {
            ctaText: formDetailTag.trim() || "Continue", triggerType: overlayTrigger,
            ...(overlayTrigger === "app_event" ? { triggerValue: overlayEvent.trim() } : {}),
            frequencyCap: overlayFrequency, targetAudience: overlayAudience, platforms: overlayPlatforms,
            startsAt: scheduleValue(formStartsAt, originalOverlaySchedule.current?.startsAt),
            endsAt: scheduleValue(formEndsAt, originalOverlaySchedule.current?.endsAt),
            backgroundColor: formBackgroundColor, textColor: formTitleColor, typography: formTextStyles, hiddenLayers: hiddenOverlayLayers,
            subtitleColor: formSubtitleColor, messageColor, layerOrder: overlayOrder,
            appearance: formAppearance, backgroundType: formBackgroundType, backgroundColorEnd: formBackgroundColorEnd,
            gradientAngle: formGradientAngle, gradientStopStart: formGradientStopStart, gradientStopEnd: formGradientStopEnd,
            gradientCenterX: formGradientCenterX, gradientCenterY: formGradientCenterY,
            extraLayers: Object.fromEntries(Object.entries(overlayExtraLayers).filter(([id, layer]) => id.startsWith("extra") && layer.kind)),
            ...(builderMode === "bottom_sheet" && sheetHeightPercent ? { sheetHeightPercent } : {}),
            ctaColor: formCtaColor, ctaTextColor: formCtaTextColor,
            dismissible: overlayDismissible,
            animation: { preset: formAnimationPreset, durationMs: formAnimationDurationMs, delayMs: formAnimationDelayMs },
          },
        }, openingFingerprint.current);
        setIsCreateModalOpen(false);
        setLayoutRefresh((value) => value + 1);
        clearPendingImageUpload();
        onToast("Overlay saved to the home layout draft. Publish it from Home screen.");
      } catch (error) {
        onToast(error instanceof Error ? error.message : "Overlay could not be saved.");
      } finally { setSavingVideo(false); }
      return;
    }

    if (activeTab === "videos") {
      if (!editingItemId) {
        setSavingVideo(true);
        try {
          const response = await fetch("/api/admin/media/videos/youtube", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              url: formVideoUrl.trim(),
              title: formTitle.trim(),
              category: formCategory,
              description: formSecondaryText.trim(),
              placement: formVideoPlacement,
              status: savedStatus.toLowerCase(),
            }),
            cache: "no-store",
          });
          const result = await readContentApiResponse(response);
          if (!response.ok || !result?.data) throw new Error(result.message || "YouTube video could not be saved.");
          let savedVideo = result.data as Record<string, unknown>;
          if (savedStatus === "Published" && savedVideo.status !== "published") {
            const statusResponse = await fetch("/api/admin/media/videos/status", {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ public_id: savedVideo.public_id, status: "published" }),
              cache: "no-store",
            });
            const statusResult = await readContentApiResponse(statusResponse);
            if (statusResponse.ok && statusResult?.data) {
              savedVideo = statusResult.data as Record<string, unknown>;
            }
          }
          const mappedVideo = mapSavedVideo(savedVideo);
          setVideos((current) => [mappedVideo, ...current.filter((item) => item.id !== mappedVideo.id)]);
          setIsCreateModalOpen(false);
          onAudit(savedStatus === "Published" ? "published YouTube video" : "saved YouTube video draft", mappedVideo.title);
          onToast(savedStatus === "Published" ? "YouTube video published to the app." : "YouTube video saved as a draft.");
        } catch (error) {
          onToast(error instanceof Error ? error.message : "YouTube video could not be saved.");
        } finally {
          setSavingVideo(false);
        }
        return;
      }
      if (editingItemId) {
        setSavingVideo(true);
        try {
          const currentVideo = videos.find((v) => v.id === editingItemId);
          const publicId = currentVideo?.publicId || editingItemId;
          const updatePayload: Record<string, unknown> = {
            title: formTitle.trim(),
            category: formCategory,
            description: formSecondaryText.trim(),
            placement: formVideoPlacement,
            status: savedStatus.toLowerCase(),
          };
          if (formVideoUrl.trim()) {
            updatePayload.url = formVideoUrl.trim();
          }
          const response = await fetch(`/api/admin/media/videos/${encodeURIComponent(publicId)}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(updatePayload),
            cache: "no-store",
          });
          const result = await readContentApiResponse(response);
          if (!response.ok || !result?.data) throw new Error(result.message || "Failed to update video in database.");
          const updated = mapSavedVideo(result.data as Record<string, unknown>);
          setVideos((current) => current.map((v) => (v.id === editingItemId ? updated : v)));
          setIsCreateModalOpen(false);
          onAudit("updated YouTube video in database", updated.title);
          onToast("Video updated successfully in database.");
        } catch (error) {
          onToast(error instanceof Error ? error.message : "Video could not be updated.");
        } finally {
          setSavingVideo(false);
        }
        return;
      }
    } else if (activeTab === "reviews") {
      setSavingVideo(true);
      try {
        const status = savedStatus === "Published" ? "active" : savedStatus === "Review" ? "pending" : savedStatus === "Inactive" ? "rejected" : "draft";
        const payload: Record<string, unknown> = {
          name: formTitle.trim(),
          rating: formRating,
          category: formCategory.trim() || "General",
          message: formSecondaryText.trim(),
          avatar: defaultImage,
          ...(formMediaAssets ? { media_assets: formMediaAssets } : {}),
          treatment: formDetailTag.trim(),
          review_type: "doctor",
          page: "home",
          ...(reviewConsentConfirmed ? { patient_consent_confirmed: true } : {}),
        };
        let savedReview: Record<string, unknown>;
        if (editingItemId) {
          const requestBody = formUploadFiles.length
            ? makeContentMultipartBody(payload, formUploadFiles)
            : JSON.stringify(payload);
          const response = await fetch(`/api/admin/reviews/${encodeURIComponent(editingItemId)}`, {
            method: "PUT",
            ...(formUploadFiles.length ? {} : { headers: { "Content-Type": "application/json" } }),
            body: requestBody,
            cache: "no-store",
          });
          const result = await readContentApiResponse(response);
          if (!response.ok || !result?.data) throw new Error(result.message || "Patient story could not be updated.");
          savedReview = result.data as Record<string, unknown>;
          if (savedReview.status !== status) {
            const statusResponse = await fetch("/api/admin/reviews", {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ id: Number(editingItemId), status }),
              cache: "no-store",
            });
            const statusResult = await readContentApiResponse(statusResponse);
            if (!statusResponse.ok || !statusResult?.data) throw new Error(statusResult.message || "Patient story was saved, but its status could not be updated.");
            savedReview = statusResult.data as Record<string, unknown>;
          }
        } else {
          const createPayload = { ...payload, status };
          const requestBody = formUploadFiles.length
            ? makeContentMultipartBody(createPayload, formUploadFiles)
            : JSON.stringify(createPayload);
          const response = await fetch("/api/admin/reviews", {
            method: "POST",
            ...(formUploadFiles.length ? {} : { headers: { "Content-Type": "application/json" } }),
            body: requestBody,
            cache: "no-store",
          });
          const result = await readContentApiResponse(response);
          if (!response.ok || !result?.data) throw new Error(result.message || "Patient story could not be saved.");
          savedReview = result.data as Record<string, unknown>;
        }
        const mappedReview = mapSavedReview(savedReview);
        setReviews((current) => editingItemId
          ? current.map((review) => review.id === editingItemId ? mappedReview : review)
          : [mappedReview, ...current]);
        setIsCreateModalOpen(false);
        clearPendingImageUpload();
        onAudit(savedReview.status === "active" ? "published patient story" : "saved patient story draft", `review:${mappedReview.id}`);
        onToast(savedReview.status === "active" ? "Patient story published." : "Patient story saved to the review queue.");
      } catch (error) {
        onToast(error instanceof Error ? error.message : "Patient story could not be saved.");
      } finally {
        setSavingVideo(false);
      }
      return;
    } else {
      setSavingVideo(true);
      try {
        const status = savedStatus === "Published" ? "published" : savedStatus === "Review" ? "review" : savedStatus === "Inactive" ? "hidden" : "draft";
        const payload = {
          type: "banner",
          title: formTitle.trim(),
          subtitle: formSecondaryText.trim(),
          imageUrl: defaultImage,
          actionUrl: formTargetRoute.trim(),
          placement: "home",
          sortOrder: formSortOrder,
          status,
          metadata: {
            category: formCategory.trim(),
            badge: formCategory.trim(),
            ctaText: formDetailTag.trim(),
            bannerPlacement: formPlacement,
            platforms: formPlatforms,
            featuredOfferCode: formOfferCode || "",
            startsAt: scheduleValue(formStartsAt, originalOverlaySchedule.current?.startsAt),
            endsAt: scheduleValue(formEndsAt, originalOverlaySchedule.current?.endsAt),
            appearance: formAppearance,
            typography: formTextStyles,
            backgroundColor: formBackgroundColor,
            backgroundType: formBackgroundType,
            backgroundColorEnd: formBackgroundColorEnd,
            gradientAngle: formGradientAngle,
            gradientStopStart: formGradientStopStart,
            gradientStopEnd: formGradientStopEnd,
            gradientCenterX: formGradientCenterX,
            gradientCenterY: formGradientCenterY,
            contentAlignment: formContentAlignment,
            ctaPosition: formCtaPosition,
            richTextTitle: formRichTextTitle,
            titleColor: formTitleColor,
            titleAccentText: formTitleAccentText.trim(),
            titleAccentColor: formTitleAccentColor,
            subtitleColor: formSubtitleColor,
            badgeColor: formBadgeColor,
            badgeTextColor: formBadgeTextColor,
            ctaColor: formCtaColor,
            ctaTextColor: formCtaTextColor,
            secondaryCtaLabel: formSecondaryCtaLabel.trim(),
            secondaryActionUrl: formSecondaryActionUrl.trim(),
            heightPercent: formBannerHeightPercent,
            mediaAssets: formMediaAssets || null,
            layers: formBannerLayers,
            animationPreset: formAnimationPreset,
            animationDurationMs: formAnimationDurationMs,
            animationDelayMs: formAnimationDelayMs,
          },
        };
        if (scope === "home") {
          const uploaded = formUploadFiles.length ? await uploadHomeImage(formUploadFiles[0]) : null;
          const imageUrl = uploaded?.imageUrl ?? payload.imageUrl;
          if (uploaded) { clearPendingImageUpload(); setFormMediaUrl(imageUrl); }
          await saveBannerDraft({
            id: editingItemId ?? `banner-${crypto.randomUUID()}`,
            type: "banner", title: payload.title, subtitle: payload.subtitle,
            imageUrl, actionUrl: payload.actionUrl,
            sortOrder: payload.sortOrder, metadata: { ...payload.metadata, ...(uploaded?.mediaAssets ? { mediaAssets: uploaded.mediaAssets } : {}) },
          }, formPlacement === "Home card" ? "home-cards" : "home-banners", openingFingerprint.current);
          setIsCreateModalOpen(false);
          setLayoutRefresh((value) => value + 1);
          clearPendingImageUpload();
          onToast("Banner saved to the home layout draft.");
          return;
        }
        let savedBanner: Record<string, unknown>;
        if (editingItemId) {
          const updatePayload = {
            title: payload.title,
            subtitle: payload.subtitle,
            imageUrl: payload.imageUrl,
            actionUrl: payload.actionUrl,
            placement: payload.placement,
            sortOrder: payload.sortOrder,
            metadata: payload.metadata,
          };
          const requestBody = formUploadFiles.length
            ? makeContentMultipartBody(updatePayload, formUploadFiles)
            : JSON.stringify(updatePayload);
          const response = await fetch(`/api/admin/content/${encodeURIComponent(editingItemId)}`, {
            method: "PUT",
            ...(formUploadFiles.length ? {} : { headers: { "Content-Type": "application/json" } }),
            body: requestBody,
            cache: "no-store",
          });
          const result = await readContentApiResponse(response);
          if (!response.ok || !result?.data) throw new Error(result.message || "Banner could not be updated.");
          savedBanner = result.data as Record<string, unknown>;
          if (savedBanner.status !== status) {
            const statusResponse = await fetch(`/api/admin/content/${encodeURIComponent(editingItemId)}/status`, {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ status }),
              cache: "no-store",
            });
            const statusResult = await readContentApiResponse(statusResponse);
            if (!statusResponse.ok || !statusResult?.data) throw new Error(statusResult.message || "Banner was saved, but its status could not be updated.");
            savedBanner = statusResult.data as Record<string, unknown>;
          }
        } else {
          const requestBody = formUploadFiles.length
            ? makeContentMultipartBody(payload, formUploadFiles)
            : JSON.stringify(payload);
          const response = await fetch("/api/admin/content", {
            method: "POST",
            ...(formUploadFiles.length ? {} : { headers: { "Content-Type": "application/json" } }),
            body: requestBody,
            cache: "no-store",
          });
          const result = await readContentApiResponse(response);
          if (!response.ok || !result?.data) throw new Error(result.message || "Banner could not be saved.");
          savedBanner = result.data as Record<string, unknown>;
        }
        const mappedBanner = mapSavedBanner(savedBanner);
        setBanners((current) => editingItemId
          ? current.map((banner) => banner.id === editingItemId ? mappedBanner : banner)
          : [mappedBanner, ...current]);
        setIsCreateModalOpen(false);
        clearPendingImageUpload();
        onAudit(savedBanner.status === "published" ? "published app banner" : "saved app banner draft", mappedBanner.title);
        onToast(savedBanner.status === "published" ? "Banner published to the app." : "Banner saved to the content library.");
      } catch (error) {
        onToast(error instanceof Error ? error.message : "Banner could not be saved.");
      } finally {
        setSavingVideo(false);
      }
      return;
    }

    setIsCreateModalOpen(false);
    onAudit(savedStatus === "Published" ? "published app content" : "saved app content draft", formTitle.trim());
    if (!canPublish && formStatus === "Published") onToast("Saved as a draft. Dr. Jai Bansal must publish it to the app.");
  };

  const toggleSavedVideoStatus = async (video: VideoContentItem) => {
    if (!video.apiManaged || !video.publicId) return;
    const nextStatus = video.status === "Published" ? "draft" : "published";
    try {
      const response = await fetch("/api/admin/media/videos/status", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ public_id: video.publicId, status: nextStatus }),
        cache: "no-store",
      });
      const result = await readContentApiResponse(response);
      if (!response.ok || !result?.data) throw new Error(result.message || "Video status could not be updated.");
      const updated = mapSavedVideo(result.data as Record<string, unknown>);
      setVideos((current) => current.map((item) => item.id === video.id ? updated : item));
      onAudit(nextStatus === "published" ? "published app video" : "unpublished app video", video.title);
      onToast(nextStatus === "published" ? "Video published to the app." : "Video moved back to drafts.");
    } catch (error) {
      onToast(error instanceof Error ? error.message : "Video status could not be updated.");
    }
  };

  const toggleBannerStatus = async (banner: BannerContentItem) => {
    if (!canPublish || updatingBannerStatusId) return;
    const nextApiStatus = banner.status === "Published" ? "draft" : "published";
    setUpdatingBannerStatusId(banner.id);
    try {
      const response = await fetch(`/api/admin/content/${encodeURIComponent(banner.id)}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextApiStatus }),
        cache: "no-store",
      });
      const result = await readContentApiResponse(response);
      if (!response.ok || !result?.data) throw new Error(result.message || "Banner status could not be updated.");
      const updated = mapSavedBanner(result.data as Record<string, unknown>);
      setBanners((current) => current.map((item) => item.id === banner.id ? updated : item));
      onAudit(nextApiStatus === "published" ? "published app banner" : "unpublished app banner", banner.title);
      onToast(nextApiStatus === "published" ? "Banner published to web, Android and iOS." : "Banner unpublished from web, Android and iOS.");
    } catch (error) {
      onToast(error instanceof Error ? error.message : "Banner status could not be updated.");
    } finally {
      setUpdatingBannerStatusId(null);
    }
  };

  // Require an explicit confirmation before removing app content.
  const handleDeleteItem = (id: string) => {
    if (!canEdit) return;
    const kind = activeTab;
    const title = kind === "videos" ? videos.find((entry) => entry.id === id)?.title
      : kind === "reviews" ? reviews.find((entry) => entry.id === id)?.patientName
        : banners.find((entry) => entry.id === id)?.title;
    if (title) setDeleteTarget({ id, kind, title });
  };

  const confirmDeleteItem = async () => {
    if (!deleteTarget || !canEdit) return;
    const { id, kind, title } = deleteTarget;
    if (kind === "videos") {
      setIsDeletingItem(true);
      const targetVideo = videos.find((item) => item.id === id);
      const publicId = targetVideo?.publicId || id;
      try {
        const response = await fetch(`/api/admin/media/videos/${encodeURIComponent(publicId)}`, {
          method: "DELETE",
          cache: "no-store",
        });
        const result = await readContentApiResponse(response);
        if (!response.ok) throw new Error(result.message || "Could not delete video from database.");
        setVideos((prev) => prev.filter((item) => item.id !== id && item.publicId !== publicId));
        onAudit("deleted video from database", title);
        onToast("Video permanently deleted from database.");
        setDeleteTarget(null);
      } catch (error) {
        onToast(error instanceof Error ? error.message : "Failed to delete video from database.");
      } finally {
        setIsDeletingItem(false);
      }
      return;
    }
    if (kind === "reviews") {
      setIsDeletingItem(true);
      try {
        const response = await fetch(`/api/admin/reviews/${encodeURIComponent(id)}`, {
          method: "DELETE",
          cache: "no-store",
        });
        const result = await readContentApiResponse(response);
        if (!response.ok) throw new Error(result.message || "Patient story could not be deleted.");
        setReviews((prev) => prev.filter((item) => item.id !== id));
        onAudit("deleted patient story from database", `review:${id}`);
        onToast("Patient story deleted from the database.");
        setDeleteTarget(null);
      } catch (error) {
        onToast(error instanceof Error ? error.message : "Patient story could not be deleted.");
      } finally {
        setIsDeletingItem(false);
      }
      return;
    } else {
      setIsDeletingItem(true);
      try {
        const response = await fetch(`/api/admin/content/${encodeURIComponent(id)}`, {
          method: "DELETE",
          cache: "no-store",
        });
        const result = await readContentApiResponse(response);
        if (!response.ok) throw new Error(result.message || "Banner could not be deleted.");
        setBanners((prev) => prev.filter((item) => item.id !== id));
        onAudit("deleted app banner from database", title);
        onToast("Banner deleted from the database.");
        setDeleteTarget(null);
      } catch (error) {
        onToast(error instanceof Error ? error.message : "Banner could not be deleted.");
      } finally {
        setIsDeletingItem(false);
      }
      return;
    }
  };

  return (
    <div className={embedded ? "app-management-embedded" : "page-wrap w-full min-w-0"}>
      {!embedded && <PageHeader
        eyebrow={mode === "content" ? "App Experience & Media" : "Catalog Media"}
        title={mode === "content" ? "App Content & Media Manager" : "Product Media Manager"}
        description="Manage the videos, approved stories, and images that are intended for the Dr. Hair app."
        action={canEdit || canUploadMedia ? (
          <div className="flex items-center gap-2">
            {activeTab === "videos" && (
              <button
                type="button"
                className="button button-secondary text-xs flex items-center gap-1.5"
                onClick={refreshVideos}
                disabled={isRefreshingVideos}
                title="Refresh video list from database"
              >
                <span>{isRefreshingVideos ? "Syncing…" : "↻ Refresh"}</span>
              </button>
            )}
            {activeTab !== "videos" && scope !== "home" && (
              <button
                type="button"
                className="button button-secondary text-xs flex items-center gap-1.5"
                onClick={() => void refreshManagedContent()}
                disabled={isRefreshingManagedContent || managedContentLoading}
                title="Refresh saved app content from the API"
              >
                <span>{isRefreshingManagedContent || managedContentLoading ? "Syncing…" : "↻ Refresh"}</span>
              </button>
            )}
            {scope !== "home" && <button
              className="button button-secondary text-xs flex items-center gap-1.5"
              onClick={() => canEdit && setIsCategoryModalOpen(true)}
            >
              <FolderPlus size={14} />
              <span>Add Category</span>
            </button>}
            <button
              className="button button-primary text-xs flex items-center gap-1.5"
              onClick={openCreateModal}
            >
              <Plus size={14} />
              <span>
                {activeTab === "videos"
                  ? "Add YouTube Video"
                  : activeTab === "reviews"
                    ? "Add Patient Review"
                : scope === "home" ? "Create SDUI" : "Add Banner"}
              </span>
            </button>
          </div>
        ) : undefined}
      />}

      {scope !== "home" && <div className="notice" style={{ marginBottom: 15 }}>
        <Eye size={14} />
        <span>This workspace is for public Dr. Hair app media and approved stories. Keep private patient files in Patients → Documents or Hair tests & reports, and confirm a patient release before publishing a testimonial.</span>
      </div>}
      {scope === "home" && <HomeLayoutPublishingPanel key={layoutRefresh} canEdit={canEdit} canPublish={canPublish} onToast={onToast} onEditOverlay={openOverlayEditor}
        onEditBanner={(item) => { openEditModal(mapSavedBanner({ ...item, status: "draft" })); openingFingerprint.current = homeItemFingerprint(item); }} />}
      {scope === "content" && videoLoadError && <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900" role="status">Saved videos could not refresh from the API: {videoLoadError}</div>}
      {managedContentError && <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-900" role="alert"><span>Saved {activeTab === "reviews" ? "patient stories" : "app content"} could not load: {managedContentError}</span><button type="button" className="button button-secondary button-small" onClick={() => void refreshManagedContent()} disabled={isRefreshingManagedContent}>Try again</button></div>}
      {managedContentLoading && activeTab !== "videos" && <div className="mb-4 rounded-lg border border-slate-200 bg-white p-3 text-xs text-slate-500" role="status">Loading saved {activeTab === "reviews" ? "patient stories" : "home banners"}…</div>}

      {embedded && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            {activeTab === "banners" && (
              <span className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600">
                {banners.length} {banners.length === 1 ? "banner" : "banners"} · {banners.filter((b) => b.status === "Published").length} live
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2">
            {activeTab !== "videos" && scope !== "home" && (
              <Button
                type="button"
                variant="secondary"
                size="small"
                onClick={() => void refreshManagedContent()}
                disabled={isRefreshingManagedContent || managedContentLoading}
                isLoading={isRefreshingManagedContent}
                icon={<RefreshCw size={13} />}
              >
                Refresh
              </Button>
            )}
            {canEdit && scope !== "home" && (
              <Button
                type="button"
                variant="secondary"
                size="small"
                onClick={() => setIsCategoryModalOpen(true)}
                icon={<FolderPlus size={13} />}
              >
                Add category
              </Button>
            )}
            {(canEdit || canUploadMedia) && (
              <Button
                type="button"
                variant="primary"
                size="small"
                onClick={openCreateModal}
                icon={<Plus size={13} />}
              >
                {activeTab === "videos" ? "Add YouTube video" : activeTab === "reviews" ? "Add patient story" : scope === "home" ? "Create SDUI" : "Add banner"}
              </Button>
            )}
          </div>
        </div>
      )}

      {scope !== "home" && <>
      {/* Top Content Type Switcher */}
      <div className={`flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3 mb-4 ${scope !== "all" ? "hidden" : ""}`}>
        <div className="inline-flex p-1 bg-slate-100 rounded-xl gap-1 text-xs font-semibold" role="group" aria-label="Content type">
          <button
            className={`px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition-all ${activeTab === "videos"
              ? "bg-white text-teal-800 shadow-sm"
              : "text-slate-600 hover:text-slate-900"
              }`}
            onClick={() => {
              selectContentTab("videos");
            }}
            aria-pressed={activeTab === "videos"}
          >
            <Video size={14} className={activeTab === "videos" ? "text-teal-600" : ""} />
            <span>Educational Videos ({videos.length})</span>
          </button>

          <button
            className={`px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition-all ${activeTab === "reviews"
              ? "bg-white text-teal-800 shadow-sm"
              : "text-slate-600 hover:text-slate-900"
              }`}
            onClick={() => {
              selectContentTab("reviews");
            }}
            aria-pressed={activeTab === "reviews"}
          >
            <Star size={14} className={activeTab === "reviews" ? "text-amber-500 fill-amber-500" : ""} />
            <span>Patient Reviews ({reviews.length})</span>
          </button>

          {scope !== "content" && <button
            className={`px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition-all ${activeTab === "banners"
              ? "bg-white text-teal-800 shadow-sm"
              : "text-slate-600 hover:text-slate-900"
              }`}
            onClick={() => {
              selectContentTab("banners");
            }}
            aria-pressed={activeTab === "banners"}
          >
            <ImageIcon size={14} className={activeTab === "banners" ? "text-[#0D9488]" : ""} />
            <span>Home Banners & Media ({banners.length})</span>
          </button>}
        </div>

        {/* View Toggle */}
        <div className="inline-flex items-center gap-1 bg-slate-100 p-1 rounded-lg border border-slate-200" role="group" aria-label="Content layout">
          <button
            className={`p-1.5 rounded ${viewMode === "grid" ? "bg-white text-teal-700 shadow-sm" : "text-slate-400"}`}
            onClick={() => setViewMode("grid")}
            title="Grid view"
            aria-label="Grid view"
            aria-pressed={viewMode === "grid"}
          >
            <LayoutGrid size={14} />
          </button>
          <button
            className={`p-1.5 rounded ${viewMode === "table" ? "bg-white text-teal-700 shadow-sm" : "text-slate-400"}`}
            onClick={() => setViewMode("table")}
            title="Table view"
            aria-label="Table view"
            aria-pressed={viewMode === "table"}
          >
            <List size={14} />
          </button>
        </div>
      </div>

      {/* Category filters */}
      <div className="mb-3">
        {/* Category Filters */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-thin text-xs" role="group" aria-label="Filter by category">
          <span className="text-slate-400 font-medium text-[11px] mr-1">Category:</span>
          <button
            className={`px-2.5 py-1 rounded-full font-medium transition-colors whitespace-nowrap ${selectedCategory === "All"
              ? "bg-teal-600 text-white font-semibold shadow-sm"
              : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            onClick={() => setSelectedCategory("All")}
            aria-pressed={selectedCategory === "All"}
          >
            All
          </button>
          {categoryOptions.map((cat) => (
            <button
              key={cat}
              className={`px-2.5 py-1 rounded-full font-medium transition-colors whitespace-nowrap ${selectedCategory === cat
                ? "bg-teal-600 text-white font-semibold shadow-sm"
                : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              onClick={() => setSelectedCategory(cat)}
              aria-pressed={selectedCategory === cat}
            >
              {cat}
            </button>
          ))}
          <button
            className="px-2 py-1 text-teal-700 hover:text-teal-900 text-xs font-semibold flex items-center gap-1 whitespace-nowrap"
            onClick={() => setIsCategoryModalOpen(true)}
          >
            <Plus size={12} />
            <span>New</span>
          </button>
        </div>

      </div>

      <TableToolbar
        value={query}
        onChange={setQuery}
        placeholder={`Search ${activeTab === "videos" ? "videos by title, caption, creator..." : activeTab === "reviews" ? "reviews by patient, treatment, keyword..." : "banners by title, CTA, or route..."}`}
        right={
          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            <FormSelect
              aria-label="Filter content by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              containerClassName="w-full sm:w-36"
              options={[
                { value: "All status", label: "All status" },
                { value: "Published", label: "Published" },
                { value: "Draft", label: "Draft" },
                { value: "Review", label: "Review" },
              ]}
            />
            <Button
              type="button"
              variant="secondary"
              size="small"
              className="h-10 px-3"
              icon={<X size={13} />}
              onClick={() => {
                setQuery("");
                setSelectedCategory("All");
                setStatusFilter("All status");
              }}
            >
              Reset
            </Button>
          </div>
        }
      />

      <div key={`${activeTab}-${viewMode}`} className="tab-panel-transition">
        {/* ============================================================== */}
        {/* 1. VIDEOS TAB VIEW */}
        {/* ============================================================== */}
        {activeTab === "videos" && (
          viewMode === "grid" ? (
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {filteredVideos.map((video) => (
                <article
                  key={video.id}
                  className="card group flex min-w-0 flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white p-0 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-md"
                >
                  {/* Video Thumbnail with Play Overlay */}
                  <button
                    type="button"
                    aria-label={`Play ${video.title}`}
                    onClick={() => setVideoToPreview(video)}
                    className="relative aspect-video w-full overflow-hidden bg-slate-900 text-left"
                  >
                    {video.thumbnail ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img src={video.thumbnail} alt={video.title} className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105" />
                    ) : (
                      <div className="h-full w-full bg-slate-800" aria-hidden="true" />
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-950/65 via-slate-950/15 to-slate-950/25 transition-opacity group-hover:opacity-90" />
                    <div className="absolute inset-0 flex items-center justify-center">
                      <span className="flex h-11 w-11 items-center justify-center rounded-full bg-white/95 text-[#1A365D] shadow-lg backdrop-blur-sm transition-transform duration-200 group-hover:scale-110">
                        <Play size={17} className="ml-0.5 fill-[#1A365D]" />
                      </span>
                    </div>
                    <span className="absolute bottom-2.5 right-2.5 rounded-md bg-slate-950/80 px-2 py-0.5 text-[10px] font-bold text-white backdrop-blur-sm">
                      {video.duration}
                    </span>
                    <span className="absolute left-2.5 top-2.5">
                      <StatusPill status={video.status} />
                    </span>
                    {video.provider === "youtube" && (
                      <span className="absolute right-2.5 top-2.5 inline-flex items-center gap-1 rounded-full bg-rose-600/95 px-2 py-0.5 text-[9px] font-bold text-white shadow-sm">
                        <Play size={8} fill="currentColor" /> YouTube
                      </span>
                    )}
                  </button>

                  {/* Content Details */}
                  <div className="flex flex-1 flex-col justify-between gap-3 p-4">
                    <div>
                      <div className="mb-2 flex flex-wrap items-center justify-between gap-1.5 text-[11px]">
                        <span className="rounded-full border border-teal-100 bg-teal-50 px-2.5 py-0.5 font-semibold text-teal-800">
                          {video.category}
                        </span>
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600">
                          {video.placement === "both" ? "Home + Reels" : video.placement === "home" ? "Home" : video.placement === "reels" ? "Reels" : video.creatorName}
                        </span>
                      </div>
                      <h4
                        onClick={() => setVideoToPreview(video)}
                        className="m-0 cursor-pointer line-clamp-2 text-[13px] font-bold leading-snug text-[#1A365D] transition-colors group-hover:text-teal-700"
                      >
                        {video.title}
                      </h4>
                      <p className="mb-0 mt-1.5 line-clamp-2 text-[11px] leading-relaxed text-slate-500">
                        {video.caption || "Clinical hair care video"}
                      </p>
                    </div>

                    {/* Actions & Metrics */}
                    <div className="flex items-center justify-between border-t border-slate-100 pt-2.5 text-xs text-slate-400">
                      <div className="flex items-center gap-3 text-[11px] font-medium text-slate-500">
                        <span className="flex items-center gap-1">
                          <Eye size={12} className="text-slate-400" />
                          {(Number(video.views) || 0).toLocaleString()}
                        </span>
                        <span className="flex items-center gap-1">
                          <Heart size={12} className="text-slate-400" />
                          {(Number(video.likes) || 0).toLocaleString()}
                        </span>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => void toggleSavedVideoStatus(video)}
                          disabled={!canPublish}
                          className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-teal-50 hover:text-teal-700 disabled:cursor-not-allowed disabled:opacity-40"
                          title={canPublish ? (video.status === "Published" ? "Move to drafts" : "Publish video") : "Publishing permission required"}
                        >
                          <CheckCircle2 size={14} />
                        </button>
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => openEditModal(video)}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-teal-700"
                            title="Edit YouTube video"
                          >
                            <Pencil size={13} />
                          </button>
                        )}
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => handleDeleteItem(video.id)}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600"
                            title="Permanently delete video from database"
                          >
                            <Trash2 size={13} />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </article>
              ))}
              {filteredVideos.length === 0 && (
                <div className="col-span-full py-12 text-center text-slate-400 text-xs">
                  No videos match the search or category filters.
                </div>
              )}
            </div>
          ) : (
            <div className="table-wrap mt-4">
              <table>
                <thead>
                  <tr>
                    <th>Video</th>
                    <th>Category</th>
                    <th>Duration</th>
                    <th>Views & Engagement</th>
                    <th>Status</th>
                    <th>Updated</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {filteredVideos.map((v) => (
                    <tr key={v.id}>
                      <td>
                        <div className="flex items-center gap-3">
                          <button type="button" aria-label={`Play ${v.title}`} onClick={() => setVideoToPreview(v)} className="relative h-8 w-12 flex-shrink-0 overflow-hidden rounded bg-slate-900">
                            {v.thumbnail ? (
                              /* eslint-disable-next-line @next/next/no-img-element */
                              <img src={v.thumbnail} alt={v.title} className="h-full w-full object-cover" />
                            ) : (
                              <div className="h-full w-full bg-slate-800" aria-hidden="true" />
                            )}
                          </button>
                          <div>
                            <div className="flex items-center gap-1.5">
                              <strong className="text-xs text-slate-800 block truncate max-w-xs">{v.title}</strong>
                              {v.provider === "youtube" && (
                                <span className="inline-flex items-center gap-0.5 rounded bg-rose-50 px-1 py-0.5 text-[9px] font-semibold text-rose-700 border border-rose-200">
                                  YouTube
                                </span>
                              )}
                            </div>
                            <span className="text-[10px] text-slate-400">{v.creatorName}</span>
                          </div>
                        </div>
                      </td>
                      <td>
                        <span className="px-2 py-0.5 bg-slate-100 text-slate-700 rounded text-xs">{v.category}</span>
                      </td>
                      <td>{v.duration}</td>
                      <td>{(Number(v.views) || 0).toLocaleString()} views · {Number(v.likes) || 0} likes</td>
                      <td><StatusPill status={v.status} /></td>
                      <td>{v.updated}</td>
                      <td>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => void toggleSavedVideoStatus(v)}
                            className="row-action text-slate-500 hover:text-teal-700"
                            disabled={!canPublish}
                            title={canPublish ? (v.status === "Published" ? "Move to drafts" : "Publish video") : "Publishing permission required"}
                          >
                            <CheckCircle2 size={14} />
                          </button>
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => openEditModal(v)}
                              className="row-action text-slate-600 hover:text-teal-700"
                              title="Edit YouTube video"
                            >
                              <Pencil size={14} />
                            </button>
                          )}
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => handleDeleteItem(v.id)}
                              className="row-action text-slate-400 hover:text-rose-600"
                              title="Permanently delete video from database"
                            >
                              <Trash2 size={14} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                  {filteredVideos.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-slate-400 text-xs">
                        No YouTube videos match the search or category filters.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )
        )}

        {/* ============================================================== */}
        {/* 2. REVIEWS TAB VIEW */}
        {/* ============================================================== */}
        {activeTab === "reviews" && (
          viewMode === "grid" ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 mt-4">
              {filteredReviews.map((rev) => (
                <article
                  key={rev.id}
                  className="card p-3.5 min-w-0 border border-slate-200 rounded-[22px] bg-white shadow-sm flex flex-col justify-between group hover:shadow-md transition-shadow"
                >
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2.5">
                        <Avatar initials={rev.patientName.split(" ").map((n) => n[0]).join("")} />
                        <div>
                          <div className="font-bold text-xs text-slate-800 flex items-center gap-1">
                            {rev.patientName}
                            {rev.verified && <CheckCircle2 size={12} className="text-teal-600 fill-teal-100" />}
                          </div>
                          <span className="text-[10px] text-slate-400">{rev.duration || "Duration not recorded"}</span>
                        </div>
                      </div>
                      <StatusPill status={rev.status} />
                    </div>

                    {/* Rating Stars */}
                    <div className="flex items-center gap-0.5 mb-2">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <Star
                          key={star}
                          size={12}
                          className={star <= rev.rating ? "text-amber-400 fill-amber-400" : "text-slate-200 fill-slate-200"}
                        />
                      ))}
                      <span className="text-[11px] font-bold text-slate-700 ml-1.5">{rev.rating}.0</span>
                    </div>

                    {/* Treatment Category Badge */}
                    <div className="mb-2">
                      <span className="px-2 py-0.5 bg-[#F0F7FF] text-[#1A365D] border border-[#D6E0FC] rounded text-[10px] font-semibold">
                        {rev.category}{rev.treatment ? ` · ${rev.treatment}` : " · Treatment not specified"}
                      </span>
                    </div>

                    <p className="text-xs text-slate-600 italic line-clamp-3 mb-0">“{rev.comment}”</p>
                  </div>

                  <div className="flex items-center justify-between pt-3 mt-3 border-t border-slate-100 text-xs text-slate-400">
                    <span className="text-[10px]">Updated {rev.updated}</span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => void toggleReviewModerationStatus(rev)}
                        disabled={!canPublish}
                        className="p-1.5 text-slate-500 hover:text-teal-700 rounded hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
                        title={canPublish ? (rev.status === "Published" ? "Reject review" : "Approve review") : "Publishing permission required"}
                      >
                        <CheckCircle2 size={13} />
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditModal(rev)}
                        disabled={!canEdit || (!canPublish && rev.status === "Published")}
                        className="p-1.5 text-slate-500 hover:text-teal-700 rounded hover:bg-slate-100"
                        title="Edit review"
                      >
                        <Pencil size={13} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteItem(rev.id)}
                        disabled={!canEdit || (!canPublish && rev.status === "Published")}
                        className="p-1.5 text-slate-400 hover:text-rose-600 rounded hover:bg-rose-50"
                        title="Delete review"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                </article>
              ))}
              {filteredReviews.length === 0 && (
                <div className="col-span-full py-12 text-center text-slate-400 text-xs">
                  {reviews.length === 0 ? "No patient reviews submitted yet." : "No patient reviews match the search or category filters."}
                </div>
              )}
            </div>
          ) : (
            <div className="table-wrap mt-4">
              <table>
                <thead>
                  <tr>
                    <th>Patient</th>
                    <th>Rating</th>
                    <th>Category & Protocol</th>
                    <th>Review Comment</th>
                    <th>Status</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {filteredReviews.map((r) => (
                    <tr key={r.id}>
                      <td>
                        <div className="flex items-center gap-2">
                          <Avatar initials={r.patientName.split(" ").map((n) => n[0]).join("")} />
                          <div>
                            <strong className="text-xs text-slate-800 block">{r.patientName}</strong>
                            <span className="text-[10px] text-slate-400">{r.duration || "Duration not recorded"}</span>
                          </div>
                        </div>
                      </td>
                      <td>
                        <div className="flex items-center gap-1 text-amber-500 text-xs font-bold">
                          <Star size={12} className="fill-amber-400" />
                          <span>{r.rating}.0</span>
                        </div>
                      </td>
                      <td>
                        <span className="px-2 py-0.5 bg-slate-100 text-slate-700 rounded text-xs">{r.category}</span>
                        <small className="block text-[10px] text-slate-400 mt-0.5">{r.treatment || "Treatment not specified"}</small>
                      </td>
                      <td>
                        <p className="text-xs text-slate-600 max-w-sm truncate m-0">“{r.comment}”</p>
                      </td>
                      <td><StatusPill status={r.status} /></td>
                      <td>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => void toggleReviewModerationStatus(r)}
                            className="row-action text-slate-500 hover:text-teal-700"
                            disabled={!canPublish}
                            title={canPublish ? (r.status === "Published" ? "Reject review" : "Approve review") : "Publishing permission required"}
                          >
                            <CheckCircle2 size={14} />
                          </button>
                          <button onClick={() => openEditModal(r)} disabled={!canEdit || (!canPublish && r.status === "Published")} className="row-action disabled:opacity-40" title="Edit"><Pencil size={14} /></button>
                          <button onClick={() => handleDeleteItem(r.id)} disabled={!canEdit || (!canPublish && r.status === "Published")} className="row-action hover:text-rose-600 disabled:opacity-40" title="Delete"><Trash2 size={14} /></button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {filteredReviews.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-slate-400 text-xs">
                        {reviews.length === 0 ? "No patient reviews submitted yet." : "No patient reviews match the search or category filters."}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )
        )}

        {/* ============================================================== */}
        {/* 3. BANNERS TAB VIEW */}
        {/* ============================================================== */}
        {activeTab === "banners" && (
          <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
            {filteredBanners.map((banner) => {
              const isHero = banner.placement !== "Home card";
              const layers = normalizeBannerLayers(banner.layers, banner.placement ?? "Home hero");
              const bg = banner.backgroundColor || (isHero ? "#fff7ed" : "#0f172a");
              const cardBackground = buildBannerBackgroundCss({
                backgroundType: banner.backgroundType ?? "solid",
                backgroundColor: bg,
                backgroundColorEnd: banner.backgroundColorEnd,
                gradientAngle: banner.gradientAngle,
                gradientStopStart: banner.gradientStopStart,
                gradientStopEnd: banner.gradientStopEnd,
                gradientCenterX: banner.gradientCenterX,
                gradientCenterY: banner.gradientCenterY,
              });
              const titleText = banner.title || "Untitled banner";
              const accent = banner.richTextTitle ? (banner.titleAccentText || "").trim() : "";
              const accentIdx = accent ? titleText.indexOf(accent) : -1;
              const align = banner.contentAlignment || "left";
              const alignItems = align === "center" ? "center" : align === "right" ? "flex-end" : "flex-start";
              const justifyContent = align === "center" ? "center" : align === "right" ? "flex-end" : "flex-start";
              const isUpdatingStatus = updatingBannerStatusId === banner.id;

              return (
                <article
                  key={banner.id}
                  className="card group flex min-w-0 flex-col overflow-hidden rounded-[20px] border border-slate-200 bg-white p-0 shadow-sm transition-shadow hover:shadow-md"
                >
                  {/* True-to-app miniature banner preview */}
                  <div
                    className="relative w-full overflow-hidden border-b border-slate-100"
                    style={{
                      aspectRatio: isHero ? "16 / 9" : "21 / 9",
                      background: cardBackground,
                    }}
                  >
                    <button
                      type="button"
                      aria-label={`View ${banner.title} image full size`}
                      onClick={() => banner.imageUrl && setImageToView({ src: banner.imageUrl, alt: banner.title, fileName: `${banner.title}-banner.jpg`, caption: "App banner" })}
                      className="absolute inset-0 z-0"
                    />
                    {layers.image.visible && (banner.imageUrl || isHero) && (
                      <div
                        className="pointer-events-none absolute overflow-hidden"
                        style={{
                          left: `${layers.image.x}%`,
                          top: `${layers.image.y}%`,
                          width: `${layers.image.width}%`,
                          height: `${layers.image.height}%`,
                          zIndex: layers.image.z,
                        }}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={banner.imageUrl || "/images/hair_bennar.png"}
                          alt={banner.title}
                          className="h-full w-full transition-transform duration-300 group-hover:scale-[1.03]"
                          style={{ objectFit: layers.image.fit || (isHero ? "contain" : "cover") }}
                        />
                      </div>
                    )}
                    {!isHero && (
                      <div className="pointer-events-none absolute inset-0 z-[1] bg-gradient-to-t from-slate-950/60 via-transparent to-transparent" />
                    )}
                    {layers.badge.visible && (
                      <div
                        className="pointer-events-none absolute flex flex-col justify-center"
                        style={{
                          left: `${layers.badge.x}%`,
                          top: `${layers.badge.y}%`,
                          width: `${layers.badge.width}%`,
                          height: `${layers.badge.height}%`,
                          zIndex: layers.badge.z,
                          alignItems,
                        }}
                      >
                        <span
                          className="max-w-full truncate rounded-full border border-slate-900/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide"
                          style={{
                            backgroundColor: banner.badgeColor || "#ffffff",
                            color: banner.badgeTextColor || "#1d5661",
                          }}
                        >
                          {banner.badge || banner.category || (isHero ? "Personal Care" : "Featured")}
                        </span>
                      </div>
                    )}
                    {layers.title.visible && (
                      <div
                        className="pointer-events-none absolute flex flex-col justify-start overflow-hidden"
                        style={{
                          left: `${layers.title.x}%`,
                          top: `${layers.title.y}%`,
                          width: `${layers.title.width}%`,
                          height: `${layers.title.height}%`,
                          zIndex: layers.title.z,
                          alignItems,
                          textAlign: align,
                        }}
                      >
                        <h3
                          className="m-0 line-clamp-3 text-sm font-extrabold leading-tight tracking-tight sm:text-base"
                          style={{ color: banner.titleColor || (isHero ? "#19375e" : "#ffffff") }}
                        >
                          {accentIdx < 0 ? (
                            titleText
                          ) : (
                            <>
                              {titleText.slice(0, accentIdx)}
                              <span style={{ color: banner.titleAccentColor || "#0b8980" }}>{accent}</span>
                              {titleText.slice(accentIdx + accent.length)}
                            </>
                          )}
                        </h3>
                      </div>
                    )}
                    {layers.subtitle.visible && banner.subtitle && (
                      <div
                        className="pointer-events-none absolute flex flex-col justify-start overflow-hidden"
                        style={{
                          left: `${layers.subtitle.x}%`,
                          top: `${layers.subtitle.y}%`,
                          width: `${layers.subtitle.width}%`,
                          height: `${layers.subtitle.height}%`,
                          zIndex: layers.subtitle.z,
                          alignItems,
                          textAlign: align,
                        }}
                      >
                        <p
                          className="m-0 line-clamp-2 text-[11px] leading-snug"
                          style={{ color: banner.subtitleColor || (isHero ? "#465a70" : "#ffffff") }}
                        >
                          {banner.subtitle}
                        </p>
                      </div>
                    )}
                    {layers.cta.visible && (
                      <div
                        className="pointer-events-none absolute flex items-center"
                        style={{
                          left: `${layers.cta.x}%`,
                          top: `${layers.cta.y}%`,
                          width: `${layers.cta.width}%`,
                          height: `${layers.cta.height}%`,
                          zIndex: layers.cta.z,
                          justifyContent,
                        }}
                      >
                        <span
                          className="inline-flex max-w-full items-center gap-1 truncate rounded-full px-3 py-1 text-[10px] font-bold shadow-sm"
                          style={{
                            backgroundColor: banner.ctaColor || "#1a365d",
                            color: banner.ctaTextColor || "#ffffff",
                          }}
                        >
                          {banner.ctaText || "Free Hair Test"} <span aria-hidden="true">→</span>
                        </span>
                      </div>
                    )}
                    <div className="pointer-events-none absolute right-2.5 top-2.5 z-20 flex items-center gap-1.5">
                      <span className="rounded-full border border-slate-200/80 bg-white/95 px-2.5 py-0.5 text-[10px] font-semibold text-slate-700 shadow-sm">
                        {banner.placement ?? "Home hero"}
                      </span>
                      <StatusPill status={banner.status} />
                    </div>
                  </div>

                  {/* Card details & actions */}
                  <div className="flex flex-col gap-3 bg-white p-3.5 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold text-slate-800">
                        <span className="truncate">{banner.title}</span>
                        {typeof banner.sortOrder === "number" && (
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">
                            Order #{banner.sortOrder}
                          </span>
                        )}
                      </div>
                      <p className="m-0 truncate text-[11px] text-slate-500">
                        CTA: “{banner.ctaText || "Free Hair Test"}” → {banner.targetRoute}
                        {banner.featuredOfferCode ? ` · Offer: ${banner.featuredOfferCode}` : ""}
                        {banner.startsAt || banner.endsAt ? ` · ${banner.startsAt || "Now"}–${banner.endsAt || "No end"}` : ""}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                      {canPublish && (
                        <Button
                          type="button"
                          variant={banner.status === "Published" ? "secondary" : "teal"}
                          size="small"
                          isLoading={isUpdatingStatus}
                          disabled={isUpdatingStatus}
                          icon={banner.status === "Published" ? <EyeOff size={12} /> : <Globe size={12} />}
                          onClick={() => void toggleBannerStatus(banner)}
                        >
                          {banner.status === "Published" ? "Unpublish" : "Publish"}
                        </Button>
                      )}
                      <Button
                        type="button"
                        variant="secondary"
                        size="small"
                        disabled={!canEdit || (!canPublish && banner.status === "Published")}
                        icon={<Pencil size={12} />}
                        onClick={() => openEditModal(banner)}
                      >
                        Edit
                      </Button>
                      <button
                        type="button"
                        onClick={() => handleDeleteItem(banner.id)}
                        disabled={!canEdit || (!canPublish && banner.status === "Published")}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-400 transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40"
                        title="Delete banner"
                        aria-label={`Delete ${banner.title}`}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
            {filteredBanners.length === 0 && (
              <div className="col-span-full py-12 text-center text-xs text-slate-400">
                No banners match the selected filters.
              </div>
            )}
          </div>
        )}
      </div>

      </>}

      {/* ============================================================== */}
      {/* MODAL: ADD NEW CATEGORY */}
      {/* ============================================================== */}
      {isCategoryModalOpen && (
        <Modal
          title="Create New App Category"
          description="Add a new content or treatment category that will be available across videos, reviews, and products."
          submitLabel="Add Category"
          onClose={() => setIsCategoryModalOpen(false)}
          onSubmit={handleAddCategory}
        >
          <div className="space-y-3 text-xs">
            <div>
              <label className="block text-slate-600 font-medium mb-1">Category Name</label>
              <input
                type="text"
                className="w-full border border-slate-300 rounded-lg p-2 text-xs"
                placeholder="e.g. PRP Therapy, Nutrition, Scalp Massage"
                value={newCategoryName}
                onChange={(e) => setNewCategoryName(e.target.value)}
                autoFocus
              />
            </div>
            <div>
              <label className="block text-slate-500 text-[11px] mb-1">Existing Categories:</label>
              <div className="flex flex-wrap gap-1">
                {categories.map((c) => (
                  <span key={c} className="px-2 py-0.5 bg-slate-100 border border-slate-200 rounded text-[11px] text-slate-600">
                    {c}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </Modal>
      )}

      {/* ============================================================== */}
      {/* MODAL: CREATE / EDIT CONTENT WITH MEDIA UPLOAD */}
      {/* ============================================================== */}
      {isCreateModalOpen && (
        <Modal
          className={activeTab === "banners" ? `banner-builder-modal${scope === "home" ? " sdui-workspace-modal" : ""}` : ""}
          hideFooter={activeTab === "banners" && scope === "home"}
          title={activeTab === "banners" ? (
            <div className="banner-builder-heading">
              <div><p className="banner-builder-breadcrumb">App Management <span>/</span> Home screen</p><h2>{scope === "home" ? "SDUI Builder" : editingItemId ? "Edit home banner" : "Home Banner Builder"}</h2><p>Build banners, dialogs, and bottom sheets for the app from one workspace.</p></div>
              {scope !== "home" && <div className="banner-builder-header-actions"><button type="button" className="button button-secondary button-small" onClick={() => document.getElementById("banner-live-preview")?.scrollIntoView({ behavior: "smooth", block: "center" })}><Eye size={14} />Preview</button></div>}
            </div>
          ) :
            editingItemId
              ? `Edit ${activeTab === "videos" ? "YouTube Video" : activeTab === "reviews" ? "Patient Review" : "Banner"}`
              : activeTab === "videos"
                ? "Add YouTube Video"
                : activeTab === "reviews"
                  ? "Add Patient Story"
                  : "Create Banner"
          }
          description={activeTab === "banners" ? undefined :
            activeTab === "videos"
              ? "Provide a YouTube video or Shorts link, configure category, and publish directly to the mobile app library."
              : "Upload media, configure category, and publish directly to the mobile app library."
          }
          submitLabel={savingVideo ? "Saving…" : activeTab === "banners" && scope === "home" ? builderMode === "banner" ? "Save banner" : "Save overlay draft" : canPublish && formStatus === "Published" ? "Publish to App" : "Save Draft"}
          submitDisabled={savingVideo || isUploadingFormMedia}
          onClose={requestEditorClose}
          onSubmit={handleSaveContent}
        >
          {discardRequested && <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/40 p-4">
            <section role="alertdialog" aria-modal="true" aria-labelledby="sdui-discard-title" className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-5 shadow-xl">
              <h3 id="sdui-discard-title" className="text-base font-bold text-slate-900">Discard unsaved changes?</h3>
              <p className="mt-2 text-sm text-slate-600">Your changes to this item have not been saved to the home draft.</p>
              <div className="mt-4 flex justify-end gap-2">
                <button type="button" autoFocus className="rounded-lg border border-slate-300 px-3 py-2 text-sm" onClick={() => setDiscardRequested(false)}>Keep editing</button>
                <button type="button" className="rounded-lg bg-rose-700 px-3 py-2 text-sm font-semibold text-white" onClick={() => { setDiscardRequested(false); setIsCreateModalOpen(false); }}>Discard</button>
              </div>
            </section>
          </div>}
          <div className="sdui-builder-content">
          <div className="banner-builder-layout">
            {activeTab === "banners" && builderMode === "banner" && (
              <BannerLayersPanel
                placement={formPlacement}
                onSelectPlacement={selectBannerPlacement}
                layers={formBannerLayers}
                onLayersChange={handleBannerLayersChange}
                onResetLayout={resetBannerLayout}
                selectedLayer={selectedBannerLayer}
                onSelectLayer={(id) => {
                  setSelectedTextLayers([]); setSelectedBannerLayer(id);
                  if (id === "image" || formBannerLayers[id]?.kind === "image") openSduiImagePicker(id);
                }}
                heightPercent={formBannerHeightPercent}
                onHeightPercentChange={setFormBannerHeightPercent}
              />
            )}
            {activeTab === "banners" && builderMode !== "banner" && <aside className="banner-layer-panel sdui-overlay-rail" aria-label="Overlay workspace">
              <div className="banner-layer-panel-heading"><h4>Layout</h4><p>{builderMode === "dialog" ? "Centered dialog" : "Bottom-aligned sheet"}</p></div>
              <div className="sdui-overlay-diagram" aria-hidden="true"><span className={builderMode === "bottom_sheet" ? "is-sheet" : ""} /></div>
              <div className="banner-layer-panel-heading"><div><h4>Layers</h4><p>Select a layer to edit on the canvas.</p></div></div>
              <SduiLayerList rows={overlayOrder.filter((id) => !id.startsWith("extra") || overlayExtraLayers[id as BannerLayerId]?.kind)
                .map((id) => ({ id, label: ({ image: "Image", title: "Title", subtitle: "Supporting text", message: "Message", cta: "Action button" } as Record<string, string>)[id] || `Layer ${id.slice(-1)}`,
                  visible: id.startsWith("extra") ? overlayExtraLayers[id as BannerLayerId].visible : !hiddenOverlayLayers.includes(id) }))}
                selected={selectedOverlayText}
                onSelect={(id) => {
                  setSelectedTextLayers([]); setSelectedOverlayText(id);
                  if (id === "image" || overlayExtraLayers[id as BannerLayerId]?.kind === "image") openSduiImagePicker(id);
                }}
                onToggle={(id) => {
                  if (id.startsWith("extra")) {
                    const key = id as BannerLayerId;
                    setOverlayExtraLayers((current) => ({ ...current, [key]: { ...current[key], visible: !current[key].visible } }));
                  } else setHiddenOverlayLayers((current) => current.includes(id) ? current.filter((key) => key !== id) : [...current, id]);
                }}
                onMove={(id, direction) => setOverlayOrder((current) => {
                  const visible = current.filter((key) => !key.startsWith("extra") || overlayExtraLayers[key as BannerLayerId]?.kind);
                  const neighbor = visible[visible.indexOf(id) - direction];
                  if (!neighbor) return current;
                  const next = [...current], a = next.indexOf(id), b = next.indexOf(neighbor);
                  [next[a], next[b]] = [next[b], next[a]];
                  return next;
                })} />
            </aside>}
            {activeTab === "banners" && (
              <BannerPreviewEditor
                modeSwitch={scope === "home" && <div className="builder-mode-switch" role="tablist" aria-label="SDUI content type">
                  {([{ id: "banner", label: "Banner" }, { id: "dialog", label: "Dialog" }, { id: "bottom_sheet", label: "Bottom sheet" }] as const).map((mode) => <button key={mode.id} type="button" role="tab" disabled={Boolean(editingItemId) || Boolean(editingOverlayId && mode.id === "banner")} aria-selected={builderMode === mode.id} onClick={() => { if (builderMode !== mode.id) { setSelectedTextLayers([]); setSelectedOverlayText("title"); setSelectedBannerLayer("image"); setBuilderMode(mode.id); } }}>{mode.label}</button>)}
                </div>}
                textStyles={formTextStyles}
                selectedTextLayers={selectedTextLayers}
                onSelectAllText={() => {
                  const ids = builderMode === "banner"
                    ? (["title", "subtitle", "badge", "cta", "extra1", "extra2", "extra3"] as BannerLayerId[]).filter((id) => formBannerLayers[id].visible && (!id.startsWith("extra") || formBannerLayers[id].kind === "text"))
                    : ["title", "subtitle", "message", "cta", "extra1", "extra2", "extra3"].filter((id) => !hiddenOverlayLayers.includes(id) && (!id.startsWith("extra") || (overlayExtraLayers[id as BannerLayerId].visible && overlayExtraLayers[id as BannerLayerId].kind === "text")));
                  setSelectedTextLayers(ids);
                }}
                selectedOverlayText={selectedOverlayText}
                hiddenOverlayLayers={hiddenOverlayLayers}
                overlayLayers={overlayExtraLayers}
                overlayOrder={overlayOrder}
                overlayColors={{ subtitle: formSubtitleColor, message: messageColor }}
                onOverlayLayersChange={setOverlayExtraLayers}
                sheetHeightPercent={sheetHeightPercent}
                onSheetHeightChange={setSheetHeightPercent}
                onSelectOverlayText={(id) => { setSelectedTextLayers([]); setSelectedOverlayText(id); }}
                onOverlayMessageChange={setFormOverlayMessage}
                onDeleteOverlayLayer={() => {
                  if (selectedOverlayText === "image") { clearPendingImageUpload(); setFormMediaUrl(""); }
                  else setHiddenOverlayLayers((current) => [...new Set([...current, selectedOverlayText])]);
                  setSelectedOverlayText("title");
                }}
                onSave={scope === "home" ? () => void handleSaveContent() : undefined}
                onCancel={requestEditorClose}
                saveLabel={builderMode === "banner" ? "Save banner" : "Save overlay draft"}
                saving={savingVideo || isUploadingFormMedia}
                previewMode={builderMode}
                overlayMessage={formOverlayMessage}
                animationPreset={formAnimationPreset}
                animationDurationMs={formAnimationDurationMs}
                animationDelayMs={formAnimationDelayMs}
                placement={formPlacement}
                layers={formBannerLayers}
                onLayersChange={handleBannerLayersChange}
                onResetLayout={resetBannerLayout}
                selectedLayer={selectedBannerLayer}
                onSelectLayer={(id) => { setSelectedTextLayers([]); setSelectedBannerLayer(id); }}
                title={formTitle}
                subtitle={formSecondaryText}
                badge={formCategory}
                cta={formDetailTag}
                richTextTitle={formRichTextTitle}
                titleColor={formTitleColor}
                titleAccentText={formTitleAccentText}
                titleAccentColor={formTitleAccentColor}
                subtitleColor={formSubtitleColor}
                badgeColor={formBadgeColor}
                badgeTextColor={formBadgeTextColor}
                ctaColor={formCtaColor}
                ctaTextColor={formCtaTextColor}
                secondaryCtaLabel={formSecondaryCtaLabel}
                backgroundColor={formBackgroundColor}
                backgroundType={formBackgroundType}
                backgroundColorEnd={formBackgroundColorEnd}
                gradientAngle={formGradientAngle}
                gradientStopStart={formGradientStopStart}
                gradientStopEnd={formGradientStopEnd}
                gradientCenterX={formGradientCenterX}
                gradientCenterY={formGradientCenterY}
                onTitleChange={(value) => { setFormTitle(value); clearFormError("title"); }}
                onSubtitleChange={setFormSecondaryText}
                onBadgeChange={setFormCategory}
                onCtaChange={(value) => { setFormDetailTag(value); clearFormError("cta"); }}
                heightPercent={formBannerHeightPercent}
                onHeightPercentChange={setFormBannerHeightPercent}
                contentAlignment={formContentAlignment}
                imageUrl={formMediaUrl}
                appearance={formAppearance}
                onImageFile={canUploadMedia && !isUploadingFormMedia ? prepareFormImage : undefined}
                onUploadLayerImage={canUploadMedia ? async (file) => {
                  try {
                    const prepared = await prepareSmartImage(file);
                    return (await uploadHomeImage(prepared.original)).imageUrl;
                  } catch (error) {
                    onToast(error instanceof Error ? error.message : "Layer image upload failed.");
                    throw error;
                  }
                } : undefined}
                previewDevice={previewDevice}
                onPreviewDeviceChange={setPreviewDevice}
              />
            )}
            <div className={activeTab === "banners" ? "banner-builder-fields banner-inspector-panel" : "space-y-3.5 text-xs"}>
              {activeTab !== "banners" && (
                <>
                  {/* Title / Name */}
                  <FormInput
                    id="content-title"
                    type="text"
                    label={activeTab === "videos" ? "Video Title" : "Patient Full Name"}
                    aria-invalid={Boolean(formErrors.title)}
                    aria-describedby={formErrors.title ? "content-title-error" : undefined}
                    error={formErrors.title}
                    placeholder={
                      activeTab === "videos"
                        ? "e.g. How to Regrow Hair Along the Temples"
                        : "e.g. Yashveer Soni"
                    }
                    value={formTitle}
                    onChange={(e) => { setFormTitle(e.target.value); clearFormError("title"); }}
                  />

                  <div className={`grid grid-cols-1 gap-3 ${scope === "home" ? "" : "sm:grid-cols-2"}`}>
                    {scope !== "home" && <FormSelect
                      id="content-category"
                      label={
                        <span className="flex w-full items-center justify-between gap-2">
                          <span>Category</span>
                          <button
                            type="button"
                            onClick={() => setIsCategoryModalOpen(true)}
                            className="text-[10px] font-semibold text-teal-700 hover:underline"
                          >
                            + New
                          </button>
                        </span>
                      }
                      value={formCategory}
                      onChange={(e) => setFormCategory(e.target.value)}
                      placeholder="No category selected"
                      options={categoryOptions.map((cat) => ({ value: cat, label: cat }))}
                    />}

                    <FormSelect
                      id="content-publishing-status"
                      label="Publishing Status"
                      value={formStatus}
                      onChange={(e) => setFormStatus(e.target.value as Status)}
                      options={[
                        { value: "Published", label: `Published${!canPublish ? " · Doctor only" : ""}`, disabled: !canPublish },
                        { value: "Draft", label: "Draft" },
                        ...(activeTab !== "videos" ? [
                          { value: "Review", label: "In Review" },
                          { value: "Inactive", label: "Inactive" },
                        ] : []),
                      ]}
                    />
                  </div>
                </>
              )}

              {activeTab === "videos" && (
                <div className="space-y-3 rounded-xl border border-rose-100 bg-rose-50/30 p-3.5">
                  <div className="flex items-center gap-2">
                    <span className="flex h-6 w-6 items-center justify-center rounded-md bg-rose-600 text-white shadow-sm">
                      <Play size={12} fill="currentColor" />
                    </span>
                    <div>
                      <p className="text-xs font-semibold text-slate-800">YouTube Video / Shorts Link</p>
                      <p className="text-[10px] text-slate-500">Paste any standard YouTube video URL, Shorts link, or video ID.</p>
                    </div>
                  </div>

                  <label className="block text-xs font-medium text-slate-700">
                    YouTube Video or Shorts URL *
                    <input
                      type="url"
                      required
                      placeholder="https://youtube.com/watch?v=... or https://youtu.be/... or https://youtube.com/shorts/..."
                      value={formVideoUrl}
                      onChange={(event) => setFormVideoUrl(event.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white p-2.5 text-xs"
                    />
                    <span className="mt-1 block text-[10px] text-slate-400">
                      Supports desktop watch URLs, mobile links, Shorts, and embed links.
                    </span>
                  </label>

                  {/* Live YouTube Thumbnail Preview */}
                  {(() => {
                    const ytId = extractYouTubeId(formVideoUrl);
                    if (!ytId) return null;
                    const thumb = `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`;
                    return (
                      <div className="flex items-center gap-3 rounded-lg border border-rose-200 bg-white p-2.5">
                        <div className="relative h-14 w-24 flex-shrink-0 overflow-hidden rounded bg-slate-900 shadow-sm">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={thumb} alt="YouTube thumbnail" className="h-full w-full object-cover" />
                          <div className="absolute inset-0 flex items-center justify-center bg-black/25">
                            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-rose-600 text-white shadow">
                              <Play size={10} fill="currentColor" />
                            </span>
                          </div>
                        </div>
                        <div className="min-w-0 flex-1">
                          <span className="block text-[11px] font-semibold text-slate-800">YouTube Video Detected</span>
                          <span className="mt-0.5 block truncate text-[10px] font-mono text-slate-500">ID: {ytId}</span>
                          <span className="mt-0.5 inline-block rounded bg-emerald-50 px-1.5 py-0.5 text-[9px] font-medium text-emerald-700 border border-emerald-200">
                            Ready for patient app
                          </span>
                        </div>
                      </div>
                    );
                  })()}

                  <label className="block text-xs font-medium text-slate-700">
                    Show Video In
                    <select
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white p-2.5 text-xs"
                      value={formVideoPlacement}
                      onChange={(event) => setFormVideoPlacement(event.target.value as "home" | "reels" | "both")}
                    >
                      <option value="reels">Reels Tab (Vertical Feed)</option>
                      <option value="home">Home Screen</option>
                      <option value="both">Both Home Screen and Reels</option>
                    </select>
                  </label>

                  <label className="block text-xs font-medium text-slate-700">
                    Video Description / Clinical Guidance
                    <textarea
                      rows={2}
                      maxLength={2000}
                      placeholder="A short clinical summary or description for patient mobile feed"
                      value={formSecondaryText}
                      onChange={(event) => setFormSecondaryText(event.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white p-2.5 text-xs"
                    />
                  </label>
                </div>
              )}

              {/* Media Upload & URL for Reviews */}
              {activeTab === "reviews" && <div className="space-y-2">
                <div className="block text-slate-600 font-medium">
                  <span id="media-section-label">Patient Avatar / Result Photo</span>
                </div>

                {/* Upload Dropzone */}
                <div className="border-2 border-dashed border-slate-300 hover:border-teal-500 rounded-xl p-3 bg-slate-50 text-center transition-colors">
                  <input
                    type="file"
                    id="media-upload-input"
                    accept="image/jpeg,image/png,image/webp,image/avif,image/heic,image/heif,image/gif,image/bmp"
                    onChange={handleFileUpload}
                    className="sr-only"
                    disabled={!canUploadMedia || isUploadingFormMedia}
                    aria-invalid={Boolean(formErrors.media)}
                    aria-describedby={formErrors.media ? "content-media-error" : undefined}
                    aria-labelledby="media-section-label"
                  />
                  <label
                    htmlFor="media-upload-input"
                    id="media-upload-trigger"
                    tabIndex={0}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        document.getElementById("media-upload-input")?.click();
                      }
                    }}
                    aria-invalid={Boolean(formErrors.media)}
                    aria-describedby={formErrors.media ? "content-media-error" : undefined}
                    className="cursor-pointer flex flex-col items-center gap-1.5 rounded-md focus-visible:outline-2 focus-visible:outline-teal-700"
                  >
                    <UploadCloud size={20} className="text-teal-600" />
                    <span className="text-xs font-semibold text-slate-700">{isUploadingFormMedia ? "Preparing image…" : canUploadMedia ? "Select image to save with content" : "App media upload permission required"}</span>
                    <span className="text-[10px] text-slate-400">JPG, PNG, WebP, AVIF, HEIC, HEIF, GIF or BMP · 25 MiB max.</span>
                  </label>
                </div>
                {formErrors.media && <p id="content-media-error" className="text-[11px] text-rose-700" role="alert">{formErrors.media}</p>}

                {/* Or paste URL */}
                <div>
                  <label htmlFor="content-media-url" className="text-[10px] text-slate-500 block mb-1">Or paste image / media URL:</label>
                  <input
                    id="content-media-url"
                    type="url"
                    className="w-full border border-slate-300 rounded-lg p-1.5 text-xs"
                    placeholder="https://images.unsplash.com/photo-..."
                    value={formMediaUrl}
                    onChange={(e) => { clearPendingImageUpload(); setFormMediaUrl(e.target.value); setFormMediaAssets(undefined); clearFormError("media"); }}
                  />
                </div>

                {/* Real-time Preview Box */}
                {formMediaUrl && (
                  <div className="mt-2 p-2 bg-slate-100 rounded-lg border border-slate-200 flex items-center gap-3">
                    <button type="button" aria-label="View selected media full size" onClick={() => setImageToView({ src: formMediaUrl, alt: "Selected media preview", fileName: "selected-media.jpg", caption: "Selected app media" })} className="h-12 w-16 flex-shrink-0 overflow-hidden rounded bg-slate-800">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={formMediaUrl} alt="Preview" className="h-full w-full object-cover" />
                    </button>
                    <div className="flex-1 min-w-0">
                      <span className="text-[11px] font-semibold text-slate-700 block truncate">Live Media Preview</span>
                      <span className="text-[10px] text-slate-400">Image loaded and ready</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => { setFormMediaUrl(""); clearFormError("media"); }}
                      className="text-slate-400 hover:text-rose-600 p-1"
                      title="Remove image"
                    >
                      <X size={14} />
                    </button>
                  </div>
                )}
              </div>}

              {/* Tab Specific Extra Fields */}
              {activeTab === "reviews" && (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-slate-600 font-medium mb-1">Rating Score</label>
                      <select
                        className="w-full border border-slate-300 rounded-lg p-2 text-xs bg-white"
                        value={formRating}
                        onChange={(e) => setFormRating(Number(e.target.value))}
                      >
                        <option value={5}>★★★★★ (5 Stars)</option>
                        <option value={4}>★★★★☆ (4 Stars)</option>
                        <option value={3}>★★★☆☆ (3 Stars)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-slate-600 font-medium mb-1">Treatment Diagnosed</label>
                      <input
                        type="text"
                        aria-invalid={Boolean(formErrors.cta)}
                        aria-describedby={formErrors.cta ? "banner-cta-error" : undefined}
                        className="w-full border border-slate-300 rounded-lg p-2 text-xs"
                        placeholder="e.g. Stage 2 Receding Hairline"
                        value={formDetailTag}
                        onChange={(e) => { setFormDetailTag(e.target.value); clearFormError("cta"); }}
                      />
                      {formErrors.cta && <p id="banner-cta-error" className="mt-1 text-[11px] text-rose-700" role="alert">{formErrors.cta}</p>}
                    </div>
                  </div>

                  <div>
                    <label className="block text-slate-600 font-medium mb-1">Review Comment / Story</label>
                    <textarea
                      rows={3}
                      className="w-full border border-slate-300 rounded-lg p-2 text-xs"
                      placeholder="Patient testimonial text..."
                      value={formSecondaryText}
                      onChange={(e) => setFormSecondaryText(e.target.value)}
                    />
                  </div>
                  {(formStatus === "Published" || originalItemStatus === "Published") && <label className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-[11px] leading-5 text-amber-900"><input type="checkbox" checked={reviewConsentConfirmed} onChange={(event) => setReviewConsentConfirmed(event.target.checked)} className="mt-1" /><span>I confirm documented patient consent covers publishing this testimonial and its identifying details.</span></label>}
                </div>
              )}

              {activeTab === "banners" && (
                <div className="banner-inspector-sections">
                  {/* 1. Transform & Visual Media */}
                  {(builderMode === "banner" || selectedOverlayText === "image" || (selectedOverlayText.startsWith("extra") && overlayExtraLayers[selectedOverlayText as BannerLayerId]?.kind === "image")) && <section className="banner-inspector-section" aria-label="Transform and media">
                    <div className="banner-inspector-section-head">
                      <h3>{builderMode === "banner" && selectedBannerLayer !== "image" ? "Position & layout" : "Transform & media"}</h3>
                      <span>Selected layer</span>
                    </div>

                    {builderMode === "banner" && <BannerTransformInspector
                      placement={formPlacement}
                      layers={formBannerLayers}
                      onLayersChange={handleBannerLayersChange}
                      selectedLayer={selectedBannerLayer}
                    />}

                    {(builderMode === "banner" ? selectedBannerLayer === "image" : selectedOverlayText === "image") &&
                      <SduiTextControl id="content-media-url" label="Image URL" value={formMediaUrl.startsWith("blob:") ? "" : formMediaUrl}
                        onChange={(value) => { clearPendingImageUpload(); setFormMediaUrl(value); setFormMediaAssets(undefined); }} placeholder="https://…" />}
                    {builderMode !== "banner" && selectedOverlayText.startsWith("extra") && overlayExtraLayers[selectedOverlayText as BannerLayerId]?.kind === "image" &&
                      <SduiTextControl label="Layer image URL" value={overlayExtraLayers[selectedOverlayText as BannerLayerId].src ?? ""} onChange={(src) => {
                        const id = selectedOverlayText as BannerLayerId;
                        setOverlayExtraLayers((current) => ({ ...current, [id]: { ...current[id], src } }));
                      }} placeholder="https://…" />}
                    {(builderMode === "banner" ? selectedBannerLayer === "image" : selectedOverlayText === "image") && <p className="m-0 text-[11px] text-slate-500">Use the image tool or paste and drop an image onto the canvas.</p>}
                  </section>}

                  {(() => {
                    const layer = selectedTextLayers[0] || (builderMode === "banner" ? selectedBannerLayer : selectedOverlayText);
                    if (layer === "image") return null;
                    if (layer.startsWith("extra") && (builderMode === "banner" ? formBannerLayers[layer as BannerLayerId] : overlayExtraLayers[layer as BannerLayerId])?.kind === "image") return null;
                    const colors: Record<string, { value: string; change: (value: string) => void }> = {
                      title: { value: formTitleColor, change: setFormTitleColor },
                      subtitle: { value: formSubtitleColor, change: setFormSubtitleColor },
                      badge: { value: formBadgeTextColor, change: setFormBadgeTextColor },
                      cta: { value: formCtaTextColor, change: setFormCtaTextColor },
                      message: { value: messageColor, change: setMessageColor },
                    };
                    if (builderMode === "banner" && layer.startsWith("extra")) colors[layer] = {
                      value: formBannerLayers[layer as BannerLayerId].color || "#19375e",
                      change: (color) => handleBannerLayersChange({ ...formBannerLayers, [layer]: { ...formBannerLayers[layer as BannerLayerId], color } }),
                    };
                    if (builderMode !== "banner" && layer.startsWith("extra")) colors[layer] = {
                      value: overlayExtraLayers[layer as BannerLayerId].color || "#19375e",
                      change: (color) => { const id = layer as BannerLayerId; setOverlayExtraLayers((current) => ({ ...current, [id]: { ...current[id], color } })); },
                    };
                    const targets = selectedTextLayers.length ? selectedTextLayers : [layer];
                    const changeColor = (color: string) => {
                      for (const id of targets) colors[id]?.change(color);
                      const updateExtras = (current: BannerLayerLayout) => {
                        const next = { ...current };
                        for (const id of targets.filter((key) => key.startsWith("extra")) as BannerLayerId[]) next[id] = { ...next[id], color };
                        return next;
                      };
                      if (targets.some((id) => id.startsWith("extra"))) {
                        if (builderMode === "banner") setFormBannerLayers(updateExtras);
                        else setOverlayExtraLayers(updateExtras);
                      }
                    };
                    return <><SduiTypographyControls overlay={builderMode !== "banner" && !selectedTextLayers.length} layer={selectedTextLayers.length ? "All text layers" : layer} value={formTextStyles[layer] ?? {}}
                      onChange={(style) => setFormTextStyles((current) => ({ ...current, ...Object.fromEntries(targets.map((id) => [id, { ...current[id], ...style }])) }))} />
                      {colors[layer] && <SduiInspectorSection title="Text color" caption={layer}>
                        <FigmaColorControl label="Text color" value={colors[layer].value} onChange={changeColor} />
                      </SduiInspectorSection>}
                      {builderMode === "banner" && layer === "title" && <SduiInspectorSection title="Highlight" caption="Title">
                        <label className="sdui-toggle-control"><input type="checkbox" checked={formRichTextTitle} onChange={(event) => setFormRichTextTitle(event.target.checked)} />Highlight phrase</label>
                        {formRichTextTitle && <><SduiTextControl label="Phrase in title" value={formTitleAccentText} onChange={setFormTitleAccentText} />
                          <FigmaColorControl label="Highlight color" value={formTitleAccentColor} onChange={setFormTitleAccentColor} /></>}
                      </SduiInspectorSection>}
                    </>;
                  })()}

                  <details className="sdui-canvas-settings">
                    <summary>Canvas appearance &amp; motion</summary>
                  {/* 3. Fill (Solid / Linear / Radial) */}
                  <section className="banner-inspector-section" aria-label="Fill">
                    <div className="banner-inspector-section-head">
                      <h3>Fill</h3>
                      <span>Solid or gradient</span>
                    </div>

                    <label className="block text-[11px] font-semibold text-slate-600">Background fill
                      <div className="mt-1.5 grid grid-cols-3 overflow-hidden rounded-lg border border-slate-300 bg-white" role="group" aria-label="Background fill type">
                        {(["solid", "linear", "radial"] as const).map((kind) => (
                          <button
                            key={kind}
                            type="button"
                            aria-pressed={formBackgroundType === kind}
                            onClick={() => setFormBackgroundType(kind)}
                            className={`px-2 py-2 text-xs capitalize ${formBackgroundType === kind ? "bg-teal-700 font-semibold text-white" : "text-slate-600 hover:bg-slate-50"}`}
                          >
                            {kind}
                          </button>
                        ))}
                      </div>
                    </label>

                    <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3 sm:grid-cols-2">
                      <FigmaColorControl id="banner-background-color-text" label="Banner background color" value={formBackgroundColor} onChange={(value) => { setFormBackgroundColor(value); clearFormError("background"); }} />
                      {formBackgroundType !== "solid" && <>
                        <FigmaColorControl id="banner-background-color-end-text" label="Gradient end color" value={formBackgroundColorEnd} onChange={(value) => { setFormBackgroundColorEnd(value); clearFormError("backgroundEnd"); }} />
                        <FigmaGradientControls type={formBackgroundType} startColor={formBackgroundColor} endColor={formBackgroundColorEnd}
                          start={formGradientStopStart} end={formGradientStopEnd} angle={formGradientAngle} centerX={formGradientCenterX} centerY={formGradientCenterY}
                          onChange={(value) => {
                            if (value.start !== undefined) setFormGradientStopStart(value.start);
                            if (value.end !== undefined) setFormGradientStopEnd(value.end);
                            if (value.angle !== undefined) setFormGradientAngle(value.angle);
                            if (value.centerX !== undefined) setFormGradientCenterX(value.centerX);
                            if (value.centerY !== undefined) setFormGradientCenterY(value.centerY);
                          }} />
                        </>}
                    </div>
                  </section>

                  <BannerAppearanceControls value={formAppearance} onChange={setFormAppearance} />
                  {builderMode === "bottom_sheet" && <SduiInspectorSection title="Sheet size" caption="Height">
                    <SduiNumberControl label="Bottom sheet height" value={sheetHeightPercent} min={20} max={90} unit="%" auto onChange={setSheetHeightPercent} />
                    <button type="button" className="figma-reset" onClick={() => setSheetHeightPercent(0)}>Auto height</button>
                  </SduiInspectorSection>}

                  <SduiMotionControls preset={formAnimationPreset} duration={formAnimationDurationMs} delay={formAnimationDelayMs}
                    onPresetChange={setFormAnimationPreset} onDurationChange={setFormAnimationDurationMs} onDelayChange={setFormAnimationDelayMs} />
                  </details>

                  {/* 4. CTA & Destination */}
                  {(builderMode === "banner" ? selectedBannerLayer === "cta" : selectedOverlayText === "cta") && <section className="banner-inspector-section" aria-label="CTA and destination">
                    <div className="banner-inspector-section-head">
                      <h3>CTA &amp; Destination</h3>
                      <span>Buttons &amp; offers</span>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div className="flex min-w-0 flex-col gap-1.5">
                        <label htmlFor="banner-target-route" className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600">
                          CTA destination
                        </label>
                        <div className={`ui-control-no-ring relative flex h-10 w-full min-w-0 items-center rounded-xl border ${formErrors.route ? "border-rose-300" : "border-slate-200"} bg-white`}>
                          <select
                            id="banner-target-route"
                            aria-invalid={Boolean(formErrors.route)}
                            aria-describedby={formErrors.route ? "banner-route-error" : undefined}
                            value={formTargetRoute}
                            onChange={(e) => { setFormTargetRoute(e.target.value); if (builderMode !== "banner" && e.target.value && !formDetailTag) setFormDetailTag("Continue"); clearFormError("route"); }}
                            className="ui-control-no-ring h-full w-full min-w-0 cursor-pointer rounded-xl border-0 bg-transparent px-3 text-xs leading-normal text-slate-800 focus:outline-none focus:ring-0"
                          >
                            {builderMode !== "banner" && <option value="">No action</option>}
                            {bannerRoutes.filter((route) => builderMode === "banner" || /^\/(?:hair-test|products(?:\/[a-zA-Z0-9_-][a-zA-Z0-9._-]{0,127})?|videos|reviews|clinic-appointment)$/.test(route.path)).map((route) => (
                              <option key={route.path} value={route.path}>{`${route.label} · ${route.path}`}</option>
                            ))}
                          </select>
                        </div>
                        {formErrors.route ? (
                          <p id="banner-route-error" className="m-0 text-[11px] text-rose-700" role="alert">{formErrors.route}</p>
                        ) : bannerProductLoadError ? (
                          <p className="m-0 text-[11px] leading-snug text-slate-400">Product links are unavailable right now. You can still link to the shop or assessment.</p>
                        ) : null}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {builderMode === "banner" && <label className="block text-[11px] font-semibold text-slate-600 sm:col-span-2">CTA button position
                        <select value={formCtaPosition} onChange={(event) => { if (event.target.value !== "custom") applyCtaPosition(event.target.value as Exclude<typeof formCtaPosition, "custom">); }} className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white p-2 text-xs font-normal">
                          <option value="below_text">Below banner text</option>
                          <option value="bottom_left">Bottom left</option>
                          <option value="bottom_center">Bottom center</option>
                          <option value="bottom_right">Bottom right</option>
                          {formCtaPosition === "custom" && <option value="custom" disabled>Custom position</option>}
                        </select>
                      </label>}
                      <FigmaColorControl id="banner-cta-color-text" label="CTA button color" value={formCtaColor} onChange={(value) => { setFormCtaColor(value); clearFormError("ctaColor"); }} />
                      <FigmaColorControl id="banner-cta-text-color-text" label="CTA text color" value={formCtaTextColor} onChange={(value) => { setFormCtaTextColor(value); clearFormError("ctaTextColor"); }} />
                    </div>

                    {builderMode === "banner" && <><div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <FormInput
                        id="banner-secondary-cta-text"
                        type="text"
                        label="Secondary CTA (Web optional)"
                        placeholder="e.g. Shop Hair Care"
                        value={formSecondaryCtaLabel}
                        onChange={(e) => setFormSecondaryCtaLabel(e.target.value)}
                      />
                      <FormSelect
                        id="banner-secondary-target-route"
                        label="Secondary CTA destination"
                        value={formSecondaryActionUrl}
                        onChange={(e) => setFormSecondaryActionUrl(e.target.value)}
                        placeholder="None"
                        options={bannerRoutes.map((route) => ({ value: route.path, label: `${route.label} · ${route.path}` }))}
                      />
                    </div>

                    <div>
                      <label htmlFor="banner-coupon-code" className="mb-1 block text-[11px] font-semibold text-slate-600">Feature an existing coupon <span className="font-normal text-slate-400">(Commerce)</span></label>
                      <select id="banner-coupon-code" className="w-full rounded-lg border border-slate-300 bg-white p-2 text-xs" value={formOfferCode} onChange={(e) => setFormOfferCode(e.target.value)}>
                        <option value="">No offer attached</option>
                        {availableOffers.filter((offer) => offer.status === "Active").map((offer) => <option key={offer.id} value={offer.code}>{offer.code} · {offer.discountType === "percent" ? `${offer.discountValue}% off` : `₹${offer.discountValue} off`}</option>)}
                      </select>
                    </div>
                    </>}
                  </section>}

                  {/* 5. Publishing, Platforms & Schedule */}
                  <details className="sdui-canvas-settings">
                    <summary>Publishing &amp; schedule</summary>
                  <section className="banner-inspector-section" aria-label="Publishing, platforms and schedule">
                    <div className="banner-inspector-section-head">
                      <h3>Publishing &amp; Schedule</h3>
                      <span>Targets &amp; status</span>
                    </div>

                    <div className={`grid grid-cols-1 gap-3 ${scope === "home" ? "" : "sm:grid-cols-2"}`}>
                      {scope !== "home" && (
                        <FormSelect
                          id="content-category"
                          label={
                            <span className="flex w-full items-center justify-between gap-2">
                              <span>Category</span>
                              <button
                                type="button"
                                onClick={() => setIsCategoryModalOpen(true)}
                                className="text-[10px] font-semibold text-teal-700 hover:underline"
                              >
                                + New
                              </button>
                            </span>
                          }
                          value={formCategory}
                          onChange={(e) => setFormCategory(e.target.value)}
                          placeholder="No category selected"
                          options={categoryOptions.map((cat) => ({ value: cat, label: cat }))}
                        />
                      )}
                      {builderMode === "banner" && <FormSelect
                        id="content-publishing-status"
                        label={scope === "home" ? builderMode === "banner" ? "Banner status" : "Overlay status" : "Publishing Status"}
                        value={builderMode !== "banner" && scope === "home" ? "Draft" : formStatus}
                        disabled={builderMode !== "banner" && scope === "home"}
                        onChange={(e) => setFormStatus(e.target.value as Status)}
                        options={[
                          { value: "Published", label: `Published${!canPublish ? " · Doctor only" : ""}`, disabled: !canPublish },
                          { value: "Draft", label: "Draft" },
                          { value: "Review", label: "In Review" },
                          { value: "Inactive", label: "Inactive" },
                        ]}
                      />}
                    </div>

                    <fieldset aria-invalid={Boolean(formErrors.platforms)} aria-describedby={formErrors.platforms ? "banner-platforms-error" : undefined}>
                      <legend className="mb-1 text-[11px] font-semibold text-slate-600">Show on</legend>
                      <div className="flex flex-wrap gap-4">
                        {(["web", "android", "ios"] as const).filter((platform) => builderMode === "banner" || platform !== "web").map((platform) => (
                          <label key={platform} className="flex items-center gap-2 text-xs text-slate-700">
                            <input id={`banner-platform-${platform}`} type="checkbox" checked={formPlatforms.includes(platform)} onChange={(event) => { clearFormError("platforms"); clearFormError("overlayPlatforms"); setFormPlatforms((current) => event.target.checked ? [...current, platform] : current.filter((value) => value !== platform)); }} />
                            {platform === "web" ? "Web" : platform === "android" ? "Android" : "iOS"}
                          </label>
                        ))}
                      </div>
                      {formErrors.overlayPlatforms && <p role="alert" className="text-rose-700">{formErrors.overlayPlatforms}</p>}
                      {formErrors.platforms && <p id="banner-platforms-error" className="mt-1 text-[11px] text-rose-700" role="alert">{formErrors.platforms}</p>}
                    </fieldset>

                    {scope === "home" && builderMode !== "banner" && <details open className="rounded-xl border border-slate-200 p-3">
                      <summary className="cursor-pointer text-xs font-semibold text-slate-700">Overlay behavior</summary>
                      <fieldset className="mt-3 space-y-3">
                      <label className="block text-xs">Trigger
                        <select className="mt-1 w-full rounded-lg border border-slate-300 p-2" value={overlayTrigger} onChange={(e) => setOverlayTrigger(e.target.value as typeof overlayTrigger)}>
                          <option value="home_entry">Home screen entry</option><option value="app_event">Named app event</option>
                        </select>
                      </label>
                      {overlayTrigger === "app_event" && (
                        <div className="space-y-2">
                          <label className="block text-xs">Event preset
                            <select
                              className="mt-1 w-full rounded-lg border border-slate-300 p-2"
                              value={OVERLAY_EVENT_PRESETS.some((p) => p.value === overlayEvent) ? overlayEvent : ""}
                              onChange={(e) => { if (e.target.value) setOverlayEvent(e.target.value); }}
                            >
                              <option value="">Custom event key…</option>
                              {OVERLAY_EVENT_PRESETS.map((preset) => (
                                <option key={preset.value} value={preset.value}>{preset.label}</option>
                              ))}
                            </select>
                          </label>
                          <label className="block text-xs">Event key
                            <input id="overlay-event-key" aria-invalid={Boolean(formErrors.overlayEvent)} className="mt-1 w-full rounded-lg border border-slate-300 p-2" value={overlayEvent} placeholder="assessment.completed" onChange={(e) => { setOverlayEvent(e.target.value); clearFormError("overlayEvent"); }} />
                            {formErrors.overlayEvent && <span role="alert" className="text-rose-700">{formErrors.overlayEvent}</span>}
                          </label>
                        </div>
                      )}
                      <label className="block text-xs">Frequency
                        <select className="mt-1 w-full rounded-lg border border-slate-300 p-2" value={overlayFrequency} onChange={(e) => setOverlayFrequency(e.target.value as typeof overlayFrequency)}>
                          <option value="session">Once per session</option><option value="daily">Once per day</option>
                        </select>
                      </label>
                      <label className="block text-xs">Target audience
                        <select className="mt-1 w-full rounded-lg border border-slate-300 p-2" value={overlayAudience} onChange={(e) => setOverlayAudience(e.target.value as typeof overlayAudience)}>
                          <option value="all">All patients</option>
                          <option value="assessment_pending">Assessment pending</option>
                          <option value="assessment_completed">Assessment completed</option>
                          <option value="no_orders">No orders placed yet</option>
                        </select>
                      </label>
                      <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={overlayDismissible} onChange={(e) => setOverlayDismissible(e.target.checked)} /> Allow tap-outside dismissal</label>
                      <p className="text-xs text-slate-500">Overlays use a hosted image URL and are saved to the home layout draft.</p>
                      </fieldset>
                    </details>}

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label htmlFor="banner-starts-at" className="mb-1 block text-[11px] font-semibold text-slate-600">Show from (UTC)</label>
                        <input id="banner-starts-at" type="datetime-local" step={1} className="w-full rounded-lg border border-slate-300 p-2 text-xs" value={formStartsAt} onChange={(e) => setFormStartsAt(e.target.value)} />
                      </div>
                      <div>
                        <label htmlFor="banner-ends-at" className="mb-1 block text-[11px] font-semibold text-slate-600">Hide at (UTC)</label>
                        <input id="banner-ends-at" type="datetime-local" step={1} aria-invalid={Boolean(formErrors.date)} aria-describedby={formErrors.date ? "banner-date-error" : undefined} className="w-full rounded-lg border border-slate-300 p-2 text-xs" value={formEndsAt} onChange={(e) => { setFormEndsAt(e.target.value); clearFormError("date"); }} />
                        {formErrors.date && <p id="banner-date-error" className="mt-1 text-[11px] text-rose-700" role="alert">{formErrors.date}</p>}
                      </div>
                    </div>

                    {builderMode === "banner" && <label className="block text-[11px] font-semibold text-slate-600">Banner order
                      <input aria-label="Banner display order" type="number" min={0} max={10000} value={formSortOrder} onChange={(event) => setFormSortOrder(Math.max(0, Math.min(10000, Number(event.target.value) || 0)))} className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white p-2 text-xs font-normal" />
                    </label>}
                  </section>
                  </details>
                </div>
              )}
            </div>
          </div>
          </div>
        </Modal>
      )}

      {deleteTarget && (
        <Modal
          title={`Permanently delete ${deleteTarget.kind === "videos" ? "video" : deleteTarget.kind === "reviews" ? "patient review" : "banner"}?`}
          description={
            deleteTarget.kind === "videos"
              ? "This will completely delete this video record from the Dr. Hair database and remove it from patient home and reels feeds. This action cannot be undone."
              : "Please confirm before deleting this item from the app content library. This action cannot be undone."
          }
          submitLabel={isDeletingItem ? "Deleting from database…" : "Delete permanently"}
          submitDisabled={isDeletingItem}
          submitVariant="danger"
          onClose={() => !isDeletingItem && setDeleteTarget(null)}
          onSubmit={confirmDeleteItem}
        >
          <div className="space-y-2 rounded-xl border border-rose-200 bg-rose-50/80 p-3.5 text-xs text-rose-950">
            <div className="flex items-center gap-2 text-rose-700 font-semibold">
              <AlertTriangle size={15} />
              <span>Warning: Irreversible Database Deletion</span>
            </div>
            <p className="font-semibold text-slate-800">{deleteTarget.title}</p>
            <p className="leading-5 text-slate-600">
              {deleteTarget.kind === "videos"
                ? "The video document will be permanently removed from the MongoDB database via the admin API. Mobile apps requesting this video will no longer receive it in their feed."
                : "The item will be removed from this content list immediately."}
            </p>
          </div>
        </Modal>
      )}
      {videoToPreview && (() => {
        const ytId = extractYouTubeId(videoToPreview.videoUrl || "");
        return (
          <Modal
            title={videoToPreview.title}
            description={`${videoToPreview.category} · ${videoToPreview.placement === "both" ? "Home + Reels" : videoToPreview.placement === "home" ? "Home screen" : "Reels"} · ${videoToPreview.duration}`}
            className="max-w-3xl"
            hideFooter
            onClose={() => setVideoToPreview(null)}
            onSubmit={() => setVideoToPreview(null)}
          >
            <div className="space-y-3">
              <div className="relative aspect-video w-full overflow-hidden rounded-xl bg-slate-950">
                {ytId ? (
                  <iframe
                    src={`https://www.youtube.com/embed/${encodeURIComponent(ytId)}?autoplay=1&rel=0`}
                    title={videoToPreview.title}
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                    className="h-full w-full border-0"
                  />
                ) : videoToPreview.videoUrl ? (
                  <video
                    src={videoToPreview.videoUrl}
                    poster={videoToPreview.thumbnail || undefined}
                    controls
                    autoPlay
                    className="h-full w-full object-contain"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-xs text-slate-400">
                    Video source unavailable
                  </div>
                )}
              </div>
              {videoToPreview.caption && (
                <p className="m-0 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs leading-relaxed text-slate-600">
                  {videoToPreview.caption}
                </p>
              )}
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                <div className="flex items-center gap-2">
                  <StatusPill status={videoToPreview.status} />
                  <span>{(Number(videoToPreview.views) || 0).toLocaleString()} views · {(Number(videoToPreview.likes) || 0).toLocaleString()} likes</span>
                </div>
                {canEdit && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="small"
                    icon={<Pencil size={12} />}
                    onClick={() => {
                      const target = videoToPreview;
                      setVideoToPreview(null);
                      openEditModal(target);
                    }}
                  >
                    Edit video
                  </Button>
                )}
              </div>
            </div>
          </Modal>
        );
      })()}
      <FullSizeImageViewer image={imageToView} onClose={() => setImageToView(null)} />
    </div>
  );
}
