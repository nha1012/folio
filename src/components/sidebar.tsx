"use client";

import * as React from "react";
import {
  Archive,
  Bookmark,
  Check,
  ChevronDown,
  ChevronRight,
  CircleDot,
  Clock,
  FileText,
  Folder,
  FolderOpen,
  FolderPlus,
  MoreHorizontal,
  PanelLeftClose,
  Pencil,
  Plus,
  Search,
  Settings,
  Star,
  Trash2,
  Upload,
} from "lucide-react";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import type { FolderDTO, LibraryFilter, TagDTO, WorkspaceDTO } from "@/lib/types";

interface SidebarProps {
  width: number;
  onWidthChange: (width: number) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  workspaces: WorkspaceDTO[];
  activeWorkspace: WorkspaceDTO | null;
  onSelectWorkspace: (ws: WorkspaceDTO) => void;
  onCreateWorkspace: () => void;
  folders: FolderDTO[];
  tags: TagDTO[];
  filter: LibraryFilter;
  onSelectFilter: (filter: LibraryFilter) => void;
  onOpenSearch: () => void;
  onNewDocument: (folderId?: string | null) => void;
  onOpenImport: () => void;
  onOpenSettings: () => void;
  onCreateFolder: (parentId: string | null) => void;
  onRenameFolder: (folder: FolderDTO) => void;
  onDeleteFolder: (folder: FolderDTO) => void;
  onDropDocumentToFolder: (documentId: string, folderId: string | null) => void;
}

