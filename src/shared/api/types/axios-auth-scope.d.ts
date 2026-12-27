import "axios";

declare module "axios" {
  export interface AxiosRequestConfig {
    /** Fuerza el JWT de plataforma o tenant en el interceptor de auth. */
    authScope?: "tenant" | "platform";
    /** De quién era la sesión al salir (`empresa:persona`). La pone `sessionGuard`. */
    sessionIdentity?: string;
  }
}
