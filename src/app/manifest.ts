import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Marcus Log",
    short_name: "Marcus Log",
    description:
      "Persönliches Athleten-, Küchen- & Gesundheits-Journal für Training, Ernährung und Erholung.",
    start_url: "/heute",
    scope: "/",
    display: "standalone",
    orientation: "portrait-primary",
    background_color: "#F7F5F0",
    theme_color: "#F7F5F0",
    lang: "de",
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
      },
      {
        src: "/icons/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
