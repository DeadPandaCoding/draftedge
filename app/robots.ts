import { BASE_URL } from "@/lib/seo";
import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/api/", "/auth/", "/reset-password", "/analytics", "/metrics", "/research", "/polls", "/demo", "/signin", "/home", "/draft", "/onboarding"],
    },
    sitemap: `${BASE_URL}/sitemap.xml`,
  };
}
