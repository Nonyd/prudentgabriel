"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import type { ReactNode } from "react";

/** The calm pop-up used in the client's account. Styles in styles/calm-client-dialogs.css. */
export function ClientDialog({
  open,
  onOpenChange,
  title,
  sub,
  footer,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  sub: string;
  footer: ReactNode;
  children: ReactNode;
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="calm-cd-overlay" />
        <Dialog.Content className="calm-cd" data-lenis-prevent>
          <div className="calm-cd-head">
            <div className="min-w-0 flex-1">
              <Dialog.Title className="calm-cd-title">{title}</Dialog.Title>
              <Dialog.Description className="calm-cd-sub">{sub}</Dialog.Description>
            </div>
            <Dialog.Close className="calm-cd-close" aria-label="Close">
              <X className="h-4 w-4" strokeWidth={2} aria-hidden />
            </Dialog.Close>
          </div>
          <div className="calm-cd-body">{children}</div>
          <div className="calm-cd-foot">{footer}</div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
