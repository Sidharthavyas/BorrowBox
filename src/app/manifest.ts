import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "BorrowBox",
    short_name: "BorrowBox",
    description: "Borrow things from people around you.",
    start_url: "/",
    display: "standalone",
    background_color: "#F7F5EE",
    theme_color: "#F7F5EE",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }],
  };
}
