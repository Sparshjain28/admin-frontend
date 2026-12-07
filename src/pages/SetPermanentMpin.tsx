import React, { useState } from "react";
import { useAuth } from "@/contexts/AuthContext";

export default function SetPermanentMpin() {
  const { setPermanentMpin, logout } = useAuth();
  const [mpin, setMpin] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!/^\d{4}$/.test(mpin) || mpin !== confirmation) {
      setError("Enter the same 4-digit MPIN in both fields.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      await setPermanentMpin(mpin);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not save your MPIN.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="min-h-screen grid place-items-center bg-background p-4">
      <form onSubmit={submit} className="w-full max-w-sm space-y-4 rounded-xl border bg-card p-6">
        <h1 className="text-xl font-semibold">Set your permanent MPIN</h1>
        <p className="text-sm text-muted-foreground">Choose a 4-digit MPIN to continue to your dashboard.</p>
        <label className="block text-sm">
          New MPIN
          <input type="password" autoComplete="new-password" inputMode="numeric" maxLength={4}
            value={mpin} onChange={(event) => setMpin(event.target.value.replace(/\D/g, ""))}
            className="mt-1 w-full rounded-md border bg-background px-3 py-2" />
        </label>
        <label className="block text-sm">
          Confirm new MPIN
          <input type="password" autoComplete="new-password" inputMode="numeric" maxLength={4}
            value={confirmation} onChange={(event) => setConfirmation(event.target.value.replace(/\D/g, ""))}
            className="mt-1 w-full rounded-md border bg-background px-3 py-2" />
        </label>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <button type="submit" disabled={saving}
          className="w-full rounded-md bg-primary px-3 py-2 text-primary-foreground disabled:opacity-60">
          {saving ? "Saving…" : "Save MPIN"}
        </button>
        <button type="button" disabled={saving} onClick={() => void logout()} className="text-sm underline">
          Sign out
        </button>
      </form>
    </main>
  );
}
