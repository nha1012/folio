"use client";

import * as React from "react";
import { Code2, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { UserDTO } from "@/lib/types";

interface AuthScreenProps {
  needsSetup: boolean;
  allowRegistration: boolean;
  onAuthenticated: (user: UserDTO) => void;
}

export function AuthScreen({
  needsSetup,
  allowRegistration,
  onAuthenticated,
}: AuthScreenProps) {
  const [mode, setMode] = React.useState<"login" | "register">(
    needsSetup ? "register" : "login"
  );
  const [name, setName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const endpoint =
        mode === "register" ? "/api/auth/register" : "/api/auth/login";
      const payload =
        mode === "register" ? { name, email, password } : { email, password };

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Authentication failed.");
        return;
      }
      onAuthenticated(data.user);
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex h-full w-full items-center justify-center bg-[var(--bg-app)] p-4">
      <div className="w-full max-w-[340px] rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)] p-6 shadow-[var(--shadow-sm)]">
        <div className="mb-5 flex items-center gap-2.5">
          <div className="flex h-7 w-7 items-center justify-center rounded-[6px] bg-[var(--accent)] text-white">
            <Code2 className="h-4 w-4" />
          </div>
          <div>
            <h1 className="text-[14px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]">
              Folio
            </h1>
            <p className="text-[12px] text-[var(--text-muted)]">
              {needsSetup
                ? "Create your workspace owner account"
                : mode === "register"
                  ? "Create a new account"
                  : "Sign in to your workspace"}
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          {mode === "register" && (
            <div className="space-y-1">
              <label className="text-[12px] font-medium text-[var(--text-secondary)]">
                Name
              </label>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Alex Rivera"
                required
                autoFocus
              />
            </div>
          )}

          <div className="space-y-1">
            <label className="text-[12px] font-medium text-[var(--text-secondary)]">
              Email
            </label>
            <Input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@domain.com"
              required
              autoFocus={mode === "login"}
            />
          </div>

          <div className="space-y-1">
            <label className="text-[12px] font-medium text-[var(--text-secondary)]">
              Password
            </label>
            <Input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={mode === "register" ? "Minimum 8 characters" : "••••••••"}
              required
              minLength={mode === "register" ? 8 : 1}
            />
          </div>

          {error && (
            <div className="rounded-[6px] border border-[var(--danger)]/30 bg-[var(--danger-soft)] px-2.5 py-1.5 text-[12px] text-[var(--danger)]">
              {error}
            </div>
          )}

          <Button
            type="submit"
            variant="default"
            className="w-full"
            disabled={submitting}
          >
            {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            {mode === "register" ? "Create Workspace" : "Sign in"}
          </Button>
        </form>

        {!needsSetup && allowRegistration && (
          <div className="mt-4 border-t border-[var(--border-subtle)] pt-3 text-center text-[12px] text-[var(--text-secondary)]">
            {mode === "login" ? (
              <button
                type="button"
                onClick={() => {
                  setMode("register");
                  setError(null);
                }}
                className="text-[var(--accent)] hover:underline cursor-pointer"
              >
                Create an account
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setMode("login");
                  setError(null);
                }}
                className="text-[var(--accent)] hover:underline cursor-pointer"
              >
                Already have an account? Sign in
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
