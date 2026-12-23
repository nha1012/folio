"use client";

import * as React from "react";
import { Loader2 } from "lucide-react";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthScreen } from "@/components/auth-screen";
import { Sidebar } from "@/components/sidebar";
import {
  DocumentLibrary,
  type SortField,
  type SortOrder,
} from "@/components/document-library";
import { DocumentWorkspace } from "@/components/document-workspace";
import { KarakeepLibrary } from "@/components/karakeep-library";
import { ImportModal } from "@/components/import-modal";
import { CommandPalette } from "@/components/command-palette";
import { SettingsModal } from "@/components/settings-modal";
import { PromptDialog } from "@/components/prompt-dialog";
import type {
  DocumentDetailDTO,
  DocumentSummaryDTO,
  FolderDTO,
  LibraryFilter,
  TagDTO,
  UserDTO,
  WorkspaceDTO,
} from "@/lib/types";

type PromptState =
  | null
  | { type: "create-workspace" }
  | { type: "create-folder"; parentId: string | null }
  | { type: "rename-folder"; folder: FolderDTO }
  | { type: "rename-document"; doc: DocumentSummaryDTO };

export function FolioApp() {
  const [booting, setBooting] = React.useState(true);
  const [user, setUser] = React.useState<UserDTO | null>(null);
  const [needsSetup, setNeedsSetup] = React.useState(false);
  const [allowRegistration, setAllowRegistration] = React.useState(false);
  const [previewOrigin, setPreviewOrigin] = React.useState<string | null>(null);

  // Workspace data
  const [workspaces, setWorkspaces] = React.useState<WorkspaceDTO[]>([]);
  const [activeWorkspaceId, setActiveWorkspaceId] = React.useState<string | null>(null);
  const [folders, setFolders] = React.useState<FolderDTO[]>([]);
  const [tags, setTags] = React.useState<TagDTO[]>([]);
  const [documents, setDocuments] = React.useState<
    (DocumentSummaryDTO & { htmlContent?: string })[]
  >([]);
  const [loadingDocs, setLoadingDocs] = React.useState(false);

  // Navigation & view state
  const [filter, setFilter] = React.useState<LibraryFilter>({ type: "all" });
  const [viewMode, setViewMode] = React.useState<"list" | "grid">("list");
  const [sortField, setSortField] = React.useState<SortField>("updatedAt");
  const [sortOrder, setSortOrder] = React.useState<SortOrder>("desc");
  const [activeDoc, setActiveDoc] = React.useState<DocumentDetailDTO | null>(null);

  // Shell & modals
  const [sidebarWidth, setSidebarWidth] = React.useState(240);
  const [sidebarCollapsed, setSidebarCollapsed] = React.useState(false);
  const [importOpen, setImportOpen] = React.useState(false);
  const [commandOpen, setCommandOpen] = React.useState(false);
  const [settingsOpen, setSettingsOpen] = React.useState(false);
  const [settingsTab, setSettingsTab] = React.useState<"general" | "ai" | "karakeep" | "api" | "backup">("general");
  const [promptState, setPromptState] = React.useState<PromptState>(null);

  const activeWorkspace = React.useMemo(
    () => workspaces.find((w) => w.id === activeWorkspaceId) ?? workspaces[0] ?? null,
    [workspaces, activeWorkspaceId]
  );

  // Initial auth check
  const checkAuth = React.useCallback(async () => {
    try {
      const res = await fetch("/api/auth/me");
      if (res.ok) {
        const data = await res.json();
        setUser(data.user);
        setNeedsSetup(Boolean(data.needsSetup));
        setAllowRegistration(Boolean(data.allowRegistration));
        setPreviewOrigin(data.previewOrigin || null);
      }
    } finally {
      setBooting(false);
    }
  }, []);

  React.useEffect(() => {
    let cancelled = false;
    fetch("/api/auth/me")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (cancelled) return;
        if (data) {
          setUser(data.user);
          setNeedsSetup(Boolean(data.needsSetup));
          setAllowRegistration(Boolean(data.allowRegistration));
          setPreviewOrigin(data.previewOrigin || null);
        }
      })
      .finally(() => {
        if (!cancelled) setBooting(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Load workspaces once authenticated
  const loadWorkspaces = React.useCallback(async () => {
    const res = await fetch("/api/workspaces");
    if (res.ok) {
      const data = await res.json();
      const list: WorkspaceDTO[] = data.workspaces || [];
      setWorkspaces(list);
      setActiveWorkspaceId((prev) =>
        prev && list.some((w) => w.id === prev) ? prev : list[0]?.id ?? null
      );
    }
  }, []);

  React.useEffect(() => {
    if (!user) return;
    let cancelled = false;
    fetch("/api/workspaces")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (cancelled || !data) return;
        const list: WorkspaceDTO[] = data.workspaces || [];
        setWorkspaces(list);
        setActiveWorkspaceId((prev) =>
          prev && list.some((w) => w.id === prev) ? prev : list[0]?.id ?? null
        );
      });
    return () => {
      cancelled = true;
    };
  }, [user]);

  // Load folders & tags when workspace changes
  const loadWorkspaceMeta = React.useCallback(async (wsId: string) => {
    const [fRes, tRes] = await Promise.all([
      fetch(`/api/folders?workspaceId=${encodeURIComponent(wsId)}`),
      fetch(`/api/tags?workspaceId=${encodeURIComponent(wsId)}`),
    ]);
    if (fRes.ok) {
      const fData = await fRes.json();
      setFolders(fData.folders || []);
    }
    if (tRes.ok) {
      const tData = await tRes.json();
      setTags(tData.tags || []);
    }
  }, []);

  // Load documents when workspace, filter, sort, or viewMode changes
  const loadDocuments = React.useCallback(async () => {
    if (!activeWorkspace || filter.type === "bookmarks") return;
    setLoadingDocs(true);
    try {
      const params = new URLSearchParams({
        workspaceId: activeWorkspace.id,
        sort: sortField,
        order: sortOrder,
      });
      if (viewMode === "grid") {
        params.set("includeHtml", "true");
      }
      if (filter.type === "folder") {
        params.set("filter", "all");
        params.set("folderId", filter.folderId);
      } else if (filter.type === "tag") {
        params.set("filter", "all");
        params.set("tagId", filter.tagId);
      } else {
        params.set("filter", filter.type);
      }

      const res = await fetch(`/api/documents?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setDocuments(data.documents || []);
      }
    } finally {
      setLoadingDocs(false);
    }
  }, [activeWorkspace, filter, sortField, sortOrder, viewMode]);

  React.useEffect(() => {
    if (!activeWorkspace || filter.type === "bookmarks") return;
    let cancelled = false;
    const wsId = activeWorkspace.id;
    Promise.all([
      fetch(`/api/folders?workspaceId=${encodeURIComponent(wsId)}`).then((r) =>
        r.ok ? r.json() : null
      ),
      fetch(`/api/tags?workspaceId=${encodeURIComponent(wsId)}`).then((r) =>
        r.ok ? r.json() : null
      ),
    ]).then(([fData, tData]) => {
      if (cancelled) return;
      if (fData) setFolders(fData.folders || []);
      if (tData) setTags(tData.tags || []);
    });
    return () => {
      cancelled = true;
    };
  }, [activeWorkspace]);

  React.useEffect(() => {
    if (!activeWorkspace || filter.type === "bookmarks") return;
    let cancelled = false;
    const params = new URLSearchParams({
      workspaceId: activeWorkspace.id,
      sort: sortField,
      order: sortOrder,
    });
    if (viewMode === "grid") {
      params.set("includeHtml", "true");
    }
    if (filter.type === "folder") {
      params.set("filter", "all");
      params.set("folderId", filter.folderId);
    } else if (filter.type === "tag") {
      params.set("filter", "all");
      params.set("tagId", filter.tagId);
    } else {
      params.set("filter", filter.type);
    }

    fetch(`/api/documents?${params.toString()}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!cancelled && data) setDocuments(data.documents || []);
      });
    return () => {
      cancelled = true;
    };
  }, [activeWorkspace, filter, sortField, sortOrder, viewMode]);

  // Global keyboard shortcuts: Cmd/Ctrl+K (Command Palette), Cmd/Ctrl+\ (Toggle Sidebar)
  React.useEffect(() => {
    if (!user) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCommandOpen((o) => !o);
      } else if ((e.metaKey || e.ctrlKey) && e.key === "\\") {
        e.preventDefault();
        setSidebarCollapsed((c) => !c);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [user]);

  const openDocument = async (docId: string) => {
    const res = await fetch(`/api/documents/${docId}?markRead=true`);
    if (res.ok) {
      const data = await res.json();
      setActiveDoc(data.document);
      setDocuments((prev) =>
        prev.map((d) => (d.id === docId ? { ...d, isRead: true } : d))
      );
    }
  };

  const createBlankDocument = async (folderId?: string | null) => {
    if (!activeWorkspace) return;
    const res = await fetch("/api/documents", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        workspaceId: activeWorkspace.id,
        folderId: folderId ?? (filter.type === "folder" ? filter.folderId : null),
      }),
    });
    if (res.ok) {
      const data = await res.json();
      await loadDocuments();
      await openDocument(data.document.id);
    }
  };

  const handleToggleFavorite = async (doc: DocumentSummaryDTO) => {
    const nextFav = !doc.isFavorite;
    setDocuments((prev) =>
      prev.map((d) => (d.id === doc.id ? { ...d, isFavorite: nextFav } : d))
    );
    await fetch(`/api/documents/${doc.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isFavorite: nextFav }),
    });
    if (filter.type === "favorites") loadDocuments();
  };

  const handleToggleRead = async (doc: DocumentSummaryDTO) => {
    const nextRead = !doc.isRead;
    setDocuments((prev) =>
      prev.map((d) => (d.id === doc.id ? { ...d, isRead: nextRead } : d))
    );
    await fetch(`/api/documents/${doc.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isRead: nextRead }),
    });
    if (filter.type === "unread") loadDocuments();
  };

  const handleMoveDocument = async (docId: string, folderId: string | null) => {
    await fetch(`/api/documents/${docId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ folderId }),
    });
    loadDocuments();
  };

  const handleToggleDocTag = async (doc: DocumentSummaryDTO, tagId: string) => {
    const has = doc.tags.some((t) => t.id === tagId);
    const nextIds = has
      ? doc.tags.filter((t) => t.id !== tagId).map((t) => t.id)
      : [...doc.tags.map((t) => t.id), tagId];
    await fetch(`/api/documents/${doc.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tagIds: nextIds }),
    });
    loadDocuments();
  };

  const handleDuplicateDocument = async (doc: DocumentSummaryDTO) => {
    const detailRes = await fetch(`/api/documents/${doc.id}`);
    if (!detailRes.ok) return;
    const { document: full } = await detailRes.json();
    const res = await fetch("/api/documents", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        workspaceId: full.workspaceId,
        folderId: full.folderId,
        title: `${full.title} (Copy)`,
        htmlContent: full.htmlContent,
        allowExternalNetwork: full.allowExternalNetwork,
        tagIds: full.tags.map((t: TagDTO) => t.id),
      }),
    });
    if (res.ok) {
      loadDocuments();
    }
  };

  const handleArchiveDocument = async (
    doc: DocumentSummaryDTO,
    archive: boolean
  ) => {
    await fetch(`/api/documents/${doc.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isArchived: archive }),
    });
    if (activeDoc?.id === doc.id) {
      setActiveDoc(null);
    }
    loadDocuments();
  };

  const handleDeleteDocument = async (
    doc: DocumentSummaryDTO,
    permanent = false
  ) => {
    await fetch(
      `/api/documents/${doc.id}${permanent ? "?permanent=true" : ""}`,
      { method: "DELETE" }
    );
    if (activeDoc?.id === doc.id) {
      setActiveDoc(null);
    }
    loadDocuments();
  };

  const handleRestoreDocument = async (doc: DocumentSummaryDTO) => {
    await fetch(`/api/documents/${doc.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ deletedAt: null, isArchived: false }),
    });
    loadDocuments();
  };

  const handleBulkAction = async (
    documentIds: string[],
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
  ) => {
    await fetch("/api/documents/bulk", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ documentIds, action, ...extra }),
    });
    loadDocuments();
  };

  const handleCreateTag = async (name: string): Promise<TagDTO | null> => {
    if (!activeWorkspace) return null;
    const res = await fetch("/api/tags", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ workspaceId: activeWorkspace.id, name }),
    });
    if (res.ok) {
      const data = await res.json();
      await loadWorkspaceMeta(activeWorkspace.id);
      return data.tag;
    }
    return null;
  };

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    setSettingsOpen(false);
    setActiveDoc(null);
    setUser(null);
    checkAuth();
  };

  if (booting) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-[var(--bg-app)] text-[var(--text-muted)]">
        <Loader2 className="h-4 w-4 animate-spin" />
      </div>
    );
  }

  if (!user) {
    return (
      <AuthScreen
        needsSetup={needsSetup}
        allowRegistration={allowRegistration}
        onAuthenticated={(u) => {
          setUser(u);
          setNeedsSetup(false);
        }}
      />
    );
  }

  return (
    <TooltipProvider delayDuration={300}>
      <div className="flex h-full w-full overflow-hidden bg-[var(--bg-app)]">
        <Sidebar
          width={sidebarWidth}
          onWidthChange={setSidebarWidth}
          collapsed={sidebarCollapsed}
          onToggleCollapse={() => setSidebarCollapsed(true)}
          workspaces={workspaces}
          activeWorkspace={activeWorkspace}
          onSelectWorkspace={(ws) => {
            setActiveWorkspaceId(ws.id);
            setActiveDoc(null);
            setFilter({ type: "all" });
          }}
          onCreateWorkspace={() => setPromptState({ type: "create-workspace" })}
          folders={folders}
          tags={tags}
          filter={filter}
          onSelectFilter={(next) => {
            setFilter(next);
            setActiveDoc(null);
          }}
          onOpenSearch={() => setCommandOpen(true)}
          onNewDocument={(folderId) => createBlankDocument(folderId)}
          onOpenImport={() => setImportOpen(true)}
          onOpenSettings={() => {
            setSettingsTab("general");
            setSettingsOpen(true);
          }}
          onCreateFolder={(parentId) =>
            setPromptState({ type: "create-folder", parentId })
          }
          onRenameFolder={(folder) =>
            setPromptState({ type: "rename-folder", folder })
          }
          onDeleteFolder={async (folder) => {
            await fetch(`/api/folders/${folder.id}`, { method: "DELETE" });
            if (filter.type === "folder" && filter.folderId === folder.id) {
              setFilter({ type: "all" });
            }
            if (activeWorkspace) {
              loadWorkspaceMeta(activeWorkspace.id);
              loadDocuments();
            }
          }}
          onDropDocumentToFolder={handleMoveDocument}
        />

        {activeDoc ? (
          <DocumentWorkspace
            key={activeDoc.id}
            document={activeDoc}
            workspace={activeWorkspace}
            folders={folders}
            tags={tags}
            previewOrigin={previewOrigin}
            sidebarCollapsed={sidebarCollapsed}
            onExpandSidebar={() => setSidebarCollapsed(false)}
            onBackToLibrary={() => {
              setActiveDoc(null);
              loadDocuments();
            }}
            onDocumentUpdated={(updated) => {
              setActiveDoc(updated);
              setDocuments((prev) =>
                prev.map((d) => (d.id === updated.id ? { ...d, ...updated } : d))
              );
            }}
            onDuplicateDocument={handleDuplicateDocument}
            onDeleteDocument={(d) => handleDeleteDocument(d, false)}
            onArchiveDocument={handleArchiveDocument}
            onCreateTag={handleCreateTag}
            onOpenAiSettings={() => {
              setSettingsTab("ai");
              setSettingsOpen(true);
            }}
          />
        ) : filter.type === "bookmarks" ? (
          <KarakeepLibrary
            sidebarCollapsed={sidebarCollapsed}
            onExpandSidebar={() => setSidebarCollapsed(false)}
            workspaceId={activeWorkspace?.id ?? null}
            onOpenKarakeepSettings={() => {
              setSettingsTab("karakeep");
              setSettingsOpen(true);
            }}
            onConvertedToNote={async (docId) => {
              setFilter({ type: "all" });
              await openDocument(docId);
            }}
          />
        ) : (
          <DocumentLibrary
            sidebarCollapsed={sidebarCollapsed}
            onExpandSidebar={() => setSidebarCollapsed(false)}
            filter={filter}
            documents={documents}
            folders={folders}
            tags={tags}
            loading={loadingDocs}
            viewMode={viewMode}
            onViewModeChange={setViewMode}
            sortField={sortField}
            sortOrder={sortOrder}
            onSortChange={(field, order) => {
              setSortField(field);
              setSortOrder(order);
            }}
            onOpenDocument={openDocument}
            onNewDocument={() => createBlankDocument()}
            onOpenImport={() => setImportOpen(true)}
            onToggleFavorite={handleToggleFavorite}
            onToggleRead={handleToggleRead}
            onRenameDocument={(doc) =>
              setPromptState({ type: "rename-document", doc })
            }
            onDuplicateDocument={handleDuplicateDocument}
            onMoveDocument={handleMoveDocument}
            onToggleDocumentTag={handleToggleDocTag}
            onArchiveDocument={handleArchiveDocument}
            onDeleteDocument={handleDeleteDocument}
            onRestoreDocument={handleRestoreDocument}
            onBulkAction={handleBulkAction}
          />
        )}

        {/* Modals */}
        {activeWorkspace && (
          <ImportModal
            open={importOpen}
            onOpenChange={setImportOpen}
            workspaceId={activeWorkspace.id}
            folders={folders}
            defaultFolderId={filter.type === "folder" ? filter.folderId : null}
            onImported={async (ids) => {
              await loadDocuments();
              if (ids.length === 1) {
                await openDocument(ids[0]);
              }
            }}
          />
        )}

        <CommandPalette
          open={commandOpen}
          onOpenChange={setCommandOpen}
          workspaceId={activeWorkspace?.id ?? null}
          folders={folders}
          recentDocuments={documents}
          onOpenDocument={openDocument}
          onSelectFilter={(next) => {
            setFilter(next);
            setActiveDoc(null);
          }}
          onNewDocument={() => createBlankDocument()}
          onOpenImport={() => setImportOpen(true)}
          onCreateFolder={() =>
            setPromptState({ type: "create-folder", parentId: null })
          }
          onToggleSidebar={() => setSidebarCollapsed((c) => !c)}
          onOpenSettings={() => {
            setSettingsTab("general");
            setSettingsOpen(true);
          }}
        />

        <SettingsModal
          key={`settings-${settingsTab}-${settingsOpen ? "open" : "closed"}`}
          open={settingsOpen}
          onOpenChange={setSettingsOpen}
          initialTab={settingsTab}
          user={user}
          workspace={activeWorkspace}
          onWorkspaceUpdated={(ws) => {
            setWorkspaces((prev) => prev.map((w) => (w.id === ws.id ? ws : w)));
          }}
          onRestored={() => {
            loadWorkspaces();
          }}
          onLogout={handleLogout}
        />

        <PromptDialog
          key={
            promptState
              ? `${promptState.type}-${
                  promptState.type === "rename-folder"
                    ? promptState.folder.id
                    : promptState.type === "rename-document"
                      ? promptState.doc.id
                      : "new"
                }`
              : "closed"
          }
          open={promptState !== null}
          title={
            promptState?.type === "create-workspace"
              ? "New workspace"
              : promptState?.type === "create-folder"
                ? "New folder"
                : promptState?.type === "rename-folder"
                  ? "Rename folder"
                  : "Rename document"
          }
          placeholder={
            promptState?.type === "create-workspace"
              ? "Workspace name"
              : promptState?.type === "create-folder" ||
                  promptState?.type === "rename-folder"
                ? "Folder name"
                : "Document title"
          }
          initialValue={
            promptState?.type === "rename-folder"
              ? promptState.folder.name
              : promptState?.type === "rename-document"
                ? promptState.doc.title
                : ""
          }
          confirmLabel={
            promptState?.type === "create-workspace" ||
            promptState?.type === "create-folder"
              ? "Create"
              : "Save"
          }
          onClose={() => setPromptState(null)}
          onConfirm={async (val) => {
            if (!promptState) return;
            if (promptState.type === "create-workspace") {
              const res = await fetch("/api/workspaces", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ name: val }),
              });
              if (res.ok) {
                const data = await res.json();
                await loadWorkspaces();
                setActiveWorkspaceId(data.workspace.id);
              }
            } else if (promptState.type === "create-folder" && activeWorkspace) {
              await fetch("/api/folders", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  workspaceId: activeWorkspace.id,
                  parentId: promptState.parentId,
                  name: val,
                }),
              });
              await loadWorkspaceMeta(activeWorkspace.id);
            } else if (promptState.type === "rename-folder" && activeWorkspace) {
              await fetch(`/api/folders/${promptState.folder.id}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ name: val }),
              });
              await loadWorkspaceMeta(activeWorkspace.id);
            } else if (promptState.type === "rename-document") {
              await fetch(`/api/documents/${promptState.doc.id}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ title: val }),
              });
              await loadDocuments();
            }
          }}
        />
      </div>
    </TooltipProvider>
  );
}
