"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ConsultationStatus } from "@prisma/client";
import toast from "react-hot-toast";

export function ConsultationBookingActions({
  bookingId,
  status,
  confirmedDate,
  meetingLink,
}: {
  bookingId: string;
  status: ConsultationStatus;
  confirmedDate: string | null;
  meetingLink: string | null;
}) {
  const router = useRouter();
  const [showCancel, setShowCancel] = useState(false);
  const [cancelling, setCancelling] = useState(false);

  const canCancel =
    status === ConsultationStatus.CONFIRMED &&
    confirmedDate &&
    new Date(confirmedDate).getTime() - Date.now() > 48 * 60 * 60 * 1000;

  async function cancelBooking() {
    setCancelling(true);
    try {
      const res = await fetch(`/api/account/consultations/${bookingId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: ConsultationStatus.CANCELLED_BY_CLIENT }),
      });
      const j = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(j.error ?? "Could not cancel booking");
      toast.success("Booking cancelled");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not cancel booking");
    } finally {
      setCancelling(false);
      setShowCancel(false);
    }
  }

  if (!(meetingLink && status === ConsultationStatus.CONFIRMED) && !canCancel) return null;

  return (
    <div className="flex flex-wrap gap-2">
      {meetingLink && status === ConsultationStatus.CONFIRMED ? (
        <a href={meetingLink} target="_blank" rel="noreferrer" className="calm-account-btn flex-1">
          Join meeting
        </a>
      ) : null}
      {canCancel ? (
        !showCancel ? (
          <button
            type="button"
            onClick={() => setShowCancel(true)}
            className="calm-account-btn-ghost flex-1 text-[#6b1c2a] dark:text-error"
          >
            Cancel booking
          </button>
        ) : (
          <div
            role="group"
            aria-label="Cancel this booking?"
            className="calm-account-inset w-full border border-[#ead9b4] p-4 dark:border-sand/40"
          >
            <p className="font-sans text-sm text-text-mid">
              Cancel at least 48 hours before your session. Are you sure?
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setShowCancel(false)}
                className="calm-account-btn-ghost min-h-[40px] text-[14px]"
              >
                Keep booking
              </button>
              <button
                type="button"
                disabled={cancelling}
                onClick={() => void cancelBooking()}
                className="inline-flex min-h-[40px] items-center rounded-full bg-[#6b1c2a] px-4 font-sans text-[14px] font-medium text-white transition-colors hover:bg-[#561522] disabled:opacity-50"
              >
                {cancelling ? "Cancelling…" : "Confirm cancel"}
              </button>
            </div>
          </div>
        )
      ) : null}
    </div>
  );
}
