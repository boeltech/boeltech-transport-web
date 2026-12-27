/**
 * Cambio de cuenta en otra pestaña (QR-T01): nada de A se ve ni se envía con la
 * sesión de B.
 */
import { useContext, useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  createMemoryRouter,
  Link,
  Outlet,
  RouterProvider,
  useBlocker,
} from "react-router-dom";
import {
  QueryClientProvider,
  useQuery,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import { createTestQueryClient } from "@/test/createTestQueryClient";
import type { UserJSON } from "../../domain";
import { useUpdateMyProfile } from "../../application/hooks/useUpdateMyProfile";
import { notifyTenantUnauthorized } from "../../infrastructure/sessionHandlers";
import { rememberSessionIdentity } from "../../infrastructure/sessionIdentity";
import { markFreshLoginSession } from "../../infrastructure/storage/tokenStorage";
import { AuthContext } from "./authContext";
import { AuthProvider } from "./AuthProvider";

const { getProfile, updateProfile, logout, save } = vi.hoisted(() => ({
  getProfile: vi.fn(),
  updateProfile: vi.fn(),
  logout: vi.fn(),
  save: vi.fn(),
}));

vi.mock("../../infrastructure/repositories/AuthRepository", () => ({
  AuthRepository: class {
    getProfile = getProfile;
    updateProfile = updateProfile;
    logout = logout;
  },
}));

const user = (id: string, tenant: string): UserJSON => ({
  id,
  email: `${id}@${tenant}.test`,
  firstName: "Rosa",
  lastName: "Alcántara",
  role: "admin",
  tenant: { id: tenant, name: tenant, subdomain: tenant },
  onboardingCompletedAt: "2026-01-01T00:00:00.000Z",
});

const TRAY = "finance.cobros.todayTray.v2";

/** Formulario con aviso de cambios sin guardar, como los del ERP. */
function ClientForm() {
  const [name, setName] = useState("");
  const blocker = useBlocker(() => name !== "");
  const { data } = useQuery({
    queryKey: ["clients", "detail"],
    queryFn: () => new Promise<string>(() => {}),
    staleTime: Infinity,
  });
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        save(name);
      }}
    >
      <p>{data}</p>
      <input
        aria-label="Nombre"
        value={name}
        onChange={(event) => setName(event.target.value)}
      />
      <button type="submit">Guardar</button>
      {blocker.state === "blocked" ? <p>¿Salir sin guardar?</p> : null}
    </form>
  );
}

/** «Mi cuenta»: las dos acciones que reescriben a la persona guardada. */
function Account() {
  const auth = useContext(AuthContext);
  const { updateProfile: saveProfile } = useUpdateMyProfile();
  return (
    <>
      <p>Cuenta de {auth?.user?.tenant.id}</p>
      <button onClick={() => void auth?.refreshProfile()}>Actualizar</button>
      <button
        onClick={() => void saveProfile({ firstName: "Rosa", lastName: "A" })}
      >
        Guardar perfil
      </button>
    </>
  );
}

function Dashboard() {
  const queries = useQueryClient().getQueryCache().getAll();
  return <p>Tablero, datos previos: {queries.length}</p>;
}

function Shell() {
  return (
    <AuthProvider>
      <Outlet />
    </AuthProvider>
  );
}

let queryClient: QueryClient;

function renderApp(path: string) {
  const router = createMemoryRouter(
    [
      {
        element: <Shell />,
        children: [
          { path: "/clients/new", element: <ClientForm /> },
          { path: "/account", element: <Account /> },
          { path: "/dashboard", element: <Dashboard /> },
        ],
      },
      { path: "/login", element: <Link to="/clients/new">Entrar</Link> },
    ],
    { initialEntries: [path] },
  );
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
}

/** Lo que otra pestaña escribe, y el aviso que recibe esta. */
function otherTab(next: UserJSON | null) {
  if (next) localStorage.setItem("erp_user", JSON.stringify(next));
  else localStorage.removeItem("erp_user");
  getProfile.mockResolvedValue(next);
  act(() => {
    window.dispatchEvent(new StorageEvent("storage", { key: "erp_user" }));
  });
}

/** Lo mismo, cuando esta pestaña no recibe el aviso. */
function silentLogin(next: UserJSON) {
  localStorage.setItem("erp_user", JSON.stringify(next));
  getProfile.mockResolvedValue(next);
}

const storedTenant = () =>
  (JSON.parse(localStorage.getItem("erp_user")!) as UserJSON).tenant.id;

const formField = () => screen.queryByLabelText("Nombre");

