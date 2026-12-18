"use client";

import { Printer } from "lucide-react";
import { cn } from "@/lib/utils";
import { calmBtnSecondary } from "@/components/admin/calm/CalmKit";

export function PrintGuideButton() {
  return (
    <button type="button" onClick={() => window.print()} className={cn(calmBtnSecondary, "min-h-[44px] print:hidden")}>
      <Printer className="h-4 w-4" strokeWidth={1.8} aria-hidden />
      Print or save as PDF
    </button>
  );
}
