"use client";

export function PrintLabelsButton({ count }: { count: number }) {
  return (
    <button type="button" className="calm-ops-btn calm-label-tap" onClick={() => window.print()}>
      Print {count} {count === 1 ? "label" : "labels"}
    </button>
  );
}
