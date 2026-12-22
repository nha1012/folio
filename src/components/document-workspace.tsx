"use client";

import * as React from "react";
import {
  Archive,
  ArrowLeft,
  Check,
  ChevronRight,
  Code2,
  Columns2,
  Copy,
  Download,
  Eye,
  Folder,
  FolderInput,
  Globe,
  History,
  Loader2,
  Mail,
  MailOpen,
  Maximize2,
  Minimize2,
  Monitor,
  MoreHorizontal,
  PanelLeft,
  Redo2,
  RotateCcw,
  Save,
  Search,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Star,
  Tablet,
  Tag,
  Trash2,
  Undo2,
  Wand2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  HtmlPreviewFrame,
  type ViewportMode,
} from "@/components/html-preview-frame";
import {
  MonacoHtmlEditor,
  type MonacoEditorHandle,
} from "@/components/monaco-html-editor";
import { AiAssistantPanel } from "@/components/ai-assistant-panel";
import { cn, formatBytes, formatRelativeDate } from "@/lib/utils";
import { detectExternalResources } from "@/lib/preview-security";
import type {
  DocumentDetailDTO,
  DocumentVersionDTO,
  FolderDTO,
  TagDTO,
  WorkspaceDTO,
} from "@/lib/types";

export type WorkspaceViewMode = "preview" | "source" | "split" | "history";

interface DocumentWorkspaceProps {
  document: DocumentDetailDTO;
  workspace: WorkspaceDTO | null;
  folders: FolderDTO[];
  tags: TagDTO[];
  previewOrigin: string | null;
  sidebarCollapsed: boolean;
  onExpandSidebar: () => void;
  onBackToLibrary: () => void;
  onDocumentUpdated: (doc: DocumentDetailDTO) => void;
  onDuplicateDocument: (doc: DocumentDetailDTO) => void;
  onDeleteDocument: (doc: DocumentDetailDTO) => void;
  onArchiveDocument: (doc: DocumentDetailDTO, archive: boolean) => void;
  onCreateTag: (name: string) => Promise<TagDTO | null>;
  onOpenAiSettings: () => void;
}

