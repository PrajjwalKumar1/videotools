import Masthead from "@/components/Masthead";

// Auto Transcribe app. The lock page sits outside this group, so it has no header.
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Masthead />
      <main className="mx-auto w-full max-w-[1040px] flex-1 px-4 sm:px-6 lg:px-8">{children}</main>
      <footer className="mt-20 border-t border-line sm:mt-28">
        <div className="mx-auto flex w-full max-w-[1040px] justify-between px-4 py-6 font-mono text-[12px] text-ink-muted sm:px-6 lg:px-8">
          <span>Auto Transcribe — self-hosted</span>
          <span>Hindi · Hinglish · English</span>
        </div>
      </footer>
    </>
  );
}
