"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "./auth";
import { getSupabaseBrowser, isSupabaseConfigured } from "./supabase/client";

/**
 * Community polls ("Who wins this trade?", "breakout or bust", etc.).
 *
 * Persistence mirrors the rest of the app: Supabase `polls` + `poll_votes`
 * tables when configured (so votes are truly cross-user and synced), or
 * localStorage in demo mode. See `supabase/migrations/0003_polls.sql`.
 */

export interface Poll {
  id: string;
  question: string;
  options: string[];
  createdBy: string;
  createdAt: number;
}

interface PollVote {
  pollId: string;
  userId: string;
  option: number;
}

interface PollResult {
  poll: Poll;
  counts: number[];
  total: number;
  myOption: number | null;
}

const POLLS_KEY = "draftedge.polls.v1";
const VOTES_KEY = "draftedge.pollvotes.v1";

function newId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `p_${Date.now()}_${Math.random().toString(36).slice(2)}`;
}

interface PollRow {
  id: string;
  question: string;
  options: string[];
  created_by: string;
  created_at: string;
}

function rowToPoll(row: PollRow): Poll {
  return {
    id: row.id,
    question: row.question,
    options: Array.isArray(row.options) ? (row.options as string[]) : [],
    createdBy: row.created_by,
    createdAt: new Date(row.created_at).getTime(),
  };
}

// ── Persistence ──────────────────────────────────────────────────────
async function fetchPolls(): Promise<Poll[]> {
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseBrowser();
    const { data, error } = await supabase
      .from("polls")
      .select("*")
      .order("created_at", { ascending: false });
    if (error) throw error;
    return (data ?? []).map(rowToPoll);
  }
  try {
    const raw = localStorage.getItem(POLLS_KEY);
    return raw ? (JSON.parse(raw) as Poll[]) : [];
  } catch {
    return [];
  }
}

function localVotes(): PollVote[] {
  try {
    const raw = localStorage.getItem(VOTES_KEY);
    return raw ? (JSON.parse(raw) as PollVote[]) : [];
  } catch {
    return [];
  }
}

interface VoteSummary {
  poll_id: string;
  option: number;
  vote_count: number;
  voted_by_me: boolean;
}

async function fetchSummary(userId: string): Promise<VoteSummary[]> {
  if (isSupabaseConfigured()) {
    const { data, error } = await getSupabaseBrowser().rpc("poll_vote_summary");
    if (error) throw error;
    return data ?? [];
  }
  const groups = new Map<string, VoteSummary>();
  for (const vote of localVotes()) {
    const key = vote.pollId + ":" + vote.option;
    const group = groups.get(key) ?? { poll_id: vote.pollId, option: vote.option, vote_count: 0, voted_by_me: false };
    group.vote_count++;
    group.voted_by_me ||= vote.userId === userId;
    groups.set(key, group);
  }
  return [...groups.values()];
}

async function createPoll(
  question: string,
  options: string[],
  userId: string
): Promise<Poll> {
  const poll: Poll = {
    id: newId(),
    question: question.trim(),
    options,
    createdBy: userId,
    createdAt: Date.now(),
  };
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseBrowser();
    const { error } = await supabase.from("polls").insert({
      id: poll.id,
      question: poll.question,
      options,
      created_by: userId,
      created_at: new Date().toISOString(),
    });
    if (error) throw error;
    return poll;
  }
  const polls = await fetchPolls();
  localStorage.setItem(POLLS_KEY, JSON.stringify([poll, ...polls]));
  return poll;
}

async function castVote(pollId: string, userId: string, option: number): Promise<void> {
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseBrowser();
    const { error } = await supabase.rpc("cast_poll_vote", { target_poll: pollId, selected_option: option, expected_voter: userId });
    if (error) throw error;
    return;
  }
  const votes = localVotes();
  const rest = votes.filter((v) => !(v.pollId === pollId && v.userId === userId));
  localStorage.setItem(VOTES_KEY, JSON.stringify([...rest, { pollId, userId, option }]));
}

// ── Hook ─────────────────────────────────────────────────────────────
export function usePolls() {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const [polls, setPolls] = useState<Poll[]>([]);
  const [summary, setSummary] = useState<{ owner: string; rows: VoteSummary[] } | null>(null);
  const pendingWrite = useRef(Promise.resolve());
  const [loading, setLoading] = useState(true);

  // Load polls + votes once (Supabase or demo localStorage).
  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    (async () => {
      try {
        const [p, v] = await Promise.all([fetchPolls(), fetchSummary(userId)]);
        if (!cancelled) {
          setPolls(p);
          setSummary({ owner: userId, rows: v });
        }
      } catch {
        // network/table error — leave whatever we have
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const addPoll = useCallback(
    async (question: string, options: string[]) => {
      if (!userId) return;
      const poll = await createPoll(question, options, userId);
      setPolls((prev) => [poll, ...prev]);
    },
    [userId]
  );

  const vote = useCallback(
    async (pollId: string, option: number) => {
      if (!userId) return;
      setSummary(previous => {
        if (previous?.owner !== userId) return previous;
        const rows = previous.rows.map(row => {
          if (row.poll_id !== pollId) return row;
          const selected = row.option === option;
          return { ...row, voted_by_me: selected, vote_count: row.vote_count + Number(selected) - Number(row.voted_by_me) };
        });
        if (!rows.some(row => row.poll_id === pollId && row.option === option)) {
          rows.push({ poll_id: pollId, option, vote_count: 1, voted_by_me: true });
        }
        return { owner: userId, rows };
      });
      // Preserve click order even when successive requests would finish out of order.
      const write = pendingWrite.current.then(() => castVote(pollId, userId, option));
      const settled = write.catch(() => {});
      pendingWrite.current = settled;
      await settled;
      if (pendingWrite.current !== settled) return;
      const rows = await fetchSummary(userId);
      if (pendingWrite.current === settled) {
        setSummary(previous => previous?.owner === userId ? { owner: userId, rows } : previous);
      }
    },
    [userId]
  );

  const results: PollResult[] = polls.map((poll) => {
    const counts = poll.options.map(() => 0);
    let myOption: number | null = null;
    for (const row of summary?.owner === userId ? summary?.rows ?? [] : []) {
      if (row.poll_id !== poll.id || row.option < 0 || row.option >= counts.length) continue;
      counts[row.option] = Number(row.vote_count);
      if (row.voted_by_me) myOption = row.option;
    }
    return { poll, counts, total: counts.reduce((a, b) => a + b, 0), myOption };
  });

  return { results, loading, addPoll, vote };
}
