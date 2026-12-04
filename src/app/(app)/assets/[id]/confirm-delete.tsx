"use client";

import { buttonClass } from "@/components/ui";

export function ConfirmDelete({ action, id, label }: { action: (fd: FormData) => Promise<void>; id: string; label: string }) {
  return (
    <form
      action={action}
      onSubmit={(e) => {
        if (!confirm(`Delete ${label} and all its history? This can't be undone.`)) e.preventDefault();
      }}
    >
      <input type="hidden" name="id" value={id} />
      <button type="submit" className={buttonClass.danger}>
        Delete asset
      </button>
    </form>
  );
}
