import { InvoiceSettingsPageClient } from "@/components/admin/settings/InvoiceSettingsPageClient";
import { SettingsFrame } from "@/components/admin/calm-house/SettingsFrame";

export default function AdminInvoiceSettingsPage() {
  return (
    <SettingsFrame active="invoice" title="Invoice" subtitle="Business details, VAT, and invoice numbering">
      <InvoiceSettingsPageClient />
    </SettingsFrame>
  );
}
