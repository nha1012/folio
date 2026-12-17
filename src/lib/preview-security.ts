export function buildPreviewCsp(allowExternalNetwork: boolean): string {
  if (allowExternalNetwork) {
    return [
      "default-src 'self' https: data: blob:",
      "script-src 'unsafe-inline' 'unsafe-eval' https: data: blob:",
      "style-src 'unsafe-inline' https: data: blob:",
      "img-src https: data: blob:",
      "font-src https: data: blob:",
      "media-src https: data: blob:",
      "connect-src https:",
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
 * Sandbox attribute value: deliberately omits `allow-same-origin` so the iframe
 * runs in a unique opaque origin (`null`) and cannot access parent DOM, cookies,
 * localStorage, or authenticated app APIs.
 */
export const PREVIEW_IFRAME_SANDBOX =
  "allow-scripts allow-forms allow-modals allow-popups allow-downloads";
