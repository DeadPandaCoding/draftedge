import { toolMetadata } from "@/lib/seo";
import { PublicToolPage } from "@/components/PublicToolPage";

const title = "Fantasy Mock Draft Simulator";
const description = "Practice a fantasy football draft with configurable league size, scoring, and roster slots.";
const path = "/mock";
export const metadata = toolMetadata(title, description, path);

export default function Layout({ children }: { children: React.ReactNode }) {
  return <PublicToolPage title={title} description={description} path={path} detail="Follow picks on the draft board, filter the available player pool by position, and select a player when your team is on the clock.">{children}</PublicToolPage>;
}
