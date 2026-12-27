import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { ApiError } from "@shared/api/interceptors/error-handler";
import {
  failTurnstileScript,
  loadTurnstileScript,
  removeFakeTurnstile,
} from "@/test/fakeTurnstile";
import { salesContactApi } from "../infrastructure/salesContactApi";
import { SalesContactForm } from "./SalesContactForm";
import { salesContactCopy as copy } from "./salesContactCopy";

const turnstileConfig = vi.hoisted(() => ({ siteKey: "" }));

vi.mock("@shared/config/env", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@shared/config/env")>();
  return {
    ...actual,
    default: { ...actual.default, turnstile: turnstileConfig },
  };
});

vi.mock("../infrastructure/salesContactApi", () => ({
  salesContactApi: { send: vi.fn() },
}));

const send = vi.mocked(salesContactApi.send);

function renderForm(fleetUnits = 10, onSent?: () => void) {
  const tree = (units: number) => (
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <h2 id="titulo">Platícanos de tu flota</h2>
        <SalesContactForm
          titleId="titulo"
          fleetUnits={units}
          source="landing"
          onSent={onSent}
        />
      </MemoryRouter>
    </QueryClientProvider>
  );
  const view = render(tree(fleetUnits));
  return { setFleetUnits: (units: number) => view.rerender(tree(units)) };
}

async function fillForm() {
  await userEvent.type(screen.getByLabelText("Tu nombre"), "Rosa Alcántara");
  await userEvent.type(screen.getByLabelText("Empresa"), "Fletes Alcántara");
  await userEvent.type(screen.getByLabelText("Teléfono"), "+52 55 1234-5678");
}

const submit = (name: string = copy.submit) =>
  userEvent.click(screen.getByRole("button", { name }));

