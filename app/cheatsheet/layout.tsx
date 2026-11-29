import { toolMetadata } from "@/lib/seo";
import { PublicToolPage } from "@/components/PublicToolPage";

const title = "Fantasy Football Cheat Sheets";
const description = "Build a fantasy football draft cheat sheet using rankings, tiers, projected points, and average draft position.";
const path = "/cheatsheet";
export const metadata = toolMetadata(title, description, path);

export default function Layout({ children }: { children: React.ReactNode }) {
  return <PublicToolPage title={title} description={description} path={path} detail="Use your scoring format to compare players and identify options at each position before your next pick.">{children}</PublicToolPage>;
}
