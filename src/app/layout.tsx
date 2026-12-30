import type { Metadata, Viewport } from "next";
import { ToastProvider } from "@/components/Toast";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Orbis Infosys — Internal Hardware Tracker",
    template: "%s | Orbis Infosys",
  },
  description:
    "Internal client and hardware deployment tracker for the Orbis Infosys team.",
  applicationName: "Orbis Tracker",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Orbis Tracker",
  },
  icons: {
    icon: [
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  formatDetection: {
    telephone: false,
  },
  robots: {
    index: false,
    follow: false,
  },
};

export const viewport: Viewport = {
  colorScheme: "light",
  themeColor: "#ffffff",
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
    <html lang="en" className="light">
      <body className="min-h-dvh bg-[#FAFAFA] font-sans text-neutral-950 antialiased">
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
