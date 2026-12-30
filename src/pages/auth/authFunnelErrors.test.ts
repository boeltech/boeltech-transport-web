import { expect, it } from "vitest";
import { ApiError } from "@shared/api/interceptors/error-handler";
import { linkFailure } from "./authFunnelErrors";

it.each([
  [new ApiError("x", 400), "dead"],
  [new ApiError("x", 404), "dead"],
  [new ApiError("x", 409), "dead"],
  [new ApiError("x", 0, "NETWORK_ERROR"), "offline"],
  [new ApiError("x", 0, "TIMEOUT"), "offline"],
  [new ApiError("x", 408), "offline"],
  // El límite se decide por estado: puede llegar sin código.
  [new ApiError("x", 429), "limit"],
  [new ApiError("x", 503), "server"],
  [new Error("x"), "server"],
])("linkFailure %#", (error, failure) => {
  expect(linkFailure(error)).toBe(failure);
});
