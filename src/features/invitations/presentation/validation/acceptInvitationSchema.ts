import { z } from "zod";
import { resetPasswordSchema } from "@features/auth";

/**
 * Aceptar invitación: contraseña (mismo criterio que reset) + nombre.
 */
export const acceptInvitationFormSchema = resetPasswordSchema.extend({
  firstName: z
    .string()
    .trim()
    .min(1, "Escribe tu nombre.")
    .max(100, "Máximo 100 caracteres."),
  lastName: z
    .string()
    .trim()
    .min(1, "Escribe tu apellido.")
    .max(100, "Máximo 100 caracteres."),
});

export type AcceptInvitationFormData = z.infer<typeof acceptInvitationFormSchema>;
