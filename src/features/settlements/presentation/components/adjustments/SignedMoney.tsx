import { cn } from "@shared/lib/utils/cn";
import { signedMoney } from "../../utils/signedMoney";

/** Diferencia con signo: a favor en verde, en contra en rojo; el signo va siempre escrito. */
export function SignedMoney({ value, className }: { value: number; className?: string }) {
  return (
    <span
      className={cn(
        "whitespace-nowrap font-mono tabular-nums",
        value > 0 ? "text-success" : value < 0 ? "text-destructive" : "text-muted-foreground",
        className,
      )}
    >
      {signedMoney(value)}
    </span>
  );
}
