import { toolMetadata } from "@/lib/seo";
import { PublicToolPage } from "@/components/PublicToolPage";

const title = "Fantasy Football League Sync";
const description = "Connect a Sleeper or ESPN fantasy football league to use its scoring settings and rosters in DraftEdge.";
const path = "/leagues";
export const metadata = toolMetadata(title, description, path);

export default function Layout({ children }: { children: React.ReactNode }) {
  return <PublicToolPage title={title} description={description} path={path} detail="Select your league and team to use your own starting slots, league size, and scoring format when comparing players and trades.">{children}</PublicToolPage>;
}
