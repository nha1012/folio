"use client";

import * as React from "react";
import {
  ArrowUp,
  Check,
  Copy,
  Globe,
  Loader2,
  MessageSquare,
  PenLine,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  proposedHtml?: string | null;
  applied?: boolean;
  error?: boolean;
}

interface AiAssistantPanelProps {
  documentId: string;
  documentTitle: string;
  currentHtml: string;
  onClose: () => void;
  onApplyHtml: (html: string) => Promise<void>;
  onOpenSettings: () => void;
}

const ASK_SUGGESTIONS = [
  "Tóm tắt 5 ý chính của tài liệu này",
  "Rút ra checklist hành động cụ thể",
  "Gợi ý 13 tags Etsy từ nội dung này",
  "Điểm yếu / rủi ro nào cần lưu ý?",
];

const EDIT_SUGGESTIONS = [
  "Chuyển giao diện sang dark mode",
  "Thêm nút Copy cho mọi đoạn code/từ khóa",
  "Thêm 1 biểu đồ Chart.js tóm tắt số liệu",
  "Làm gọn bố cục, tăng khoảng trắng dễ đọc",
];

function storageKey(docId: string) {
  return `folio-ai-chat:${docId}`;
}

export function AiAssistantPanel({
  documentId,
  documentTitle,
  currentHtml,
  onClose,
  onApplyHtml,
  onOpenSettings,
}: AiAssistantPanelProps) {
  const [mode, setMode] = React.useState<"ask" | "edit">("ask");
  const [useWebSearch, setUseWebSearch] = React.useState(false);
  const [input, setInput] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const [applyingId, setApplyingId] = React.useState<string | null>(null);
  const [copiedId, setCopiedId] = React.useState<string | null>(null);
  const [messages, setMessages] = React.useState<ChatMessage[]>(() => {
    if (typeof window === "undefined") return [];
    try {
      const raw = window.localStorage.getItem(storageKey(documentId));
      return raw ? (JSON.parse(raw) as ChatMessage[]) : [];
    } catch {
      return [];
    }
  });

  const scrollRef = React.useRef<HTMLDivElement | null>(null);
  const textareaRef = React.useRef<HTMLTextAreaElement | null>(null);

  React.useEffect(() => {
    try {
      // Persist chat without large HTML payloads that were already applied
      const slim = messages.slice(-30).map((m) =>
        m.applied ? { ...m, proposedHtml: null } : m
      );
      window.localStorage.setItem(storageKey(documentId), JSON.stringify(slim));
    } catch {
      // storage quota exceeded — ignore
    }
  }, [messages, documentId]);

  React.useEffect(() => {
    scrollRef.current?.scrollTo({
      top: scrollRef.current.scrollHeight,
      behavior: "smooth",
    });
  }, [messages, loading]);

  React.useEffect(() => {
    textareaRef.current?.focus();
  }, [mode]);

  const send = async (text: string) => {
    const content = text.trim();
    if (!content || loading) return;

    const userMsg: ChatMessage = {
      id: crypto.randomUUID(),
      role: "user",
      content,
    };
    const history = [...messages, userMsg];
    setMessages(history);
    setInput("");
    setLoading(true);

    try {
      const res = await fetch(`/api/documents/${documentId}/ai`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode,
          useWebSearch,
          currentHtml: mode === "edit" ? currentHtml : undefined,
          messages: history
            .filter((m) => !m.error)
            .slice(-10)
            .map((m) => ({ role: m.role, content: m.content })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMessages((prev) => [
          ...prev,
          {
            id: crypto.randomUUID(),
            role: "assistant",
            content: data.error || "AI request failed.",
            error: true,
          },
        ]);
        return;
      }
      setMessages((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          role: "assistant",
          content: data.reply,
          proposedHtml: data.proposedHtml ?? null,
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          role: "assistant",
          content: "Network error — không kết nối được tới server.",
          error: true,
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleApply = async (msg: ChatMessage) => {
    if (!msg.proposedHtml) return;
    setApplyingId(msg.id);
    try {
      await onApplyHtml(msg.proposedHtml);
      setMessages((prev) =>
        prev.map((m) => (m.id === msg.id ? { ...m, applied: true } : m))
      );
    } finally {
      setApplyingId(null);
    }
  };

  const handleCopy = async (msg: ChatMessage) => {
    await navigator.clipboard.writeText(msg.content);
    setCopiedId(msg.id);
    setTimeout(() => setCopiedId(null), 1400);
  };

  const suggestions = mode === "ask" ? ASK_SUGGESTIONS : EDIT_SUGGESTIONS;
  const needsKey = messages.some(
    (m) => m.error && m.content.includes("Gemini API Key")
  );

  return (
    <aside className="flex h-full w-[360px] shrink-0 flex-col border-l border-[var(--border-subtle)] bg-[var(--bg-sidebar)] animate-folio-fade">
      {/* Header */}
      <div className="flex h-10 shrink-0 items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-3">
        <div className="flex min-w-0 items-center gap-2">
          <Sparkles className="h-4 w-4 shrink-0 text-[var(--accent)]" />
          <span className="truncate text-[12.5px] font-medium text-[var(--text-primary)]">
            AI Assistant
          </span>
        </div>
        <div className="flex items-center gap-0.5">
          {messages.length > 0 && (
            <button
              type="button"
              onClick={() => setMessages([])}
              title="Clear conversation"
              className="flex h-6 w-6 items-center justify-center rounded-[4px] text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            title="Close (⌘J)"
            className="flex h-6 w-6 items-center justify-center rounded-[4px] text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Mode switch */}
      <div className="flex shrink-0 items-center gap-2 border-b border-[var(--border-subtle)] px-3 py-2">
        <div className="flex flex-1 items-center rounded-[6px] border border-[var(--border-default)] bg-[var(--bg-subtle)] p-0.5">
          {(
            [
              ["ask", "Ask", MessageSquare],
              ["edit", "Edit HTML", PenLine],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => setMode(id)}
              className={cn(
                "flex h-6 flex-1 items-center justify-center gap-1.5 rounded-[4px] text-[11.5px] font-medium transition-colors cursor-pointer",
                mode === id
                  ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-[var(--shadow-sm)]"
                  : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              )}
            >
              <Icon
                className={cn(
                  "h-3.5 w-3.5",
                  mode === id && "text-[var(--accent)]"
                )}
              />
              {label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => setUseWebSearch((v) => !v)}
          title={
            useWebSearch
              ? "Google Search grounding ON"
              : "Enable Google Search grounding"
          }
          className={cn(
            "flex h-7 items-center gap-1 rounded-[6px] border px-2 text-[11px] font-medium transition-colors cursor-pointer",
            useWebSearch
              ? "border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]"
              : "border-[var(--border-default)] bg-[var(--bg-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
          )}
        >
          <Globe className="h-3.5 w-3.5" />
          Web
        </button>
      </div>

      {/* Messages */}
      <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto px-3 py-3">
        {messages.length === 0 ? (
          <div className="flex flex-col gap-3">
            <div className="rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
              <div className="text-[12px] font-medium text-[var(--text-primary)]">
                {mode === "ask" ? "Hỏi về tài liệu này" : "Sửa HTML bằng lời"}
              </div>
              <p className="mt-1 text-[11.5px] leading-relaxed text-[var(--text-muted)]">
                {mode === "ask"
                  ? `AI đọc nội dung "${documentTitle}" để tóm tắt, phân tích, rút checklist hoặc sinh ý tưởng mới.`
                  : "Mô tả thay đổi bạn muốn. AI trả về bản HTML hoàn chỉnh — bấm Apply để cập nhật (tự lưu snapshot vào History trước khi áp dụng)."}
              </p>
            </div>
            <div className="flex flex-col gap-1">
              {suggestions.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => send(s)}
                  className="rounded-[6px] px-2.5 py-1.5 text-left text-[12px] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {messages.map((m) =>
              m.role === "user" ? (
                <div key={m.id} className="flex justify-end">
                  <div className="max-w-[88%] whitespace-pre-wrap rounded-[8px] bg-[var(--accent-soft)] px-2.5 py-1.5 text-[12.5px] text-[var(--text-primary)]">
                    {m.content}
                  </div>
                </div>
              ) : (
                <div key={m.id} className="group flex flex-col gap-1.5">
                  <div
                    className={cn(
                      "whitespace-pre-wrap text-[12.5px] leading-relaxed",
                      m.error
                        ? "rounded-[6px] border border-[var(--danger)]/30 bg-[var(--danger-soft)] px-2.5 py-1.5 text-[var(--danger)]"
                        : "text-[var(--text-primary)]"
                    )}
                  >
                    {m.content}
                  </div>

                  {m.proposedHtml && (
                    <div className="flex items-center gap-2 rounded-[6px] border border-[var(--border-default)] bg-[var(--bg-surface)] px-2.5 py-2">
                      <PenLine className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
                      <span className="min-w-0 flex-1 truncate font-mono text-[11px] text-[var(--text-muted)]">
                        {(m.proposedHtml.length / 1024).toFixed(1)} KB HTML
                      </span>
                      {m.applied ? (
                        <span className="flex items-center gap-1 text-[11.5px] font-medium text-emerald-500">
                          <Check className="h-3.5 w-3.5" />
                          Applied
                        </span>
                      ) : (
                        <Button
                          size="xs"
                          variant="default"
                          disabled={applyingId === m.id}
                          onClick={() => handleApply(m)}
                        >
                          {applyingId === m.id ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <Check className="h-3 w-3" />
                          )}
                          Apply to Document
                        </Button>
                      )}
                    </div>
                  )}

                  {!m.error && (
                    <div className="flex opacity-0 transition-opacity group-hover:opacity-100">
                      <button
                        type="button"
                        onClick={() => handleCopy(m)}
                        className="flex items-center gap-1 rounded-[4px] px-1.5 py-0.5 text-[11px] text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
                      >
                        {copiedId === m.id ? (
                          <Check className="h-3 w-3 text-emerald-500" />
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
                        {copiedId === m.id ? "Copied" : "Copy"}
                      </button>
                    </div>
                  )}
                </div>
              )
            )}

            {loading && (
              <div className="flex items-center gap-2 text-[12px] text-[var(--text-muted)]">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                {mode === "edit" ? "Đang viết lại HTML..." : "Đang suy nghĩ..."}
              </div>
            )}

            {needsKey && (
              <Button size="xs" variant="secondary" onClick={onOpenSettings}>
                Mở Settings → AI
              </Button>
            )}
          </div>
        )}
      </div>

      {/* Composer */}
      <div className="shrink-0 border-t border-[var(--border-subtle)] p-2.5">
        <div className="flex items-end gap-1.5 rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-input)] p-1.5 focus-within:border-[var(--accent)]">
          <textarea
            ref={textareaRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                send(input);
              }
            }}
            rows={2}
            placeholder={
              mode === "ask"
                ? "Hỏi gì về tài liệu này..."
                : "Mô tả thay đổi HTML muốn thực hiện..."
            }
            className="max-h-36 min-h-[36px] flex-1 resize-none bg-transparent px-1 py-0.5 text-[12.5px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
          />
          <button
            type="button"
            onClick={() => send(input)}
            disabled={loading || !input.trim()}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] bg-[var(--accent)] text-white transition-opacity disabled:opacity-35 cursor-pointer"
          >
            {loading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <ArrowUp className="h-3.5 w-3.5" />
            )}
          </button>
        </div>
        <div className="mt-1 px-1 text-[10.5px] text-[var(--text-muted)]">
          Enter gửi · Shift+Enter xuống dòng
        </div>
      </div>
    </aside>
  );
}
