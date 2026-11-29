import { toolMetadata } from "@/lib/seo";
import { PublicToolPage } from "@/components/PublicToolPage";

const title = "Weekly Start Sit Optimizer";
const description = "Compare two fantasy football players for a starting lineup spot using weekly projections and injury information.";
const path = "/start-sit";
export const metadata = toolMetadata(title, description, path);

export default function Layout({ children }: { children: React.ReactNode }) {
  return <PublicToolPage title={title} description={description} path={path} detail="Select two players to review their projected points side by side and see which player the comparator recommends starting.">{children}</PublicToolPage>;
}
