import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "BorrowHere",
    short_name: "BorrowHere",
    description: "Need it. Don’t buy it. Borrow it.",
    start_url: "/",
    display: "standalone",
    background_color: "#F7F5EE",
    theme_color: "#F7F5EE",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }],
  };
}
