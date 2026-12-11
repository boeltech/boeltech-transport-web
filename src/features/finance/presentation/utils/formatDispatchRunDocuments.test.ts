import { describe, expect, it } from "vitest";
import {
  countNeedsActionRuns,
  formatDispatchRunDocuments,
} from "./formatDispatchRunDocuments";
import { dispatchRunsCopy } from "../copy/dispatchRunsCopy";

const copy = dispatchRunsCopy.tab.documents;

describe("formatDispatchRunDocuments", () => {
  it("formats counts and empty", () => {
    expect(formatDispatchRunDocuments({ invoices: 0, reps: 0, clients: 0 })).toBe(
      copy.empty,
    );
    expect(
      formatDispatchRunDocuments({ invoices: 5, reps: 2, clients: 3 }),
    ).toBe(copy.summary(5, 2, 3));
  });

  it("counts needsAction rows", () => {
    expect(
      countNeedsActionRuns([
        { needsAction: true },
        { needsAction: false },
        { needsAction: true },
      ]),
    ).toBe(2);
  });
});
