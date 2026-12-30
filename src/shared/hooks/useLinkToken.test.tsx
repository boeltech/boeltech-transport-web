import { expect, it } from "vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { useLinkToken } from "./useLinkToken";

function Probe({ hide }: { hide?: boolean }) {
  return <p data-testid="token">{useLinkToken({ hide }) ?? "sin token"}</p>;
}

type Entry = NonNullable<
  NonNullable<Parameters<typeof createMemoryRouter>[1]>["initialEntries"]
>[number];

function open(url: Entry, hide?: boolean) {
  const router = createMemoryRouter(
    [{ path: "*", element: <Probe hide={hide} /> }],
    { initialEntries: [url] },
  );
  render(<RouterProvider router={router} />);
  return router;
}

const token = () => screen.getByTestId("token").textContent;

it.each([
  ["/reset-password#token=nuevo", "nuevo"],
  ["/reset-password?token=viejo", "viejo"],
  ["/reset-password?token=viejo#token=nuevo", "nuevo"],
  ["/reset-password?token=viejo#auth-form", "viejo"],
  ["/reset-password#token=%20nuevo%20", "nuevo"],
  ["/reset-password#token=", "sin token"],
  ["/reset-password", "sin token"],
])("lee %s", (url, expected) => {
  open(url);
  expect(token()).toBe(expected);
});

it("«Saltar al formulario» no borra el token y otro enlace lo reemplaza", async () => {
  const router = open("/reset-password#token=uno");
  await act(() => router.navigate("#auth-form"));
  expect(router.state.location.hash).toBe("#auth-form");
  expect(token()).toBe("uno");
  await act(() => router.navigate("#token=dos"));
  expect(token()).toBe("dos");
});

it("sin `hide`, la dirección no cambia", () => {
  const router = open("/reset-password?token=viejo");
  expect(router.state.location.search).toBe("?token=viejo");
  expect(router.state.location.state).toBeNull();
});

it.each([
  ["/verify-email#token=uno", "/verify-email"],
  ["/verify-email?token=uno&x=1", "/verify-email?x=1"],
  ["/verify-email?token=viejo#token=uno", "/verify-email"],
  ["/verify-email?token=uno#auth-form", "/verify-email#auth-form"],
])("con `hide`, %s queda en %s y recargar conserva el token", (url, clean) => {
  const { location, historyAction } = open(url, true).state;
  expect(token()).toBe("uno");
  expect(location.pathname + location.search + location.hash).toBe(clean);
  expect(historyAction).toBe("REPLACE");

  cleanup();
  open(location, true);
  expect(token()).toBe("uno");
});

it("con `hide`, «Saltar al formulario» guarda el token en su entrada y otro enlace lo reemplaza", async () => {
  const router = open("/verify-email#token=uno", true);
  await act(() => router.navigate("#auth-form"));
  expect(router.state.location.hash).toBe("#auth-form");
  expect(router.state.location.state).toEqual({ linkToken: "uno" });
  await act(() => router.navigate("#token=dos"));
  expect(token()).toBe("dos");
  expect(router.state.location.hash).toBe("");
});
