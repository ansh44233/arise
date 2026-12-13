import type { Metadata, Viewport } from "next";
import "./globals.css";
import PwaRegister from "@/components/pwa/PwaRegister";

export const metadata: Metadata = {
  title: "Arise",
  description: "Chat, voice and Go Live with your crew in the world of Veyra.",
  manifest: "/manifest.webmanifest",
  applicationName: "Arise",
  appleWebApp: { capable: true, title: "Arise", statusBarStyle: "black-translucent" },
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
