"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { ClientFileClient } from "@/components/admin/ClientFileClient";
import { ClientProfileClient } from "@/components/admin/ClientProfileClient";

const VIEWS = [
  { id: "file", label: "Client file" },
  { id: "crm", label: "Record & messages" },
] as const;

/** Clicking a client's name opens her file; the CRM record (notes, messages, loyalty) sits beside it. */
export function ClientFileTabs({ clientId }: { clientId: string }) {
  const [tab, setTab] = useState<(typeof VIEWS)[number]["id"]>("file");

  // Each view draws its own header, then these tabs under it.
  const tabs = (
    <nav aria-label="Client file views" className="calm-tabs -mx-1 flex gap-1 overflow-x-auto px-1">
      {VIEWS.map((v) => (
        <button
          key={v.id}
          type="button"
          aria-current={tab === v.id ? "true" : undefined}
          onClick={() => setTab(v.id)}
          className="calm-tab min-h-[44px] shrink-0 rounded-full px-4 font-sans text-sm"
        >
          {v.label}
        </button>
      ))}
    </nav>
  );

  return (
    <div className="space-y-5">
      <Link href="/admin/clients" className="inline-flex min-h-[44px] items-center gap-1 font-sans text-sm text-text-mid hover:text-nut">
        <ChevronLeft className="h-4 w-4" strokeWidth={1.75} aria-hidden />
        Clients
      </Link>
      {/* The file stays mounted behind the record, so a note half typed on it is kept. */}
      <div hidden={tab !== "file"}>
        <ClientFileClient clientId={clientId} tabs={tabs} active={tab === "file"} />
      </div>
      {tab === "crm" ? (
        <div className="calm-tabpanel">
          <ClientProfileClient clientId={clientId} tabs={tabs} />
        </div>
      ) : null}
    </div>
  );
}
