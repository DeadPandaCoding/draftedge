import { PublicToolPage } from "@/components/PublicToolPage";
import { buildSeedPlayers, findPlayerBySlug } from "@/lib/seed-data";
import { toolMetadata } from "@/lib/seo";

type Params = Promise<{ slug: string }>;
function profile(slug: string) {
  const p = findPlayerBySlug(buildSeedPlayers("ppr"), slug);
  if (!p) return null;
  return {
    path: `/players/${p.id}`,
    title: `${p.name} Fantasy Football Profile`,
    description: `${p.name} ranks ${p.rank} overall and ${p.position}${p.positionRank} in DraftEdge's PPR draft rankings.`,
    detail: `Draft snapshot: ${p.projection.toFixed(1)} projected season points and an average draft position of ${p.adp.toFixed(1)}. Sign in to compare scoring formats.`,
  };
}
export async function generateMetadata({ params }: { params: Params }) {
  const data = profile((await params).slug);
  return data ? toolMetadata(data.title, data.description, data.path) : { robots: { index: false } };
}
export default async function Layout({ params, children }: { params: Params; children: React.ReactNode }) {
  const data = profile((await params).slug);
  return data ? <PublicToolPage {...data}>{children}</PublicToolPage> : children;
}
