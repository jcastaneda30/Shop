import { useRef, type ReactNode } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogPortal, DialogTitle } from '@/components/ui/dialog';

type BackdropProps = {
  open: boolean;
  onClose: () => void;
  title: string;
  // The dimmed context behind the sheet.
  backLayer: ReactNode;
  children: ReactNode;
  // Always visible at the bottom of the front layer, outside the scrolling area.
  footer: ReactNode;
  // false while something must finish first (a payment): no close button, Escape or outside click.
  dismissible?: boolean;
};

// Material backdrop: a back layer with the context and a front sheet with the content.
// Built on the Radix Dialog for the focus trap, Escape and aria-modal.
export function Backdrop({ open, onClose, title, backLayer, children, footer, dismissible = true }: BackdropProps) {
  // The Radix Dialog only restores focus to its own trigger, and this one is controlled by state.
  const openerRef = useRef<HTMLElement | null>(null);

  return (
    <Dialog open={open} onOpenChange={(next) => !next && dismissible && onClose()}>
      <DialogPortal>
        {/* Under the dialog overlay (z-50), which dims it. */}
        <div data-slot="backdrop-back-layer" className="fixed inset-0 z-40 overflow-hidden bg-muted p-4">
          {backLayer}
        </div>
      </DialogPortal>
      <DialogContent
        aria-describedby={undefined}
        showCloseButton={dismissible}
        onOpenAutoFocus={() => {
          openerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          openerRef.current?.focus();
        }}
        className="top-auto bottom-0 left-0 flex max-h-[85dvh] w-full overflow-hidden max-w-none translate-x-0 translate-y-0 flex-col gap-0 rounded-t-2xl rounded-b-none p-0 data-open:slide-in-from-bottom md:top-1/2 md:bottom-auto md:left-1/2 md:max-w-lg md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-2xl"
      >
        <DialogTitle className="border-b p-4 pr-12 text-lg font-semibold">{title}</DialogTitle>
        <DialogDescription className="sr-only">Review the order before paying.</DialogDescription>
        <div className="min-h-0 flex-1 overflow-y-auto p-4">{children}</div>
        <div className="border-t bg-popover p-4">{footer}</div>
      </DialogContent>
    </Dialog>
  );
}
