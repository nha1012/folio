"use client";

import * as React from "react";
import { useTheme } from "next-themes";
import {
  Bookmark,
  Check,
  Copy,
  Database,
  Download,
  Key,
  Laptop,
  Loader2,
  LogOut,
  Moon,
  Plus,
  Settings,
  Sparkles,
  Sun,
  Trash2,
  Upload,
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
import { Switch } from "@/components/ui/switch";
import { cn, formatRelativeDate } from "@/lib/utils";
import type { ApiKeyDTO, UserDTO, WorkspaceDTO } from "@/lib/types";

interface SettingsModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialTab?: "general" | "ai" | "karakeep" | "api" | "backup";
  user: UserDTO;
  workspace: WorkspaceDTO | null;
  onWorkspaceUpdated: (ws: WorkspaceDTO) => void;
  onRestored: () => void;
  onLogout: () => void;
}

export function SettingsModal({
  open,
  onOpenChange,
  initialTab = "general",
  user,
  workspace,
  onWorkspaceUpdated,
  onRestored,
  onLogout,
}: SettingsModalProps) {
  const { theme, setTheme } = useTheme();
  const [tab, setTab] = React.useState<"general" | "ai" | "karakeep" | "api" | "backup">(initialTab);

  // Karakeep settings
  const [kkUrl, setKkUrl] = React.useState("https://karakeep.129.80.143.125.sslip.io");
  const [kkHasKey, setKkHasKey] = React.useState(false);
  const [kkKeyPreview, setKkKeyPreview] = React.useState<string | null>(null);
  const [kkSource, setKkSource] = React.useState<"user" | "env" | "none">("none");
  const [kkKeyInput, setKkKeyInput] = React.useState("");
  const [savingKk, setSavingKk] = React.useState(false);
  const [testingKk, setTestingKk] = React.useState(false);
  const [kkMsg, setKkMsg] = React.useState<string | null>(null);
  const [kkError, setKkError] = React.useState<string | null>(null);

  // AI settings
  const [aiHasKey, setAiHasKey] = React.useState(false);
  const [aiKeyPreview, setAiKeyPreview] = React.useState<string | null>(null);
  const [aiSource, setAiSource] = React.useState<"user" | "env" | "none">("none");
  const [aiModel, setAiModel] = React.useState("gemini-3.5-flash-lite");
  const [aiKeyInput, setAiKeyInput] = React.useState("");
  const [savingAi, setSavingAi] = React.useState(false);
  const [aiSavedMsg, setAiSavedMsg] = React.useState<string | null>(null);

  // Workspace settings
  const [wsNameDraft, setWsNameDraft] = React.useState<string | null>(null);
  const wsName = wsNameDraft ?? workspace?.name ?? "";
  const [savingWs, setSavingWs] = React.useState(false);

  // API keys
  const [apiKeys, setApiKeys] = React.useState<ApiKeyDTO[]>([]);
  const [newKeyName, setNewKeyName] = React.useState("");
  const [createdSecret, setCreatedSecret] = React.useState<string | null>(null);
  const [copiedSecret, setCopiedSecret] = React.useState(false);
  const [loadingKeys, setLoadingKeys] = React.useState(false);

  // Backup / Restore
  const [restoring, setRestoring] = React.useState(false);
  const [restoreMessage, setRestoreMessage] = React.useState<string | null>(null);
  const restoreInputRef = React.useRef<HTMLInputElement | null>(null);

  const loadApiKeys = React.useCallback(async () => {
    setLoadingKeys(true);
    try {
      const res = await fetch("/api/api-keys");
      if (res.ok) {
        const data = await res.json();
        setApiKeys(data.apiKeys || []);
      }
    } finally {
      setLoadingKeys(false);
    }
  }, []);

  React.useEffect(() => {
    if (!open || tab !== "api") return;
    let cancelled = false;
    fetch("/api/api-keys")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!cancelled && data) setApiKeys(data.apiKeys || []);
      });
    return () => {
      cancelled = true;
    };
  }, [open, tab]);

  React.useEffect(() => {
    if (!open || tab !== "karakeep") return;
    let cancelled = false;
    fetch("/api/karakeep/settings")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!cancelled && data) {
          setKkUrl(data.baseUrl || "https://karakeep.129.80.143.125.sslip.io");
          setKkHasKey(Boolean(data.hasKey));
          setKkKeyPreview(data.keyPreview || null);
          setKkSource(data.source || "none");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [open, tab]);

  const handleSaveKarakeep = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingKk(true);
    setKkMsg(null);
    setKkError(null);
    try {
      const res = await fetch("/api/karakeep/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          baseUrl: kkUrl.trim() || undefined,
          apiKey: kkKeyInput.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setKkError(data.error || "Failed to save Karakeep settings.");
      } else {
        setKkUrl(data.baseUrl);
        setKkHasKey(Boolean(data.hasKey));
        setKkKeyPreview(data.keyPreview || null);
        setKkSource(data.source || "none");
        setKkKeyInput("");
        setKkMsg("Saved Karakeep settings.");
      }
    } finally {
      setSavingKk(false);
    }
  };

  const handleClearKarakeepKey = async () => {
    setSavingKk(true);
    setKkMsg(null);
    setKkError(null);
    try {
      const res = await fetch("/api/karakeep/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ clearApiKey: true }),
      });
      if (res.ok) {
        const data = await res.json();
        setKkHasKey(Boolean(data.hasKey));
        setKkKeyPreview(data.keyPreview || null);
        setKkSource(data.source || "none");
        setKkMsg("Removed Karakeep API key.");
      }
    } finally {
      setSavingKk(false);
    }
  };

  const handleTestKarakeep = async () => {
    setTestingKk(true);
    setKkMsg(null);
    setKkError(null);
    try {
      const res = await fetch("/api/karakeep/settings", { method: "POST" });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setKkError(data.error || "Connection test failed.");
      } else {
        const who = data.profile?.email || data.profile?.name || "connected";
        setKkMsg(`Connected to Karakeep (${who}).`);
      }
    } finally {
      setTestingKk(false);
    }
  };

  React.useEffect(() => {
    if (!open || tab !== "ai") return;
    let cancelled = false;
    fetch("/api/ai/settings")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!cancelled && data) {
          setAiHasKey(Boolean(data.hasKey));
          setAiKeyPreview(data.keyPreview || null);
          setAiSource(data.source || "none");
          setAiModel(data.model || "gemini-3.5-flash-lite");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [open, tab]);

  const handleSaveAi = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingAi(true);
    setAiSavedMsg(null);
    try {
      const res = await fetch("/api/ai/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          geminiApiKey: aiKeyInput.trim() || undefined,
          geminiModel: aiModel,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setAiHasKey(Boolean(data.hasKey));
        setAiKeyPreview(data.keyPreview || null);
        setAiSource(data.source || "none");
        setAiModel(data.model);
        setAiKeyInput("");
        setAiSavedMsg("Saved AI settings.");
      }
    } finally {
      setSavingAi(false);
    }
  };

  const handleClearAiKey = async () => {
    setSavingAi(true);
    setAiSavedMsg(null);
    try {
      const res = await fetch("/api/ai/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ clearApiKey: true }),
      });
      if (res.ok) {
        const data = await res.json();
        setAiHasKey(Boolean(data.hasKey));
        setAiKeyPreview(data.keyPreview || null);
        setAiSource(data.source || "none");
        setAiSavedMsg("Removed saved API key.");
      }
    } finally {
      setSavingAi(false);
    }
  };

  const handleSaveWorkspace = async () => {
    if (!workspace || !wsName.trim()) return;
    setSavingWs(true);
    try {
      const res = await fetch(`/api/workspaces/${workspace.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: wsName.trim() }),
      });
      if (res.ok) {
        const data = await res.json();
        setWsNameDraft(null);
        onWorkspaceUpdated(data.workspace);
      }
    } finally {
      setSavingWs(false);
    }
  };

  const handleToggleDefaultNetwork = async (checked: boolean) => {
    if (!workspace) return;
    const res = await fetch(`/api/workspaces/${workspace.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ defaultAllowExternalNetwork: checked }),
    });
    if (res.ok) {
      const data = await res.json();
      onWorkspaceUpdated(data.workspace);
    }
  };

  const handleCreateApiKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newKeyName.trim()) return;
    const res = await fetch("/api/api-keys", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: newKeyName.trim() }),
    });
    if (res.ok) {
      const data = await res.json();
      setCreatedSecret(data.secret);
      setNewKeyName("");
      loadApiKeys();
    }
  };

  const handleRevokeApiKey = async (id: string) => {
    await fetch(`/api/api-keys/${id}`, { method: "DELETE" });
    setApiKeys((prev) => prev.filter((k) => k.id !== id));
  };

  const handleRestoreFile = async (file: File | null) => {
    if (!file) return;
    setRestoring(true);
    setRestoreMessage(null);
    try {
      const text = await file.text();
      const res = await fetch("/api/restore", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: text,
      });
      const data = await res.json();
      if (!res.ok) {
        setRestoreMessage(data.error || "Restore failed.");
      } else {
        setRestoreMessage(
          `Restored ${data.restoredWorkspaces} workspace(s) and ${data.restoredDocuments} document(s).`
        );
        onRestored();
      }
    } catch {
      setRestoreMessage("Invalid JSON backup file.");
    } finally {
      setRestoring(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[620px] p-0 overflow-hidden">
        <DialogHeader>
          <DialogTitle>Settings</DialogTitle>
          <DialogDescription>
            Manage workspace preferences, REST API keys for n8n, and backups.
          </DialogDescription>
        </DialogHeader>

        <div className="flex min-h-[380px]">
          {/* Left Tab Nav */}
          <div className="w-40 shrink-0 space-y-0.5 border-r border-[var(--border-subtle)] bg-[var(--bg-sidebar)] p-2">
            {(
              [
                ["general", "General", Settings],
                ["ai", "AI Assistant", Sparkles],
                ["karakeep", "Karakeep", Bookmark],
                ["api", "API & n8n", Key],
                ["backup", "Backup", Database],
              ] as const
            ).map(([id, label, Icon]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={cn(
                  "flex h-8 w-full items-center gap-2 rounded-[6px] px-2.5 text-left text-[12.5px] transition-colors cursor-pointer",
                  tab === id
                    ? "bg-[var(--accent-soft)] font-medium text-[var(--text-primary)]"
                    : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
              </button>
            ))}

            <div className="pt-4">
              <button
                type="button"
                onClick={onLogout}
                className="flex h-8 w-full items-center gap-2 rounded-[6px] px-2.5 text-left text-[12.5px] text-[var(--danger)] transition-colors hover:bg-[var(--danger-soft)] cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign out
              </button>
            </div>
          </div>

          {/* Right Content */}
          <div className="flex-1 overflow-y-auto p-4">
            {tab === "general" && (
              <div className="space-y-5">
                <div>
                  <h3 className="text-[12.5px] font-medium text-[var(--text-primary)]">
                    Account
                  </h3>
                  <p className="mt-0.5 text-[12px] text-[var(--text-secondary)]">
                    Signed in as <span className="font-medium text-[var(--text-primary)]">{user.name}</span> ({user.email})
                  </p>
                </div>

                {workspace && (
                  <div className="space-y-2 border-t border-[var(--border-subtle)] pt-4">
                    <label className="text-[12.5px] font-medium text-[var(--text-primary)]">
                      Workspace name
                    </label>
                    <div className="flex items-center gap-2">
                      <Input
                        value={wsName}
                        onChange={(e) => setWsNameDraft(e.target.value)}
                      />
                      <Button
                        size="md"
                        variant="secondary"
                        disabled={savingWs || wsName.trim() === workspace.name}
                        onClick={handleSaveWorkspace}
                      >
                        {savingWs ? "Saving..." : "Save"}
                      </Button>
                    </div>
                  </div>
                )}

                <div className="space-y-2 border-t border-[var(--border-subtle)] pt-4">
                  <div className="text-[12.5px] font-medium text-[var(--text-primary)]">
                    Appearance
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        ["light", "Light", Sun],
                        ["dark", "Dark", Moon],
                        ["system", "System", Laptop],
                      ] as const
                    ).map(([id, label, Icon]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setTheme(id)}
                        className={cn(
                          "flex h-9 items-center justify-center gap-1.5 rounded-[6px] border text-[12.5px] transition-colors cursor-pointer",
                          theme === id
                            ? "border-[var(--accent)] bg-[var(--accent-soft)] font-medium text-[var(--text-primary)]"
                            : "border-[var(--border-default)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                        )}
                      >
                        <Icon className="h-3.5 w-3.5" />
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                {workspace && (
                  <div className="flex items-start justify-between gap-4 border-t border-[var(--border-subtle)] pt-4">
                    <div>
                      <div className="text-[12.5px] font-medium text-[var(--text-primary)]">
                        Allow external HTTPS resources by default
                      </div>
                      <p className="mt-0.5 text-[11.5px] text-[var(--text-muted)]">
                        Restricted by default for privacy. Enable only if your newly imported HTML documents rely on external CDNs (Chart.js, Tailwind CDN, Google Fonts).
                      </p>
                    </div>
                    <Switch
                      checked={workspace.defaultAllowExternalNetwork}
                      onCheckedChange={handleToggleDefaultNetwork}
                    />
                  </div>
                )}
              </div>
            )}

            {tab === "ai" && (
              <form onSubmit={handleSaveAi} className="space-y-4">
                <div>
                  <h3 className="text-[12.5px] font-medium text-[var(--text-primary)]">
                    Gemini AI Assistant
                  </h3>
                  <p className="mt-0.5 text-[11.5px] text-[var(--text-muted)]">
                    Stored securely on your Folio server and never exposed to client HTML previews. Get a free key at{" "}
                    <a
                      href="https://aistudio.google.com/apikey"
                      target="_blank"
                      rel="noreferrer"
                      className="text-[var(--accent)] hover:underline"
                    >
                      aistudio.google.com/apikey
                    </a>
                    .
                  </p>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-[12px] font-medium text-[var(--text-primary)]">
                      Gemini API Key
                    </label>
                    {aiHasKey && (
                      <span className="font-mono text-[11px] text-emerald-500">
                        {aiSource === "env" ? "Configured via env" : aiKeyPreview}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <Input
                      type="password"
                      value={aiKeyInput}
                      onChange={(e) => setAiKeyInput(e.target.value)}
                      placeholder={
                        aiHasKey
                          ? "Enter new key to replace existing..."
                          : "AIza..."
                      }
                    />
                    {aiSource === "user" && (
                      <Button
                        type="button"
                        size="md"
                        variant="danger-ghost"
                        disabled={savingAi}
                        onClick={handleClearAiKey}
                        title="Remove saved key"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                </div>

                <div className="space-y-1.5 border-t border-[var(--border-subtle)] pt-4">
                  <label className="text-[12px] font-medium text-[var(--text-primary)]">
                    Model
                  </label>
                  <select
                    value={aiModel}
                    onChange={(e) => setAiModel(e.target.value)}
                    className="h-8 w-full rounded-[6px] border border-[var(--border-default)] bg-[var(--bg-input)] px-2.5 text-[12.5px] text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                  >
                    <option value="gemini-3.5-flash-lite">
                      gemini-3.5-flash-lite (Fast, free-tier friendly)
                    </option>
                    <option value="gemini-3.5-flash">
                      gemini-3.5-flash (Balanced)
                    </option>
                    <option value="gemini-3.5-pro">
                      gemini-3.5-pro (Best HTML &amp; reasoning)
                    </option>
                    <option value="gemini-2.5-pro">
                      gemini-2.5-pro
                    </option>
                  </select>
                </div>

                <div className="flex items-center justify-between pt-2">
                  <span className="text-[12px] text-emerald-500">
                    {aiSavedMsg || ""}
                  </span>
                  <Button type="submit" variant="default" size="sm" disabled={savingAi}>
                    {savingAi && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    Save AI settings
                  </Button>
                </div>
              </form>
            )}

            {tab === "karakeep" && (
              <form onSubmit={handleSaveKarakeep} className="space-y-4">
                <div>
                  <h3 className="text-[12.5px] font-medium text-[var(--text-primary)]">
                    Karakeep Bookmarks Integration
                  </h3>
                  <p className="mt-0.5 text-[11.5px] text-[var(--text-muted)]">
                    Connect your self-hosted Karakeep server to browse bookmarks and convert them into Folio notes. Create an API key in Karakeep under{" "}
                    <span className="font-medium text-[var(--text-secondary)]">
                      User Settings → API Keys
                    </span>
                    .
                  </p>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[12px] font-medium text-[var(--text-primary)]">
                    Server URL
                  </label>
                  <Input
                    type="url"
                    value={kkUrl}
                    onChange={(e) => setKkUrl(e.target.value)}
                    placeholder="https://karakeep.129.80.143.125.sslip.io"
                  />
                </div>

                <div className="space-y-1.5 border-t border-[var(--border-subtle)] pt-4">
                  <div className="flex items-center justify-between">
                    <label className="text-[12px] font-medium text-[var(--text-primary)]">
                      API Key
                    </label>
                    {kkHasKey && (
                      <span className="font-mono text-[11px] text-emerald-500">
                        {kkSource === "env" ? "Configured via env" : kkKeyPreview}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <Input
                      type="password"
                      value={kkKeyInput}
                      onChange={(e) => setKkKeyInput(e.target.value)}
                      placeholder={
                        kkHasKey
                          ? "Enter new key to replace existing..."
                          : "ak1_..."
                      }
                    />
                    {kkSource === "user" && (
                      <Button
                        type="button"
                        size="md"
                        variant="danger-ghost"
                        disabled={savingKk}
                        onClick={handleClearKarakeepKey}
                        title="Remove saved key"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                </div>

                {kkError && (
                  <p className="text-[12px] text-[var(--danger)]">{kkError}</p>
                )}
                {kkMsg && (
                  <p className="text-[12px] text-emerald-500">{kkMsg}</p>
                )}

                <div className="flex items-center justify-end gap-2 pt-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={testingKk || !kkHasKey}
                    onClick={handleTestKarakeep}
                  >
                    {testingKk && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    Test connection
                  </Button>
                  <Button type="submit" variant="default" size="sm" disabled={savingKk}>
                    {savingKk && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    Save Karakeep
                  </Button>
                </div>
              </form>
            )}

            {tab === "api" && (
              <div className="space-y-4">
                <div>
                  <h3 className="text-[12.5px] font-medium text-[var(--text-primary)]">
                    REST API Keys (n8n & Automation)
                  </h3>
                  <p className="mt-0.5 text-[11.5px] text-[var(--text-muted)]">
                    Send <code className="font-mono">Authorization: Bearer &lt;key&gt;</code> or <code className="font-mono">X-API-Key</code> to <code className="font-mono">POST /api/documents</code>.
                  </p>
                </div>

                <form onSubmit={handleCreateApiKey} className="flex gap-2">
                  <Input
                    value={newKeyName}
                    onChange={(e) => setNewKeyName(e.target.value)}
                    placeholder="Key name (e.g. n8n workflow)"
                  />
                  <Button type="submit" variant="default" size="md">
                    <Plus className="h-3.5 w-3.5" />
                    Create key
                  </Button>
                </form>

                {createdSecret && (
                  <div className="rounded-[6px] border border-[var(--accent-border)] bg-[var(--accent-soft)] p-2.5 text-[12px]">
                    <div className="mb-1 font-medium text-[var(--text-primary)]">
                      Copy your new API key now — it won&apos;t be shown again:
                    </div>
                    <div className="flex items-center gap-2">
                      <code className="flex-1 truncate rounded bg-[var(--bg-app)] px-2 py-1 font-mono text-[11.5px]">
                        {createdSecret}
                      </code>
                      <Button
                        size="xs"
                        variant="secondary"
                        onClick={async () => {
                          await navigator.clipboard.writeText(createdSecret);
                          setCopiedSecret(true);
                          setTimeout(() => setCopiedSecret(false), 1500);
                        }}
                      >
                        {copiedSecret ? (
                          <Check className="h-3 w-3 text-emerald-500" />
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
                      </Button>
                    </div>
                  </div>
                )}

                <div className="divide-y divide-[var(--border-subtle)] rounded-[6px] border border-[var(--border-default)]">
                  {loadingKeys ? (
                    <div className="p-4 text-center text-[12px] text-[var(--text-muted)]">
                      Loading keys...
                    </div>
                  ) : apiKeys.length === 0 ? (
                    <div className="p-4 text-center text-[12px] text-[var(--text-muted)]">
                      No API keys created yet.
                    </div>
                  ) : (
                    apiKeys.map((k) => (
                      <div
                        key={k.id}
                        className="flex items-center justify-between px-3 py-2 text-[12px]"
                      >
                        <div>
                          <div className="font-medium text-[var(--text-primary)]">
                            {k.name}
                          </div>
                          <div className="font-mono text-[11px] text-[var(--text-muted)]">
                            {k.keyPrefix}••• ·{" "}
                            {k.lastUsedAt
                              ? `Used ${formatRelativeDate(k.lastUsedAt)}`
                              : "Never used"}
                          </div>
                        </div>
                        <Button
                          size="icon-sm"
                          variant="danger-ghost"
                          onClick={() => handleRevokeApiKey(k.id)}
                          title="Revoke key"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    ))
                  )}
                </div>

                <div className="rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-2.5">
                  <div className="mb-1 text-[11px] font-medium text-[var(--text-secondary)]">
                    n8n / curl example
                  </div>
                  <pre className="overflow-x-auto font-mono text-[11px] text-[var(--text-secondary)]">
{`curl -X POST http://localhost:3000/api/documents \\
  -H "Authorization: Bearer folio_xxx" \\
  -H "Content-Type: application/json" \\
  -d '{"htmlContent":"<h1>Report</h1>","tagNames":["n8n"]}'`}
                  </pre>
                </div>
              </div>
            )}

            {tab === "backup" && (
              <div className="space-y-4">
                <div>
                  <h3 className="text-[12.5px] font-medium text-[var(--text-primary)]">
                    Export full backup
                  </h3>
                  <p className="mt-0.5 text-[11.5px] text-[var(--text-muted)]">
                    Downloads all workspaces, nested folders, tags, raw HTML documents, and version snapshots as JSON.
                  </p>
                  <Button
                    className="mt-2.5"
                    variant="secondary"
                    size="sm"
                    onClick={() => window.open("/api/backup", "_blank")}
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download JSON backup
                  </Button>
                </div>

                <div className="border-t border-[var(--border-subtle)] pt-4">
                  <h3 className="text-[12.5px] font-medium text-[var(--text-primary)]">
                    Restore from backup
                  </h3>
                  <p className="mt-0.5 text-[11.5px] text-[var(--text-muted)]">
                    Non-destructively imports a Folio JSON backup as restored workspace(s) alongside your existing data.
                  </p>
                  <input
                    ref={restoreInputRef}
                    type="file"
                    accept="application/json,.json"
                    className="hidden"
                    onChange={(e) =>
                      handleRestoreFile(e.target.files?.[0] || null)
                    }
                  />
                  <Button
                    className="mt-2.5"
                    variant="secondary"
                    size="sm"
                    disabled={restoring}
                    onClick={() => restoreInputRef.current?.click()}
                  >
                    {restoring ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Upload className="h-3.5 w-3.5" />
                    )}
                    Select backup JSON
                  </Button>

                  {restoreMessage && (
                    <p className="mt-2 text-[12px] text-[var(--text-secondary)]">
                      {restoreMessage}
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
