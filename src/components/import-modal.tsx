"use client";

import * as React from "react";
import {
  ClipboardPaste,
  FileCode2,
  FilePlus2,
  Loader2,
  Upload,
  X,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  cn,
  DEFAULT_BLANK_HTML,
  extractHtmlTitle,
  formatBytes,
} from "@/lib/utils";
import type { FolderDTO } from "@/lib/types";

interface ImportModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workspaceId: string;
  folders: FolderDTO[];
  defaultFolderId: string | null;
  onImported: (documentIds: string[]) => void;
}

interface QueuedFile {
  filename: string;
  title: string;
  htmlContent: string;
  size: number;
}

export function ImportModal({
  open,
  onOpenChange,
  workspaceId,
  folders,
  defaultFolderId,
  onImported,
}: ImportModalProps) {
  const [tab, setTab] = React.useState<"upload" | "paste" | "blank">("upload");
  const [folderId, setFolderId] = React.useState<string>(defaultFolderId || "");
  const [dragActive, setDragActive] = React.useState(false);
  const [queuedFiles, setQueuedFiles] = React.useState<QueuedFile[]>([]);
  const [pastedHtml, setPastedHtml] = React.useState("");
  const [pasteTitle, setPasteTitle] = React.useState("");
  const [blankTitle, setBlankTitle] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  const handleOpenChange = (nextOpen: boolean) => {
    if (nextOpen) {
      setFolderId(defaultFolderId || "");
      setError(null);
    }
    onOpenChange(nextOpen);
  };

  const handleFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const next: QueuedFile[] = [];
    for (const file of Array.from(fileList)) {
      const text = await file.text();
      const fallback = file.name.replace(/\.(html?|xhtml)$/i, "");
      next.push({
        filename: file.name,
        title: extractHtmlTitle(text, fallback),
        htmlContent: text,
        size: file.size,
      });
    }
    setQueuedFiles((prev) => [...prev, ...next]);
  };

  const detectedPasteTitle = React.useMemo(() => {
    if (!pastedHtml.trim()) return "";
    return extractHtmlTitle(pastedHtml, "Untitled Document");
  }, [pastedHtml]);

  const handleSubmit = async () => {
    setError(null);
    setSubmitting(true);
    try {
      const targetFolder = folderId || null;

      if (tab === "upload") {
        if (queuedFiles.length === 0) {
          setError("Drop or select at least one HTML file.");
          return;
        }
        const res = await fetch("/api/documents/import", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            workspaceId,
            folderId: targetFolder,
            files: queuedFiles.map((f) => ({
              filename: f.filename,
              title: f.title,
              htmlContent: f.htmlContent,
            })),
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          setError(data.error || "Import failed.");
          return;
        }
        setQueuedFiles([]);
        onImported((data.documents || []).map((d: { id: string }) => d.id));
        onOpenChange(false);
      } else if (tab === "paste") {
        if (!pastedHtml.trim()) {
          setError("Paste your HTML source first.");
          return;
        }
        const res = await fetch("/api/documents", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            workspaceId,
            folderId: targetFolder,
            title: pasteTitle.trim() || undefined,
            htmlContent: pastedHtml,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          setError(data.error || "Failed to create document.");
          return;
        }
        setPastedHtml("");
        setPasteTitle("");
        onImported([data.document.id]);
        onOpenChange(false);
      } else {
        const finalTitle = blankTitle.trim() || "Untitled Document";
        const htmlContent = DEFAULT_BLANK_HTML.replace(
          /<title>Untitled Document<\/title>/,
          `<title>${finalTitle}</title>`
        ).replace(
          /<h1>Untitled Document<\/h1>/,
          `<h1>${finalTitle}</h1>`
        );
        const res = await fetch("/api/documents", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            workspaceId,
            folderId: targetFolder,
            title: finalTitle,
            htmlContent,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          setError(data.error || "Failed to create document.");
          return;
        }
        setBlankTitle("");
        onImported([data.document.id]);
        onOpenChange(false);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-[540px] p-0 overflow-hidden">
        <DialogHeader>
          <DialogTitle>Import or create HTML</DialogTitle>
          <DialogDescription>
            Original HTML, CSS, and JavaScript are preserved verbatim.
          </DialogDescription>
        </DialogHeader>

        {/* Tabs */}
        <div className="flex items-center gap-1 border-b border-[var(--border-subtle)] bg-[var(--bg-sidebar)] px-4 pt-2">
          {(
            [
              ["upload", "Upload files", Upload],
              ["paste", "Paste HTML", ClipboardPaste],
              ["blank", "Blank document", FilePlus2],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setTab(id);
                setError(null);
              }}
              className={cn(
                "flex items-center gap-1.5 border-b-2 px-3 py-2 text-[12.5px] font-medium transition-colors cursor-pointer",
                tab === id
                  ? "border-[var(--accent)] text-[var(--text-primary)]"
                  : "border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              )}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          ))}
        </div>

        <div className="space-y-3 p-4">
          {tab === "upload" && (
            <>
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragActive(true);
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragActive(false);
                  handleFiles(e.dataTransfer.files);
                }}
                onClick={() => fileInputRef.current?.click()}
                className={cn(
                  "flex cursor-pointer flex-col items-center justify-center rounded-[6px] border border-dashed p-6 text-center transition-colors",
                  dragActive
                    ? "border-[var(--accent)] bg-[var(--accent-soft)]"
                    : "border-[var(--border-strong)] bg-[var(--bg-subtle)] hover:border-[var(--accent)]"
                )}
              >
                <Upload className="mb-2 h-5 w-5 text-[var(--text-muted)]" />
                <p className="text-[13px] font-medium text-[var(--text-primary)]">
                  Drop HTML files here or click to browse
                </p>
                <p className="mt-0.5 text-[11.5px] text-[var(--text-muted)]">
                  Supports multiple .html / .htm files · Auto-extracts &lt;title&gt;
                </p>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".html,.htm,text/html"
                  multiple
                  className="hidden"
                  onChange={(e) => handleFiles(e.target.files)}
                />
              </div>

              {queuedFiles.length > 0 && (
                <div className="max-h-40 divide-y divide-[var(--border-subtle)] overflow-y-auto rounded-[6px] border border-[var(--border-default)]">
                  {queuedFiles.map((f, i) => (
                    <div
                      key={`${f.filename}-${i}`}
                      className="flex items-center gap-2 px-2.5 py-1.5 text-[12px]"
                    >
                      <FileCode2 className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-medium text-[var(--text-primary)]">
                          {f.title}
                        </div>
                        <div className="truncate text-[11px] text-[var(--text-muted)]">
                          {f.filename} · {formatBytes(f.size)}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setQueuedFiles((prev) => prev.filter((_, idx) => idx !== i))
                        }
                        className="rounded p-0.5 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}

          {tab === "paste" && (
            <div className="space-y-2.5">
              <div className="space-y-1">
                <label className="text-[12px] font-medium text-[var(--text-secondary)]">
                  Title (optional — auto-detected from &lt;title&gt;)
                </label>
                <Input
                  value={pasteTitle}
                  onChange={(e) => setPasteTitle(e.target.value)}
                  placeholder={detectedPasteTitle || "Auto-extracted from HTML"}
                />
              </div>
              <div className="space-y-1">
                <label className="text-[12px] font-medium text-[var(--text-secondary)]">
                  Raw HTML Source
                </label>
                <textarea
                  value={pastedHtml}
                  onChange={(e) => setPastedHtml(e.target.value)}
                  placeholder="<!DOCTYPE html>..."
                  rows={8}
                  className="w-full resize-none rounded-[6px] border border-[var(--border-default)] bg-[var(--bg-input)] p-2.5 font-mono text-[12px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
                />
              </div>
            </div>
          )}

          {tab === "blank" && (
            <div className="space-y-1">
              <label className="text-[12px] font-medium text-[var(--text-secondary)]">
                Document title
              </label>
              <Input
                value={blankTitle}
                onChange={(e) => setBlankTitle(e.target.value)}
                placeholder="Untitled Document"
                autoFocus
                onKeyDown={(e) => {
                  if (e.key === "Enter") handleSubmit();
                }}
              />
            </div>
          )}

          {/* Folder Selector */}
          <div className="flex items-center justify-between gap-3 pt-1">
            <label className="text-[12px] text-[var(--text-secondary)]">
              Destination folder
            </label>
            <select
              value={folderId}
              onChange={(e) => setFolderId(e.target.value)}
              className="h-7 w-52 rounded-[6px] border border-[var(--border-default)] bg-[var(--bg-input)] px-2 text-[12px] text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
            >
              <option value="">No folder (Root)</option>
              {folders.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          </div>

          {error && (
            <div className="rounded-[6px] border border-[var(--danger)]/30 bg-[var(--danger-soft)] px-2.5 py-1.5 text-[12px] text-[var(--danger)]">
              {error}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-[var(--border-subtle)] bg-[var(--bg-sidebar)] px-4 py-2.5">
          <Button variant="ghost" size="sm" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            variant="default"
            size="sm"
            disabled={submitting}
            onClick={handleSubmit}
          >
            {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            {tab === "upload"
              ? `Import${queuedFiles.length > 0 ? ` (${queuedFiles.length})` : ""}`
              : tab === "paste"
                ? "Import HTML"
                : "Create document"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
