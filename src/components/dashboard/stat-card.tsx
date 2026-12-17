import type { LucideIcon } from "lucide-react";

interface StatCardProps {
  label: string;
  value: number;
  icon: LucideIcon;
  hint?: string;
}

export function StatCard({ label, value, icon: Icon, hint }: StatCardProps) {
  return (
    <div className="rounded-lg border border-zinc-200 bg-white p-4">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-zinc-500">{label}</span>
        <Icon className="h-4 w-4 text-zinc-400" />
      </div>
      <div className="mt-2 flex items-baseline justify-between gap-2">
        <p className="text-2xl font-semibold tracking-tight text-zinc-900">
          {value}
        </p>
        {hint ? <span className="text-[11px] text-zinc-500">{hint}</span> : null}
      </div>
    </div>
  );
}
