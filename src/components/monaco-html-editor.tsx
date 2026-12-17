"use client";

import * as React from "react";
import Editor, { type OnMount } from "@monaco-editor/react";
import { useTheme } from "next-themes";
import { Loader2 } from "lucide-react";

export interface MonacoEditorHandle {
  formatDocument: () => void;
  undo: () => void;
  redo: () => void;
  openFind: () => void;
}

interface MonacoHtmlEditorProps {
  value: string;
  onChange: (value: string) => void;
  onSaveShortcut?: () => void;
  readOnly?: boolean;
  editorRef?: React.MutableRefObject<MonacoEditorHandle | null>;
}

export function MonacoHtmlEditor({
  value,
  onChange,
  onSaveShortcut,
  readOnly = false,
  editorRef,
}: MonacoHtmlEditorProps) {
  const { resolvedTheme } = useTheme();
  const monacoTheme = resolvedTheme === "light" ? "vs" : "vs-dark";

  const handleMount: OnMount = (editor, monaco) => {
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, () => {
      onSaveShortcut?.();
    });

    if (editorRef) {
      editorRef.current = {
        formatDocument: () => {
          editor.getAction("editor.action.formatDocument")?.run();
        },
        undo: () => {
          editor.trigger("folio", "undo", null);
        },
        redo: () => {
          editor.trigger("folio", "redo", null);
        },
        openFind: () => {
          editor.getAction("actions.find")?.run();
        },
      };
    }
  };

  return (
    <div className="h-full w-full overflow-hidden">
      <Editor
        height="100%"
        defaultLanguage="html"
        language="html"
        theme={monacoTheme}
        value={value}
        onChange={(next) => onChange(next ?? "")}
        onMount={handleMount}
        loading={
          <div className="flex h-full items-center justify-center gap-2 text-[12px] text-[var(--text-muted)]">
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading Monaco Editor...
          </div>
        }
        options={{
          readOnly,
          fontSize: 13,
          lineHeight: 20,
          fontFamily: "var(--font-geist-mono), ui-monospace, SFMono-Regular, monospace",
          minimap: { enabled: false },
          lineNumbers: "on",
          folding: true,
          wordWrap: "on",
          tabSize: 2,
          automaticLayout: true,
          scrollBeyondLastLine: false,
          padding: { top: 12, bottom: 12 },
          renderLineHighlight: "line",
          smoothScrolling: true,
          bracketPairColorization: { enabled: true },
          formatOnPaste: false,
        }}
      />
    </div>
  );
}
