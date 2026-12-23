"use client";

import * as React from "react";
import {
  Archive,
  Bookmark,
  Check,
  ExternalLink,
  FilePlus2,
  Globe,
  LayoutGrid,
  List as ListIcon,
  Loader2,
  PanelLeftOpen,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Sparkles,
  Star,
  StickyNote,
  Trash2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn, formatRelativeDate } from "@/lib/utils";
import type {
  KarakeepBookmark,
  KarakeepList,
  KarakeepTag,
} from "@/lib/karakeep";

interface KarakeepLibraryProps {
  sidebarCollapsed: boolean;
  onExpandSidebar: () => void;
  workspaceId: string | null;
  onOpenKarakeepSettings: () => void;
  onConvertedToNote: (docId: string) => void;
}

type StatusFilter = "all" | "favourited" | "archived";

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function getHostname(url?: string): string {
  if (!url) return "";
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

function getBookmarkTitle(bm: KarakeepBookmark): string {
  return (
    bm.title?.trim() ||
    bm.content.title?.trim() ||
    bm.content.fileName?.trim() ||
    bm.content.url ||
    (bm.content.text ? bm.content.text.slice(0, 72) : "Untitled bookmark")
  );
}

function getBookmarkThumbnail(bm: KarakeepBookmark): string | null {
  if (bm.content.imageAssetId) {
    return `/api/karakeep/assets/${encodeURIComponent(bm.content.imageAssetId)}`;
  }
  if (bm.content.screenshotAssetId) {
    return `/api/karakeep/assets/${encodeURIComponent(bm.content.screenshotAssetId)}`;
  }
  if (
    bm.content.type === "asset" &&
    bm.content.assetType === "image" &&
    bm.content.assetId
  ) {
    return `/api/karakeep/assets/${encodeURIComponent(bm.content.assetId)}`;
  }
  if (bm.content.imageUrl) {
    return bm.content.imageUrl;
  }
  return null;
}

function buildNoteHtmlFromBookmark(bm: KarakeepBookmark): string {
  const title = getBookmarkTitle(bm);
  const url = bm.content.url;
  const description = bm.content.description;
  const summary = bm.summary;
  const note = bm.note;
  const rawText = bm.content.text;
  const crawledHtml = bm.content.htmlContent;
  const tagsHtml =
    bm.tags?.length > 0
      ? `<div class="tags">${bm.tags
          .map((t) => `<span class="tag">#${escapeHtml(t.name)}</span>`)
          .join("")}</div>`
      : "";

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(title)}</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; line-height: 1.65; max-width: 760px; margin: 2rem auto; padding: 0 1.25rem; color: #18181b; }
    h1 { font-size: 1.75rem; line-height: 1.25; margin-bottom: 0.5rem; }
    .meta { font-size: 0.875rem; color: #52525b; margin-bottom: 1.25rem; }
    .meta a { color: #4f46e5; text-decoration: none; }
    .meta a:hover { text-decoration: underline; }
    .tags { display: flex; flex-wrap: wrap; gap: 0.4rem; margin-bottom: 1.25rem; }
    .tag { font-size: 0.75rem; background: #f4f4f5; color: #3f3f46; padding: 0.15rem 0.5rem; border-radius: 999px; }
    .callout { background: #f8fafc; border-left: 3px solid #6366f1; padding: 0.85rem 1rem; border-radius: 6px; margin: 1rem 0; }
    .callout-title { font-size: 0.75rem; font-weight: 600; text-transform: uppercase; letter-spacing: 0.04em; color: #4f46e5; margin-bottom: 0.35rem; }
    img { max-width: 100%; height: auto; border-radius: 8px; }
    pre { overflow-x: auto; background: #f4f4f5; padding: 0.85rem; border-radius: 6px; }
  </style>
</head>
<body>
  <h1>${escapeHtml(title)}</h1>
  <div class="meta">
    ${url ? `Source: <a href="${escapeHtml(url)}" target="_blank" rel="noreferrer">${escapeHtml(url)}</a> · ` : ""}
    Saved from Karakeep (${new Date(bm.createdAt).toLocaleDateString()})
  </div>
  ${tagsHtml}
  ${
    summary
      ? `<div class="callout"><div class="callout-title">AI Summary</div><p>${escapeHtml(summary)}</p></div>`
      : ""
  }
  ${
    note
      ? `<div class="callout"><div class="callout-title">Personal Note</div><p>${escapeHtml(note)}</p></div>`
      : ""
  }
  ${description && !crawledHtml ? `<p>${escapeHtml(description)}</p>` : ""}
  ${rawText ? `<p>${escapeHtml(rawText).replace(/\n/g, "<br/>")}</p>` : ""}
  ${crawledHtml ? `<hr /><article>${crawledHtml}</article>` : ""}
</body>
</html>`;
}

