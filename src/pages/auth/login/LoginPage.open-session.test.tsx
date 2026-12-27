/**
 * «Ya tienes una sesión abierta» (RES-1, D1–D3). Usa el almacenamiento real:
 * lo que decide es la empresa de la sesión guardada.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import {
  loadTurnstileScript,
  removeFakeTurnstile,
} from "@/test/fakeTurnstile";
import { apiClient } from "@shared/api";
import type { UserJSON } from "@features/auth";
import LoginPage from "./LoginPage";

const turnstileConfig = vi.hoisted(() => ({ siteKey: "" }));

vi.mock("@shared/config/env", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@shared/config/env")>();
  return {
    ...actual,
    default: { ...actual.default, turnstile: turnstileConfig },
  };
});

vi.mock("@shared/commercial/usePublicSelfServeRegister", () => ({
  usePublicSelfServeRegister: () => ({ open: false }),
}));

const post = vi.spyOn(apiClient, "post");
const get = vi.spyOn(apiClient, "get");

function openSessionIn(
  subdomain: string,
  name: string | undefined = "Transportes Alcántara",
) {
  const user = {
    id: "u1",
    email: "rosa@alcantara.test",
    firstName: "Rosa",
    lastName: "Alcántara",
    role: "admin",
    tenant: { id: `t-${subdomain}`, name, subdomain },
  } as UserJSON;
  localStorage.setItem("erp_user", JSON.stringify(user));
}

function Probe() {
  const { pathname, search } = useLocation();
  return <p data-testid="location">{pathname + search}</p>;
}

let queryClient: QueryClient;

function renderLogin(path: string, state?: unknown) {
  const [pathname, search] = path.split("?");
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter
        initialEntries={[
          { pathname, search: search ? `?${search}` : "", state },
        ]}
      >
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="*" element={<p>Otra pantalla</p>} />
        </Routes>
        <Probe />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const title = () =>
  screen.queryByRole("heading", { name: "Ya tienes una sesión abierta" });
const button = (name: string) => screen.getByRole("button", { name });
const location = () => screen.getByTestId("location").textContent;
const session = () => localStorage.getItem("erp_user");

async function submitLogin() {
  await userEvent.type(
    screen.getByLabelText("Correo electrónico"),
    "rosa@alcantara.test",
  );
  await userEvent.type(screen.getByLabelText("Contraseña"), "password1");
  await userEvent.click(button("Entrar"));
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  turnstileConfig.siteKey = "";
  post.mockReset().mockResolvedValue({});
  get.mockReset();
  queryClient = new QueryClient();
});

describe("cuándo se pregunta (D1)", () => {
  it.each(["fletes-norte", "empresa-inventada", "%20Fletes-Norte%20"])(
    "otra empresa (%s): pregunta, sin consultar la api",
    (company) => {
      openSessionIn("alcantara");
      renderLogin(`/login?subdomain=${company}`);
      expect(title()).toHaveFocus();
      expect(location()).toContain("/login");
      expect(
        screen.getByText(decodeURIComponent(company).trim().toLowerCase()),
      ).toBeInTheDocument();
      expect(post).not.toHaveBeenCalled();
      expect(get).not.toHaveBeenCalled();
    },
  );

  it.each([
    ["la misma empresa", "?subdomain=%20Alcantara%20"],
    ["sin empresa", ""],
    ["texto que no es un identificador", "?subdomain=Fletes%20Ñ"],
    ["menos de 3 caracteres", "?subdomain=ab"],
    ["más de 50 caracteres", `?subdomain=${"a".repeat(51)}`],
  ])("%s: tablero", async (_case, search) => {
    openSessionIn("alcantara");
    renderLogin(`/login${search}`);
    await waitFor(() => expect(location()).toBe("/dashboard"));
  });

  it("compara con la empresa de la sesión, no con la recordada", () => {
    openSessionIn("alcantara");
    localStorage.setItem("erp_subdomain", "fletes-norte");
    renderLogin("/login?subdomain=fletes-norte");
    expect(title()).toBeInTheDocument();
  });

  it.each([
    ["sin sesión", null],
    ["sesión ilegible", "{"],
    ["sesión sin empresa", JSON.stringify({ id: "u1" })],
    [
      "empresa sin identificador",
      JSON.stringify({ id: "u1", tenant: { id: "t1", name: "A" } }),
    ],
  ])("%s: inicio de sesión con la empresa puesta", (_case, stored) => {
    if (stored) localStorage.setItem("erp_user", stored);
    renderLogin("/login?subdomain=fletes-norte");
    expect(title()).not.toBeInTheDocument();
    expect(screen.getByText("fletes-norte")).toBeInTheDocument();
    expect(button("Entrar")).toBeInTheDocument();
  });

  it("la sesión abierta en otra pestaña se revisa al pulsar «Entrar», antes de Cloudflare", async () => {
    turnstileConfig.siteKey = "site-key";
    removeFakeTurnstile();
    renderLogin("/login");
    loadTurnstileScript();
    await userEvent.type(screen.getByLabelText("Empresa"), "Fletes-Norte");
    openSessionIn("alcantara");
    await submitLogin();
    // Sin token de Cloudflare: la pregunta no lo espera.
    expect(
      await screen.findByRole("heading", {
        name: "Ya tienes una sesión abierta",
      }),
    ).toHaveFocus();
    expect(post).not.toHaveBeenCalled();

    await userEvent.click(button("Cerrar sesión y continuar"));
    expect(await screen.findByLabelText("Contraseña")).toHaveValue("");
    expect(screen.getByLabelText("Contraseña")).toHaveFocus();
    expect(screen.getByLabelText("Correo electrónico")).toHaveValue(
      "rosa@alcantara.test",
    );
    expect(screen.getByText("fletes-norte")).toBeInTheDocument();
    expect(location()).toBe("/login?subdomain=fletes-norte");
  });
});

describe("dos pasos (T2-1)", () => {
  async function reachCodeStep() {
    post.mockResolvedValue({
      data: {
        needs_mfa: true,
        mfa_challenge_token: "reto-b",
        mfa_challenge_expires_at: "2026-12-27T12:00:00.000Z",
      },
    });
    renderLogin("/login?subdomain=fletes-norte");
    await submitLogin();
    await userEvent.type(await screen.findByLabelText("Código"), "123456");
  }
  const sentUrls = () => post.mock.calls.map(([url]) => url);

  it("si otra pestaña abrió A, pregunta sin enviar el código y vuelve a la contraseña", async () => {
    await reachCodeStep();
    openSessionIn("alcantara");
    await userEvent.click(button("Verificar"));
    expect(title()).toHaveFocus();
    expect(sentUrls()).toEqual(["/auth/login"]);
    expect(session()).toContain("alcantara");

    post.mockResolvedValue({});
    await userEvent.click(button("Cerrar sesión y continuar"));
    expect(await screen.findByLabelText("Contraseña")).toHaveValue("");
    expect(screen.queryByLabelText("Código")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Correo electrónico")).toHaveValue(
      "rosa@alcantara.test",
    );
    expect(screen.getByText("fletes-norte")).toBeInTheDocument();
    expect(sentUrls()).not.toContain("/auth/mfa/verify");
  });

  it("sin otra sesión, envía el código", async () => {
    await reachCodeStep();
    await userEvent.click(button("Verificar"));
    expect(sentUrls()).toEqual(["/auth/login", "/auth/mfa/verify"]);
  });
});

describe("textos (D2)", () => {
  const body = () => title()!.nextElementSibling!.firstElementChild;

  it.each([
    [
      "Transportes Alcántara",
      "Estás en Transportes Alcántara. Para entrar a fletes-norte, cierra esa sesión.",
    ],
    [
      "Transportes Alcántara, S.A. de C.V.",
      "Estás en Transportes Alcántara, S.A. de C.V. Para entrar a fletes-norte, cierra esa sesión.",
    ],
    [
      "",
      "Estás en alcantara. Para entrar a fletes-norte, cierra esa sesión.",
    ],
  ])("con el nombre «%s»", (name, text) => {
    openSessionIn("alcantara", name);
    renderLogin("/login?subdomain=fletes-norte");
    expect(body()).toHaveTextContent(text);
    expect(button(`Seguir en ${name || "alcantara"}`)).toBeInTheDocument();
    expect(
      screen.getByText(
        "Si tienes cambios sin guardar en otra pestaña, guárdalos antes.",
      ),
    ).toBeInTheDocument();
  });

  it("con teclado va de la primaria a la secundaria", async () => {
    openSessionIn("alcantara");
    renderLogin("/login?subdomain=fletes-norte");
    await userEvent.tab();
    expect(button("Cerrar sesión y continuar")).toHaveFocus();
    await userEvent.tab();
    expect(button("Seguir en Transportes Alcántara")).toHaveFocus();
  });
});

describe("acciones (D3)", () => {
  it("«Cerrar sesión y continuar» cierra A, borra sus datos y deja B puesta", async () => {
    openSessionIn("alcantara");
    queryClient.setQueryData(["clients"], "datos de A");
    queryClient.setQueryData(["platform", "tenants"], "consola");
    localStorage.setItem("erp_platform_user", "consola");
    let answer = () => {};
    post.mockReturnValue(
      new Promise((resolve) => {
        answer = () => resolve({});
      }),
    );
    renderLogin("/login?subdomain=fletes-norte", {
      from: { pathname: "/trips/de-a" },
      sessionExpired: true,
    });
    await userEvent.click(button("Cerrar sesión y continuar"));
    expect(button("Cerrando sesión…")).toBeDisabled();
    expect(button("Seguir en Transportes Alcántara")).toBeDisabled();
    expect(post).toHaveBeenCalledExactlyOnceWith(
      "/auth/logout",
      expect.anything(),
      { timeout: 8000 },
    );

    answer();
    await waitFor(() =>
      expect(screen.getByLabelText("Correo electrónico")).toHaveFocus(),
    );
    expect(screen.getByText("fletes-norte")).toBeInTheDocument();
    expect(screen.queryByText(/Tu sesión terminó/)).not.toBeInTheDocument();
    expect(session()).toBeNull();
    expect(queryClient.getQueryData(["clients"])).toBeUndefined();
    expect(queryClient.getQueryData(["platform", "tenants"])).toBe("consola");
    expect(localStorage.getItem("erp_platform_user")).toBe("consola");
  });

  it("si el servidor no contesta, avanza igual", async () => {
    openSessionIn("alcantara");
    post.mockRejectedValue(new Error("timeout"));
    renderLogin("/login?subdomain=fletes-norte");
    await userEvent.click(button("Cerrar sesión y continuar"));
    expect(await screen.findByLabelText("Contraseña")).toBeInTheDocument();
    expect(session()).toBeNull();
  });

  it("«Seguir en A» abre su tablero sin cerrar nada", async () => {
    openSessionIn("alcantara");
    const before = session();
    renderLogin("/login?subdomain=fletes-norte");
    await userEvent.click(button("Seguir en Transportes Alcántara"));
    expect(location()).toBe("/dashboard");
    expect(session()).toBe(before);
    expect(post).not.toHaveBeenCalled();
  });

  it("si otra pestaña ya entró a B, no cierra esa sesión", async () => {
    openSessionIn("alcantara");
    renderLogin("/login?subdomain=fletes-norte");
    openSessionIn("fletes-norte", "Fletes Norte");
    await userEvent.click(button("Cerrar sesión y continuar"));
    await waitFor(() => expect(location()).toBe("/dashboard"));
    expect(post).not.toHaveBeenCalled();
    expect(session()).toContain("fletes-norte");
  });

  it("si B entra mientras se cierra A, la respuesta tardía no la borra", async () => {
    openSessionIn("alcantara");
    post.mockImplementation(async () => {
      openSessionIn("fletes-norte", "Fletes Norte");
      throw new Error("timeout");
    });
    renderLogin("/login?subdomain=fletes-norte");
    await userEvent.click(button("Cerrar sesión y continuar"));
    await waitFor(() => expect(location()).toBe("/dashboard"));
    expect(session()).toContain("fletes-norte");
  });
});
