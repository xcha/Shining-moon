"use client";

import { useWorkspace } from "@/lib/workspace-store";
import { formatCNY, formatLatency } from "@/lib/cost";

export function ColophonBar() {
  const cost = useWorkspace((s) => s.metricsCost);
  const latency = useWorkspace((s) => s.metricsLatency);
  const ragChunks = useWorkspace((s) => s.metricsRagChunks);
  const engine = useWorkspace((s) => s.engine);
  const source = useWorkspace((s) => s.source);
  const archiveDocs = useWorkspace((s) => s.archiveDocs.length);

  const engineLabel =
    engine === "xunfei"
      ? "讯飞 RTASR"
      : engine === "browser"
        ? "Web Speech"
        : "—";

  const sourceLabel =
    source === "deepseek" ? "DeepSeek V3" : source === "local" ? "本地模板" : "—";

  return (
    <aside className="hidden lg:block fixed bottom-0 left-0 right-0 z-20 pointer-events-none">
      <div className="mx-auto max-w-[1240px] px-8 lg:px-14 pb-3">
        <div className="pointer-events-auto border border-rule bg-ink-deep/80 backdrop-blur-md">
          <div className="px-5 py-2 flex items-center gap-6 font-mono text-[10px] uppercase tracking-[0.28em] text-parchment-faint">
            <Item label="耗银" value={formatCNY(cost)} highlight={cost > 0} />
            <Sep />
            <Item label="启墨" value={formatLatency(latency)} highlight={latency != null} />
            <Sep />
            <Item label="录音" value={engineLabel} highlight={engine !== null} />
            <Sep />
            <Item label="文心" value={sourceLabel} highlight={source !== null} />
            <Sep />
            <Item
              label="档案"
              value={ragChunks > 0 ? `参 ${ragChunks} / 藏 ${archiveDocs}` : `藏 ${archiveDocs}`}
              highlight={ragChunks > 0}
            />
          </div>
        </div>
      </div>
    </aside>
  );
}

function Item({
  label,
  value,
  highlight,
}: {
  label: string;
  value: string;
  highlight: boolean;
}) {
  return (
    <span className="flex items-center gap-2 whitespace-nowrap">
      <span className="text-bronze">§</span>
      <span>{label}</span>
      <span
        className={
          highlight
            ? "tracking-[0.18em] text-parchment tabular-nums"
            : "tracking-[0.18em] text-parchment-faint tabular-nums"
        }
      >
        {value}
      </span>
    </span>
  );
}

function Sep() {
  return <span className="text-rule-soft">·</span>;
}
