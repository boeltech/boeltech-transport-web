"use client";

import * as React from "react";
import * as TabsPrimitive from "@radix-ui/react-tabs";

import { cn } from "@shared/lib/utils/cn";

/**
 * Clases canónicas compartidas entre Tabs (in-page) y RouteTabsNav (rutas).
 * Soft/segmented (familia ThemeSegmented): track muted + píldora `bg-background`.
 * Sin primary filled, sin underline, sin riel ámbar.
 */
export const tabsListClassName =
  "inline-flex h-10 items-center justify-center rounded-lg border border-border bg-muted p-1 text-muted-foreground";

export const tabsTriggerClassName =
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md px-3 py-1.5 text-sm font-medium ring-offset-background transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50";

/** Activo soft (píldora clara elevada) — no primary filled. */
export const tabsTriggerActiveClassName =
  "bg-background text-foreground shadow-sm ring-1 ring-border/50";

/** Inactivo: secundario; hover no compite con el activo. */
export const tabsTriggerInactiveClassName =
  "text-muted-foreground hover:bg-background/40 hover:text-foreground";

/** Señal de tab de sección (NL6): punto 6 px. */
export type TabSignal = "attention" | "blocked" | "live";

const TAB_SIGNAL_DEFAULT_LABEL: Record<TabSignal, string> = {
  attention: "Requiere atención",
  blocked: "Bloqueado",
  live: "En vivo",
};

const TAB_SIGNAL_DOT_CLASS: Record<TabSignal, string> = {
  attention: "bg-warning",
  blocked: "bg-destructive",
  live: "bg-success",
};

export type TabCountProps = {
  count: number;
  /** Total sin filtro: con valor distinto de `count` se lee «3 de 5». */
  of?: number;
  className?: string;
};

/** Pastilla mono 11 px tras la etiqueta. No renderizar si count ≤ 0. */
export function TabCount({ count, of, className }: TabCountProps) {
  const showOf = of != null && of !== count;
  if (count <= 0 && !showOf) return null;
  return (
    <span
      className={cn(
        "inline-flex min-w-[18px] items-center justify-center rounded-full border border-border bg-card px-1.5 font-mono text-[11px] leading-4 text-foreground",
        className,
      )}
    >
      {showOf ? `${count} de ${of}` : count}
    </span>
  );
}

export type TabSignalDotProps = {
  signal: TabSignal;
  /** aria-label; default según signal. */
  label?: string;
  className?: string;
};

/** Punto 6 px: attention=warning · blocked=destructive · live=success. */
export function TabSignalDot({
  signal,
  label,
  className,
}: TabSignalDotProps) {
  return (
    <span
      className={cn(
        "inline-block h-1.5 w-1.5 shrink-0 rounded-full",
        TAB_SIGNAL_DOT_CLASS[signal],
        className,
      )}
      aria-label={label ?? TAB_SIGNAL_DEFAULT_LABEL[signal]}
      role="img"
    />
  );
}

const Tabs = TabsPrimitive.Root;

const TabsList = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.List>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.List>
>(({ className, ...props }, ref) => (
  <TabsPrimitive.List
    ref={ref}
    className={cn(tabsListClassName, className)}
    {...props}
  />
));
TabsList.displayName = TabsPrimitive.List.displayName;

const TabsTrigger = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.Trigger>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.Trigger>
>(({ className, ...props }, ref) => (
  <TabsPrimitive.Trigger
    ref={ref}
    className={cn(
      tabsTriggerClassName,
      "hover:bg-background/40 hover:text-foreground data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow-sm data-[state=active]:ring-1 data-[state=active]:ring-border/50 data-[state=active]:hover:bg-background",
      className,
    )}
    {...props}
  />
));
TabsTrigger.displayName = TabsPrimitive.Trigger.displayName;

const TabsContent = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.Content>
>(({ className, ...props }, ref) => (
  <TabsPrimitive.Content
    ref={ref}
    className={cn(
      // forceMount mantiene el panel montado con present=true; ocultar vía data-state.
      "mt-2 ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 data-[state=inactive]:hidden",
      className,
    )}
    {...props}
  />
));
TabsContent.displayName = TabsPrimitive.Content.displayName;

export { Tabs, TabsList, TabsTrigger, TabsContent };