describe("SalesContactForm", () => {
  beforeEach(() => {
    send.mockReset();
    turnstileConfig.siteKey = "";
  });

  it("señala cada dato que falta y no envía", async () => {
    renderForm();
    await userEvent.type(screen.getByLabelText("Teléfono"), "55 123");
    await submit();
    expect(await screen.findByText(copy.errors.name)).toBeInTheDocument();
    expect(screen.getByText(copy.errors.company)).toBeInTheDocument();
    expect(screen.getByLabelText("Teléfono")).toHaveAccessibleDescription(
      copy.errors.phone,
    );
    expect(send).not.toHaveBeenCalled();
  });

  it("lleva a la vista el primer campo con error, con su mensaje puesto", async () => {
    const seen: (string | null)[] = [];
    const scrollIntoView = vi
      .spyOn(Element.prototype, "scrollIntoView")
      .mockImplementation(function (this: Element) {
        seen.push(this.textContent);
      });
    renderForm();
    await userEvent.type(screen.getByLabelText("Tu nombre"), "Rosa");
    await submit();
    await waitFor(() => expect(scrollIntoView).toHaveBeenCalledOnce());
    expect(screen.getByLabelText("Empresa")).toHaveFocus();
    expect(seen).toEqual([`Empresa${copy.errors.company}`]);
    scrollIntoView.mockRestore();
  });

  it("envía los datos normalizados y confirma con el teléfono", async () => {
    send.mockResolvedValue({ message: "ok" });
    renderForm();
    await fillForm();
    await submit();
    const title = await screen.findByRole("heading", {
      name: copy.success.title,
    });
    expect(title).toHaveFocus();
    expect(
      screen.getByText(copy.success.body("55 1234 5678")),
    ).toBeInTheDocument();
    expect(send).toHaveBeenCalledExactlyOnceWith(
      {
        name: "Rosa Alcántara",
        company: "Fletes Alcántara",
        phone: "5512345678",
        fleetUnits: 10,
        source: "landing",
      },
      null,
      false,
    );
  });

  it("toma el nombre de la sección y avisa solo cuando se envió", async () => {
    send.mockRejectedValueOnce(new Error("red"));
    send.mockResolvedValueOnce({ message: "ok" });
    const onSent = vi.fn();
    renderForm(10, onSent);
    expect(
      screen.getByRole("form", { name: "Platícanos de tu flota" }),
    ).toBeInTheDocument();
    await fillForm();
    await submit();
    await screen.findByRole("alert");
    expect(onSent).not.toHaveBeenCalled();
    await submit(copy.retry);
    await screen.findByText(copy.success.title);
    expect(onSent).toHaveBeenCalledOnce();
  });

  it("si falla conserva los datos, avisa y deja reintentar", async () => {
    send.mockRejectedValueOnce(new Error("red"));
    send.mockResolvedValueOnce({ message: "ok" });
    renderForm();
    await fillForm();
    await submit();
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(copy.failure.generic);
    expect(alert).toHaveFocus();
    expect(screen.getByLabelText("Empresa")).toHaveValue("Fletes Alcántara");
    await submit(copy.retry);
    expect(await screen.findByText(copy.success.title)).toBeInTheDocument();
  });

  it("marca el reintento de un envío sin confirmar, aunque en medio falle otra cosa", async () => {
    send
      .mockRejectedValueOnce(
        new ApiError("x", 504, "SALES_CONTACT_UNCONFIRMED"),
      )
      .mockRejectedValueOnce(
        new ApiError("x", 502, "SALES_CONTACT_SEND_FAILED"),
      )
      .mockResolvedValueOnce({ message: "ok" });
    renderForm();
    await fillForm();
    await submit();
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "No pudimos confirmar si tus datos llegaron. Siguen aquí: intenta de nuevo.",
    );
    expect(screen.getByLabelText("Empresa")).toHaveValue("Fletes Alcántara");
    await submit(copy.retry);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      copy.failure.generic,
    );
    await submit(copy.retry);
    expect(await screen.findByText(copy.success.title)).toBeInTheDocument();
    expect(send.mock.calls.map(([, , unconfirmed]) => unconfirmed)).toEqual([
      false,
      true,
      true,
    ]);
  });

  it.each(["TIMEOUT", "NETWORK_ERROR"])(
    "%s tampoco confirma si llegó",
    async (code) => {
      send.mockRejectedValueOnce(new ApiError("x", 0, code));
      renderForm();
      await fillForm();
      await submit();
      expect(await screen.findByRole("alert")).toHaveTextContent(
        copy.failure.unconfirmed,
      );
    },
  );

  it.each([502, 503])(
    "un %i del balanceador, sin código de la api, tampoco confirma si llegó",
    async (status) => {
      send
        .mockRejectedValueOnce(new ApiError("x", status))
        .mockResolvedValueOnce({ message: "ok" });
      renderForm();
      await fillForm();
      await submit();
      expect(await screen.findByRole("alert")).toHaveTextContent(
        copy.failure.unconfirmed,
      );
      await submit(copy.retry);
      await screen.findByText(copy.success.title);
      expect(send.mock.lastCall?.[2]).toBe(true);
    },
  );

  it("sin red no envía ni lo da por dudoso", async () => {
    send.mockResolvedValue({ message: "ok" });
    const onLine = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    renderForm();
    await fillForm();
    await submit();
    expect(await screen.findByRole("alert")).toHaveTextContent(
      copy.failure.generic,
    );
    expect(send).not.toHaveBeenCalled();
    onLine.mockRestore();
    await submit(copy.retry);
    await screen.findByText(copy.success.title);
    expect(send.mock.lastCall?.[2]).toBe(false);
  });

  it("explica el límite de intentos", async () => {
    send.mockRejectedValueOnce(new ApiError("x", 429, "RATE_LIMIT_EXCEEDED"));
    renderForm();
    await fillForm();
    await submit();
    expect(await screen.findByRole("alert")).toHaveTextContent(
      copy.failure.rateLimit,
    );
    expect(screen.getByLabelText("Tu nombre")).toHaveValue("Rosa Alcántara");
    expect(screen.getByRole("button", { name: copy.retry })).toBeEnabled();
  });

  describe("corregir el teléfono", () => {
    const { correction } = copy;
    const phoneField = () => screen.getByLabelText("Teléfono");

    async function openCorrection() {
      send.mockResolvedValueOnce({ message: "ok" });
      renderForm();
      await fillForm();
      await submit();
      await userEvent.click(
        await screen.findByRole("button", { name: correction.open }),
      );
    }

    async function typePhone(phone: string) {
      await userEvent.clear(phoneField());
      await userEvent.type(phoneField(), phone);
    }

    it("envía los cuatro datos con el número que reemplaza, y se puede repetir", async () => {
      await openCorrection();
      expect(phoneField()).toHaveValue("55 1234 5678");
      expect(phoneField()).toHaveFocus();
      expect(screen.queryByText(copy.success.title)).not.toBeInTheDocument();

      send.mockResolvedValue({ message: "ok" });
      await typePhone("55 0000 1234");
      await submit(correction.submit);
      expect(
        await screen.findByRole("heading", { name: "Corregimos tu teléfono" }),
      ).toHaveFocus();
      expect(
        screen.getByText(copy.success.body("55 0000 1234")),
      ).toBeInTheDocument();
      const contact = {
        name: "Rosa Alcántara",
        company: "Fletes Alcántara",
        fleetUnits: 10,
        source: "landing",
      };
      expect(send).toHaveBeenLastCalledWith(
        { ...contact, phone: "5500001234", previousPhone: "5512345678" },
        null,
        false,
      );

      // De vuelta al primero: sigue siendo una corrección.
      await submit(correction.open);
      await typePhone("55 1234 5678");
      await submit(correction.submit);
      expect(
        await screen.findByText(correction.successTitle),
      ).toBeInTheDocument();
      expect(send).toHaveBeenLastCalledWith(
        { ...contact, phone: "5512345678", previousPhone: "5500001234" },
        null,
        false,
      );
    });

    it("«Cancelar» no envía y deja el número anterior", async () => {
      await openCorrection();
      await typePhone("55 0000 1234");
      await submit(correction.cancel);
      expect(screen.getByText(copy.success.title)).toBeInTheDocument();
      expect(
        screen.getByText(copy.success.body("55 1234 5678")),
      ).toBeInTheDocument();
      expect(screen.getByRole("button", { name: correction.open })).toHaveFocus();
      expect(send).toHaveBeenCalledOnce();
    });

    it("pide 10 dígitos y un número distinto", async () => {
      await openCorrection();
      await submit(correction.submit);
      await waitFor(() =>
        expect(phoneField()).toHaveAccessibleDescription(
          "Escribe un número distinto.",
        ),
      );
      await typePhone("55 000");
      await submit(correction.submit);
      await waitFor(() =>
        expect(phoneField()).toHaveAccessibleDescription(
          "Escribe los 10 dígitos.",
        ),
      );
      expect(phoneField()).toHaveFocus();
      // El mismo número con lada y guiones tampoco es una corrección.
      await typePhone("+52 55-1234-5678");
      await submit(correction.submit);
      expect(send).toHaveBeenCalledOnce();
    });

    it.each([
      [502, "SALES_CONTACT_SEND_FAILED", correction.failure.generic],
      [503, "SALES_CONTACT_UNAVAILABLE", correction.failure.generic],
      [504, "SALES_CONTACT_UNCONFIRMED", correction.failure.unconfirmed],
      [429, "RATE_LIMIT_EXCEEDED", correction.failure.rateLimit],
    ])("con %i %s avisa y conserva el número", async (status, code, text) => {
      await openCorrection();
      send.mockRejectedValueOnce(new ApiError("x", status, code));
      await typePhone("55 0000 1234");
      await submit(correction.submit);
      const alert = await screen.findByRole("alert");
      expect(alert).toHaveTextContent(text);
      expect(alert).toHaveFocus();
      expect(phoneField()).toHaveValue("55 0000 1234");
      expect(screen.getByRole("button", { name: copy.retry })).toBeEnabled();
    });

    it("marca el reintento sin confirmar, también si en medio se canceló", async () => {
      await openCorrection();
      send
        .mockRejectedValueOnce(new ApiError("x", 0, "TIMEOUT"))
        .mockResolvedValueOnce({ message: "ok" });
      await typePhone("55 0000 1234");
      await submit(correction.submit);
      await screen.findByRole("alert");
      await submit(correction.cancel);
      await submit(correction.open);
      await typePhone("55 0000 1234");
      await submit(correction.submit);
      await screen.findByText(correction.successTitle);
      expect(send.mock.lastCall).toEqual([
        expect.objectContaining({ previousPhone: "5512345678" }),
        null,
        true,
      ]);
    });
  });

  it("sigue el contador de Precios hasta que se edita el campo", async () => {
    const { setFleetUnits } = renderForm(10);
    const fleetUnits = screen.getByLabelText("Motrices");
    setFleetUnits(12);
    await waitFor(() => expect(fleetUnits).toHaveValue("12"));
    await userEvent.clear(fleetUnits);
    await userEvent.type(fleetUnits, "8");
    setFleetUnits(40);
    expect(fleetUnits).toHaveValue("8");
  });
});

