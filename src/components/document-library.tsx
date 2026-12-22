"use client";

import * as React from "react";
import {
  Archive,
  ArchiveRestore,
  ArrowDownUp,
  Calendar,
  ChevronDown,
  ChevronRight,
  CircleDot,
  Copy,
  Download,
  FileCode2,
  Folder,
  FolderInput,
  FolderTree,
  LayoutGrid,
  List,
  Mail,
  MailOpen,
  MoreHorizontal,
  PanelLeft,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Star,
  Tag,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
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
import { buildSandboxedSrcDoc, PREVIEW_IFRAME_SANDBOX } from "@/lib/preview-security";
import { cn, formatBytes, formatRelativeDate } from "@/lib/utils";
import type {
  DocumentSummaryDTO,
  FolderDTO,
  LibraryFilter,
  TagDTO,
} from "@/lib/types";

export type SortField = "updatedAt" | "createdAt" | "title" | "byteSize";
export type SortOrder = "asc" | "desc";

interface DocumentLibraryProps {
  sidebarCollapsed: boolean;
  onExpandSidebar: () => void;
  filter: LibraryFilter;
  documents: (DocumentSummaryDTO & { htmlContent?: string })[];
  folders: FolderDTO[];
  tags: TagDTO[];
  loading: boolean;
  viewMode: "list" | "grid";
  onViewModeChange: (mode: "list" | "grid") => void;
  sortField: SortField;
  sortOrder: SortOrder;
  onSortChange: (field: SortField, order: SortOrder) => void;
  onOpenDocument: (docId: string) => void;
  onNewDocument: () => void;
  onOpenImport: () => void;
  onToggleFavorite: (doc: DocumentSummaryDTO) => void;
  onToggleRead: (doc: DocumentSummaryDTO) => void;
  onRenameDocument: (doc: DocumentSummaryDTO) => void;
  onDuplicateDocument: (doc: DocumentSummaryDTO) => void;
  onMoveDocument: (docId: string, folderId: string | null) => void;
  onToggleDocumentTag: (doc: DocumentSummaryDTO, tagId: string) => void;
  onArchiveDocument: (doc: DocumentSummaryDTO, archive: boolean) => void;
  onDeleteDocument: (doc: DocumentSummaryDTO, permanent?: boolean) => void;
  onRestoreDocument: (doc: DocumentSummaryDTO) => void;
  onBulkAction: (
    ids: string[],
    action:
      | "favorite"
      | "unfavorite"
      | "markRead"
      | "markUnread"
      | "archive"
      | "unarchive"
      | "trash"
      | "restore"
      | "delete"
      | "move"
      | "addTag",
    extra?: { folderId?: string | null; tagId?: string }
  ) => void;
}

export function DocumentLibrary({
  sidebarCollapsed,
  onExpandSidebar,
  filter,
  documents,
  folders,
  tags,
  loading,
  viewMode,
  onViewModeChange,
  sortField,
  sortOrder,
  onSortChange,
  onOpenDocument,
  onNewDocument,
  onOpenImport,
  onToggleFavorite,
  onToggleRead,
  onRenameDocument,
  onDuplicateDocument,
  onMoveDocument,
  onToggleDocumentTag,
  onArchiveDocument,
  onDeleteDocument,
  onRestoreDocument,
  onBulkAction,
}: DocumentLibraryProps) {
  const [quickFilter, setQuickFilter] = React.useState("");
  const [selectedTagId, setSelectedTagId] = React.useState<string | null>(null);
  const [readFilter, setReadFilter] = React.useState<"all" | "unread" | "read">("all");
  const [selectedIds, setSelectedIds] = React.useState<Set<string>>(new Set());
  const [groupBy, setGroupBy] = React.useState<"folder" | "date" | "none">("folder");
  const [collapsedGroups, setCollapsedGroups] = React.useState<Set<string>>(
    () => new Set()
  );

  const folderMap = React.useMemo(() => {
    const map = new Map<string, FolderDTO>();
    for (const f of folders) map.set(f.id, f);
    return map;
  }, [folders]);

  const getFolderPath = React.useCallback(
    (folderId: string | null): string => {
      if (!folderId) return "Uncategorized";
      const parts: string[] = [];
      let curr: FolderDTO | undefined = folderMap.get(folderId);
      let guard = 0;
      while (curr && guard < 10) {
        parts.unshift(curr.name);
        curr = curr.parentId ? folderMap.get(curr.parentId) : undefined;
        guard++;
      }
      return parts.join(" / ") || "Uncategorized";
    },
    [folderMap]
  );

  const filteredDocs = React.useMemo(() => {
    let list = documents;
    if (quickFilter.trim()) {
      const q = quickFilter.toLowerCase();
      list = list.filter(
        (d) =>
          d.title.toLowerCase().includes(q) ||
          d.tags.some((t) => t.name.toLowerCase().includes(q)) ||
          (d.folderId && folderMap.get(d.folderId)?.name.toLowerCase().includes(q))
      );
    }
    if (selectedTagId) {
      list = list.filter((d) => d.tags.some((t) => t.id === selectedTagId));
    }
    if (filter.type !== "unread" && readFilter !== "all") {
      list = list.filter((d) => (readFilter === "unread" ? !d.isRead : d.isRead));
    }
    return list;
  }, [documents, quickFilter, selectedTagId, readFilter, filter.type, folderMap]);

  const viewTitle = React.useMemo(() => {
    switch (filter.type) {
      case "all":
        return "All documents";
      case "unread":
        return "Unread";
      case "recent":
        return "Recent";
      case "favorites":
        return "Favorites";
      case "archive":
        return "Archive";
      case "trash":
        return "Trash";
      case "folder":
        return folderMap.get(filter.folderId)?.name || "Folder";
      case "tag": {
        const tag = tags.find((t) => t.id === filter.tagId);
        return tag ? `#${tag.name}` : "Tag";
      }
    }
  }, [filter, folderMap, tags]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (selectedIds.size === filteredDocs.length && filteredDocs.length > 0) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredDocs.map((d) => d.id)));
    }
  };

  const visibleIdSet = React.useMemo(
    () => new Set(filteredDocs.map((d) => d.id)),
    [filteredDocs]
  );
  const selectedArray = React.useMemo(
    () => [...selectedIds].filter((id) => visibleIdSet.has(id)),
    [selectedIds, visibleIdSet]
  );
  const isTrash = filter.type === "trash";
  const isArchive = filter.type === "archive";

  const groupedDocs = React.useMemo(() => {
    if (groupBy === "none" || viewMode !== "list") {
      return [{ key: "__flat__", label: null as string | null, isDate: false, docs: filteredDocs }];
    }

    if (groupBy === "date") {
      const map = new Map<
        string,
        { key: string; label: string; sortTs: number; isDate: boolean; docs: typeof filteredDocs }
      >();
      const todayKey = new Intl.DateTimeFormat("en-CA").format(new Date());

      for (const doc of filteredDocs) {
        const d = new Date(doc.createdAt);
        const key = new Intl.DateTimeFormat("en-CA").format(d); // YYYY-MM-DD
        const dd = String(d.getDate()).padStart(2, "0");
        const mm = String(d.getMonth() + 1).padStart(2, "0");
        const yyyy = d.getFullYear();
        const label =
          key === todayKey
            ? `${dd}/${mm}/${yyyy} — Hôm nay`
            : `${dd}/${mm}/${yyyy}`;

        const existing = map.get(key);
        if (existing) {
          existing.docs.push(doc);
        } else {
          map.set(key, {
            key,
            label,
            sortTs: new Date(yyyy, d.getMonth(), d.getDate()).getTime(),
            isDate: true,
            docs: [doc],
          });
        }
      }
      return [...map.values()].sort((a, b) => b.sortTs - a.sortTs);
    }

    const map = new Map<string, { key: string; label: string; isDate: boolean; docs: typeof filteredDocs }>();
    for (const doc of filteredDocs) {
      const key = doc.folderId ?? "__root__";
      const existing = map.get(key);
      if (existing) {
        existing.docs.push(doc);
      } else {
        map.set(key, {
          key,
          label: getFolderPath(doc.folderId),
          isDate: false,
          docs: [doc],
        });
      }
    }
    return [...map.values()].sort((a, b) => {
      if (a.key === "__root__") return 1;
      if (b.key === "__root__") return -1;
      return a.label.localeCompare(b.label);
    });
  }, [filteredDocs, groupBy, viewMode, getFolderPath]);

  const toggleGroupCollapse = (key: string) => {
    setCollapsedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const renderDocMenuItems = (
    doc: DocumentSummaryDTO,
    isContext: boolean
  ) => {
    const Item = isContext ? ContextMenuItem : DropdownMenuItem;
    const Sep = isContext ? ContextMenuSeparator : DropdownMenuSeparator;
    const Sub = isContext ? ContextMenuSub : DropdownMenuSub;
    const SubTrigger = isContext ? ContextMenuSubTrigger : DropdownMenuSubTrigger;
    const SubContent = isContext ? ContextMenuSubContent : DropdownMenuSubContent;

    if (isTrash) {
      return (
        <>
          <Item onClick={() => onRestoreDocument(doc)}>
            <RotateCcw className="h-3.5 w-3.5" />
            Restore
          </Item>
          <Sep />
          <Item destructive onClick={() => onDeleteDocument(doc, true)}>
            <Trash2 className="h-3.5 w-3.5" />
            Delete permanently
          </Item>
        </>
      );
    }

    return (
      <>
        <Item onClick={() => onOpenDocument(doc.id)}>
          <FileCode2 className="h-3.5 w-3.5" />
          Open
        </Item>
        <Item onClick={() => onRenameDocument(doc)}>
          <Pencil className="h-3.5 w-3.5" />
          Rename
        </Item>
        <Item onClick={() => onToggleFavorite(doc)}>
          <Star className="h-3.5 w-3.5" />
          {doc.isFavorite ? "Remove favorite" : "Add to favorites"}
        </Item>
        <Item onClick={() => onToggleRead(doc)}>
          {doc.isRead ? (
            <>
              <Mail className="h-3.5 w-3.5" />
              Mark as unread
            </>
          ) : (
            <>
              <MailOpen className="h-3.5 w-3.5" />
              Mark as read
            </>
          )}
        </Item>
        <Sub>
          <SubTrigger>
            <FolderInput className="h-3.5 w-3.5" />
            Move to folder
          </SubTrigger>
          <SubContent>
            <Item onClick={() => onMoveDocument(doc.id, null)}>
              No folder (Root)
            </Item>
            {folders.length > 0 && <Sep />}
            {folders.map((f) => (
              <Item key={f.id} onClick={() => onMoveDocument(doc.id, f.id)}>
                <Folder className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                {f.name}
              </Item>
            ))}
          </SubContent>
        </Sub>
        {tags.length > 0 && (
          <Sub>
            <SubTrigger>
              <Tag className="h-3.5 w-3.5" />
              Tags
            </SubTrigger>
            <SubContent>
              {tags.map((t) => {
                const has = doc.tags.some((dt) => dt.id === t.id);
                return (
                  <Item
                    key={t.id}
                    onClick={() => onToggleDocumentTag(doc, t.id)}
                  >
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: t.color }}
                    />
                    <span className="flex-1">{t.name}</span>
                    {has && <span className="text-[11px] text-[var(--accent)]">✓</span>}
                  </Item>
                );
              })}
            </SubContent>
          </Sub>
        )}
        <Sep />
        <Item onClick={() => onDuplicateDocument(doc)}>
          <Copy className="h-3.5 w-3.5" />
          Duplicate
        </Item>
        <Item
          onClick={() => {
            window.open(`/api/documents/${doc.id}/export`, "_blank");
          }}
        >
          <Download className="h-3.5 w-3.5" />
          Export HTML
        </Item>
        <Item onClick={() => onArchiveDocument(doc, !doc.isArchived)}>
          {doc.isArchived ? (
            <>
              <ArchiveRestore className="h-3.5 w-3.5" />
              Unarchive
            </>
          ) : (
            <>
              <Archive className="h-3.5 w-3.5" />
              Archive
            </>
          )}
        </Item>
        <Sep />
        <Item destructive onClick={() => onDeleteDocument(doc, false)}>
          <Trash2 className="h-3.5 w-3.5" />
          Move to Trash
        </Item>
      </>
    );
  };

  return (
    <div className="flex h-full min-w-0 flex-1 flex-col bg-[var(--bg-app)]">
      {/* Top Toolbar */}
      <header className="flex h-11 shrink-0 items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-3">
        <div className="flex min-w-0 items-center gap-2">
          {sidebarCollapsed && (
            <button
              type="button"
              onClick={onExpandSidebar}
              title="Expand sidebar (⌘\)"
              className="flex h-7 w-7 items-center justify-center rounded-[6px] text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <PanelLeft className="h-4 w-4" />
            </button>
          )}
          <h1 className="truncate text-[13.5px] font-medium text-[var(--text-primary)]">
            {viewTitle}
          </h1>
          <span className="rounded-[4px] bg-[var(--bg-subtle)] px-1.5 py-0.5 font-mono text-[11px] text-[var(--text-muted)]">
            {filteredDocs.length}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {/* Quick filter */}
          <div className="relative hidden sm:block">
            <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              value={quickFilter}
              onChange={(e) => setQuickFilter(e.target.value)}
              placeholder="Filter..."
              className="h-7 w-40 rounded-[6px] border border-[var(--border-default)] bg-[var(--bg-input)] pl-7 pr-6 text-[12px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
            />
            {quickFilter && (
              <button
                type="button"
                onClick={() => setQuickFilter("")}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>

          {/* Read/Unread filter */}
          {filter.type !== "unread" && !isTrash && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="sm"
                  className={cn(
                    "gap-1",
                    readFilter !== "all" && "bg-[var(--accent-soft)] text-[var(--text-primary)]"
                  )}
                >
                  <CircleDot
                    className={cn(
                      "h-3.5 w-3.5",
                      readFilter !== "all" ? "text-[var(--accent)]" : "text-[var(--text-muted)]"
                    )}
                  />
                  <span className="hidden md:inline">
                    {readFilter === "unread"
                      ? "Unread"
                      : readFilter === "read"
                        ? "Read"
                        : "Status"}
                  </span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuLabel>Read status</DropdownMenuLabel>
                <DropdownMenuCheckboxItem
                  checked={readFilter === "all"}
                  onCheckedChange={() => setReadFilter("all")}
                >
                  All
                </DropdownMenuCheckboxItem>
                <DropdownMenuCheckboxItem
                  checked={readFilter === "unread"}
                  onCheckedChange={() => setReadFilter("unread")}
                >
                  Unread
                </DropdownMenuCheckboxItem>
                <DropdownMenuCheckboxItem
                  checked={readFilter === "read"}
                  onCheckedChange={() => setReadFilter("read")}
                >
                  Read
                </DropdownMenuCheckboxItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}

          {/* Tag filter */}
          {tags.length > 0 && filter.type !== "tag" && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="sm" className="gap-1">
                  <Tag className="h-3.5 w-3.5" />
                  <span className="hidden md:inline">
                    {selectedTagId
                      ? tags.find((t) => t.id === selectedTagId)?.name
                      : "Tag"}
                  </span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuLabel>Filter by tag</DropdownMenuLabel>
                <DropdownMenuCheckboxItem
                  checked={selectedTagId === null}
                  onCheckedChange={() => setSelectedTagId(null)}
                >
                  All tags
                </DropdownMenuCheckboxItem>
                <DropdownMenuSeparator />
                {tags.map((t) => (
                  <DropdownMenuCheckboxItem
                    key={t.id}
                    checked={selectedTagId === t.id}
                    onCheckedChange={() =>
                      setSelectedTagId(selectedTagId === t.id ? null : t.id)
                    }
                  >
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: t.color }}
                    />
                    {t.name}
                  </DropdownMenuCheckboxItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          )}

          {/* Group selector: Folder / Date (Day-Month-Year) / None */}
          {viewMode === "list" && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="sm"
                  className={cn(
                    "gap-1",
                    groupBy !== "none" && "bg-[var(--accent-soft)] text-[var(--text-primary)]"
                  )}
                >
                  {groupBy === "date" ? (
                    <Calendar className="h-3.5 w-3.5 text-[var(--accent)]" />
                  ) : (
                    <FolderTree
                      className={cn(
                        "h-3.5 w-3.5",
                        groupBy === "folder" ? "text-[var(--accent)]" : "text-[var(--text-muted)]"
                      )}
                    />
                  )}
                  <span className="hidden md:inline">
                    {groupBy === "date" ? "By Date" : groupBy === "folder" ? "By Folder" : "Group"}
                  </span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuLabel>Group documents</DropdownMenuLabel>
                <DropdownMenuCheckboxItem
                  checked={groupBy === "folder"}
                  onCheckedChange={() => setGroupBy("folder")}
                >
                  By Folder
                </DropdownMenuCheckboxItem>
                <DropdownMenuCheckboxItem
                  checked={groupBy === "date"}
                  onCheckedChange={() => setGroupBy("date")}
                >
                  By Date (DD/MM/YYYY)
                </DropdownMenuCheckboxItem>
                <DropdownMenuCheckboxItem
                  checked={groupBy === "none"}
                  onCheckedChange={() => setGroupBy("none")}
                >
                  No grouping (Flat)
                </DropdownMenuCheckboxItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}

          {/* Sort selector */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="sm" className="gap-1">
                <ArrowDownUp className="h-3.5 w-3.5" />
                <span className="hidden md:inline">Sort</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuLabel>Sort by</DropdownMenuLabel>
              {(
                [
                  ["updatedAt", "Last modified"],
                  ["createdAt", "Date created"],
                  ["title", "Title"],
                  ["byteSize", "File size"],
                ] as const
              ).map(([field, label]) => (
                <DropdownMenuCheckboxItem
                  key={field}
                  checked={sortField === field}
                  onCheckedChange={() => onSortChange(field, sortOrder)}
                >
                  {label}
                </DropdownMenuCheckboxItem>
              ))}
              <DropdownMenuSeparator />
              <DropdownMenuCheckboxItem
                checked={sortOrder === "desc"}
                onCheckedChange={() => onSortChange(sortField, "desc")}
              >
                Descending
              </DropdownMenuCheckboxItem>
              <DropdownMenuCheckboxItem
                checked={sortOrder === "asc"}
                onCheckedChange={() => onSortChange(sortField, "asc")}
              >
                Ascending
              </DropdownMenuCheckboxItem>
            </DropdownMenuContent>
          </DropdownMenu>

          {/* View toggle: List (default) / Grid */}
          <div className="flex items-center rounded-[6px] border border-[var(--border-default)] bg-[var(--bg-subtle)] p-0.5">
            <button
              type="button"
              onClick={() => onViewModeChange("list")}
              title="List view"
              className={cn(
                "flex h-6 w-6 items-center justify-center rounded-[4px] transition-colors cursor-pointer",
                viewMode === "list"
                  ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-[var(--shadow-sm)]"
                  : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              )}
            >
              <List className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onViewModeChange("grid")}
              title="Grid view with HTML thumbnails"
              className={cn(
                "flex h-6 w-6 items-center justify-center rounded-[4px] transition-colors cursor-pointer",
                viewMode === "grid"
                  ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-[var(--shadow-sm)]"
                  : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              )}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </header>

      {/* Bulk Action Bar */}
      {selectedArray.length > 0 && (
        <div className="flex h-9 shrink-0 items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 animate-folio-fade">
          <div className="flex items-center gap-2 text-[12px] text-[var(--text-secondary)]">
            <Checkbox
              checked={selectedIds.size === filteredDocs.length}
              onCheckedChange={toggleSelectAll}
            />
            <span className="font-medium text-[var(--text-primary)]">
              {selectedArray.length} selected
            </span>
          </div>
          <div className="flex items-center gap-1">
            {isTrash ? (
              <>
                <Button
                  size="xs"
                  variant="secondary"
                  onClick={() => {
                    onBulkAction(selectedArray, "restore");
                    setSelectedIds(new Set());
                  }}
                >
                  <RotateCcw className="h-3 w-3" />
                  Restore
                </Button>
                <Button
                  size="xs"
                  variant="danger-ghost"
                  onClick={() => {
                    onBulkAction(selectedArray, "delete");
                    setSelectedIds(new Set());
                  }}
                >
                  <Trash2 className="h-3 w-3" />
                  Delete permanently
                </Button>
              </>
            ) : (
              <>
                <Button
                  size="xs"
                  variant="ghost"
                  onClick={() => {
                    onBulkAction(selectedArray, "favorite");
                    setSelectedIds(new Set());
                  }}
                >
                  <Star className="h-3 w-3" />
                  Favorite
                </Button>
                <Button
                  size="xs"
                  variant="ghost"
                  onClick={() => {
                    onBulkAction(selectedArray, "markRead");
                    setSelectedIds(new Set());
                  }}
                >
                  <MailOpen className="h-3 w-3" />
                  Mark read
                </Button>
                <Button
                  size="xs"
                  variant="ghost"
                  onClick={() => {
                    onBulkAction(selectedArray, "markUnread");
                    setSelectedIds(new Set());
                  }}
                >
                  <Mail className="h-3 w-3" />
                  Mark unread
                </Button>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button size="xs" variant="ghost">
                      <FolderInput className="h-3 w-3" />
                      Move
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem
                      onClick={() => {
                        onBulkAction(selectedArray, "move", { folderId: null });
                        setSelectedIds(new Set());
                      }}
                    >
                      No folder (Root)
                    </DropdownMenuItem>
                    {folders.map((f) => (
                      <DropdownMenuItem
                        key={f.id}
                        onClick={() => {
                          onBulkAction(selectedArray, "move", { folderId: f.id });
                          setSelectedIds(new Set());
                        }}
                      >
                        <Folder className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                        {f.name}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
                <Button
                  size="xs"
                  variant="ghost"
                  onClick={() => {
                    onBulkAction(selectedArray, isArchive ? "unarchive" : "archive");
                    setSelectedIds(new Set());
                  }}
                >
                  <Archive className="h-3 w-3" />
                  {isArchive ? "Unarchive" : "Archive"}
                </Button>
                <Button
                  size="xs"
                  variant="danger-ghost"
                  onClick={() => {
                    onBulkAction(selectedArray, "trash");
                    setSelectedIds(new Set());
                  }}
                >
                  <Trash2 className="h-3 w-3" />
                  Trash
                </Button>
              </>
            )}
            <Button
              size="xs"
              variant="ghost"
              onClick={() => setSelectedIds(new Set())}
            >
              <X className="h-3 w-3" />
            </Button>
          </div>
        </div>
      )}

      {/* Content Area */}
      <div className="flex-1 overflow-y-auto">
        {loading ? (
          <div className="divide-y divide-[var(--border-subtle)]">
            {Array.from({ length: 6 }).map((_, i) => (
              <div
                key={i}
                className="flex h-10 items-center gap-3 px-4 opacity-50"
              >
                <div className="h-3.5 w-3.5 rounded bg-[var(--bg-hover)]" />
                <div className="h-3 w-48 rounded bg-[var(--bg-hover)]" />
                <div className="ml-auto h-3 w-16 rounded bg-[var(--bg-hover)]" />
              </div>
            ))}
          </div>
        ) : filteredDocs.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center p-8 text-center">
            <FileCode2 className="mb-2.5 h-8 w-8 text-[var(--text-muted)] stroke-[1.5]" />
            <p className="text-[13.5px] font-medium text-[var(--text-primary)]">
              {quickFilter || selectedTagId
                ? "No matching documents"
                : isTrash
                  ? "Trash is empty"
                  : isArchive
                    ? "No archived documents"
                    : "No HTML documents yet"}
            </p>
            <p className="mt-1 max-w-xs text-[12px] text-[var(--text-muted)]">
              {isTrash
                ? "Deleted documents will appear here for recovery."
                : "Import HTML artifacts from Gemini Canvas, ChatGPT, or create a blank HTML document."}
            </p>
            {!isTrash && !isArchive && (
              <div className="mt-4 flex items-center gap-2">
                <Button variant="default" size="sm" onClick={onOpenImport}>
                  <Upload className="h-3.5 w-3.5" />
                  Import HTML
                </Button>
                <Button variant="secondary" size="sm" onClick={onNewDocument}>
                  <Plus className="h-3.5 w-3.5" />
                  Blank document
                </Button>
              </div>
            )}
          </div>
        ) : viewMode === "list" ? (
          <div>
            {/* Compact Table Header */}
            <div className="sticky top-0 z-10 flex h-8 items-center gap-3 border-b border-[var(--border-subtle)] bg-[var(--bg-app)] px-3 text-[11px] font-medium text-[var(--text-muted)]">
              <div className="flex w-4 items-center justify-center">
                <Checkbox
                  checked={
                    filteredDocs.length > 0 &&
                    selectedIds.size === filteredDocs.length
                  }
                  onCheckedChange={toggleSelectAll}
                />
              </div>
              <div className="min-w-0 flex-1">Title</div>
              <div className="hidden w-36 md:block">Folder</div>
              <div className="hidden w-44 lg:block">Tags</div>
              <div className="w-20 text-right">Modified</div>
              <div className="w-20" />
            </div>

            {/* Linear-style Grouped & Compact Rows with Excerpt */}
            <div>
              {groupedDocs.map((group) => {
                const isCollapsed = collapsedGroups.has(group.key);
                return (
                  <div key={group.key}>
                    {group.label && (
                      <button
                        type="button"
                        onClick={() => toggleGroupCollapse(group.key)}
                        className="flex h-8 w-full items-center gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 text-left text-[12px] font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
                      >
                        {isCollapsed ? (
                          <ChevronRight className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                        ) : (
                          <ChevronDown className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                        )}
                        {group.isDate ? (
                          <Calendar className="h-3.5 w-3.5 text-[var(--accent)]" />
                        ) : (
                          <Folder className="h-3.5 w-3.5 text-[var(--accent)]" />
                        )}
                        <span className="truncate">{group.label}</span>
                        <span className="font-mono text-[11px] text-[var(--text-muted)]">
                          {group.docs.length}
                        </span>
                      </button>
                    )}

                    {!isCollapsed && (
                      <div className="divide-y divide-[var(--border-subtle)] border-b border-[var(--border-subtle)]">
                        {group.docs.map((doc) => {
                          const isSelected = selectedIds.has(doc.id);
                          const folder = doc.folderId
                            ? folderMap.get(doc.folderId)
                            : null;

                          return (
                            <ContextMenu key={doc.id}>
                              <ContextMenuTrigger asChild>
                                <div
                                  draggable={!isTrash}
                                  onDragStart={(e) => {
                                    e.dataTransfer.setData(
                                      "application/x-folio-doc-id",
                                      doc.id
                                    );
                                    e.dataTransfer.effectAllowed = "move";
                                  }}
                                  onClick={() => onOpenDocument(doc.id)}
                                  className={cn(
                                    "group flex min-h-[48px] cursor-pointer items-center gap-3 px-3 py-2 transition-colors duration-100",
                                    isSelected
                                      ? "bg-[var(--accent-soft)]"
                                      : "hover:bg-[var(--bg-hover)]"
                                  )}
                                >
                                  <div
                                    className="flex w-4 items-center justify-center"
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    <Checkbox
                                      checked={isSelected}
                                      onCheckedChange={() => toggleSelect(doc.id)}
                                      className={cn(
                                        "transition-opacity",
                                        isSelected
                                          ? "opacity-100"
                                          : "opacity-0 group-hover:opacity-100"
                                      )}
                                    />
                                  </div>

                                  <div className="flex min-w-0 flex-1 items-start gap-2.5">
                                    <div className="relative mt-0.5 shrink-0">
                                      <FileCode2
                                        className={cn(
                                          "h-4 w-4",
                                          doc.isRead
                                            ? "text-[var(--text-muted)]"
                                            : "text-[var(--accent)]"
                                        )}
                                      />
                                      {!doc.isRead && (
                                        <span
                                          title="Unread"
                                          className="absolute -left-1 -top-1 h-2 w-2 rounded-full bg-[var(--accent)] ring-2 ring-[var(--bg-app)]"
                                        />
                                      )}
                                    </div>
                                    <div className="min-w-0 flex-1">
                                      <div
                                        className={cn(
                                          "truncate text-[13px]",
                                          doc.isRead
                                            ? "font-normal text-[var(--text-secondary)]"
                                            : "font-semibold text-[var(--text-primary)]"
                                        )}
                                      >
                                        {doc.title}
                                      </div>
                                      {doc.excerpt && (
                                        <div className="mt-0.5 truncate text-[11.5px] text-[var(--text-muted)]">
                                          {doc.excerpt}
                                        </div>
                                      )}
                                    </div>
                                  </div>

                                  <div className="hidden w-36 items-center gap-1.5 truncate text-[12px] text-[var(--text-secondary)] md:flex">
                                    {folder ? (
                                      <>
                                        <Folder className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                                        <span className="truncate">{folder.name}</span>
                                      </>
                                    ) : (
                                      <span className="text-[var(--text-muted)]">—</span>
                                    )}
                                  </div>

                                  <div className="hidden w-44 items-center gap-1 overflow-hidden lg:flex">
                                    {doc.tags.slice(0, 2).map((tag) => (
                                      <span
                                        key={tag.id}
                                        className="inline-flex max-w-[82px] items-center gap-1 truncate rounded-[4px] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[11px] text-[var(--text-secondary)]"
                                      >
                                        <span
                                          className="h-1.5 w-1.5 shrink-0 rounded-full"
                                          style={{ backgroundColor: tag.color }}
                                        />
                                        <span className="truncate">{tag.name}</span>
                                      </span>
                                    ))}
                                    {doc.tags.length > 2 && (
                                      <span className="text-[11px] text-[var(--text-muted)]">
                                        +{doc.tags.length - 2}
                                      </span>
                                    )}
                                  </div>

                                  <div className="w-20 text-right font-mono text-[11.5px] tabular-nums text-[var(--text-muted)]">
                                    {formatRelativeDate(doc.updatedAt)}
                                  </div>

                                  <div
                                    className="flex w-20 items-center justify-end gap-0.5"
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    {!isTrash && (
                                      <button
                                        type="button"
                                        onClick={() => onToggleRead(doc)}
                                        title={
                                          doc.isRead
                                            ? "Mark as unread"
                                            : "Mark as read"
                                        }
                                        className="flex h-6 w-6 items-center justify-center rounded-[4px] text-[var(--text-muted)] opacity-0 transition-opacity hover:bg-[var(--bg-active)] hover:text-[var(--text-primary)] group-hover:opacity-100 cursor-pointer"
                                      >
                                        {doc.isRead ? (
                                          <Mail className="h-3.5 w-3.5" />
                                        ) : (
                                          <MailOpen className="h-3.5 w-3.5" />
                                        )}
                                      </button>
                                    )}
                                    {!isTrash && (
                                      <button
                                        type="button"
                                        onClick={() => onToggleFavorite(doc)}
                                        title={
                                          doc.isFavorite
                                            ? "Remove from favorites"
                                            : "Add to favorites"
                                        }
                                        className={cn(
                                          "flex h-6 w-6 items-center justify-center rounded-[4px] transition-colors hover:bg-[var(--bg-active)] cursor-pointer",
                                          doc.isFavorite
                                            ? "text-amber-500"
                                            : "text-[var(--text-muted)] opacity-0 group-hover:opacity-100"
                                        )}
                                      >
                                        <Star
                                          className={cn(
                                            "h-3.5 w-3.5",
                                            doc.isFavorite && "fill-current"
                                          )}
                                        />
                                      </button>
                                    )}

                                    <DropdownMenu>
                                      <DropdownMenuTrigger asChild>
                                        <button
                                          type="button"
                                          className="flex h-6 w-6 items-center justify-center rounded-[4px] text-[var(--text-muted)] opacity-0 transition-opacity hover:bg-[var(--bg-active)] hover:text-[var(--text-primary)] group-hover:opacity-100 cursor-pointer"
                                        >
                                          <MoreHorizontal className="h-3.5 w-3.5" />
                                        </button>
                                      </DropdownMenuTrigger>
                                      <DropdownMenuContent align="end">
                                        {renderDocMenuItems(doc, false)}
                                      </DropdownMenuContent>
                                    </DropdownMenu>
                                  </div>
                                </div>
                              </ContextMenuTrigger>
                              <ContextMenuContent>
                                {renderDocMenuItems(doc, true)}
                              </ContextMenuContent>
                            </ContextMenu>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          /* Optional Grid View with Sandboxed HTML Thumbnails */
          <div className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {filteredDocs.map((doc) => {
              const folder = doc.folderId ? folderMap.get(doc.folderId) : null;
              return (
                <ContextMenu key={doc.id}>
                  <ContextMenuTrigger asChild>
                    <div
                      onClick={() => onOpenDocument(doc.id)}
                      className="group flex cursor-pointer flex-col overflow-hidden rounded-[6px] border border-[var(--border-default)] bg-[var(--bg-surface)] transition-colors hover:border-[var(--border-strong)]"
                    >
                      <div className="relative h-36 w-full overflow-hidden border-b border-[var(--border-subtle)] bg-white">
                        {doc.htmlContent ? (
                          <iframe
                            title={doc.title}
                            sandbox={PREVIEW_IFRAME_SANDBOX}
                            srcDoc={buildSandboxedSrcDoc(doc.htmlContent, false)}
                            className="pointer-events-none h-[540px] w-[960px] origin-top-left scale-[0.28] border-0"
                            loading="lazy"
                          />
                        ) : (
                          <div className="flex h-full items-center justify-center bg-[var(--bg-subtle)]">
                            <FileCode2 className="h-6 w-6 text-[var(--text-muted)]" />
                          </div>
                        )}
                      </div>
                      <div className="flex items-start justify-between gap-2 p-2.5">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            {!doc.isRead && (
                              <span
                                title="Unread"
                                className="h-2 w-2 shrink-0 rounded-full bg-[var(--accent)]"
                              />
                            )}
                            <div
                              className={cn(
                                "truncate text-[13px]",
                                doc.isRead
                                  ? "font-normal text-[var(--text-secondary)]"
                                  : "font-semibold text-[var(--text-primary)]"
                              )}
                            >
                              {doc.title}
                            </div>
                          </div>
                          <div className="mt-1 flex items-center gap-2 text-[11px] text-[var(--text-muted)]">
                            {folder && (
                              <span className="truncate">{folder.name}</span>
                            )}
                            <span>{formatBytes(doc.byteSize)}</span>
                            <span>·</span>
                            <span>{formatRelativeDate(doc.updatedAt)}</span>
                          </div>
                        </div>
                        {!isTrash && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onToggleFavorite(doc);
                            }}
                            className={cn(
                              "flex h-6 w-6 shrink-0 items-center justify-center rounded-[4px] hover:bg-[var(--bg-hover)] cursor-pointer",
                              doc.isFavorite
                                ? "text-amber-500"
                                : "text-[var(--text-muted)] opacity-0 group-hover:opacity-100"
                            )}
                          >
                            <Star
                              className={cn(
                                "h-3.5 w-3.5",
                                doc.isFavorite && "fill-current"
                              )}
                            />
                          </button>
                        )}
                      </div>
                    </div>
                  </ContextMenuTrigger>
                  <ContextMenuContent>
                    {renderDocMenuItems(doc, true)}
                  </ContextMenuContent>
                </ContextMenu>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
