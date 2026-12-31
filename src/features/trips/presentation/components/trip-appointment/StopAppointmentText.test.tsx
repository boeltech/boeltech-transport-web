import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";

import type { StopPunctuality, TripStop } from "@features/trips/domain";

import { StopTimesList } from "../trip-tracking/StopTimesList";
import { NextStopAppointment, StopAppointmentLine, StopPunctualityLine } from "./StopAppointmentText";

/** Hora de México explícita. */
const mx = (clock: string) => new Date(`2027-01-12T${clock}:00-06:00`);
const punctuality = (
  status: StopPunctuality["status"],
  lateMinutes: number | null = null,
): StopPunctuality => ({ status, lateMinutes, dueAt: mx("16:00") });
const cita = { appointmentFrom: mx("15:00"), appointmentTo: mx("16:00") };

describe("puntualidad en Paradas", () => {
  it.each([
    [punctuality("on_time"), "Cita a tiempo"],
    [punctuality("late", 25), "Llegó 25 min tarde"],
    [punctuality("late", 59), "Llegó 59 min tarde"],
    [punctuality("late", 60), "Llegó 1 h tarde"],
    [punctuality("late", 101), "Llegó 1 h 41 min tarde"],
    [punctuality("late", 120), "Llegó 2 h tarde"],
    [punctuality("overdue"), "Venció la cita sin llegada registrada"],
    [punctuality("under_review"), "Puntualidad por revisar"],
    [punctuality("no_arrival"), "Sin llegada registrada"],
  ])("%o", (value, text) => {
    render(<StopPunctualityLine punctuality={value} />);
    expect(screen.getByText(text)).toBeInTheDocument();
  });

  it("sin cita o antes de vencer no pinta nada", () => {
    const { container } = render(
      <>
        <StopAppointmentLine stop={{}} />
        <StopPunctualityLine punctuality={null} />
        <StopPunctualityLine punctuality={punctuality("upcoming")} />
        <NextStopAppointment stop={{ appointmentFrom: null }} />
      </>,
    );
    expect(container).toBeEmptyDOMElement();
  });

  const noTime = { at: null, source: null, report: null, correction: null };
  const texts = (stop: unknown) => {
    const { container } = render(<StopTimesList stop={stop as TripStop} />);
    return container.textContent ?? "";
  };

  it("por revisar: la puntualidad va antes del aviso", () => {
    const text = texts({
      id: "s1",
      locationName: "Bodega",
      ...cita,
      punctuality: punctuality("under_review"),
      times: {
        arrival: {
          ...noTime,
          report: { id: "r1", status: "pending", reportedAt: mx("15:10"), conflict: null },
        },
        departure: noTime,
      },
    });
    expect(text.indexOf("Puntualidad por revisar")).toBeLessThan(
      text.indexOf("Llegada por revisar"),
    );
    expect(text).toContain("Puntualidad por revisar");
    expect(text).toContain("Llegada por revisar");
  });

  it("registrada: la puntualidad va después de la hora", () => {
    const text = texts({
      id: "s1",
      locationName: "Bodega",
      actualArrival: mx("16:25"),
      ...cita,
      punctuality: punctuality("late", 25),
      times: {
        arrival: { ...noTime, at: mx("16:25"), source: "registered" },
        departure: noTime,
      },
    });
    expect(text.indexOf("16:25")).toBeGreaterThanOrEqual(0);
    expect(text.indexOf("16:25")).toBeLessThan(text.indexOf("Llegó 25 min tarde"));
  });
});

describe("«Qué sigue»", () => {
  it("dice cuándo vence", () => {
    render(
      <NextStopAppointment
        stop={{ ...cita, punctuality: punctuality("upcoming") }}
        now={mx("10:00")}
      />,
    );
    expect(screen.getByText("Cita: 15:00 a 16:00 · Vence 16:00")).toBeInTheDocument();
  });

  it("con hora única no repite cuándo vence", () => {
    render(
      <NextStopAppointment
        stop={{
          appointmentFrom: mx("16:00"),
          appointmentTo: null,
          punctuality: punctuality("upcoming"),
        }}
        now={mx("10:00")}
      />,
    );
    expect(screen.getByText("Cita: 16:00")).toBeInTheDocument();
  });

  it("al llegar dice solo la puntualidad", () => {
    render(
      <NextStopAppointment stop={{ ...cita, punctuality: punctuality("late", 25) }} />,
    );
    expect(screen.getByText("Llegó 25 min tarde")).toBeInTheDocument();
    expect(screen.queryByText(/Cita:/)).not.toBeInTheDocument();
  });

  it("vencida: la cita y el aviso", () => {
    render(
      <NextStopAppointment
        stop={{ ...cita, punctuality: punctuality("overdue") }}
        now={mx("17:00")}
      />,
    );
    expect(screen.getByText("Cita: 15:00 a 16:00")).toBeInTheDocument();
    expect(screen.getByText("Venció la cita sin llegada registrada")).toBeInTheDocument();
  });
});