describe("AuthProvider: otra sesión en otra pestaña", () => {
  const A = user("rosa", "empresa-a");
  const B = user("rosa", "empresa-b");

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    save.mockReset();
    localStorage.setItem("erp_user", JSON.stringify(A));
    getProfile.mockReset().mockResolvedValue(A);
    updateProfile.mockReset();
    logout.mockReset().mockResolvedValue(undefined);
    newQueryClient();
    queryClient.setQueryData(["clients", "detail"], "Cliente de A");
    queryClient.setQueryData(["platform", "metrics"], "Consola");
    // A ya usaba esta pestaña.
    rememberSessionIdentity("empresa-a:rosa");
    sessionStorage.setItem(TRAY, "[]");
  });

  function newQueryClient() {
    queryClient = createTestQueryClient();
    queryClient.setDefaultOptions({ queries: { gcTime: Infinity } });
  }

  /** Recargar: se pierde la memoria y queda lo guardado en el navegador. */
  function reload(path: string) {
    cleanup();
    newQueryClient();
    queryClient.setQueryData(["platform", "metrics"], "Consola");
    return renderApp(path);
  }

  async function openFormOfA() {
    const router = renderApp("/clients/new");
    await userEvent.type(await screen.findByLabelText("Nombre"), "Cliente X");
    expect(screen.getByText("Cliente de A")).toBeInTheDocument();
    return router;
  }

  async function expectOnlyB(router: ReturnType<typeof renderApp>) {
    // Solo queda la consulta de la consola de plataforma, que no es del tenant.
    expect(
      await screen.findByText("Tablero, datos previos: 1"),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/dashboard");
    expect(formField()).not.toBeInTheDocument();
    expect(queryClient.getQueryData(["clients", "detail"])).toBeUndefined();
    expect(queryClient.getQueryData(["platform", "metrics"])).toBe("Consola");
    expect(sessionStorage.getItem(TRAY)).toBeNull();
    expect(save).not.toHaveBeenCalled();
  }

  it("cierra el formulario de A con cambios, sin preguntar ni enviar", async () => {
    const router = await openFormOfA();
    otherTab(B);
    expect(formField()).not.toBeInTheDocument();
    await expectOnlyB(router);
    expect(screen.queryByText("¿Salir sin guardar?")).not.toBeInTheDocument();
  });

  it("también si A cerró sesión antes y si es otra persona de la misma empresa", async () => {
    const router = await openFormOfA();
    otherTab(null);
    otherTab(user("luis", "empresa-a"));
    await expectOnlyB(router);
  });

  it("si vuelve la misma persona conserva lo que escribió", async () => {
    const router = await openFormOfA();
    otherTab(null);
    otherTab({ ...A, firstName: "Rosa María" });
    expect(formField()).toHaveValue("Cliente X");
    expect(router.state.location.pathname).toBe("/clients/new");
    expect(screen.getByText("Cliente de A")).toBeInTheDocument();
  });

  it("una pestaña que estaba en /login no conserva datos de A", async () => {
    const router = await openFormOfA();
    otherTab(null);
    await userEvent.clear(screen.getByLabelText("Nombre"));
    await act(() => router.navigate("/login"));
    otherTab(B);
    await userEvent.click(screen.getByRole("link", { name: "Entrar" }));
    await expectOnlyB(router);
  });

  it("si el servidor contesta con otra persona, tampoco muestra lo de A", async () => {
    getProfile.mockResolvedValue(B);
    const router = renderApp("/clients/new");
    await waitFor(() =>
      expect(router.state.location.pathname).toBe("/dashboard"),
    );
    await expectOnlyB(router);
  });

  it("con las cookies de A se cierra una vez, queda en /login y B puede entrar", async () => {
    localStorage.setItem("erp_subdomain", "empresa-b");
    localStorage.setItem("erp_user", JSON.stringify(B));
    getProfile.mockResolvedValue(B);
    rememberSessionIdentity("empresa-b:rosa");
    const router = renderApp("/clients/new");
    await screen.findByLabelText("Nombre");

    act(() => notifyTenantUnauthorized());
    await screen.findByRole("link", { name: "Entrar" });
    expect(router.state.location.pathname).toBe("/login");
    expect(router.state.location.state).toEqual({ sessionExpired: true });
    // Sin sesión guardada, /login no regresa al tablero.
    expect(localStorage.getItem("erp_user")).toBeNull();
    expect(localStorage.getItem("erp_subdomain")).toBe("empresa-b");

    silentLogin(B);
    markFreshLoginSession();
    await userEvent.click(screen.getByRole("link", { name: "Entrar" }));
    expect(await screen.findByLabelText("Nombre")).toBeInTheDocument();
    expect(logout).toHaveBeenCalledTimes(1);
  });

  describe("al recargar", () => {
    it("tras cerrar sesión, quien entra no ve «Cobros de hoy» de A", async () => {
      await openFormOfA();
      otherTab(null);
      const router = reload("/login");
      silentLogin(B);
      markFreshLoginSession();
      await userEvent.click(screen.getByRole("link", { name: "Entrar" }));
      await expectOnlyB(router);
    });

    it("tampoco si B entró en otra pestaña mientras esta no estaba", async () => {
      await openFormOfA();
      silentLogin(B);
      await expectOnlyB(reload("/clients/new"));
    });

    it("la misma persona conserva su lista y su pantalla, también si vuelve a entrar", async () => {
      await openFormOfA();
      let router = reload("/clients/new");
      expect(await screen.findByLabelText("Nombre")).toBeInTheDocument();
      expect(sessionStorage.getItem(TRAY)).toBe("[]");

      otherTab(null);
      router = reload("/login");
      silentLogin(A);
      markFreshLoginSession();
      await userEvent.click(screen.getByRole("link", { name: "Entrar" }));
      expect(await screen.findByLabelText("Nombre")).toBeInTheDocument();
      expect(router.state.location.pathname).toBe("/clients/new");
      expect(sessionStorage.getItem(TRAY)).toBe("[]");
    });

    it("una lista sin dueño conocido se borra antes de mostrarla", async () => {
      sessionStorage.removeItem("erp_session_identity");
      markFreshLoginSession();
      const router = renderApp("/clients/new");
      expect(sessionStorage.getItem(TRAY)).toBeNull();
      expect(formField()).toBeInTheDocument();
      expect(router.state.location.pathname).toBe("/clients/new");
    });
  });

  describe("respuestas de A que llegan cuando ya entró B", () => {
    function deferred<T>() {
      let resolve!: (value: T) => void;
      let reject!: (reason: unknown) => void;
      const promise = new Promise<T>((yes, no) => {
        resolve = yes;
        reject = no;
      });
      return { promise, resolve, reject };
    }

    it.each(["contesta", "falla"])(
      "la revisión inicial de A %s: queda B",
      async (outcome) => {
        const profile = deferred<UserJSON>();
        getProfile.mockReturnValueOnce(profile.promise);
        const router = renderApp("/clients/new");
        otherTab(B);
        await act(async () => {
          if (outcome === "contesta") profile.resolve(A);
          else profile.reject(new Error("401"));
          await Promise.resolve();
        });
        await expectOnlyB(router);
        expect(storedTenant()).toBe("empresa-b");
      },
    );

    it("si A cerró sesión, su respuesta tardía no la vuelve a abrir", async () => {
      const profile = deferred<UserJSON>();
      getProfile.mockReturnValueOnce(profile.promise);
      renderApp("/clients/new");
      otherTab(null);
      await act(async () => {
        profile.resolve(A);
        await Promise.resolve();
      });
      expect(localStorage.getItem("erp_user")).toBeNull();
    });

    it("actualizar el perfil de A no pisa a B", async () => {
      const router = renderApp("/account");
      await screen.findByText("Cuenta de empresa-a");
      const profile = deferred<UserJSON>();
      getProfile.mockReturnValueOnce(profile.promise);
      await userEvent.click(screen.getByRole("button", { name: "Actualizar" }));
      otherTab(B);
      await act(async () => {
        profile.resolve(A);
        await Promise.resolve();
      });
      await expectOnlyB(router);
      expect(storedTenant()).toBe("empresa-b");
    });

    it("guardar el perfil de A no pisa a B", async () => {
      const router = renderApp("/account");
      await screen.findByText("Cuenta de empresa-a");
      const saved = deferred<{ user: UserJSON }>();
      updateProfile.mockReturnValueOnce(saved.promise);
      await userEvent.click(
        screen.getByRole("button", { name: "Guardar perfil" }),
      );
      otherTab(B);
      await act(async () => {
        saved.resolve({ user: A });
        await Promise.resolve();
      });
      await expectOnlyB(router);
      expect(storedTenant()).toBe("empresa-b");
    });

    it("sin cambio de sesión, guardar el perfil sí se aplica", async () => {
      renderApp("/account");
      await screen.findByText("Cuenta de empresa-a");
      updateProfile.mockResolvedValueOnce({ user: { ...A, lastName: "Ríos" } });
      await userEvent.click(
        screen.getByRole("button", { name: "Guardar perfil" }),
      );
      await waitFor(() =>
        expect(localStorage.getItem("erp_user")).toContain("Ríos"),
      );
    });
  });

  describe("página que no recibió el aviso (restaurada con «Atrás»)", () => {
    const returns = [
      ["pageshow", () => fireEvent(window, new Event("pageshow"))],
      [
        "visibilitychange",
        () => fireEvent(document, new Event("visibilitychange")),
      ],
    ] as const;

    it.each(returns)("%s cierra el formulario de A", async (_, comeBack) => {
      const router = await openFormOfA();
      silentLogin(B);
      comeBack();
      expect(formField()).not.toBeInTheDocument();
      await expectOnlyB(router);
    });

    it.each(returns)("%s no mueve a la misma persona", async (_, comeBack) => {
      const router = await openFormOfA();
      silentLogin({ ...A, firstName: "Rosa María" });
      comeBack();
      expect(formField()).toHaveValue("Cliente X");
      expect(router.state.location.pathname).toBe("/clients/new");
      expect(sessionStorage.getItem(TRAY)).toBe("[]");
    });

    it("no borra «Cobros de hoy» de B si B ya usaba esta pestaña", async () => {
      const router = await openFormOfA();
      silentLogin(B);
      // B entró en esta misma pestaña, en una página cargada después.
      rememberSessionIdentity("empresa-b:rosa");
      fireEvent(window, new Event("pageshow"));
      expect(await screen.findByText(/^Tablero/)).toBeInTheDocument();
      expect(router.state.location.pathname).toBe("/dashboard");
      expect(sessionStorage.getItem(TRAY)).toBe("[]");
    });
  });
});
