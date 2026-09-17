import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: ["/", "/search", "/items/", "/people/"],
      disallow: ["/activity", "/messages", "/profile", "/requests", "/list", "/login", "/register"],
    },
  };
}
