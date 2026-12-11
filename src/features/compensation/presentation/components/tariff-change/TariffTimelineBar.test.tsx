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

  it("R3F3-3: tramo programado lleva etiqueta y data-scheduled", () => {
    render(
      <TariffTimelineBar
        items={[
          {
            key: "current",
            label: "Local v3",
            from: "2026-08-16",
            to: "2026-12-15",
            emphasis: true,
          },
          {
            key: "scheduled",
            label: "Foráneo v2",
            from: "2026-12-16",
            to: null,
            scheduled: true,
          },
        ]}
        rangeStart="2026-08-16"
        rangeEnd="2027-01-30"
        emptyLabel="Sin tramos"
        endLabel="sin fin"
      />,
    );

    const scheduled = screen.getByLabelText("Foráneo v2");
    expect(scheduled).toHaveAttribute("data-scheduled", "true");
    expect(scheduled).toHaveTextContent("Foráneo v2");
  });
});
