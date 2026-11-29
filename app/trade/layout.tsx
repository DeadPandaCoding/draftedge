import { toolMetadata } from "@/lib/seo";
import { PublicToolPage } from "@/components/PublicToolPage";

const title = "Fantasy Football Trade Analyzer";
const description = "Compare both sides of a fantasy football trade using player value, positional replacement, and rest-of-season projections.";
const path = "/trade";
export const metadata = toolMetadata(title, description, path);

export default function Layout({ children }: { children: React.ReactNode }) {
  return <PublicToolPage title={title} description={description} path={path} detail="The calculator discounts extra players in uneven packages. Sync a league and enable team context to see how a deal changes your projected starting lineup.">{children}</PublicToolPage>;
}
