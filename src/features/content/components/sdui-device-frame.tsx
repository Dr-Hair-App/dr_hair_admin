import type { ReactNode } from "react";
import { BatteryFull, Bell, Menu, Signal, Wifi } from "lucide-react";

export function SduiDeviceFrame({ device, hero, mode, children }: {
  device: "mobile" | "tablet" | "web"; hero: boolean;
  mode: "banner" | "dialog" | "bottom_sheet"; children: ReactNode;
}) {
  return <div className={`banner-device-frame banner-device-frame--${device === "web" ? "web-canvas" : device} sdui-device-frame--${mode}`}>
    {device === "web" ? <div className="banner-web-navbar"><strong className="banner-web-brand">Dr.Hair</strong><div className="banner-web-navlinks"><span className="is-active">Home</span><span>Products</span><span>Reviews</span></div></div> : <>
      <div className="banner-device-notch" />
      <div className="banner-device-status"><span>9:41</span><span className="inline-flex items-center gap-1" aria-label="Signal, Wi-Fi, and battery"><Signal size={9} /><Wifi size={9} /><BatteryFull size={11} /></span></div>
      <div className="banner-device-appbar"><Menu size={17} className="banner-device-menu" aria-hidden="true" /><strong>Dr. Hair</strong><Bell size={16} className="banner-device-bell" aria-hidden="true" /></div>
    </>}
    {children}
    {hero ? <div className="banner-device-below"><span /><span /><span /></div> : <div className="banner-device-below banner-device-below--card"><span /><span /></div>}
  </div>;
}
