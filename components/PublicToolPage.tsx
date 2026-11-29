"use client";

import Link from "next/link";
import { useAuth } from "@/lib/auth";

export function PublicToolPage({ title, description, detail, path, children, related }: {
  title: string; description: string; detail: string; path: string;
  children: React.ReactNode; related?: React.ReactNode;
}) {
  const { user, loading } = useAuth();
  if (!loading && user) return children;
  return (
    <main className="mx-auto max-w-3xl px-6 py-16">
      <Link href="/" className="font-display font-bold text-emerald-400">DraftEdge</Link>
      <h1 className="mt-10 font-display text-4xl font-bold">{title}</h1>
      <p className="mt-4 text-lg">{description}</p>
      <p className="mt-4 text-zinc-400">{detail}</p>
      <Link className="mt-6 inline-block bg-emerald-500 px-5 py-3 font-semibold text-black" href={`/signin?next=${encodeURIComponent(path)}`}>Sign in to continue</Link>
      {related}
    </main>
  );
}
