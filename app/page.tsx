"use client";

import { useEffect } from "react";
import { TEMPLATES } from "@/lib/templates";
import { useWorkspace, selectFullTranscript } from "@/lib/workspace-store";
import { FolioMasthead } from "@/components/folio/masthead";
import { RecordPanel } from "@/components/folio/record-panel";
import { TableOfContents } from "@/components/folio/toc";
import { FolioPage } from "@/components/folio/folio-page";
import { FOLIO_LABELS } from "@/components/folio/constants";
import { ArchivePanel } from "@/components/folio/archive-panel";
import { ColophonBar } from "@/components/folio/colophon-bar";
import { CandidateStrip } from "@/components/folio/candidate-strip";
import { TermLockPanel } from "@/components/folio/term-lock-panel";
import { OnboardingTour } from "@/components/folio/onboarding-tour";

export default function Workspace() {
  const initSupport = useWorkspace((s) => s.initSupport);
  const recState = useWorkspace((s) => s.recState);
  const supported = useWorkspace((s) => s.supported);
  const activeTab = useWorkspace((s) => s.activeTab);
  const outputs = useWorkspace((s) => s.outputs);
  const fullTranscript = useWorkspace(selectFullTranscript);

  useEffect(() => {
    initSupport();
  }, [initSupport]);

  const recording = recState === "recording";
  const activeTpl = TEMPLATES.find((t) => t.id === activeTab)!;
  const today = new Date();
  const dateStamp = `${today.getFullYear()}.${String(today.getMonth() + 1).padStart(2, "0")}.${String(today.getDate()).padStart(2, "0")}`;

  return (
    <>
      <main className="relative z-10 flex-1 w-full">
        <div className="mx-auto max-w-[1240px] px-8 lg:px-14 py-10">
        <FolioMasthead
          dateStamp={dateStamp}
          supported={supported}
          recording={recording}
        />

        <RecordPanel />

        <CandidateStrip />

        <div className="mt-14 grid lg:grid-cols-[320px_1fr] gap-10">
          <TableOfContents
            activeTab={activeTab}
            hasInput={Boolean(fullTranscript)}
            outputs={outputs}
          />

          <FolioPage
            label={FOLIO_LABELS[activeTab]}
            tpl={activeTpl}
            output={outputs[activeTab]}
            hasInput={Boolean(fullTranscript)}
          />
        </div>

        <footer className="mt-20 pt-8 pb-16 lg:pb-20 border-t border-rule grid grid-cols-3 items-center font-mono text-[10px] uppercase tracking-[0.32em] text-parchment-faint">
          <div>Set in Fraunces · Noto Serif SC</div>
          <div className="text-center">— colophon —</div>
          <div className="text-right">语音输入法</div>
        </footer>
        </div>
      </main>

      <ArchivePanel />
      <TermLockPanel />
      <ColophonBar />
      <OnboardingTour />
    </>
  );
}
