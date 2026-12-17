export function buildPreviewCsp(allowExternalNetwork: boolean): string {
  if (allowExternalNetwork) {
    return [
      "default-src 'self' https: data: blob:",
      "script-src 'unsafe-inline' 'unsafe-eval' https: data: blob:",
      "style-src 'unsafe-inline' https: data: blob:",
      "img-src https: data: blob:",
      "font-src https: data: blob:",
      "media-src https: data: blob:",
      "connect-src https: data: blob:",
      "worker-src blob: data:",
      "object-src 'none'",
      "base-uri 'none'",
    ].join("; ");
  }

  return [
    "default-src 'none'",
    "script-src 'unsafe-inline' 'unsafe-eval' data: blob:",
    "style-src 'unsafe-inline' data: blob:",
    "img-src data: blob:",
    "font-src data: blob:",
    "media-src data: blob:",
    "connect-src 'none'",
    "frame-src 'none'",
    "object-src 'none'",
    "base-uri 'none'",
  ].join("; ");
}

/**
 * Injects a runtime-only Content-Security-Policy <meta> tag into HTML for srcDoc previews
 * without ever modifying the stored HTML source in SQLite.
 */
export function buildSandboxedSrcDoc(
  rawHtml: string,
  allowExternalNetwork: boolean
): string {
  const csp = buildPreviewCsp(allowExternalNetwork).replace(/"/g, "&quot;");
  const metaTag = `<meta http-equiv="Content-Security-Policy" content="${csp}">`;

  if (/<head[\s>]/i.test(rawHtml)) {
    return rawHtml.replace(/<head([^>]*)>/i, `<head$1>${metaTag}`);
  }
  if (/<html[\s>]/i.test(rawHtml)) {
    return rawHtml.replace(/<html([^>]*)>/i, `<html$1><head>${metaTag}</head>`);
  }
  return `<!DOCTYPE html><html><head>${metaTag}</head><body>${rawHtml}</body></html>`;
}

/**
 * Detects whether an HTML document references external HTTPS scripts, stylesheets, or fonts
 * (e.g., Tailwind CDN, Chart.js, Google Fonts) that are blocked in strict Isolated mode.
 */
export function detectExternalResources(html: string): boolean {
  return (
    /<script[^>]+src\s*=\s*["']https?:\/\//i.test(html) ||
    /<link[^>]+href\s*=\s*["']https?:\/\//i.test(html) ||
    /@import\s+(?:url\()?["']?https?:\/\//i.test(html)
  );
}

/**
 * Sandbox attribute for same-origin srcDoc previews: deliberately omits `allow-same-origin`
 * so the iframe runs in a unique opaque origin (`null`) and cannot access parent DOM,
 * cookies, localStorage, or authenticated app APIs.
 */
export const PREVIEW_IFRAME_SANDBOX =
  "allow-scripts allow-forms allow-modals allow-popups allow-downloads";

/**
 * Sandbox attribute ONLY for verified cross-origin preview servers (e.g. preview-folio.*),
 * where browser Same-Origin Policy already isolates parent DOM, cookies, and Folio APIs,
 * while allowing CDN libraries (Tailwind Play CDN, Chart.js, fonts) to work cleanly.
 */
export const PREVIEW_CROSS_ORIGIN_SANDBOX =
  "allow-scripts allow-same-origin allow-forms allow-modals allow-popups allow-downloads";
