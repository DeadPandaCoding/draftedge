"use client";

import { useActionState } from "react";
import { resetPassword } from "./actions";

export function ResetForm() {
  const [error, submit, pending] = useActionState(resetPassword, "");
  return <form action={submit} className="mt-6 space-y-4">
    {(["password", "confirm"] as const).map(name => <label key={name} className="block text-sm font-semibold">
      {name === "password" ? "New password" : "Confirm new password"}
      <input type="password" name={name} required minLength={6} maxLength={128} autoComplete="new-password"
        className="mt-2 block w-full rounded-lg border border-white/15 bg-[#09090B] px-3 py-2.5 focus:outline-[#10B981]" />
    </label>)}
    {error && <p role="alert" className="text-sm text-rose-300">{error}</p>}
    <button disabled={pending} className="w-full rounded-lg bg-[#10B981] py-3 font-semibold text-zinc-950 disabled:opacity-60">
      {pending ? "Updating…" : "Update password"}
    </button>
  </form>;
}