export function DocumentWorkspace({
  document: doc,
  workspace,
  folders,
  tags,
  previewOrigin,
  sidebarCollapsed,
  onExpandSidebar,
  onBackToLibrary,
  onDocumentUpdated,
  onDuplicateDocument,
  onDeleteDocument,
  onArchiveDocument,
  onCreateTag,
  onOpenAiSettings,
}: DocumentWorkspaceProps) {
  const [mode, setMode] = React.useState<WorkspaceViewMode>("preview");
  const [viewport, setViewport] = React.useState<ViewportMode>("desktop");
  const [fullscreen, setFullscreen] = React.useState(false);
  const [aiOpen, setAiOpen] = React.useState(false);

  const [title, setTitle] = React.useState(doc.title);
  const [editingTitle, setEditingTitle] = React.useState(false);
  const [html, setHtml] = React.useState(doc.htmlContent);
  const [isSaving, setIsSaving] = React.useState(false);
  const saveState: "saved" | "saving" | "dirty" = isSaving
    ? "saving"
    : html !== doc.htmlContent
      ? "dirty"
      : "saved";
  const [copied, setCopied] = React.useState(false);

  // Split pane state
  const [splitPercent, setSplitPercent] = React.useState(48);
  const [isDraggingSplit, setIsDraggingSplit] = React.useState(false);
  const splitContainerRef = React.useRef<HTMLDivElement | null>(null);
  const editorRef = React.useRef<MonacoEditorHandle | null>(null);

  // History state
  const [versions, setVersions] = React.useState<DocumentVersionDTO[]>([]);
  const [loadingVersions, setLoadingVersions] = React.useState(false);
  const [selectedVersionId, setSelectedVersionId] = React.useState<string | null>(null);
  const [historyInspectMode, setHistoryInspectMode] = React.useState<"preview" | "source">("preview");
  const [restoringVersion, setRestoringVersion] = React.useState(false);
  const [newTagInput, setNewTagInput] = React.useState("");

  // Escape exits fullscreen; Cmd/Ctrl+J toggles AI Assistant
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && fullscreen) setFullscreen(false);
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "j") {
        e.preventDefault();
        setAiOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [fullscreen]);

  const persistPatch = React.useCallback(
    async (
      patch: Record<string, unknown>,
      options?: { silent?: boolean }
    ) => {
      if (!options?.silent) setIsSaving(true);
      try {
        const res = await fetch(`/api/documents/${doc.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(patch),
        });
        if (res.ok) {
          const data = await res.json();
          onDocumentUpdated(data.document);
          return data.document as DocumentDetailDTO;
        }
      } finally {
        if (!options?.silent) setIsSaving(false);
      }
      return null;
    },
    [doc.id, onDocumentUpdated]
  );

  // Debounced auto-save for HTML edits
  React.useEffect(() => {
    if (html === doc.htmlContent) return;
    const timer = setTimeout(() => {
      persistPatch({ htmlContent: html });
    }, 750);
    return () => clearTimeout(timer);
  }, [html, doc.htmlContent, persistPatch]);

  const loadVersions = React.useCallback(async () => {
    setLoadingVersions(true);
    try {
      const res = await fetch(`/api/documents/${doc.id}/versions`);
      if (res.ok) {
        const data = await res.json();
        setVersions(data.versions || []);
        if (data.versions?.length > 0 && !selectedVersionId) {
          setSelectedVersionId(data.versions[0].id);
        }
      }
    } finally {
      setLoadingVersions(false);
    }
  }, [doc.id, selectedVersionId]);

  React.useEffect(() => {
    if (mode !== "history") return;
    let cancelled = false;
    fetch(`/api/documents/${doc.id}/versions`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (cancelled || !data) return;
        setVersions(data.versions || []);
        if (data.versions?.length > 0) {
          setSelectedVersionId((prev) => prev ?? data.versions[0].id);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [mode, doc.id]);

  const handleSaveSnapshot = async () => {
    await persistPatch({ htmlContent: html, createVersion: true, versionNote: "Manual snapshot" });
    if (mode === "history") {
      loadVersions();
    }
  };

  const handleRestoreVersion = async (versionId: string) => {
    setRestoringVersion(true);
    try {
      const res = await fetch(
        `/api/documents/${doc.id}/versions/${versionId}/restore`,
        { method: "POST" }
      );
      if (res.ok) {
        const refreshed = await fetch(`/api/documents/${doc.id}`);
        if (refreshed.ok) {
          const data = await refreshed.json();
          onDocumentUpdated(data.document);
          setHtml(data.document.htmlContent);
          setTitle(data.document.title);
          await loadVersions();
        }
      }
    } finally {
      setRestoringVersion(false);
    }
  };

  const handleTitleCommit = async () => {
    setEditingTitle(false);
    const trimmed = title.trim();
    if (!trimmed || trimmed === doc.title) {
      setTitle(doc.title);
      return;
    }
    await persistPatch({ title: trimmed });
  };

  const startSplitDrag = (e: React.MouseEvent) => {
    e.preventDefault();
    setIsDraggingSplit(true);

    const onMove = (moveEvent: MouseEvent) => {
      const container = splitContainerRef.current;
      if (!container) return;
      const rect = container.getBoundingClientRect();
      const pct = ((moveEvent.clientX - rect.left) / rect.width) * 100;
      setSplitPercent(Math.min(78, Math.max(22, pct)));
    };

    const onUp = () => {
      setIsDraggingSplit(false);
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };

    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  const handleCopyHtml = async () => {
    await navigator.clipboard.writeText(html);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const toggleTag = async (tagId: string) => {
    const has = doc.tags.some((t) => t.id === tagId);
    const nextIds = has
      ? doc.tags.filter((t) => t.id !== tagId).map((t) => t.id)
      : [...doc.tags.map((t) => t.id), tagId];
    await persistPatch({ tagIds: nextIds }, { silent: true });
  };

  const currentFolder = folders.find((f) => f.id === doc.folderId) || null;
  const selectedVersion = versions.find((v) => v.id === selectedVersionId) || versions[0] || null;
  const isCleanSaved = saveState === "saved" && html === doc.htmlContent;
  const hasBlockedExternalCdn = React.useMemo(
    () => !doc.allowExternalNetwork && detectExternalResources(html),
    [doc.allowExternalNetwork, html]
  );

  return (
    <div
      className={cn(
        "flex h-full min-w-0 flex-1 flex-col bg-[var(--bg-app)]",
        fullscreen && "fixed inset-0 z-50"
      )}
    >
      {/* Minimal Top Toolbar */}
      <header className="flex h-11 shrink-0 items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-app)] px-2.5">
        {/* Left: Back + Breadcrumbs + Title */}
        <div className="flex min-w-0 flex-1 items-center gap-1">
          {sidebarCollapsed && !fullscreen && (
            <button
              type="button"
              onClick={onExpandSidebar}
              title="Expand sidebar"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <PanelLeft className="h-4 w-4" />
            </button>
          )}
          {!fullscreen && (
            <button
              type="button"
              onClick={onBackToLibrary}
              title="Back to library"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
          )}

          {/* Breadcrumbs */}
          <div className="flex min-w-0 items-center gap-1 text-[12.5px]">
            <span className="hidden shrink-0 text-[var(--text-muted)] sm:inline">
              {workspace?.name || "Folio"}
            </span>
            {currentFolder && (
              <>
                <ChevronRight className="hidden h-3.5 w-3.5 shrink-0 text-[var(--text-muted)] sm:inline" />
                <span className="hidden max-w-[120px] truncate text-[var(--text-secondary)] md:inline">
                  {currentFolder.name}
                </span>
              </>
            )}
            <ChevronRight className="hidden h-3.5 w-3.5 shrink-0 text-[var(--text-muted)] sm:inline" />

            {editingTitle ? (
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                onBlur={handleTitleCommit}
                onKeyDown={(e) => {
                  if (e.key === "Enter") handleTitleCommit();
                  if (e.key === "Escape") {
                    setTitle(doc.title);
                    setEditingTitle(false);
                  }
                }}
                autoFocus
                className="h-6 min-w-[140px] max-w-[280px] rounded-[4px] border border-[var(--accent)] bg-[var(--bg-input)] px-1.5 text-[13px] font-medium text-[var(--text-primary)] focus:outline-none"
              />
            ) : (
              <button
                type="button"
                onClick={() => setEditingTitle(true)}
                title="Click to rename"
                className="max-w-[260px] truncate rounded-[4px] px-1 py-0.5 text-left text-[13px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                {doc.title}
              </button>
            )}
          </div>

          <span className="ml-1.5 hidden shrink-0 font-mono text-[11px] text-[var(--text-muted)] xl:inline">
            {saveState === "saving"
              ? "Saving..."
              : saveState === "dirty"
                ? "Unsaved"
                : "Saved"}
          </span>
        </div>

        {/* Center: 4 Viewing Modes */}
        <div className="flex shrink-0 items-center rounded-[6px] border border-[var(--border-default)] bg-[var(--bg-subtle)] p-0.5">
          {(
            [
              ["preview", "Preview", Eye],
              ["source", "Source", Code2],
              ["split", "Split", Columns2],
              ["history", "History", History],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => setMode(id)}
              className={cn(
                "flex h-6 items-center gap-1.5 rounded-[4px] px-2 text-[12px] font-medium transition-colors cursor-pointer",
                mode === id
                  ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-[var(--shadow-sm)]"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              )}
            >
              <Icon
                className={cn(
                  "h-3.5 w-3.5",
                  mode === id ? "text-[var(--accent)]" : "text-[var(--text-muted)]"
                )}
              />
              <span className="hidden sm:inline">{label}</span>
            </button>
          ))}
        </div>

        {/* Right: Viewport Controls, Security, Favorite, Actions */}
        <div className="flex shrink-0 items-center justify-end gap-1">
          {/* Source editor quick actions */}
          {(mode === "source" || mode === "split") && (
            <div className="hidden items-center gap-0.5 border-r border-[var(--border-subtle)] pr-1.5 lg:flex">
              <button
                type="button"
                onClick={() => editorRef.current?.undo()}
                title="Undo"
                className="flex h-7 w-7 items-center justify-center rounded-[5px] text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <Undo2 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => editorRef.current?.redo()}
                title="Redo"
                className="flex h-7 w-7 items-center justify-center rounded-[5px] text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <Redo2 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => editorRef.current?.openFind()}
                title="Find & Replace (⌘F)"
                className="flex h-7 w-7 items-center justify-center rounded-[5px] text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <Search className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => editorRef.current?.formatDocument()}
                title="Format HTML"
                className="flex h-7 w-7 items-center justify-center rounded-[5px] text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <Wand2 className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* Viewport switcher */}
          {(mode === "preview" || mode === "split") && (
            <div className="hidden items-center rounded-[6px] border border-[var(--border-default)] bg-[var(--bg-subtle)] p-0.5 md:flex">
              {(
                [
                  ["desktop", "Desktop viewport", Monitor],
                  ["tablet", "Tablet viewport (768px)", Tablet],
                  ["mobile", "Mobile viewport (375px)", Smartphone],
                ] as const
              ).map(([vp, label, Icon]) => (
                <button
                  key={vp}
                  type="button"
                  onClick={() => setViewport(vp)}
                  title={label}
                  className={cn(
                    "flex h-6 w-6 items-center justify-center rounded-[4px] transition-colors cursor-pointer",
                    viewport === vp
                      ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-[var(--shadow-sm)]"
                      : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  )}
                >
                  <Icon className="h-3.5 w-3.5" />
                </button>
              ))}
            </div>
          )}

          {/* AI Assistant toggle */}
          <button
            type="button"
            onClick={() => setAiOpen((o) => !o)}
            title="AI Assistant (⌘J)"
            className={cn(
              "flex h-7 items-center gap-1 rounded-[6px] border px-2 text-[11.5px] font-medium transition-colors cursor-pointer",
              aiOpen
                ? "border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]"
                : "border-[var(--border-default)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            )}
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">AI</span>
          </button>

          {/* External network policy toggle */}
          <button
            type="button"
            onClick={() =>
              persistPatch(
                { allowExternalNetwork: !doc.allowExternalNetwork },
                { silent: true }
              )
            }
            title={
              doc.allowExternalNetwork
                ? "External HTTPS resources allowed (click to restrict)"
                : "Offline sandbox — external network blocked (click to allow HTTPS CDNs)"
            }
            className={cn(
              "flex h-7 items-center gap-1 rounded-[6px] border px-2 text-[11.5px] transition-colors cursor-pointer",
              doc.allowExternalNetwork
                ? "border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400"
                : "border-[var(--border-default)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            )}
          >
            {doc.allowExternalNetwork ? (
              <Globe className="h-3.5 w-3.5" />
            ) : (
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
            )}
            <span className="hidden xl:inline">
              {doc.allowExternalNetwork ? "Network" : "Isolated"}
            </span>
          </button>

          {/* Read / Unread */}
          <button
            type="button"
            onClick={() =>
              persistPatch({ isRead: !doc.isRead }, { silent: true })
            }
            title={doc.isRead ? "Mark as unread" : "Mark as read"}
            className={cn(
              "flex h-7 w-7 items-center justify-center rounded-[6px] transition-colors hover:bg-[var(--bg-hover)] cursor-pointer",
              !doc.isRead ? "text-[var(--accent)]" : "text-[var(--text-muted)]"
            )}
          >
            {doc.isRead ? (
              <Mail className="h-4 w-4" />
            ) : (
              <MailOpen className="h-4 w-4" />
            )}
          </button>

          {/* Favorite */}
          <button
            type="button"
            onClick={() =>
              persistPatch({ isFavorite: !doc.isFavorite }, { silent: true })
            }
            title={doc.isFavorite ? "Remove from favorites" : "Add to favorites"}
            className={cn(
              "flex h-7 w-7 items-center justify-center rounded-[6px] transition-colors hover:bg-[var(--bg-hover)] cursor-pointer",
              doc.isFavorite ? "text-amber-500" : "text-[var(--text-muted)]"
            )}
          >
            <Star
              className={cn("h-4 w-4", doc.isFavorite && "fill-current")}
            />
          </button>

          {/* Fullscreen */}
          <button
            type="button"
            onClick={() => setFullscreen((f) => !f)}
            title={fullscreen ? "Exit fullscreen (Esc)" : "Fullscreen"}
            className="flex h-7 w-7 items-center justify-center rounded-[6px] text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            {fullscreen ? (
              <Minimize2 className="h-4 w-4" />
            ) : (
              <Maximize2 className="h-4 w-4" />
            )}
          </button>

          {/* Contextual Actions */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className="flex h-7 w-7 items-center justify-center rounded-[6px] text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <MoreHorizontal className="h-4 w-4" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-[210px]">
              <DropdownMenuItem onClick={handleSaveSnapshot}>
                <Save className="h-3.5 w-3.5" />
                Save version snapshot
              </DropdownMenuItem>
              <DropdownMenuItem onClick={handleCopyHtml}>
                {copied ? (
                  <Check className="h-3.5 w-3.5 text-emerald-500" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                {copied ? "Copied HTML" : "Copy raw HTML"}
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() =>
                  window.open(`/api/documents/${doc.id}/export`, "_blank")
                }
              >
                <Download className="h-3.5 w-3.5" />
                Export .html file
              </DropdownMenuItem>
              <DropdownMenuSeparator />

              <DropdownMenuSub>
                <DropdownMenuSubTrigger>
                  <FolderInput className="h-3.5 w-3.5" />
                  Move to folder
                </DropdownMenuSubTrigger>
                <DropdownMenuSubContent>
                  <DropdownMenuCheckboxItem
                    checked={doc.folderId === null}
                    onCheckedChange={() =>
                      persistPatch({ folderId: null }, { silent: true })
                    }
                  >
                    No folder (Root)
                  </DropdownMenuCheckboxItem>
                  {folders.length > 0 && <DropdownMenuSeparator />}
                  {folders.map((f) => (
                    <DropdownMenuCheckboxItem
                      key={f.id}
                      checked={doc.folderId === f.id}
                      onCheckedChange={() =>
                        persistPatch({ folderId: f.id }, { silent: true })
                      }
                    >
                      <Folder className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                      {f.name}
                    </DropdownMenuCheckboxItem>
                  ))}
                </DropdownMenuSubContent>
              </DropdownMenuSub>

              <DropdownMenuSub>
                <DropdownMenuSubTrigger>
                  <Tag className="h-3.5 w-3.5" />
                  Tags ({doc.tags.length})
                </DropdownMenuSubTrigger>
                <DropdownMenuSubContent className="w-[190px]">
                  {tags.map((t) => (
                    <DropdownMenuCheckboxItem
                      key={t.id}
                      checked={doc.tags.some((dt) => dt.id === t.id)}
                      onCheckedChange={() => toggleTag(t.id)}
                    >
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: t.color }}
                      />
                      {t.name}
                    </DropdownMenuCheckboxItem>
                  ))}
                  {tags.length > 0 && <DropdownMenuSeparator />}
                  <div
                    className="p-1"
                    onKeyDown={(e) => e.stopPropagation()}
                  >
                    <input
                      value={newTagInput}
                      onChange={(e) => setNewTagInput(e.target.value)}
                      onKeyDown={async (e) => {
                        if (e.key === "Enter" && newTagInput.trim()) {
                          e.preventDefault();
                          const created = await onCreateTag(newTagInput.trim());
                          if (created) {
                            await toggleTag(created.id);
                          }
                          setNewTagInput("");
                        }
                      }}
                      placeholder="New tag + Enter"
                      className="h-6 w-full rounded-[4px] border border-[var(--border-default)] bg-[var(--bg-input)] px-1.5 text-[11.5px] focus:border-[var(--accent)] focus:outline-none"
                    />
                  </div>
                </DropdownMenuSubContent>
              </DropdownMenuSub>

              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => onDuplicateDocument(doc)}>
                <Copy className="h-3.5 w-3.5" />
                Duplicate
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => onArchiveDocument(doc, !doc.isArchived)}
              >
                <Archive className="h-3.5 w-3.5" />
                {doc.isArchived ? "Unarchive" : "Archive"}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuLabel className="font-mono text-[10.5px]">
                {formatBytes(doc.byteSize)} · Updated {formatRelativeDate(doc.updatedAt)}
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                destructive
                onClick={() => onDeleteDocument(doc)}
              >
                <Trash2 className="h-3.5 w-3.5" />
                Move to Trash
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>

      {/* External CDN Blocked Banner (compact, only when external scripts/styles detected in Isolated mode) */}
      {(mode === "preview" || mode === "split") && hasBlockedExternalCdn && (
        <div className="flex h-8 shrink-0 items-center justify-between gap-2 border-b border-amber-500/25 bg-amber-500/10 px-3 text-[12px] text-amber-700 dark:text-amber-300">
          <div className="flex min-w-0 items-center gap-2 truncate">
            <Globe className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">
              External scripts or stylesheets (Tailwind CDN, Chart.js, Google Fonts) are blocked in Isolated mode.
            </span>
          </div>
          <Button
            size="xs"
            variant="secondary"
            onClick={() =>
              persistPatch({ allowExternalNetwork: true }, { silent: true })
            }
          >
            Allow HTTPS
          </Button>
        </div>
      )}

      {/* Main Content Area + Optional AI Assistant Panel */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        <div className="min-w-0 flex-1 overflow-hidden">
        {mode === "preview" && (
          <HtmlPreviewFrame
            htmlContent={html}
            allowExternalNetwork={doc.allowExternalNetwork}
            viewport={viewport}
            previewOrigin={previewOrigin}
            previewToken={doc.previewToken}
            useRemoteOrigin={Boolean(previewOrigin && isCleanSaved)}
          />
        )}

        {mode === "source" && (
          <MonacoHtmlEditor
            value={html}
            onChange={setHtml}
            onSaveShortcut={() => persistPatch({ htmlContent: html })}
            editorRef={editorRef}
          />
        )}

        {mode === "split" && (
          <div
            ref={splitContainerRef}
            className="flex h-full w-full overflow-hidden"
          >
            <div
              style={{ width: `${splitPercent}%` }}
              className="h-full min-w-[220px] shrink-0"
            >
              <MonacoHtmlEditor
                value={html}
                onChange={setHtml}
                onSaveShortcut={() => persistPatch({ htmlContent: html })}
                editorRef={editorRef}
              />
            </div>

            {/* Resizable divider */}
            <div
              onMouseDown={startSplitDrag}
              className={cn(
                "w-1 shrink-0 cursor-col-resize bg-[var(--border-subtle)] transition-colors hover:bg-[var(--accent)]",
                isDraggingSplit && "bg-[var(--accent)]"
              )}
            />

            <div className="h-full min-w-[220px] flex-1">
              <HtmlPreviewFrame
                htmlContent={html}
                allowExternalNetwork={doc.allowExternalNetwork}
                viewport={viewport}
                pointerEventsNone={isDraggingSplit}
              />
            </div>
          </div>
        )}

        {mode === "history" && (
          <div className="flex h-full w-full overflow-hidden">
            {/* Version list sidebar */}
            <div className="flex w-72 shrink-0 flex-col border-r border-[var(--border-subtle)] bg-[var(--bg-sidebar)]">
              <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-3 py-2">
                <span className="text-[12px] font-medium text-[var(--text-primary)]">
                  Version history
                </span>
                <Button size="xs" variant="secondary" onClick={handleSaveSnapshot}>
                  <Save className="h-3 w-3" />
                  Snapshot
                </Button>
              </div>
              <div className="flex-1 overflow-y-auto divide-y divide-[var(--border-subtle)]">
                {loadingVersions ? (
                  <div className="flex items-center justify-center p-6 text-[12px] text-[var(--text-muted)]">
                    <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />
                    Loading versions...
                  </div>
                ) : versions.length === 0 ? (
                  <div className="p-4 text-[12px] text-[var(--text-muted)]">
                    No snapshots yet.
                  </div>
                ) : (
                  versions.map((v, idx) => {
                    const active = selectedVersion?.id === v.id;
                    return (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => setSelectedVersionId(v.id)}
                        className={cn(
                          "flex w-full flex-col gap-0.5 px-3 py-2.5 text-left transition-colors cursor-pointer",
                          active
                            ? "bg-[var(--accent-soft)]"
                            : "hover:bg-[var(--bg-hover)]"
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-[12.5px] font-medium text-[var(--text-primary)]">
                            {v.note || "Snapshot"}
                          </span>
                          {idx === 0 && (
                            <span className="rounded-[4px] bg-[var(--bg-active)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]">
                              Latest
                            </span>
                          )}
                        </div>
                        <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                          <span>{new Date(v.createdAt).toLocaleString()}</span>
                          <span className="font-mono">{formatBytes(v.byteSize)}</span>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            {/* Selected version viewer */}
            <div className="flex min-w-0 flex-1 flex-col">
              {selectedVersion ? (
                <>
                  <div className="flex h-10 shrink-0 items-center justify-between border-b border-[var(--border-subtle)] px-3">
                    <div className="flex items-center gap-2 text-[12px] text-[var(--text-secondary)]">
                      <span className="font-medium text-[var(--text-primary)]">
                        {selectedVersion.title}
                      </span>
                      <span>·</span>
                      <span>
                        {new Date(selectedVersion.createdAt).toLocaleString()}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="flex items-center rounded-[6px] border border-[var(--border-default)] bg-[var(--bg-subtle)] p-0.5">
                        <button
                          type="button"
                          onClick={() => setHistoryInspectMode("preview")}
                          className={cn(
                            "rounded-[4px] px-2 py-0.5 text-[11.5px] cursor-pointer",
                            historyInspectMode === "preview"
                              ? "bg-[var(--bg-surface)] text-[var(--text-primary)]"
                              : "text-[var(--text-muted)]"
                          )}
                        >
                          Preview
                        </button>
                        <button
                          type="button"
                          onClick={() => setHistoryInspectMode("source")}
                          className={cn(
                            "rounded-[4px] px-2 py-0.5 text-[11.5px] cursor-pointer",
                            historyInspectMode === "source"
                              ? "bg-[var(--bg-surface)] text-[var(--text-primary)]"
                              : "text-[var(--text-muted)]"
                          )}
                        >
                          Source
                        </button>
                      </div>
                      <Button
                        size="xs"
                        variant="default"
                        disabled={restoringVersion}
                        onClick={() => handleRestoreVersion(selectedVersion.id)}
                      >
                        {restoringVersion ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <RotateCcw className="h-3 w-3" />
                        )}
                        Restore version
                      </Button>
                    </div>
                  </div>
                  <div className="min-h-0 flex-1">
                    {historyInspectMode === "preview" ? (
                      <HtmlPreviewFrame
                        htmlContent={selectedVersion.htmlContent}
                        allowExternalNetwork={doc.allowExternalNetwork}
                        viewport="desktop"
                      />
                    ) : (
                      <MonacoHtmlEditor
                        value={selectedVersion.htmlContent}
                        onChange={() => {}}
                        readOnly
                      />
                    )}
                  </div>
                </>
              ) : (
                <div className="flex h-full items-center justify-center text-[12.5px] text-[var(--text-muted)]">
                  Select a version to inspect
                </div>
              )}
            </div>
          </div>
        )}
        </div>

        {aiOpen && (
          <AiAssistantPanel
            documentId={doc.id}
            documentTitle={doc.title}
            currentHtml={html}
            onClose={() => setAiOpen(false)}
            onOpenSettings={onOpenAiSettings}
            onApplyHtml={async (nextHtml) => {
              await persistPatch(
                { htmlContent: html, createVersion: true, versionNote: "Before AI edit" },
                { silent: true }
              );
              setHtml(nextHtml);
              await persistPatch({
                htmlContent: nextHtml,
                createVersion: true,
                versionNote: "AI Assistant edit",
              });
            }}
          />
        )}
      </div>
    </div>
  );
}
