"use client";

import type { ReactNode } from "react";
import { useAuth } from "@/lib/auth";
import { LogoutIcon } from "@/components/icons";
import { SiteHeader } from "@/components/ui/header";
import Link from "next/link";
import { useSyncedLeagues } from "@/lib/league-context";

export default function AppShell({
  children,
  maxWidth = "max-w-6xl",
  className = "",
  draftRoom = false,
}: {
  children: ReactNode;
  maxWidth?: string;
  className?: string;
  draftRoom?: boolean;
}) {
  const { signOut } = useAuth();
  const { needsEspnRefresh, leagues, activeLeague, setActiveLeagueId, loading } = useSyncedLeagues();

  return (
    <div className={`relative flex min-h-screen flex-col text-zinc-200 ${draftRoom ? "lg:h-dvh lg:min-h-0" : ""}`}>
      {/* ── Nav ──────────────────────────────────────────────── */}
      <SiteHeader
        variant="app"
        actions={<>
          {activeLeague && <label className="flex items-center gap-2 text-xs text-zinc-400">Active league
            <select aria-label="Active league" disabled={loading} value={activeLeague.id} onChange={e => setActiveLeagueId(e.target.value)}
              className="max-w-32 truncate rounded bg-zinc-900 px-2 py-1 text-zinc-100">
              {leagues.map(l => <option key={l.id} value={l.id}>{l.league_name}</option>)}
            </select>
          </label>}
          <button
            type="button"
            onClick={() => {
              void signOut();
            }}
            aria-label="Log out"
            className="glass glass-hover flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold text-zinc-300 transition hover:text-white"
          >
            <LogoutIcon size={14} />
            Log Out
          </button>
        </>}
      />

      {/* ── Main ─────────────────────────────────────────────── */}
      <main className={`relative z-10 mx-auto w-full flex-1 ${draftRoom ? "min-h-0" : "px-6 pb-20"} ${maxWidth} ${className}`}>
        {needsEspnRefresh && <Link href="/leagues?refresh=espn#league-sync" className="my-2 block text-xs text-amber-200 underline underline-offset-4">
          Sync outdated — click to refresh ESPN roster
        </Link>}
        {children}
      </main>

      {/* ── Footer ───────────────────────────────────────────── */}
      {!draftRoom && <footer className="relative z-10 mt-auto border-t border-emerald-400/10 py-5 text-center text-xs text-zinc-500">
        © {new Date().getFullYear()} DraftEdge · Not affiliated with the NFL or Sleeper
      </footer>}
    </div>
  );
}
