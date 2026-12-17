import { Loader2 } from "lucide-react";

export default function DashboardLoading() {
  return (
    <div className="min-h-screen bg-[#F8F9FA] flex items-center justify-center">
      <div className="flex items-center gap-2.5 text-sm text-zinc-600">
        <Loader2 className="h-4 w-4 animate-spin text-zinc-700" />
        <span>Loading RequestFlow...</span>
      </div>
    </div>
  );
}
