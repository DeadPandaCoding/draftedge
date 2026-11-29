import { headers } from "next/headers";
import { LandingPage } from "@/components/landing";
import { BASE_URL, toolMetadata } from "@/lib/seo";

const description = "Grade fantasy football trades, practice mock drafts, and compare weekly starters with scoring settings from your Sleeper or ESPN league.";
export const metadata = toolMetadata("Fantasy Football Trade, Draft and Lineup Tools", description, "/");

export default async function Home() {
  const schema = {
    "@context": "https://schema.org", "@type": "WebApplication", name: "DraftEdge",
    url: BASE_URL, applicationCategory: "SportsApplication", operatingSystem: "Web",
    description, featureList: ["Trade analyzer", "Mock draft simulator", "Weekly start/sit comparison", "League sync"],
  };
  return <>
    <script type="application/ld+json" nonce={(await headers()).get("x-nonce") ?? undefined}
      dangerouslySetInnerHTML={{ __html: JSON.stringify(schema).replace(/</g, "\\u003c") }} />
    <LandingPage />
  </>;
}
