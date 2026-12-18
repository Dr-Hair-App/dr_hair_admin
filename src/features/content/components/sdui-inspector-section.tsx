import type { ReactNode } from "react";

export function SduiInspectorSection({ title, caption, children }: {
  title: string;
  caption: string;
  children: ReactNode;
}) {
  return <section className="banner-inspector-section" aria-label={title}>
    <div className="banner-inspector-section-head"><h3>{title}</h3><span>{caption}</span></div>
    {children}
  </section>;
}
