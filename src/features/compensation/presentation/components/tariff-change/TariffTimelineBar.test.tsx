import { describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { TariffTimelineBar } from "./TariffTimelineBar";

describe("TariffTimelineBar", () => {
  it("pinta ticks de junction además de extremos", () => {
    render(
      <TariffTimelineBar
        items={[
          {
            key: "closed",
            label: "Viajes Locales v1",
            from: "2026-08-31",
            to: "2026-12-06",
          },
          {
            key: "new",
            label: "Foráneo v2",
            from: "2026-12-07",
            to: null,
            emphasis: true,
          },
        ]}
        rangeStart="2026-08-31"
        rangeEnd="2027-01-03"
        emptyLabel="Sin tramos"
        endLabel="sin fin"
        marks={[{ at: "2026-12-06" }, { at: "2026-12-07" }]}
      />,
    );

    const bar = screen.getByTestId("tariff-timeline");
    const marks = within(bar).getByTestId("tariff-timeline-marks");
    expect(within(marks).getByText("31 ago")).toBeInTheDocument();
    expect(within(marks).getByText("sin fin")).toBeInTheDocument();
    expect(within(marks).getByText("6 dic")).toBeInTheDocument();
    expect(within(marks).getByText("7 dic")).toBeInTheDocument();
    const markEls = within(marks).getAllByTestId("tariff-timeline-mark");
    expect(markEls.map((el) => el.getAttribute("data-kind"))).toEqual([
      "start",
      "junction",
      "end",
    ]);
  });
});
