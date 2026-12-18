"use client";

import { useState } from "react";
import { UserManagementClient } from "@/components/admin/settings/UserManagementClient";
import { RolePermissionsPanel } from "@/components/admin/settings/RolePermissionsPanel";
import { cn } from "@/lib/utils";

type Tab = "people" | "roles";

export function AccessManagementClient() {
  const [tab, setTab] = useState<Tab>("people");

  return (
    <div className="space-y-6">
      <div className="calm-tabs flex gap-1 overflow-x-auto" role="tablist" aria-label="Users and roles">
        {(
          [
            { id: "people" as const, label: "People" },
            { id: "roles" as const, label: "Role permissions" },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            aria-current={tab === t.id ? "true" : undefined}
            onClick={() => setTab(t.id)}
            className={cn(
              "calm-tab inline-flex min-h-[40px] items-center rounded-full px-4 font-sans text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold",
              tab === t.id ? "bg-choc text-ivory" : "text-text-mid",
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="calm-tabpanel" key={tab}>
        {tab === "people" ? <UserManagementClient embedded /> : <RolePermissionsPanel />}
      </div>
    </div>
  );
}
