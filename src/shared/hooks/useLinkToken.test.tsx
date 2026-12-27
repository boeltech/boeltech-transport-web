import { expect, it } from "vitest";
import { act, render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { useLinkToken } from "./useLinkToken";

function Probe() {
  return <p data-testid="token">{useLinkToken() ?? "sin token"}</p>;
}

function open(url: string) {
  const router = createMemoryRouter([{ path: "*", element: <Probe /> }], {
    initialEntries: [url],
  });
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
