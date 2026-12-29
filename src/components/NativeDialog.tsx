'use client';

import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';

export function NativeDialog({
  open,
  onClose,
  title,
  maxWidth = '540px',
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  maxWidth?: string;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement | null>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  return (
    <dialog
      ref={ref}
      style={{ width: `min(${maxWidth}, calc(100vw - 1.5rem))` }}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
    >
      <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-[#E6E6E6] bg-[#FAFAFA] sticky top-0 z-10">
        <h2 className="text-base font-bold text-[#1A1A1A]">{title}</h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar"
          className="p-1.5 rounded-lg hover:bg-[#EAEAEA] text-[#555] cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>
      <div className="p-5">{children}</div>
    </dialog>
  );
}
