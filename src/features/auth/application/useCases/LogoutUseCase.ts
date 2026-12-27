/**
 * Logout Use Case
 */

import { type IAuthRepository, type ITokenStorage } from "../../domain";
import { getStoredSessionIdentity } from "../../infrastructure/sessionIdentity";
import { usesAuthCookies } from "../../infrastructure/sessionMode";

export class LogoutUseCase {
  private readonly authRepository: IAuthRepository;
  private readonly tokenStorage: ITokenStorage;

  constructor(authRepository: IAuthRepository, tokenStorage: ITokenStorage) {
    this.authRepository = authRepository;
    this.tokenStorage = tokenStorage;
  }

  async execute(): Promise<void> {
    const closing = getStoredSessionIdentity();
    try {
      const refreshToken = this.tokenStorage.getRefreshToken();
      if (refreshToken || usesAuthCookies()) {
        await this.authRepository.logout(refreshToken ?? undefined);
        console.log("[LogoutUseCase] Session invalidated on backend");
      }
    } catch (error) {
      console.error("[LogoutUseCase] Backend logout failed:", error);
    } finally {
      // Si en la espera entró otra persona en otra pestaña, esa sesión no se toca.
      if (getStoredSessionIdentity() === closing) {
        this.tokenStorage.clear();
        console.log("[LogoutUseCase] Local storage cleared");
      }
    }
  }
}
