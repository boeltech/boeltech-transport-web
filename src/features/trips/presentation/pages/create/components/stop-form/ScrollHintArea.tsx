import { useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";

import { cn } from "@shared/lib/utils/cn";

const MIN_HIDDEN_PX = 8;

/** Recuadro que se desplaza y avisa, con un degradado y una flecha, si queda algo por ver. */
export function ScrollHintArea({
  className,
  contentClassName,
  children,
}: {
  className?: string;
  contentClassName?: string;
  children: ReactNode;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const [hasMore, setHasMore] = useState(false);

  const update = () => {
    const box = boxRef.current;
    if (!box) return;
    setHasMore(
      box.scrollHeight - box.clientHeight - box.scrollTop > MIN_HIDDEN_PX,
    );
  };

  // Cambia el recuadro (pantalla) o lo que lleva dentro (llega un resultado).
  useEffect(() => {
    const observer = new ResizeObserver(update);
    observer.observe(boxRef.current!);
    observer.observe(contentRef.current!);
    return () => observer.disconnect();
  }, []);

  return (
    <div className="relative">
      <div
        ref={boxRef}
        className={cn("overflow-y-auto", className)}
        onScroll={update}
      >
        <div ref={contentRef} className={contentClassName}>
          {children}
        </div>
      </div>
      {hasMore ? (
        <div
          aria-hidden
          data-testid="scroll-hint"
          className="pointer-events-none absolute inset-x-0 bottom-0 flex h-6 items-end justify-end bg-gradient-to-t from-background to-transparent pr-3.5"
        >
          <ChevronDown className="h-4 w-4 text-foreground" />
        </div>
      ) : null}
    </div>
  );
}
