"use client";

import { useState } from "react";

export default function UnlockForm({ next }: { next: string }) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const res = await fetch("/api/tools/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ password }),
    }).catch(() => null);
    setBusy(false);
    if (!res || !res.ok) {
      const data = res ? await res.json().catch(() => ({})) : {};
      setError(data.error ?? "Could not unlock. Try again.");
      return;
    }
    window.location.assign(next);
  }

  return (
    <div className="flex min-h-[60vh] items-center justify-center py-16">
      <div className="w-full max-w-[380px] border border-line px-7 py-9">
        <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-ink-muted">Private</p>
        <h1 className="mt-3 font-display text-[26px] leading-tight text-ink">Tools are locked</h1>
        <p className="mt-2 text-[14px] text-ink-muted">Please enter the password to view all tools.</p>

        <form onSubmit={submit} className="mt-6 flex flex-col gap-3">
          <label htmlFor="tools-password" className="font-mono text-[11px] uppercase tracking-[0.18em] text-ink-muted">
            Password
          </label>
          <input
            id="tools-password"
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete="current-password"
            autoFocus
            required
            className="border border-line bg-transparent px-3 py-2 text-[15px] text-ink outline-none focus:border-accent"
          />
          {error ? (
            <p role="alert" className="text-[13px] text-red-600">
              {error}
            </p>
          ) : null}
          <button
            type="submit"
            disabled={busy}
            className="mt-1 border border-ink bg-ink px-3 py-2 text-[14px] font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-60"
          >
            {busy ? "Checking…" : "Unlock"}
          </button>
        </form>

        <p className="mt-6 text-[12px] text-ink-muted">
          A tool link you were given works on its own, without this password.
        </p>
      </div>
    </div>
  );
}
