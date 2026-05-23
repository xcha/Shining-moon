import { rule } from "postcss";

export function FolioMasthead({
  dateStamp,
  supported,
  recording,
}: {
  dateStamp: string;
  supported: boolean | null;
  recording: boolean;
}) {
  return (
    <header className="border-y border-rule">
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-6 py-4">
        <div className="font-mono text-[10px] uppercase tracking-[0.36em] text-parchment-faint">
          Folio №001 · {dateStamp}
        </div>
        <div className="font-mono text-[10px] uppercase tracking-[0.36em] text-parchment-faint text-center">
          月 · Moonlight Bibliotheca
        </div>
        <div className="font-mono text-[10px] uppercase tracking-[0.36em] text-right">
          {supported === false ? (
            <span className="text-[color:var(--crimson)]">UNSUPPORTED · USE CHROME</span>
          ) : recording ? (
            <span className="inline-flex items-center gap-2 text-bronze">
              <span className="w-1.5 h-1.5 bg-bronze ink-blink" /> ON RECORD
            </span>
          ) : (
            <span className="text-parchment-faint">VOL. 01 · ED. α</span>
          )}
        </div>
      </div>

      <div className="border-t border-rule pt-12 pb-10 text-center">
        <h1
          className="font-display text-parchment leading-[0.95]"
          style={{
            fontSize: "clamp(56px, 9vw, 132px)",
            fontVariationSettings: '"opsz" 144',
          }}
        >
          <span className="italic font-light">Shining</span>
          <span className="text-bronze">·</span>
          <span className="font-medium">moon</span>
        </h1>
        <p className="mt-6 font-serif text-parchment-muted text-base tracking-[0.4em]">
          說 一 句 話   ·   落 成 五 體 文 章
        </p>
        <div className="mt-8 mx-auto h-px w-72 rule-center" />
      </div>
    </header>
  );
}

// keep import live for tree-shaking peace of mind
void rule;
