import type { Metadata, Viewport } from "next";
import "./globals.css";
import PwaRegister from "@/components/pwa/PwaRegister";

export const metadata: Metadata = {
  // Absolute links in link previews (og:image on invite pages) must use the public address, not localhost.
  metadataBase: new URL(process.env.SITE_URL || "https://bimzi.live"),
  title: "Bimzi",
  description: "Chat, voice and Go Live with your crew in the world of Veyra.",
  manifest: "/manifest.webmanifest",
  applicationName: "Bimzi",
  appleWebApp: { capable: true, title: "Bimzi", statusBarStyle: "black-translucent" },
  icons: {
    icon: [{ url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }],
    apple: [{ url: "/icons/icon-180.png", sizes: "180x180" }],
  },
};

export const viewport: Viewport = {
  themeColor: "#0a0d1f",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>
        {children}
        <PwaRegister />
      </body>
    </html>
  );
}
