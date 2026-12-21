import { type ReactNode } from "react";

import {
  OptionalFolds,
  type OptionalFoldItem,
} from "@shared/ui/optional-folds";

import { addressCatalogCopy } from "../../copy/addressCatalogCopy";

const copy = addressCatalogCopy.optional;

export interface AddressCatalogFoldItem {
  readonly id: string;
  readonly title: string;
  readonly summary: string;
  readonly content: ReactNode;
  readonly defaultOpen?: boolean;
}

export interface AddressCatalogOptionalFoldsProps {
  readonly folds: readonly AddressCatalogFoldItem[];
  readonly className?: string;
  readonly groupLabel?: string;
}

/**
 * Bloque «Opcional · se puede completar después» con 3 Collapsible cerrados.
 * Conserva el aspecto del catálogo; el primitivo vive en `@shared/ui/optional-folds`.
 */
export function AddressCatalogOptionalFolds({
  folds,
  className,
  groupLabel = copy.groupLabel,
}: AddressCatalogOptionalFoldsProps) {
  const items: OptionalFoldItem[] = folds.map((fold) => ({
    id: fold.id,
    title: fold.title,
    summary: fold.summary,
    content: fold.content,
    defaultOpen: fold.defaultOpen,
  }));

  return (
    <OptionalFolds
      folds={items}
      className={className}
      groupLabel={groupLabel}
    />
  );
}
