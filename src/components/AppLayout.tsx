import { ReactNode } from "react";
import { Sidebar } from "./Sidebar";
import { MobileNavigation } from "./MobileNavigation";
import { CommandPalette } from "./CommandPalette";
import { DumpEverythingFAB } from "./DumpEverythingFAB";
import { NudgeHost } from "./NudgeHost";
import { AssistantProvider } from "../context/AssistantContext";

/** The app shell: sidebar, page area, and the app-wide helpers. */
export function AppLayout({ children }: { children: ReactNode }) {
  return (
    <AssistantProvider>
      <div className="h-screen flex overflow-hidden bg-bg text-fg">
        <Sidebar />
        <main id="main-content" role="main" className="flex-1 min-w-0 h-full overflow-hidden">
          {children}
        </main>
        <MobileNavigation />
        <CommandPalette />
        {/* Keyboard shortcut for brain dump */}
        <DumpEverythingFAB />
        <NudgeHost />
      </div>
    </AssistantProvider>
  );
}