export function Sidebar({
  width,
  onWidthChange,
  collapsed,
  onToggleCollapse,
  workspaces,
  activeWorkspace,
  onSelectWorkspace,
  onCreateWorkspace,
  folders,
  tags,
  filter,
  onSelectFilter,
  onOpenSearch,
  onNewDocument,
  onOpenImport,
  onOpenSettings,
  onCreateFolder,
  onRenameFolder,
  onDeleteFolder,
  onDropDocumentToFolder,
}: SidebarProps) {
  const [collapsedFolders, setCollapsedFolders] = React.useState<Set<string>>(
    () => new Set()
  );
  const [dragOverFolderId, setDragOverFolderId] = React.useState<string | "root" | null>(
    null
  );
  const isResizingRef = React.useRef(false);

  const startResize = (e: React.MouseEvent) => {
    e.preventDefault();
    isResizingRef.current = true;
    const startX = e.clientX;
    const startW = width;

    const onMove = (moveEvent: MouseEvent) => {
      if (!isResizingRef.current) return;
      const next = Math.min(340, Math.max(195, startW + (moveEvent.clientX - startX)));
      onWidthChange(next);
    };

    const onUp = () => {
      isResizingRef.current = false;
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };

    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  const toggleExpand = (folderId: string) => {
    setCollapsedFolders((prev) => {
      const next = new Set(prev);
      if (next.has(folderId)) next.delete(folderId);
      else next.add(folderId);
      return next;
    });
  };

  const childrenByParent = React.useMemo(() => {
    const map = new Map<string | null, FolderDTO[]>();
    for (const f of folders) {
      const key = f.parentId ?? null;
      const list = map.get(key) ?? [];
      list.push(f);
      map.set(key, list);
    }
    return map;
  }, [folders]);

  const handleDragOver = (e: React.DragEvent, targetId: string | "root") => {
    if (e.dataTransfer.types.includes("application/x-folio-doc-id")) {
      e.preventDefault();
      e.dataTransfer.dropEffect = "move";
      setDragOverFolderId(targetId);
    }
  };

  const handleDrop = (e: React.DragEvent, targetId: string | null) => {
    e.preventDefault();
    setDragOverFolderId(null);
    const docId = e.dataTransfer.getData("application/x-folio-doc-id");
    if (docId) {
      onDropDocumentToFolder(docId, targetId);
    }
  };

  const renderFolderTree = (parentId: string | null, depth: number) => {
    const nodes = childrenByParent.get(parentId) ?? [];
    return nodes.map((folder) => {
      const children = childrenByParent.get(folder.id) ?? [];
      const hasChildren = children.length > 0;
      const isExpanded = !collapsedFolders.has(folder.id);
      const isActive = filter.type === "folder" && filter.folderId === folder.id;
      const isDragTarget = dragOverFolderId === folder.id;

      return (
        <div key={folder.id}>
          <ContextMenu>
            <ContextMenuTrigger asChild>
              <div
                onDragOver={(e) => handleDragOver(e, folder.id)}
                onDragLeave={() => setDragOverFolderId(null)}
                onDrop={(e) => handleDrop(e, folder.id)}
                onClick={() => onSelectFilter({ type: "folder", folderId: folder.id })}
                style={{ paddingLeft: `${8 + depth * 14}px` }}
                className={cn(
                  "group flex h-7 cursor-pointer items-center gap-1 rounded-[6px] pr-1.5 text-[13px] transition-colors duration-100 select-none",
                  isActive
                    ? "bg-[var(--accent-soft)] font-medium text-[var(--text-primary)]"
                    : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]",
                  isDragTarget && "ring-1 ring-[var(--accent)] bg-[var(--accent-soft)]"
                )}
              >
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (hasChildren) toggleExpand(folder.id);
                  }}
                  className={cn(
                    "flex h-4 w-4 shrink-0 items-center justify-center rounded-[3px] text-[var(--text-muted)] hover:text-[var(--text-primary)]",
                    !hasChildren && "opacity-0 pointer-events-none"
                  )}
                >
                  {isExpanded ? (
                    <ChevronDown className="h-3 w-3" />
                  ) : (
                    <ChevronRight className="h-3 w-3" />
                  )}
                </button>
                {isActive || isExpanded ? (
                  <FolderOpen
                    className={cn(
                      "h-4 w-4 shrink-0",
                      isActive ? "text-[var(--accent)]" : "text-[var(--text-muted)]"
                    )}
                  />
                ) : (
                  <Folder className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
                )}
                <span className="min-w-0 flex-1 truncate pl-0.5">{folder.name}</span>

                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button
                      type="button"
                      onClick={(e) => e.stopPropagation()}
                      className="flex h-5 w-5 items-center justify-center rounded-[4px] text-[var(--text-muted)] opacity-0 transition-opacity hover:bg-[var(--bg-active)] hover:text-[var(--text-primary)] group-hover:opacity-100"
                    >
                      <MoreHorizontal className="h-3.5 w-3.5" />
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start">
                    <DropdownMenuItem onClick={() => onNewDocument(folder.id)}>
                      <Plus className="h-3.5 w-3.5" />
                      New document here
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => onCreateFolder(folder.id)}>
                      <FolderPlus className="h-3.5 w-3.5" />
                      New subfolder
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => onRenameFolder(folder)}>
                      <Pencil className="h-3.5 w-3.5" />
                      Rename
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      destructive
                      onClick={() => onDeleteFolder(folder)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Delete folder
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </ContextMenuTrigger>
            <ContextMenuContent>
              <ContextMenuItem onClick={() => onNewDocument(folder.id)}>
                <Plus className="h-3.5 w-3.5" />
                New document here
              </ContextMenuItem>
              <ContextMenuItem onClick={() => onCreateFolder(folder.id)}>
                <FolderPlus className="h-3.5 w-3.5" />
                New subfolder
              </ContextMenuItem>
              <ContextMenuItem onClick={() => onRenameFolder(folder)}>
                <Pencil className="h-3.5 w-3.5" />
                Rename
              </ContextMenuItem>
              <ContextMenuSeparator />
              <ContextMenuItem
                destructive
                onClick={() => onDeleteFolder(folder)}
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete folder
              </ContextMenuItem>
            </ContextMenuContent>
          </ContextMenu>

          {hasChildren && isExpanded && renderFolderTree(folder.id, depth + 1)}
        </div>
      );
    });
  };

  if (collapsed) return null;

  return (
    <aside
      style={{ width }}
      className="relative flex h-full shrink-0 flex-col border-r border-[var(--border-subtle)] bg-[var(--bg-sidebar)] select-none"
    >
      {/* Workspace Switcher & Collapse */}
      <div className="flex h-11 items-center justify-between gap-1 px-2.5">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className="flex min-w-0 flex-1 items-center gap-2 rounded-[6px] px-1.5 py-1 text-left transition-colors hover:bg-[var(--bg-hover)] cursor-pointer"
            >
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-[5px] bg-[var(--accent)] text-[11px] font-semibold text-white">
                {activeWorkspace?.icon || "F"}
              </span>
              <span className="truncate text-[13px] font-medium text-[var(--text-primary)]">
                {activeWorkspace?.name || "Folio"}
              </span>
              <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-[210px]">
            <DropdownMenuLabel>Workspaces</DropdownMenuLabel>
            {workspaces.map((ws) => (
              <DropdownMenuItem
                key={ws.id}
                onClick={() => onSelectWorkspace(ws)}
              >
                <span className="flex h-4 w-4 items-center justify-center rounded-[4px] bg-[var(--accent-soft)] text-[10px] font-semibold text-[var(--accent)]">
                  {ws.icon}
                </span>
                <span className="flex-1 truncate">{ws.name}</span>
                {ws.id === activeWorkspace?.id && (
                  <Check className="h-3.5 w-3.5 text-[var(--accent)]" />
                )}
              </DropdownMenuItem>
            ))}
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={onCreateWorkspace}>
              <Plus className="h-3.5 w-3.5" />
              New workspace
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        <button
          type="button"
          onClick={onToggleCollapse}
          title="Collapse sidebar (⌘\)"
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
        >
          <PanelLeftClose className="h-4 w-4" />
        </button>
      </div>

      {/* Global Search & New Document */}
      <div className="space-y-1.5 px-2.5 pb-2">
        <button
          type="button"
          onClick={onOpenSearch}
          className="flex h-7 w-full items-center gap-2 rounded-[6px] border border-[var(--border-default)] bg-[var(--bg-input)] px-2 text-[12.5px] text-[var(--text-muted)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-secondary)] cursor-pointer"
        >
          <Search className="h-3.5 w-3.5" />
          <span className="flex-1 text-left">Search...</span>
          <kbd className="rounded-[4px] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-1 font-mono text-[10px] text-[var(--text-muted)]">
            ⌘K
          </kbd>
        </button>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() =>
              onNewDocument(filter.type === "folder" ? filter.folderId : null)
            }
            className="flex h-7 flex-1 items-center justify-center gap-1.5 rounded-[6px] border border-[var(--border-default)] bg-[var(--bg-surface)] px-2 text-[12.5px] font-medium text-[var(--text-primary)] shadow-[var(--shadow-sm)] transition-colors hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5 text-[var(--accent)]" />
            New document
          </button>
          <button
            type="button"
            onClick={onOpenImport}
            title="Import HTML"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-secondary)] shadow-[var(--shadow-sm)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <Upload className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Main Nav */}
      <div className="flex-1 overflow-y-auto px-2 py-1">
        <div className="space-y-0.5">
          <NavRow
            icon={FileText}
            label="All documents"
            active={filter.type === "all"}
            dragHighlight={dragOverFolderId === "root"}
            onDragOver={(e) => handleDragOver(e, "root")}
            onDragLeave={() => setDragOverFolderId(null)}
            onDrop={(e) => handleDrop(e, null)}
            onClick={() => onSelectFilter({ type: "all" })}
          />
          <NavRow
            icon={CircleDot}
            label="Unread"
            active={filter.type === "unread"}
            onClick={() => onSelectFilter({ type: "unread" })}
          />
          <NavRow
            icon={Clock}
            label="Recent"
            active={filter.type === "recent"}
            onClick={() => onSelectFilter({ type: "recent" })}
          />
          <NavRow
            icon={Star}
            label="Favorites"
            active={filter.type === "favorites"}
            onClick={() => onSelectFilter({ type: "favorites" })}
          />
          <NavRow
            icon={Bookmark}
            label="Bookmarks"
            active={filter.type === "bookmarks"}
            onClick={() => onSelectFilter({ type: "bookmarks" })}
          />
        </div>

        {/* Folders Section */}
        <div className="mt-4">
          <div className="mb-1 flex items-center justify-between px-2">
            <span className="text-[11px] font-medium tracking-[0.02em] text-[var(--text-muted)]">
              Folders
            </span>
            <button
              type="button"
              onClick={() => onCreateFolder(null)}
              title="New folder"
              className="flex h-5 w-5 items-center justify-center rounded-[4px] text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>
          {folders.length === 0 ? (
            <div className="px-2 py-1 text-[12px] text-[var(--text-muted)]">
              No folders yet
            </div>
          ) : (
            <div className="space-y-0.5">{renderFolderTree(null, 0)}</div>
          )}
        </div>

        {/* Tags Section */}
        {tags.length > 0 && (
          <div className="mt-4">
            <div className="mb-1 px-2 text-[11px] font-medium tracking-[0.02em] text-[var(--text-muted)]">
              Tags
            </div>
            <div className="space-y-0.5">
              {tags.map((tag) => {
                const isActive = filter.type === "tag" && filter.tagId === tag.id;
                return (
                  <button
                    key={tag.id}
                    type="button"
                    onClick={() => onSelectFilter({ type: "tag", tagId: tag.id })}
                    className={cn(
                      "flex h-7 w-full items-center gap-2 rounded-[6px] px-2 text-left text-[13px] transition-colors duration-100 cursor-pointer",
                      isActive
                        ? "bg-[var(--accent-soft)] font-medium text-[var(--text-primary)]"
                        : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                    )}
                  >
                    <span
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{ backgroundColor: tag.color }}
                    />
                    <span className="truncate">{tag.name}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Bottom Utility Nav */}
      <div className="space-y-0.5 border-t border-[var(--border-subtle)] p-2">
        <NavRow
          icon={Archive}
          label="Archive"
          active={filter.type === "archive"}
          onClick={() => onSelectFilter({ type: "archive" })}
        />
        <NavRow
          icon={Trash2}
          label="Trash"
          active={filter.type === "trash"}
          onClick={() => onSelectFilter({ type: "trash" })}
        />
        <NavRow
          icon={Settings}
          label="Settings"
          active={false}
          onClick={onOpenSettings}
        />
      </div>

      {/* Drag Resize Handle */}
      <div
        onMouseDown={startResize}
        className="absolute bottom-0 right-0 top-0 w-1 cursor-col-resize transition-colors hover:bg-[var(--accent)]/40"
      />
    </aside>
  );
}

function NavRow({
  icon: Icon,
  label,
  active,
  dragHighlight,
  onClick,
  onDragOver,
  onDragLeave,
  onDrop,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  active: boolean;
  dragHighlight?: boolean;
  onClick: () => void;
  onDragOver?: (e: React.DragEvent) => void;
  onDragLeave?: () => void;
  onDrop?: (e: React.DragEvent) => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      className={cn(
        "flex h-7 w-full items-center gap-2 rounded-[6px] px-2 text-left text-[13px] transition-colors duration-100 cursor-pointer",
        active
          ? "bg-[var(--accent-soft)] font-medium text-[var(--text-primary)]"
          : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]",
        dragHighlight && "ring-1 ring-[var(--accent)] bg-[var(--accent-soft)]"
      )}
    >
      <Icon
        className={cn(
          "h-4 w-4 shrink-0",
          active ? "text-[var(--accent)]" : "text-[var(--text-muted)]"
        )}
      />
      <span className="truncate">{label}</span>
    </button>
  );
}
