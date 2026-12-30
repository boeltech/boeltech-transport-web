/** «Qué cambia» / «Qué no cambia» de las hojas que tocan un cobro. */
export function OpsChangeList({
  label,
  items,
  tone,
}: {
  label: string;
  items: readonly string[];
  tone: "danger" | "accent" | "keeps";
}) {
  const keeps = tone === "keeps";
  return (
    <div className="space-y-1.5">
      <p className="ops-label m-0">{label}</p>
      <ul className="m-0 list-none space-y-1.5 p-0">
        {items.map((line) => (
          <li
            key={line}
            className={keeps ? "flex gap-2 ops-type-caption ops-text-muted" : "flex gap-2 ops-type-body"}
          >
            <span
              className={
                keeps
                  ? "shrink-0"
                  : tone === "danger"
                    ? "ops-text-danger shrink-0"
                    : "ops-text-accent shrink-0"
              }
              aria-hidden
            >
              {keeps ? "·" : "→"}
            </span>
            <span className="min-w-0">{line}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
