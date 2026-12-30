import type { Metadata } from "next";
import { ToastProvider } from "@/components/Toast";
import { mukta, newsreader, plexMono, tiro } from "./fonts";
import "./globals.css";

export const metadata: Metadata = {
  title: "Auto Transcribe",
  description: "Upload a voice note, reel or video and get an editable transcript with captions in Hindi, Hinglish or English.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${newsreader.variable} ${tiro.variable} ${mukta.variable} ${plexMono.variable} h-full`}>
      <body className="flex min-h-full flex-col font-sans">
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