export function KarakeepLibrary({
  sidebarCollapsed,
  onExpandSidebar,
  workspaceId,
  onOpenKarakeepSettings,
  onConvertedToNote,
}: KarakeepLibraryProps) {
  const [configured, setConfigured] = React.useState<boolean | null>(null);
  const [baseUrl, setBaseUrl] = React.useState<string>("");
  const [bookmarks, setBookmarks] = React.useState<KarakeepBookmark[]>([]);
  const [nextCursor, setNextCursor] = React.useState<string | null>(null);
  const [tags, setTags] = React.useState<KarakeepTag[]>([]);
  const [lists, setLists] = React.useState<KarakeepList[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [loadingMore, setLoadingMore] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  // Filters & search
  const [statusFilter, setStatusFilter] = React.useState<StatusFilter>("all");
  const [selectedTagId, setSelectedTagId] = React.useState<string>("");
  const [selectedListId, setSelectedListId] = React.useState<string>("");
  const [searchInput, setSearchInput] = React.useState("");
  const [activeQuery, setActiveQuery] = React.useState("");
  const [viewMode, setViewMode] = React.useState<"grid" | "list">("grid");

  // Quick add
  const [showAddBar, setShowAddBar] = React.useState(false);
  const [quickInput, setQuickInput] = React.useState("");
  const [adding, setAdding] = React.useState(false);
  const [crawlingIds, setCrawlingIds] = React.useState<Set<string>>(() => new Set());
  const [convertingId, setConvertingId] = React.useState<string | null>(null);

  // Reader modal
  const [readerBm, setReaderBm] = React.useState<KarakeepBookmark | null>(null);
  const [loadingReader, setLoadingReader] = React.useState(false);
  const [noteDraft, setNoteDraft] = React.useState("");
  const [savingNote, setSavingNote] = React.useState(false);
  const [noteSaved, setNoteSaved] = React.useState(false);

  const fetchBookmarks = React.useCallback(
    async (opts?: { cursor?: string; append?: boolean; includeMeta?: boolean }) => {
      const isAppend = Boolean(opts?.append && opts?.cursor);
      if (isAppend) setLoadingMore(true);
      else setLoading(true);
      setError(null);

      try {
        const params = new URLSearchParams({ limit: "30" });
        if (opts?.includeMeta) params.set("includeMeta", "true");
        if (opts?.cursor) params.set("cursor", opts.cursor);
        if (activeQuery) {
          params.set("q", activeQuery);
        } else if (selectedTagId) {
          params.set("tagId", selectedTagId);
        } else if (selectedListId) {
          params.set("listId", selectedListId);
        } else if (statusFilter === "favourited") {
          params.set("favourited", "true");
        } else if (statusFilter === "archived") {
          params.set("archived", "true");
        } else {
          params.set("archived", "false");
        }

        const res = await fetch(`/api/karakeep/bookmarks?${params.toString()}`);
        const data = await res.json();

        if (!res.ok) {
          setConfigured(data.configured ?? true);
          setError(data.error || "Failed to load bookmarks.");
          return;
        }

        setConfigured(Boolean(data.configured));
        if (data.baseUrl) setBaseUrl(data.baseUrl);
        if (data.tags) setTags(data.tags);
        if (data.lists) setLists(data.lists);
        setNextCursor(data.nextCursor ?? null);
        setBookmarks((prev) =>
          isAppend ? [...prev, ...(data.bookmarks || [])] : data.bookmarks || []
        );
      } catch {
        setError("Network error while contacting Folio server.");
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [activeQuery, selectedTagId, selectedListId, statusFilter]
  );

  React.useEffect(() => {
    fetchBookmarks({ includeMeta: true });
  }, [fetchBookmarks]);

  const pollBookmarkRefresh = React.useCallback((id: string) => {
    setCrawlingIds((prev) => new Set(prev).add(id));
    const refreshOnce = async (isFinal: boolean) => {
      try {
        const res = await fetch(`/api/karakeep/bookmarks/${encodeURIComponent(id)}`);
        if (res.ok) {
          const data = await res.json();
          if (data.bookmark) {
            setBookmarks((prev) =>
              prev.map((item) => (item.id === id ? data.bookmark : item))
            );
          }
        }
      } finally {
        if (isFinal) {
          setCrawlingIds((prev) => {
            const next = new Set(prev);
            next.delete(id);
            return next;
          });
        }
      }
    };
    setTimeout(() => refreshOnce(false), 4000);
    setTimeout(() => refreshOnce(true), 9000);
  }, []);

  const handleQuickAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = quickInput.trim();
    if (!raw) return;
    setAdding(true);
    setError(null);
    try {
      const isUrl = /^https?:\/\//i.test(raw);
      const res = await fetch("/api/karakeep/bookmarks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          isUrl ? { type: "link", url: raw } : { type: "text", text: raw }
        ),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to save bookmark.");
      } else {
        setQuickInput("");
        setShowAddBar(false);
        if (data.bookmark) {
          setBookmarks((prev) => [data.bookmark, ...prev]);
          if (isUrl && data.bookmark.id) {
            pollBookmarkRefresh(data.bookmark.id);
          }
        } else {
          fetchBookmarks({ includeMeta: true });
        }
      }
    } finally {
      setAdding(false);
    }
  };

  const openReader = async (bm: KarakeepBookmark) => {
    setReaderBm(bm);
    setNoteDraft(bm.note || "");
    setNoteSaved(false);
    setLoadingReader(true);
    try {
      const res = await fetch(`/api/karakeep/bookmarks/${encodeURIComponent(bm.id)}`);
      if (res.ok) {
        const data = await res.json();
        if (data.bookmark) {
          setReaderBm(data.bookmark);
          setNoteDraft(data.bookmark.note || "");
        }
      }
    } finally {
      setLoadingReader(false);
    }
  };

  const handleSaveNote = async () => {
    if (!readerBm) return;
    setSavingNote(true);
    setNoteSaved(false);
    try {
      const res = await fetch(
        `/api/karakeep/bookmarks/${encodeURIComponent(readerBm.id)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ note: noteDraft }),
        }
      );
      if (res.ok) {
        setReaderBm((prev) => (prev ? { ...prev, note: noteDraft } : null));
        setBookmarks((prev) =>
          prev.map((item) =>
            item.id === readerBm.id ? { ...item, note: noteDraft } : item
          )
        );
        setNoteSaved(true);
        setTimeout(() => setNoteSaved(false), 1800);
      }
    } finally {
      setSavingNote(false);
    }
  };

  const handleToggleFav = async (bm: KarakeepBookmark) => {
    const next = !bm.favourited;
    setBookmarks((prev) =>
      prev.map((item) => (item.id === bm.id ? { ...item, favourited: next } : item))
    );
    if (readerBm?.id === bm.id) {
      setReaderBm((prev) => (prev ? { ...prev, favourited: next } : null));
    }
    await fetch(`/api/karakeep/bookmarks/${encodeURIComponent(bm.id)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ favourited: next }),
    });
  };

  const handleToggleArchive = async (bm: KarakeepBookmark) => {
    const next = !bm.archived;
    setBookmarks((prev) => prev.filter((item) => item.id !== bm.id));
    if (readerBm?.id === bm.id) setReaderBm(null);
    await fetch(`/api/karakeep/bookmarks/${encodeURIComponent(bm.id)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ archived: next }),
    });
  };

  const handleDelete = async (bm: KarakeepBookmark) => {
    setBookmarks((prev) => prev.filter((item) => item.id !== bm.id));
    if (readerBm?.id === bm.id) setReaderBm(null);
    await fetch(`/api/karakeep/bookmarks/${encodeURIComponent(bm.id)}`, {
      method: "DELETE",
    });
  };

  const handleConvertToNote = async (bm: KarakeepBookmark) => {
    if (!workspaceId) return;
    setConvertingId(bm.id);
    try {
      let fullBm = bm;
      if (!bm.content.htmlContent) {
        const detailRes = await fetch(
          `/api/karakeep/bookmarks/${encodeURIComponent(bm.id)}`
        );
        if (detailRes.ok) {
          const detailData = await detailRes.json();
          if (detailData.bookmark) fullBm = detailData.bookmark;
        }
      }

      const title = getBookmarkTitle(fullBm);
      const htmlContent = buildNoteHtmlFromBookmark(fullBm);
      const tagNames = (fullBm.tags || []).map((t) => t.name).slice(0, 8);

      const res = await fetch("/api/documents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workspaceId,
          title,
          htmlContent,
          tagNames,
          skipKarakeepSync: true,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.document?.id) {
          setReaderBm(null);
          onConvertedToNote(data.document.id);
        }
      }
    } finally {
      setConvertingId(null);
    }
  };

  return (
    <div className="flex min-w-0 flex-1 flex-col bg-[var(--bg-app)]">
      {/* Compact Top Bar */}
      <div className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-4">
        <div className="flex min-w-0 items-center gap-2">
          {sidebarCollapsed && (
            <button
              type="button"
              onClick={onExpandSidebar}
              title="Expand sidebar (⌘\)"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <PanelLeftOpen className="h-4 w-4" />
            </button>
          )}
          <Bookmark className="h-4 w-4 shrink-0 text-[var(--accent)]" />
          <h1 className="truncate text-[14px] font-semibold text-[var(--text-primary)]">
            Bookmarks
          </h1>
        </div>

        <div className="flex items-center gap-1.5">
          {configured && (
            <>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setActiveQuery(searchInput.trim());
                }}
                className="relative hidden sm:flex w-52 items-center"
              >
                <Search className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-[var(--text-muted)]" />
                <Input
                  value={searchInput}
                  onChange={(e) => {
                    setSearchInput(e.target.value);
                    if (!e.target.value.trim() && activeQuery) {
                      setActiveQuery("");
                    }
                  }}
                  placeholder="Search..."
                  className="h-7 pl-8 text-[12px]"
                />
              </form>

              <Button
                size="xs"
                variant={showAddBar ? "secondary" : "default"}
                onClick={() => setShowAddBar((v) => !v)}
              >
                {showAddBar ? (
                  <X className="h-3.5 w-3.5" />
                ) : (
                  <Plus className="h-3.5 w-3.5" />
                )}
                Add
              </Button>
            </>
          )}

          {baseUrl && (
            <Button
              size="icon-sm"
              variant="ghost"
              onClick={() => window.open(baseUrl, "_blank", "noreferrer")}
              title="Open Karakeep web app"
            >
              <ExternalLink className="h-3.5 w-3.5" />
            </Button>
          )}
          <Button
            size="icon-sm"
            variant="ghost"
            onClick={() => fetchBookmarks({ includeMeta: true })}
            title="Refresh"
          >
            <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
          </Button>
          <Button
            size="icon-sm"
            variant="ghost"
            onClick={onOpenKarakeepSettings}
            title="Karakeep settings"
          >
            <Settings className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>

      {/* Not configured state */}
      {configured === false ? (
        <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
          <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
            <Bookmark className="h-5 w-5" />
          </div>
          <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
            Connect Karakeep
          </h2>
          <p className="mt-1 max-w-md text-[13px] text-[var(--text-secondary)]">
            Paste your Karakeep API key in Settings to browse, search, save links, and convert bookmarks into Folio notes.
          </p>
          <Button
            className="mt-4"
            variant="default"
            size="sm"
            onClick={onOpenKarakeepSettings}
          >
            <Settings className="h-3.5 w-3.5" />
            Configure Karakeep
          </Button>
        </div>
      ) : (
        <>
          {/* Collapsible Quick Add Bar */}
          {showAddBar && (
            <form
              onSubmit={handleQuickAdd}
              className="flex items-center gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2.5"
            >
              <Input
                autoFocus
                value={quickInput}
                onChange={(e) => setQuickInput(e.target.value)}
                placeholder="Paste URL (https://...) or quick text note..."
                className="h-8 text-[12.5px]"
              />
              <Button
                type="submit"
                variant="default"
                size="sm"
                disabled={adding || !quickInput.trim()}
              >
                {adding ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Plus className="h-3.5 w-3.5" />
                )}
                Save
              </Button>
            </form>
          )}

          {/* Filter Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-4 py-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  ["all", "All"],
                  ["favourited", "Favorites"],
                  ["archived", "Archived"],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setStatusFilter(id);
                    setSelectedTagId("");
                    setSelectedListId("");
                    setActiveQuery("");
                    setSearchInput("");
                  }}
                  className={cn(
                    "h-7 rounded-[6px] px-2.5 text-[12px] transition-colors cursor-pointer",
                    statusFilter === id &&
                      !selectedTagId &&
                      !selectedListId &&
                      !activeQuery
                      ? "bg-[var(--accent-soft)] font-medium text-[var(--text-primary)]"
                      : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                  )}
                >
                  {label}
                </button>
              ))}

              {tags.length > 0 && (
                <select
                  value={selectedTagId}
                  onChange={(e) => {
                    setSelectedTagId(e.target.value);
                    setSelectedListId("");
                    setActiveQuery("");
                  }}
                  className="h-7 rounded-[6px] border border-[var(--border-default)] bg-[var(--bg-input)] px-2 text-[12px] text-[var(--text-primary)]"
                >
                  <option value="">All tags</option>
                  {tags.map((t) => (
                    <option key={t.id} value={t.id}>
                      #{t.name}
                    </option>
                  ))}
                </select>
              )}

              {lists.length > 0 && (
                <select
                  value={selectedListId}
                  onChange={(e) => {
                    setSelectedListId(e.target.value);
                    setSelectedTagId("");
                    setActiveQuery("");
                  }}
                  className="h-7 rounded-[6px] border border-[var(--border-default)] bg-[var(--bg-input)] px-2 text-[12px] text-[var(--text-primary)]"
                >
                  <option value="">All lists</option>
                  {lists.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.icon} {l.name}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="flex items-center gap-1 rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-0.5">
              <button
                type="button"
                onClick={() => setViewMode("grid")}
                className={cn(
                  "flex h-6 w-6 items-center justify-center rounded-[4px] cursor-pointer",
                  viewMode === "grid"
                    ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm"
                    : "text-[var(--text-muted)]"
                )}
                title="Grid view"
              >
                <LayoutGrid className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode("list")}
                className={cn(
                  "flex h-6 w-6 items-center justify-center rounded-[4px] cursor-pointer",
                  viewMode === "list"
                    ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm"
                    : "text-[var(--text-muted)]"
                )}
                title="List view"
              >
                <ListIcon className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Content */}
          <div className="flex-1 overflow-y-auto p-4">
            {error && (
              <div className="mb-4 rounded-[8px] border border-[var(--danger)]/30 bg-[var(--danger-soft)] px-3 py-2 text-[12.5px] text-[var(--danger)]">
                {error}
              </div>
            )}

            {loading ? (
              <div className="flex h-48 items-center justify-center text-[var(--text-muted)]">
                <Loader2 className="h-5 w-5 animate-spin" />
              </div>
            ) : bookmarks.length === 0 ? (
              <div className="flex h-48 flex-col items-center justify-center text-center text-[13px] text-[var(--text-muted)]">
                No bookmarks found.
              </div>
            ) : (
              <>
                <div
                  className={cn(
                    viewMode === "grid"
                      ? "grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3"
                      : "space-y-2"
                  )}
                >
                  {bookmarks.map((bm) => {
                    const title = getBookmarkTitle(bm);
                    const thumb = getBookmarkThumbnail(bm);
                    const host = getHostname(bm.content.url);
                    const isConverting = convertingId === bm.id;
                    const isCrawling = crawlingIds.has(bm.id);

                    return (
                      <div
                        key={bm.id}
                        onClick={() => openReader(bm)}
                        className={cn(
                          "group flex cursor-pointer flex-col overflow-hidden rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] transition-colors hover:border-[var(--border-strong)]",
                          viewMode === "list" && "flex-row items-center gap-3 p-3"
                        )}
                      >
                        {viewMode === "grid" && thumb && (
                          <div className="relative h-36 w-full overflow-hidden bg-[var(--bg-subtle)]">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={thumb}
                              alt={title}
                              className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
                              loading="lazy"
                            />
                          </div>
                        )}

                        <div
                          className={cn(
                            "flex min-w-0 flex-1 flex-col justify-between gap-2",
                            viewMode === "grid" ? "p-3" : ""
                          )}
                        >
                          <div>
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0 flex-1">
                                <div className="line-clamp-2 flex items-center gap-1.5 text-[13.5px] font-medium text-[var(--text-primary)] group-hover:text-[var(--accent)]">
                                  {!bm.content.url && (
                                    <StickyNote className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                                  )}
                                  <span>{title}</span>
                                </div>
                              </div>
                              {isCrawling && (
                                <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-[10px] text-[var(--accent)]">
                                  <Loader2 className="h-2.5 w-2.5 animate-spin" />
                                  Crawling
                                </span>
                              )}
                            </div>

                            {host && (
                              <div className="mt-1 flex items-center gap-1 text-[11.5px] text-[var(--text-muted)]">
                                <Globe className="h-3 w-3 shrink-0" />
                                <span className="truncate">{host}</span>
                                <span>·</span>
                                <span>
                                  {formatRelativeDate(
                                    new Date(bm.createdAt).getTime()
                                  )}
                                </span>
                              </div>
                            )}

                            {bm.summary ? (
                              <p className="mt-2 line-clamp-3 text-[12px] text-[var(--text-secondary)]">
                                <Sparkles className="mr-1 inline h-3 w-3 text-[var(--accent)]" />
                                {bm.summary}
                              </p>
                            ) : bm.content.description ? (
                              <p className="mt-2 line-clamp-2 text-[12px] text-[var(--text-secondary)]">
                                {bm.content.description}
                              </p>
                            ) : bm.content.text ? (
                              <p className="mt-2 line-clamp-3 text-[12px] text-[var(--text-secondary)]">
                                {bm.content.text}
                              </p>
                            ) : null}

                            {bm.tags && bm.tags.length > 0 && (
                              <div className="mt-2 flex flex-wrap gap-1">
                                {bm.tags.slice(0, 5).map((tag) => (
                                  <button
                                    key={tag.id}
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setSelectedTagId(tag.id);
                                      setSelectedListId("");
                                      setActiveQuery("");
                                    }}
                                    className="rounded-full bg-[var(--bg-subtle)] px-2 py-0.5 text-[10.5px] text-[var(--text-secondary)] hover:bg-[var(--accent-soft)] hover:text-[var(--text-primary)] cursor-pointer"
                                  >
                                    #{tag.name}
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>

                          {/* Card Actions */}
                          <div
                            className="flex items-center justify-between gap-1 border-t border-[var(--border-subtle)] pt-2"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <Button
                              size="xs"
                              variant="secondary"
                              disabled={isConverting || !workspaceId}
                              onClick={() => handleConvertToNote(bm)}
                              title="Save bookmark content as a Folio note"
                            >
                              {isConverting ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : (
                                <FilePlus2 className="h-3 w-3" />
                              )}
                              Save as Note
                            </Button>

                            <div className="flex items-center gap-0.5">
                              {bm.content.url && (
                                <Button
                                  size="icon-sm"
                                  variant="ghost"
                                  onClick={() =>
                                    window.open(bm.content.url, "_blank", "noreferrer")
                                  }
                                  title="Open original URL"
                                >
                                  <ExternalLink className="h-3.5 w-3.5" />
                                </Button>
                              )}
                              <Button
                                size="icon-sm"
                                variant="ghost"
                                onClick={() => handleToggleFav(bm)}
                                title={bm.favourited ? "Unfavorite" : "Favorite"}
                              >
                                <Star
                                  className={cn(
                                    "h-3.5 w-3.5",
                                    bm.favourited && "fill-amber-400 text-amber-400"
                                  )}
                                />
                              </Button>
                              <Button
                                size="icon-sm"
                                variant="ghost"
                                onClick={() => handleToggleArchive(bm)}
                                title={bm.archived ? "Unarchive" : "Archive"}
                              >
                                <Archive className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                size="icon-sm"
                                variant="danger-ghost"
                                onClick={() => handleDelete(bm)}
                                title="Delete bookmark"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {nextCursor && (
                  <div className="mt-4 flex justify-center">
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={loadingMore}
                      onClick={() =>
                        fetchBookmarks({ cursor: nextCursor, append: true })
                      }
                    >
                      {loadingMore && (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      )}
                      Load more
                    </Button>
                  </div>
                )}
              </>
            )}
          </div>
        </>
      )}

      {/* Reader / Preview Dialog */}
      <Dialog
        open={readerBm !== null}
        onOpenChange={(open) => {
          if (!open) setReaderBm(null);
        }}
      >
        <DialogContent className="flex max-h-[86vh] max-w-[760px] flex-col overflow-hidden p-0">
          <DialogTitle className="sr-only">
            {readerBm ? getBookmarkTitle(readerBm) : "Bookmark Reader"}
          </DialogTitle>
          {readerBm && (
            <>
              <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-4 py-3 pr-10">
                <div className="min-w-0 flex-1">
                  <h2 className="truncate text-[14.5px] font-semibold text-[var(--text-primary)]">
                    {getBookmarkTitle(readerBm)}
                  </h2>
                  {readerBm.content.url && (
                    <a
                      href={readerBm.content.url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-[11.5px] text-[var(--accent)] hover:underline"
                    >
                      <Globe className="h-3 w-3" />
                      {getHostname(readerBm.content.url)}
                      <ExternalLink className="h-2.5 w-2.5" />
                    </a>
                  )}
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  <Button
                    size="xs"
                    variant="default"
                    disabled={convertingId === readerBm.id || !workspaceId}
                    onClick={() => handleConvertToNote(readerBm)}
                  >
                    {convertingId === readerBm.id ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <FilePlus2 className="h-3 w-3" />
                    )}
                    Save as Note
                  </Button>
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    onClick={() => handleToggleFav(readerBm)}
                  >
                    <Star
                      className={cn(
                        "h-3.5 w-3.5",
                        readerBm.favourited && "fill-amber-400 text-amber-400"
                      )}
                    />
                  </Button>
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    onClick={() => handleToggleArchive(readerBm)}
                  >
                    <Archive className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>

              <div className="flex-1 space-y-4 overflow-y-auto p-5">
                {getBookmarkThumbnail(readerBm) && (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={getBookmarkThumbnail(readerBm)!}
                    alt={getBookmarkTitle(readerBm)}
                    className="max-h-64 w-full rounded-[8px] object-cover"
                  />
                )}

                {readerBm.summary && (
                  <div className="rounded-[8px] border border-[var(--accent-border)] bg-[var(--accent-soft)] p-3 text-[12.5px] text-[var(--text-primary)]">
                    <div className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-[var(--accent)]">
                      <Sparkles className="h-3 w-3" />
                      AI Summary
                    </div>
                    <p className="leading-relaxed">{readerBm.summary}</p>
                  </div>
                )}

                {/* Inline Personal Note */}
                <div className="space-y-1.5 rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-subtle)] p-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[11.5px] font-medium text-[var(--text-secondary)]">
                      Personal Note
                    </span>
                    <div className="flex items-center gap-2">
                      {noteSaved && (
                        <span className="inline-flex items-center gap-1 text-[11px] text-emerald-500">
                          <Check className="h-3 w-3" /> Saved
                        </span>
                      )}
                      <Button
                        size="xs"
                        variant="secondary"
                        disabled={savingNote || noteDraft === (readerBm.note || "")}
                        onClick={handleSaveNote}
                      >
                        {savingNote ? "Saving..." : "Save note"}
                      </Button>
                    </div>
                  </div>
                  <textarea
                    value={noteDraft}
                    onChange={(e) => setNoteDraft(e.target.value)}
                    rows={2}
                    placeholder="Add a quick note about this bookmark..."
                    className="w-full resize-y rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-input)] p-2 text-[12.5px] text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                  />
                </div>

                {/* Crawled content or description */}
                {loadingReader ? (
                  <div className="flex items-center gap-2 py-6 text-[12.5px] text-[var(--text-muted)]">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Loading reader content...
                  </div>
                ) : readerBm.content.htmlContent ? (
                  <div
                    className="prose prose-sm max-w-none text-[13.5px] leading-relaxed text-[var(--text-primary)] [&_a]:text-[var(--accent)] [&_img]:max-w-full [&_img]:rounded-md [&_pre]:overflow-x-auto [&_pre]:rounded-md [&_pre]:bg-[var(--bg-subtle)] [&_pre]:p-3"
                    dangerouslySetInnerHTML={{
                      __html: readerBm.content.htmlContent,
                    }}
                  />
                ) : readerBm.content.text ? (
                  <p className="whitespace-pre-wrap text-[13.5px] leading-relaxed text-[var(--text-primary)]">
                    {readerBm.content.text}
                  </p>
                ) : readerBm.content.description ? (
                  <p className="text-[13.5px] leading-relaxed text-[var(--text-secondary)]">
                    {readerBm.content.description}
                  </p>
                ) : null}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
