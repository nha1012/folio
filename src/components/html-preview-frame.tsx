"use client";

import * as React from "react";
import {
  buildSandboxedSrcDoc,
  PREVIEW_CROSS_ORIGIN_SANDBOX,
  PREVIEW_IFRAME_SANDBOX,
} from "@/lib/preview-security";
import { cn } from "@/lib/utils";

export type ViewportMode = "desktop" | "tablet" | "mobile";

interface HtmlPreviewFrameProps {
  htmlContent: string;
  allowExternalNetwork: boolean;
  viewport: ViewportMode;
  previewOrigin?: string | null;
  previewToken?: string;
  useRemoteOrigin?: boolean;
  className?: string;
  pointerEventsNone?: boolean;
}

export function HtmlPreviewFrame({
  htmlContent,
  allowExternalNetwork,
  viewport,
  previewOrigin,
  previewToken,
  useRemoteOrigin = false,
  className,
  pointerEventsNone = false,
}: HtmlPreviewFrameProps) {
  const srcDoc = React.useMemo(
    () => buildSandboxedSrcDoc(htmlContent, allowExternalNetwork),
    [htmlContent, allowExternalNetwork]
  );

  const remoteSrc =
    useRemoteOrigin && previewOrigin && previewToken
      ? `${previewOrigin.replace(/\/$/, "")}/preview/${previewToken}`
      : null;

  const isVerifiedCrossOrigin = React.useMemo(() => {
    if (!remoteSrc || typeof window === "undefined") return false;
    try {
      return new URL(remoteSrc).origin !== window.location.origin;
    } catch {
      return false;
    }
  }, [remoteSrc]);

  const sandboxAttr = isVerifiedCrossOrigin
    ? PREVIEW_CROSS_ORIGIN_SANDBOX
    : PREVIEW_IFRAME_SANDBOX;

  if (viewport === "desktop") {
    return (
      <div className={cn("relative h-full w-full bg-white", className)}>
        <iframe
          key={remoteSrc ? `remote-${remoteSrc}` : `local-${allowExternalNetwork}`}
          title="HTML Document Preview"
          sandbox={sandboxAttr}
          referrerPolicy="no-referrer"
          src={remoteSrc || undefined}
          srcDoc={remoteSrc ? undefined : srcDoc}
          className={cn(
            "h-full w-full border-0 bg-white",
            pointerEventsNone && "pointer-events-none"
          )}
        />
      </div>
    );
  }

  const targetWidth = viewport === "tablet" ? 768 : 375;

  return (
    <div
      className={cn(
        "flex h-full w-full items-stretch justify-center overflow-auto bg-[var(--bg-subtle)] p-4",
        className
      )}
    >
      <div
        style={{ width: targetWidth }}
        className="h-full max-w-full shrink-0 overflow-hidden rounded-[6px] border border-[var(--border-default)] bg-white shadow-[var(--shadow-sm)]"
      >
        <iframe
          key={remoteSrc ? `remote-${remoteSrc}` : `local-${allowExternalNetwork}`}
          title="HTML Document Preview"
          sandbox={sandboxAttr}
          referrerPolicy="no-referrer"
          src={remoteSrc || undefined}
          srcDoc={remoteSrc ? undefined : srcDoc}
          className={cn(
            "h-full w-full border-0 bg-white",
            pointerEventsNone && "pointer-events-none"
          )}
        />
      </div>
    </div>
  );
}
