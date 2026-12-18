"use client";

import { useEffect, useState } from "react";
import type React from "react";
import toast from "react-hot-toast";
import { Button } from "@/components/ui/Button";
import { Toggle } from "@/components/ui/Toggle";
import { CALM_INPUT } from "@/components/admin/AdminSettingsClient";
import { CalmFieldRow, CalmSection } from "@/components/admin/calm-house/CalmHouse";

const FIELDS = [
  { key: "site_name", label: "Site name", defaultValue: "Prudential Atelier" },
  { key: "contact_email", label: "Contact email", defaultValue: "hello@prudentgabriel.com" },
  { key: "contact_phone", label: "Phone", defaultValue: "+234" },
  { key: "address", label: "Address", defaultValue: "No. 4 Akinwale Shitu Divine Homes, Thomas Estates, Ajah, Lagos, Nigeria" },
  { key: "consult_virtual", label: "Virtual consultation (NGN)", defaultValue: "25000" },
  { key: "consult_prudent", label: "In-person with Mrs. Prudent (NGN)", defaultValue: "75000" },
  { key: "consult_team", label: "In-person with team (NGN)", defaultValue: "45000" },
  { key: "rtw_production_copy", label: "Ready-to-wear production time", defaultValue: "7-12 days" },
  { key: "best_seller_threshold", label: "Best seller threshold", defaultValue: "10" },
];

const DEFAULT_MAINTENANCE_MESSAGE = "We're making some improvements. Check back soon.";

