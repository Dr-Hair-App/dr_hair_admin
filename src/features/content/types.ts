import type { Status } from "../shared/types";
import type { AppDestination } from "./lib/app-destinations";

export type ContentTab = "videos" | "reviews" | "banners";
export type BannerLayerId = "image" | "badge" | "title" | "subtitle" | "cta" | "extra1" | "extra2" | "extra3";
export type BannerLayerLayout = Record<BannerLayerId, {
  x: number;
  y: number;
  width: number;
  height: number;
  z: number;
  visible: boolean;
  fit?: "cover" | "contain";
  kind?: "text" | "image";
  text?: string;
  color?: string;
  src?: string;
}>;
export interface ContentMediaAssets {
  originalUrl: string;
  originalPublicId: string;
  variants: { url: string; publicId: string; format: string; bytes: number }[];
  processingStatus: string;
}

export interface VideoContentItem {
  id: string;
  title: string;
  category: string;
  duration: string;
  views: number;
  likes: number;
  creatorName: string;
  thumbnail: string;
  videoUrl?: string;
  provider?: "youtube";
  publicId?: string;
  placement?: "home" | "reels" | "both";
  apiManaged?: boolean;
  caption: string;
  treatmentTag: string;
  status: Status;
  updated: string;
}

export interface ReviewContentItem {
  id: string;
  patientName: string;
  rating: number; // 1 to 5
  category: string;
  treatment: string;
  duration: string;
  comment: string;
  avatar: string;
  mediaAssets?: ContentMediaAssets;
  verified: boolean;
  consentVerified?: boolean;
  status: Status;
  updated: string;
}

export interface BannerContentItem {
  typography?: import("./lib/sdui-typography").SduiTextStyles;
  appearance?: import("./lib/banner-appearance").BannerAppearance;
  id: string;
  title: string;
  subtitle: string;
  category: string;
  badge?: string;
  imageUrl: string;
  mediaAssets?: ContentMediaAssets;
  ctaText: string;
  targetRoute: string;
  destination?: AppDestination;
  featuredOfferCode?: string;
  startsAt?: string;
  endsAt?: string;
  placement?: "Home hero" | "Home card";
  platforms?: ("web" | "android" | "ios")[];
  backgroundColor?: string;
  backgroundType?: "solid" | "linear" | "radial";
  backgroundColorEnd?: string;
  gradientAngle?: number;
  gradientStopStart?: number;
  gradientStopEnd?: number;
  gradientCenterX?: number;
  gradientCenterY?: number;
  contentAlignment?: "left" | "center" | "right";
  ctaPosition?: "below_text" | "bottom_left" | "bottom_center" | "bottom_right" | "custom";
  richTextTitle?: boolean;
  titleColor?: string;
  titleAccentText?: string;
  titleAccentColor?: string;
  subtitleColor?: string;
  badgeColor?: string;
  badgeTextColor?: string;
  ctaColor?: string;
  ctaTextColor?: string;
  secondaryCtaLabel?: string;
  secondaryActionUrl?: string;
  trustTitle?: string;
  trustSubtitle?: string;
  sortOrder?: number;
  heightPercent?: number;
  layers?: BannerLayerLayout;
  animationPreset?: "none" | "fade" | "slide_up" | "scale" | "fade_slide";
  animationDurationMs?: number;
  animationDelayMs?: number;
  status: Status;
  updated: string;
}

