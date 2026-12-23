"use client";

import * as React from "react";
import { Command } from "cmdk";
import { useTheme } from "next-themes";
import {
  Archive,
  Bookmark,
  Clock,
  FileCode2,
  FileText,
  Folder,
  FolderPlus,
  Laptop,
  Moon,
  PanelLeft,
  Plus,
  Search,
  Settings,
  Star,
  Sun,
  Trash2,
  Upload,
} from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import type { DocumentSummaryDTO, FolderDTO, LibraryFilter } from "@/lib/types";

interface CommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workspaceId: string | null;
  folders: FolderDTO[];
  recentDocuments: DocumentSummaryDTO[];
  onOpenDocument: (docId: string) => void;
  onSelectFilter: (filter: LibraryFilter) => void;
  onNewDocument: () => void;
  onOpenImport: () => void;
  onCreateFolder: () => void;
  onToggleSidebar: () => void;
  onOpenSettings: () => void;
}

export function CommandPalette({
  open,
  onOpenChange,
  workspaceId,
  folders,
  recentDocuments,
  onOpenDocument,
  onSelectFilter,
  onNewDocument,
  onOpenImport,
  onCreateFolder,
  onToggleSidebar,
  onOpenSettings,
}: CommandPaletteProps) {
  const { setTheme } = useTheme();
  const [query, setQuery] = React.useState("");
  const [searchResults, setSearchResults] = React.useState<DocumentSummaryDTO[]>([]);

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      setQuery("");
      setSearchResults([]);
    }
    onOpenChange(nextOpen);
  };

  React.useEffect(() => {
    if (!open || !workspaceId || !query.trim()) {
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/search?workspaceId=${encodeURIComponent(workspaceId)}&q=${encodeURIComponent(query.trim())}`,
          { signal: controller.signal }
        );
        if (res.ok) {
          const data = await res.json();
          setSearchResults(data.results || []);
        }
      } catch {
        // aborted
      }
    }, 140);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [open, workspaceId, query]);

  const run = (fn: () => void) => {
    handleOpenChange(false);
    fn();
  };

  const docsToShow = query.trim() ? searchResults : recentDocuments.slice(0, 6);

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        hideClose
        className="max-w-[540px] overflow-hidden p-0 top-[22%] translate-y-0"
      >
        <DialogTitle className="sr-only">Command Palette</DialogTitle>
        <Command
          shouldFilter={!query.trim()}
          className="flex flex-col bg-[var(--bg-elevated)] text-[var(--text-primary)]"
        >
          <div className="flex items-center gap-2 border-b border-[var(--border-subtle)] px-3">
            <Search className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
            <Command.Input
              value={query}
              onValueChange={setQuery}
              placeholder="Search documents, folders, or run a command..."
              className="h-11 w-full bg-transparent text-[13.5px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
            />
            <kbd className="rounded-[4px] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-muted)]">
              ESC
            </kbd>
          </div>

          <Command.List className="max-h-[360px] overflow-y-auto p-1.5">
            <Command.Empty className="py-8 text-center text-[12.5px] text-[var(--text-muted)]">
              No matching documents or commands.
            </Command.Empty>

            {docsToShow.length > 0 && (
              <Command.Group
                heading={query.trim() ? "Search results (FTS5)" : "Documents"}
                className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-[var(--text-muted)]"
              >
                {docsToShow.map((doc) => (
                  <CommandItem
                    key={doc.id}
                    value={`doc-${doc.id}-${doc.title}`}
                    onSelect={() => run(() => onOpenDocument(doc.id))}
                  >
                    <FileCode2 className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-medium text-[var(--text-primary)]">
                        {doc.title}
                      </div>
                      {doc.snippet && (
                        <div className="truncate text-[11px] text-[var(--text-muted)]">
                          {doc.snippet}
                        </div>
                      )}
                    </div>
                  </CommandItem>
                ))}
              </Command.Group>
            )}

            <Command.Group
              heading="Actions"
              className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-[var(--text-muted)]"
            >
              <CommandItem onSelect={() => run(onNewDocument)}>
                <Plus className="h-4 w-4 text-[var(--accent)]" />
                <span>Create blank HTML document</span>
              </CommandItem>
              <CommandItem onSelect={() => run(onOpenImport)}>
                <Upload className="h-4 w-4 text-[var(--text-muted)]" />
                <span>Import HTML files or paste source</span>
              </CommandItem>
              <CommandItem onSelect={() => run(onCreateFolder)}>
                <FolderPlus className="h-4 w-4 text-[var(--text-muted)]" />
                <span>Create new folder</span>
              </CommandItem>
              <CommandItem onSelect={() => run(onToggleSidebar)}>
                <PanelLeft className="h-4 w-4 text-[var(--text-muted)]" />
                <span>Toggle sidebar</span>
              </CommandItem>
              <CommandItem onSelect={() => run(onOpenSettings)}>
                <Settings className="h-4 w-4 text-[var(--text-muted)]" />
                <span>Open Settings & API keys</span>
              </CommandItem>
              <CommandItem
                onSelect={() => run(() => onSelectFilter({ type: "bookmarks" }))}
              >
                <Bookmark className="h-4 w-4 text-[var(--accent)]" />
                <span>Open Bookmarks (Karakeep)</span>
              </CommandItem>
            </Command.Group>

            <Command.Group
              heading="Navigation"
              className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-[var(--text-muted)]"
            >
              <CommandItem onSelect={() => run(() => onSelectFilter({ type: "all" }))}>
                <FileText className="h-4 w-4 text-[var(--text-muted)]" />
                <span>Go to All documents</span>
              </CommandItem>
              <CommandItem onSelect={() => run(() => onSelectFilter({ type: "recent" }))}>
                <Clock className="h-4 w-4 text-[var(--text-muted)]" />
                <span>Go to Recent</span>
              </CommandItem>
              <CommandItem onSelect={() => run(() => onSelectFilter({ type: "favorites" }))}>
                <Star className="h-4 w-4 text-[var(--text-muted)]" />
                <span>Go to Favorites</span>
              </CommandItem>
              <CommandItem onSelect={() => run(() => onSelectFilter({ type: "archive" }))}>
                <Archive className="h-4 w-4 text-[var(--text-muted)]" />
                <span>Go to Archive</span>
              </CommandItem>
              <CommandItem onSelect={() => run(() => onSelectFilter({ type: "trash" }))}>
                <Trash2 className="h-4 w-4 text-[var(--text-muted)]" />
                <span>Go to Trash</span>
              </CommandItem>
              {folders.map((folder) => (
                <CommandItem
                  key={folder.id}
                  value={`folder-${folder.name}`}
                  onSelect={() =>
                    run(() => onSelectFilter({ type: "folder", folderId: folder.id }))
                  }
                >
                  <Folder className="h-4 w-4 text-[var(--text-muted)]" />
                  <span>Folder: {folder.name}</span>
                </CommandItem>
              ))}
            </Command.Group>

            <Command.Group
              heading="Theme"
              className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-[var(--text-muted)]"
            >
              <CommandItem onSelect={() => run(() => setTheme("light"))}>
                <Sun className="h-4 w-4 text-[var(--text-muted)]" />
                <span>Switch to Light theme</span>
              </CommandItem>
              <CommandItem onSelect={() => run(() => setTheme("dark"))}>
                <Moon className="h-4 w-4 text-[var(--text-muted)]" />
                <span>Switch to Dark theme</span>
              </CommandItem>
              <CommandItem onSelect={() => run(() => setTheme("system"))}>
                <Laptop className="h-4 w-4 text-[var(--text-muted)]" />
                <span>Use System theme</span>
              </CommandItem>
            </Command.Group>
          </Command.List>
        </Command>
      </DialogContent>
    </Dialog>
  );
}

function CommandItem({
  children,
  onSelect,
  value,
}: {
  children: React.ReactNode;
  onSelect: () => void;
  value?: string;
}) {
  return (
    <Command.Item
      value={value}
      onSelect={onSelect}
      className="flex cursor-pointer items-center gap-2.5 rounded-[5px] px-2.5 py-2 text-[13px] text-[var(--text-primary)] aria-selected:bg-[var(--bg-hover)]"
    >
      {children}
    </Command.Item>
  );
}