export function GeneralSettingsClient() {
  const [saving, setSaving] = useState(false);
  const [autoConvert, setAutoConvert] = useState(false);
  const [autoConvertLoading, setAutoConvertLoading] = useState(true);
  const [autoConvertSaving, setAutoConvertSaving] = useState(false);

  const [maintenanceEnabled, setMaintenanceEnabled] = useState(false);
  const [maintenanceMessage, setMaintenanceMessage] = useState("");
  const [maintenanceLoading, setMaintenanceLoading] = useState(true);
  const [maintenanceSaving, setMaintenanceSaving] = useState(false);
  const [maintenanceSavedEnabled, setMaintenanceSavedEnabled] = useState(false);

  const [atelierBookings, setAtelierBookings] = useState(false);
  const [atelierSaving, setAtelierSaving] = useState(false);
  const [atelierSavedEnabled, setAtelierSavedEnabled] = useState(false);
  const [retentionDays, setRetentionDays] = useState(90);
  const [retentionSaving, setRetentionSaving] = useState(false);

  useEffect(() => {
    void (async () => {
      try {
        const res = await fetch("/api/admin/settings/general", {
          cache: "no-store",
          signal: AbortSignal.timeout(8000),
        });
        if (res.ok) {
          const data = (await res.json()) as {
            autoConvertApprovedQuotes?: boolean;
            maintenanceModeEnabled?: boolean;
            maintenanceModeMessage?: string;
            atelierBookingsEnabled?: boolean;
            analyticsDailyRetentionDays?: number;
          };
          setAutoConvert(Boolean(data.autoConvertApprovedQuotes));
          setMaintenanceEnabled(Boolean(data.maintenanceModeEnabled));
          setMaintenanceSavedEnabled(Boolean(data.maintenanceModeEnabled));
          setMaintenanceMessage(data.maintenanceModeMessage ?? "");
          setAtelierBookings(Boolean(data.atelierBookingsEnabled));
          setAtelierSavedEnabled(Boolean(data.atelierBookingsEnabled));
          if (typeof data.analyticsDailyRetentionDays === "number") {
            setRetentionDays(data.analyticsDailyRetentionDays);
          }
        }
      } finally {
        setAutoConvertLoading(false);
        setMaintenanceLoading(false);
      }
    })();
  }, []);

  const onAutoConvertChange = async (enabled: boolean) => {
    setAutoConvert(enabled);
    setAutoConvertSaving(true);
    try {
      const res = await fetch("/api/admin/settings/general", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ autoConvertApprovedQuotes: enabled }),
      });
      if (!res.ok) {
        setAutoConvert(!enabled);
        toast.error("Could not save setting");
        return;
      }
      toast.success(enabled ? "Auto-convert enabled" : "Auto-convert disabled");
    } catch {
      setAutoConvert(!enabled);
      toast.error("Could not save setting");
    } finally {
      setAutoConvertSaving(false);
    }
  };

  const onSaveMaintenance = async () => {
    setMaintenanceSaving(true);
    try {
      const res = await fetch("/api/admin/settings/general", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          maintenanceModeEnabled: maintenanceEnabled,
          maintenanceModeMessage: maintenanceMessage.trim(),
        }),
      });
      if (!res.ok) {
        toast.error("Could not save maintenance settings");
        return;
      }

      const wasEnabled = maintenanceSavedEnabled;
      setMaintenanceSavedEnabled(maintenanceEnabled);

      if (maintenanceEnabled && !wasEnabled) {
        toast.success(
          "Maintenance mode activated. The public site is now hidden from visitors.",
          { style: { background: "#C9A84C", color: "#1A0F08" } },
        );
      } else if (!maintenanceEnabled && wasEnabled) {
        toast.success("Maintenance mode deactivated. The public site is now live.", {
          style: { background: "#2d7d4f", color: "#ffffff" },
        });
      } else {
        toast.success("Maintenance settings saved");
      }
    } catch {
      toast.error("Could not save maintenance settings");
    } finally {
      setMaintenanceSaving(false);
    }
  };

  const onSaveAtelier = async () => {
    setAtelierSaving(true);
    try {
      const res = await fetch("/api/admin/settings/general", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ atelierBookingsEnabled: atelierBookings }),
      });
      if (!res.ok) {
        toast.error("Could not save the enquiries setting");
        return;
      }

      const wasEnabled = atelierSavedEnabled;
      setAtelierSavedEnabled(atelierBookings);

      if (atelierBookings && !wasEnabled) {
        toast.success("Consultation bookings are open.");
      } else if (!atelierBookings && wasEnabled) {
        toast.success("Consultation bookings closed. Pages stay live; new bookings return 403.");
      } else {
        toast.success("Enquiries setting saved");
      }
    } catch {
      toast.error("Could not save the enquiries setting");
    } finally {
      setAtelierSaving(false);
    }
  };

  const onSaveRetention = async () => {
    setRetentionSaving(true);
    try {
      const res = await fetch("/api/admin/settings/general", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ analyticsDailyRetentionDays: retentionDays }),
      });
      if (!res.ok) {
        toast.error("Could not save visit retention");
        return;
      }
      toast.success("Daily visit counts will be kept for that many days, then monthly totals");
    } catch {
      toast.error("Could not save visit retention");
    } finally {
      setRetentionSaving(false);
    }
  };

  const onSave = async () => {
    setSaving(true);
    try {
      toast.success("Settings saved");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <CalmSection
        title="Maintenance mode"
        description="When on, only signed-in admin users can view the website. Everyone else sees a maintenance page."
        actions={
          maintenanceLoading ? null : (
            <span className="calm-chip" data-tone={maintenanceEnabled ? "needs" : "done"}>
              {maintenanceEnabled ? "Maintenance mode active" : "Live"}
            </span>
          )
        }
      >
        <CalmFieldRow label="Maintenance mode" hint={maintenanceLoading ? "Loading status…" : undefined}>
          <div className="flex justify-end">
            <Toggle
              checked={maintenanceEnabled}
              onChange={setMaintenanceEnabled}
              disabled={maintenanceLoading || maintenanceSaving}
              srLabel="Maintenance mode"
            />
          </div>
        </CalmFieldRow>
        <div className="border-t border-sand/50 py-4">
          <label htmlFor="maintenance-message" className="font-sans text-15px text-ink">
            Custom message <span className="text-text-light">(optional)</span>
          </label>
          <textarea
            id="maintenance-message"
            value={maintenanceMessage}
            onChange={(e) => setMaintenanceMessage(e.target.value)}
            placeholder={DEFAULT_MAINTENANCE_MESSAGE}
            rows={3}
            disabled={maintenanceLoading || maintenanceSaving}
            className="mt-2 w-full resize-y rounded-xl border border-sand/70 bg-bg-card px-3 py-2 font-sans text-sm text-ink focus:border-lightbr focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/40"
          />
        </div>
        <SaveRow>
          <Button
            type="button"
            loading={maintenanceSaving}
            disabled={maintenanceLoading}
            onClick={() => void onSaveMaintenance()}
          >
            Save maintenance mode
          </Button>
        </SaveRow>
      </CalmSection>

      <CalmSection
        title="Atelier enquiries"
        actions={
          maintenanceLoading ? null : (
            <span className="calm-chip" data-tone={atelierBookings ? "done" : "neutral"}>
              {atelierBookings ? "Open to enquiries" : "Closed to new commissions"}
            </span>
          )
        }
      >
        <CalmFieldRow
          label="Accept new commission enquiries"
          hint={
            <>
              When off, the consultation page says Prudent Gabriel isn&apos;t taking new commissions at present and
              offers the contact page. Booking links already sent keep working, and existing bookings remain viewable
              and payable. Use it when the diary is full or Mrs. Prudent is away.
            </>
          }
        >
          <div className="flex justify-end">
            <Toggle
              checked={atelierBookings}
              onChange={setAtelierBookings}
              disabled={maintenanceLoading || atelierSaving}
              srLabel="Accept new commission enquiries"
            />
          </div>
        </CalmFieldRow>
        <SaveRow>
          <Button
            type="button"
            loading={atelierSaving}
            disabled={maintenanceLoading}
            onClick={() => void onSaveAtelier()}
          >
            Save enquiries
          </Button>
        </SaveRow>
      </CalmSection>

      <CalmSection title="House numbers">
        <CalmFieldRow
          label="Keep daily visit counts (days)"
          htmlFor="retention-days"
          hint="After this many days, daily path totals roll into monthly totals. No visitor list is kept at either grain. 90 days covers a collection season and the previous period beside it."
        >
          <input
            id="retention-days"
            type="number"
            min={30}
            max={730}
            value={retentionDays}
            onChange={(e) => setRetentionDays(Number(e.target.value))}
            className={CALM_INPUT}
          />
        </CalmFieldRow>
        <SaveRow>
          <Button type="button" loading={retentionSaving} onClick={() => void onSaveRetention()}>
            Save visit counts
          </Button>
        </SaveRow>
      </CalmSection>

      <CalmSection title="Business" description="Site identity, consultation pricing, and operational defaults.">
        <CalmFieldRow
          label="Auto-convert approved quotes to orders"
          hint={
            <>
              When a client approves a quotation, automatically create a bespoke order and invoice without manual
              action.{" "}
              <span className="text-text-light">
                {autoConvertLoading ? "Loading…" : autoConvertSaving ? "Saving…" : autoConvert ? "On" : "Off"}
              </span>
            </>
          }
        >
          <div className="flex justify-end">
            <Toggle
              checked={autoConvert}
              onChange={(v) => void onAutoConvertChange(v)}
              disabled={autoConvertLoading || autoConvertSaving}
              srLabel="Auto-convert approved quotes to orders"
            />
          </div>
        </CalmFieldRow>
        {FIELDS.map((field) => (
          <CalmFieldRow key={field.key} label={field.label} htmlFor={`general-${field.key}`}>
            <input
              id={`general-${field.key}`}
              name={field.key}
              defaultValue={field.defaultValue}
              className={CALM_INPUT}
            />
          </CalmFieldRow>
        ))}
        <SaveRow sticky>
          <Button type="button" loading={saving} onClick={() => void onSave()}>
            Save changes
          </Button>
        </SaveRow>
      </CalmSection>
    </div>
  );
}

/** Save button row at the foot of a settings card; the long card keeps it in reach while scrolling. */
function SaveRow({ children, sticky }: { children: React.ReactNode; sticky?: boolean }) {
  return (
    <div
      className={
        sticky
          ? "sticky bottom-0 z-[2] -mx-5 -mb-5 flex justify-end rounded-b-2xl border-t border-sand/50 bg-bg-card px-5 py-3 sm:-mx-6 sm:px-6"
          : "flex justify-end border-t border-sand/50 pt-4"
      }
    >
      {children}
    </div>
  );
}
