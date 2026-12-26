/**
 * Cabecera del form auth (sin Card), alineada a la misma columna que los inputs.
 */
import { cn } from "@shared/lib/utils/cn";

type AuthFunnelFormHeaderProps = {
  title: string;
  description?: string;
  className?: string;
};

export function AuthFunnelFormHeader({
  title,
  description,
  className,
}: AuthFunnelFormHeaderProps) {
  return (
    <header className={cn("mb-6 space-y-1.5 text-left", className)}>
      <h1 className="text-foreground text-[28px] leading-[34px] font-bold tracking-[-0.02em] text-balance">
        {title}
      </h1>
      {description ? (
        <p className="text-muted-foreground text-base leading-6 text-pretty">
          {description}
        </p>
      ) : null}
    </header>
  );
}
