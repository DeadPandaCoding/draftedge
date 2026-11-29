import type { MetadataRoute } from "next";
import { BASE_URL } from "@/lib/seo";
import { topPlayers } from "@/lib/public-players";

export default function sitemap(): MetadataRoute.Sitemap {
  const paths = ["/", "/trade", "/mock", "/start-sit", "/leagues", "/rankings", "/cheatsheet",
    "/accessibility", "/cookies", "/disclaimers", "/privacy", "/terms",
    ...topPlayers().map(p => `/players/${p.id}`)];
  return paths.map(path => ({ url: new URL(path, BASE_URL).href }));
}
