"use client";
import { Printer } from "lucide-react";

/** Opens the browser's print dialog (also "Save as PDF"). */
export function PrintButton({ label = "Print / save as PDF" }: { label?: string }) {
  return (
    <button type="button" className="pn-btn pn-btn-soft pn-no-print" onClick={() => window.print()}>
      <Printer size={15} /> {label}
    </button>
  );
}
