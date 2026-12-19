import { cn } from "@/lib/utils";

type Tone = "bull" | "bear" | "accent" | "amber" | "neutral";

const TONE_MAP: Record<Tone, string> = {
  bull: "bg-emerald-500/12 text-emerald-400 border-emerald-500/25",
  bear: "bg-rose-500/12 text-rose-400 border-rose-500/25",
  accent: "bg-sky-500/12 text-sky-400 border-sky-500/25",
  amber: "bg-amber-500/12 text-amber-400 border-amber-500/25",
  neutral: "bg-slate-500/12 text-slate-300 border-slate-500/25",
};

export function Badge({
  children,
  tone = "neutral",
  dot = false,
  className,
}: {
  children: React.ReactNode;
  tone?: Tone;
  dot?: boolean;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[10px] font-semibold tracking-wider uppercase leading-none whitespace-nowrap",
        TONE_MAP[tone],
        className
      )}
    >
      {dot && (
        <span
          className={cn(
            "h-1.5 w-1.5 rounded-full",
            tone === "bull"
              ? "bg-emerald-400 pulse-dot"
              : tone === "bear"
              ? "bg-rose-400"
              : tone === "amber"
              ? "bg-amber-400"
              : tone === "accent"
              ? "bg-sky-400 pulse-dot"
              : "bg-slate-400"
          )}
        />
      )}
      {children}
    </span>
  );
}
