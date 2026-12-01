const STAGES = [
  {
    label: "Compile",
    detail: "Rules hashed, committed on-chain",
  },
  {
    label: "Auto-settle",
    detail: "Pyth price, earliest-valid-wins",
  },
  {
    label: "Optimistic",
    detail: "Bonded proposal, challenge window",
  },
  {
    label: "Dispute → Jury",
    detail: "One person, one vote, commit-reveal",
  },
  {
    label: "Receipt",
    detail: "Public proof of why it paid out",
  },
];

/**
 * A real illustration of Verdict's resolution state machine, not a
 * screenshot — there's no deployed UI to screenshot yet (docs/09: never
 * fake data). This doubles as the explainer docs/07 asks for: "the
 * resolution timeline is the hero component."
 */
export function ResolutionTimelineCard() {
  return (
    <div className="w-full overflow-hidden rounded-[inherit] bg-card">
      <div className="flex items-center gap-1.5 border-b border-border/60 px-4 py-3">
        <span className="size-2.5 rounded-full bg-muted-foreground/30" />
        <span className="size-2.5 rounded-full bg-muted-foreground/30" />
        <span className="size-2.5 rounded-full bg-muted-foreground/30" />
        <span className="ml-3 font-mono text-xs text-muted-foreground">
          resolve(market_id)
        </span>
      </div>
      <div className="px-6 py-8 sm:px-10">
        <ol className="relative flex flex-col gap-8 sm:flex-row sm:gap-0">
          {STAGES.map((stage, i) => (
            <li key={stage.label} className="relative flex flex-1 flex-col gap-2 sm:px-3">
              {i > 0 && (
                <div className="absolute left-[-1px] top-3 hidden h-px w-full -translate-x-1/2 bg-border sm:block" />
              )}
              <div className="flex items-center gap-2 sm:flex-col sm:items-start">
                <span className="relative z-10 flex size-6 shrink-0 items-center justify-center rounded-full border border-border bg-background font-mono text-[11px] text-muted-foreground">
                  {i + 1}
                </span>
                <span className="text-sm font-medium text-foreground sm:mt-3">
                  {stage.label}
                </span>
              </div>
              <p className="text-xs leading-5 text-muted-foreground sm:pr-2">
                {stage.detail}
              </p>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