describe("SalesContactForm con Cloudflare", () => {
  beforeEach(() => {
    send.mockReset().mockResolvedValue({ message: "ok" });
    turnstileConfig.siteKey = "site-key";
    removeFakeTurnstile();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  const sentTokens = () => send.mock.calls.map(([, token]) => token);

  it("espera el token y lo envía", async () => {
    renderForm();
    await fillForm();
    const cloudflare = loadTurnstileScript();
    await submit();
    expect(
      await screen.findByRole("button", { name: copy.submitting }),
    ).toBeDisabled();
    expect(send).not.toHaveBeenCalled();
    cloudflare.giveToken("t-1");
    expect(await screen.findByText(copy.success.title)).toBeInTheDocument();
    expect(sentTokens()).toEqual(["t-1"]);
  });

  it("la corrección usa otro token y, si pide una acción, avisa junto al recuadro", async () => {
    renderForm();
    await fillForm();
    const cloudflare = loadTurnstileScript();
    cloudflare.giveToken("t-1");
    await submit();
    await userEvent.click(
      await screen.findByRole("button", { name: copy.correction.open }),
    );
    await userEvent.type(
      screen.getByLabelText("Teléfono"),
      "{Backspace>4/}0000",
    );
    await submit(copy.correction.submit);
    // El primer token ya se usó: espera el suyo.
    await screen.findByRole("button", { name: copy.submitting });
    expect(
      screen.getByRole("button", { name: copy.correction.cancel }),
    ).toBeDisabled();
    expect(send).toHaveBeenCalledOnce();

    cloudflare.askPerson();
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(copy.failure.captchaRequired);
    await waitFor(() => expect(alert).toHaveFocus());
    expect(alert.nextElementSibling).toHaveClass("sales-contact-captcha");

    cloudflare.giveToken("t-2");
    await submit(copy.retry);
    await screen.findByText(copy.correction.successTitle);
    expect(sentTokens()).toEqual(["t-1", "t-2"]);
  });

  it("tras una falla usa otro token", async () => {
    send.mockRejectedValueOnce(new ApiError("x", 400, "CAPTCHA_INVALID"));
    renderForm();
    await fillForm();
    const cloudflare = loadTurnstileScript();
    cloudflare.giveToken("t-1");
    await submit();
    expect(await screen.findByRole("alert")).toHaveTextContent(
      copy.failure.captchaRejected,
    );
    expect(cloudflare.reset).toHaveBeenCalledOnce();
    await submit(copy.retry);
    expect(send).toHaveBeenCalledOnce();
    cloudflare.giveToken("t-2");
    expect(await screen.findByText(copy.success.title)).toBeInTheDocument();
    expect(sentTokens()).toEqual(["t-1", "t-2"]);
  });

  it("un doble clic envía una vez", async () => {
    renderForm();
    await fillForm();
    loadTurnstileScript().giveToken("t-1");
    await userEvent.dblClick(screen.getByRole("button", { name: copy.submit }));
    expect(await screen.findByText(copy.success.title)).toBeInTheDocument();
    expect(send).toHaveBeenCalledOnce();
  });

  it("si no cargó lo dice, conserva los datos y al reintentar sí envía", async () => {
    renderForm();
    await fillForm();
    failTurnstileScript();
    await submit();
    // Al enviar lo volvió a pedir, y falla otra vez.
    await screen.findByRole("button", { name: copy.submitting });
    failTurnstileScript();
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(copy.failure.captchaNotLoaded);
    expect(alert).toHaveFocus();
    expect(screen.getByLabelText("Empresa")).toHaveValue("Fletes Alcántara");
    expect(send).not.toHaveBeenCalled();

    await submit(copy.retry);
    await screen.findByRole("button", { name: copy.submitting });
    loadTurnstileScript().giveToken("t-1");
    expect(await screen.findByText(copy.success.title)).toBeInTheDocument();
    expect(sentTokens()).toEqual(["t-1"]);
  });

  it("sin respuesta en 8 segundos avisa que no cargó", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    renderForm();
    await fillForm();
    await submit();
    await screen.findByRole("button", { name: copy.submitting });
    await act(() => vi.advanceTimersByTimeAsync(8000));
    expect(screen.getByRole("alert")).toHaveTextContent(
      copy.failure.captchaNotLoaded,
    );
    expect(screen.getByRole("button", { name: copy.retry })).toBeEnabled();
  });

  it("si pide una acción avisa en ese momento y no reinicia el recuadro", async () => {
    renderForm();
    await fillForm();
    const cloudflare = loadTurnstileScript();
    await submit();
    await screen.findByRole("button", { name: copy.submitting });
    const scrolled: Element[] = [];
    const scrollIntoView = vi
      .spyOn(Element.prototype, "scrollIntoView")
      .mockImplementation(function (this: Element) {
        scrolled.push(this);
      });
    cloudflare.askPerson();
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(copy.failure.captchaRequired);
    await waitFor(() => expect(alert).toHaveFocus());
    // Justo arriba del recuadro, y los tres a la vista.
    const box = alert.nextElementSibling;
    expect(box).toHaveClass("sales-contact-captcha");
    expect(box?.nextElementSibling).toBe(
      screen.getByRole("button", { name: copy.retry }),
    );
    expect(scrolled).toEqual([alert.parentElement]);
    scrollIntoView.mockRestore();
    await submit(copy.retry);
    expect(cloudflare.reset).not.toHaveBeenCalled();
    cloudflare.giveToken("t-1");
    await submit(copy.retry);
    expect(await screen.findByText(copy.success.title)).toBeInTheDocument();
  });
});
