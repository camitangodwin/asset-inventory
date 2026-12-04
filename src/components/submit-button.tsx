"use client";

import { useFormStatus } from "react-dom";
import { buttonClass, cn } from "@/components/ui";

export function SubmitButton({
  children,
  pendingText = "Saving…",
  variant = "primary",
  className,
  disabled,
}: {
  children: React.ReactNode;
  pendingText?: string;
  variant?: keyof typeof buttonClass;
  className?: string;
  disabled?: boolean;
}) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending || disabled} className={cn(buttonClass[variant], className)}>
      {pending ? pendingText : children}
    </button>
  );
}
