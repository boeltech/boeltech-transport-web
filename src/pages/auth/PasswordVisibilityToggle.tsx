/**
 * Toggle mostrar/ocultar contraseña (auth funnel + forms).
 * F1: focusable por teclado + focus-visible del DS.
 */
import { Eye, EyeOff } from "lucide-react";
import { cn } from "@shared/lib/utils/cn";

type PasswordVisibilityToggleProps = {
  visible: boolean;
  onToggle: () => void;
  showLabel: string;
  hideLabel: string;
  className?: string;
};

export function PasswordVisibilityToggle({
  visible,
  onToggle,
  showLabel,
  hideLabel,
  className,
}: PasswordVisibilityToggleProps) {
  return (
    <button
      type="button"
      onClick={onToggle}
      className={cn(
        "text-muted-foreground hover:text-foreground absolute inset-y-0 right-0 flex w-11 cursor-pointer items-center justify-center",
        "rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
        className,
      )}
      aria-label={visible ? hideLabel : showLabel}
    >
      {visible ? (
        <EyeOff className="h-4 w-4" aria-hidden />
      ) : (
        <Eye className="h-4 w-4" aria-hidden />
      )}
    </button>
  );
}
