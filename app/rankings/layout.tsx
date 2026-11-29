import { toolMetadata } from "@/lib/seo";
import { PublicToolPage } from "@/components/PublicToolPage";
import Link from "next/link";
import { topPlayers } from "@/lib/public-players";

const title = "Fantasy Football Player Rankings";
const description = "Compare player ranks, projections, tiers, and average draft position in PPR, half-PPR, and standard scoring.";
const path = "/rankings";
export const metadata = toolMetadata(title, description, path);

export default function Layout({ children }: { children: React.ReactNode }) {
  return <PublicToolPage title={title} description={description} path={path} detail="Browse the PPR player profiles below for individual ranks and projections." related={<ul className="mt-8 grid gap-2 sm:grid-cols-2">{topPlayers().map(p => <li key={p.id}><Link className="text-emerald-400" href={`/players/${p.id}`}>{p.name}</Link></li>)}</ul>}>{children}</PublicToolPage>;
}
