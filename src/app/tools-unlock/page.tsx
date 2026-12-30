import type { Metadata } from "next";
import UnlockForm from "./UnlockForm";

export const metadata: Metadata = {
  title: "Unlock tools",
  robots: { index: false, follow: false },
};

export default async function UnlockPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const target = typeof next === "string" && next.startsWith("/") && !next.startsWith("//") ? next : "/tools";
  return <UnlockForm next={target} />;
}
