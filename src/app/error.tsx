"use client";

import { AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="min-h-screen bg-[#F8F9FA] flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-lg border border-zinc-200 bg-white p-6 text-center space-y-4">
        <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-md border border-rose-200 bg-rose-50 text-rose-600">
          <AlertCircle className="h-5 w-5" />
        </div>
        <div className="space-y-1">
          <h1 className="text-base font-semibold text-zinc-900">
            Application Error
          </h1>
          <p className="text-xs text-zinc-600 leading-relaxed">
            {error.message ||
              "An unexpected error occurred while loading this page."}
          </p>
        </div>
        <div className="flex justify-center">
          <Button variant="primary" size="md" onClick={reset}>
            Try Again
          </Button>
        </div>
      </div>
    </div>
  );
}
