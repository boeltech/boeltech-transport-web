/**
 * Auth Schemas
 *
 * Schemas de validación con Zod para formularios de auth.
 *
 */

import { z } from "zod";

// ============================================
// LOGIN SCHEMA
// ============================================

const accessEmail = z
  .string()
  .min(1, "Escribe tu correo.")
  .email("Escribe un correo válido, como tu@empresa.com.");

/** Misma regla en entrar y recuperar; la api exige el mismo mínimo. */
const accessCompany = z
  .string()
  .trim()
  .toLowerCase()
  .min(1, "Escribe el identificador de tu empresa.")
  .min(3, "El identificador tiene al menos 3 caracteres.")
  .regex(
    /^[a-z0-9-]+$/,
    "Usa solo letras sin acento, números y guiones, como mi-empresa.",
  );

/**
 * Schema de validación para el formulario de login
 */
export const loginSchema = z.object({
  email: accessEmail,

  password: z
    .string()
    .min(1, "Escribe tu contraseña.")
    .min(8, "Tu contraseña tiene al menos 8 caracteres."),

  subdomain: accessCompany,
});

export type LoginFormData = z.infer<typeof loginSchema>;

// ============================================
// FORGOT PASSWORD SCHEMA
// ============================================

/**
 * Schema para recuperación de contraseña
 */
export const forgotPasswordSchema = z.object({
  email: accessEmail,

  subdomain: accessCompany,
});

export type ForgotPasswordFormData = z.infer<typeof forgotPasswordSchema>;

/** «No sé cuál es»: solo el correo con el que se entra. */
export const findCompanySchema = forgotPasswordSchema.pick({ email: true });

export type FindCompanyFormData = z.infer<typeof findCompanySchema>;

// ============================================
// RESET PASSWORD SCHEMA
// ============================================

/**
 * Schema para reset de contraseña
 */
export const resetPasswordSchema = z
  .object({
    password: z
      .string()
      .min(1, "Escribe una contraseña.")
      .min(8, "Usa al menos 8 caracteres.")
      .regex(
        /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/,
        "Incluye una mayúscula, una minúscula y un número.",
      ),

    confirmPassword: z.string().min(1, "Repite la contraseña."),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Las contraseñas no coinciden.",
    path: ["confirmPassword"],
  });

export type ResetPasswordFormData = z.infer<typeof resetPasswordSchema>;

// ============================================
// REGISTER SCHEMA
// ============================================

/**
 * Schema para registro de usuario
 */
// export const registerSchema = z
//   .object({
//     firstName: z
//       .string()
//       .min(1, "El nombre es requerido")
//       .min(2, "El nombre debe tener al menos 2 caracteres"),

//     lastName: z
//       .string()
//       .min(1, "El apellido es requerido")
//       .min(2, "El apellido debe tener al menos 2 caracteres"),

//     email: z
//       .string()
//       .min(1, "El correo electrónico es requerido")
//       .email("Ingresa un correo electrónico válido"),

//     password: z
//       .string()
//       .min(1, "La contraseña es requerida")
//       .min(8, "La contraseña debe tener al menos 8 caracteres")
//       .regex(
//         /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/,
//         "La contraseña debe contener al menos una mayúscula, una minúscula y un número",
//       ),

//     confirmPassword: z.string().min(1, "Confirma tu contraseña"),

//     subdomain: z
//       .string()
//       .min(1, "La empresa es requerida")
//       .regex(/^[a-z0-9-]+$/, "Solo letras minúsculas, números y guiones"),

//     acceptTerms: z.boolean().refine((val) => val === true, {
//       message: "Debes aceptar los términos y condiciones",
//     }),
//   })
//   .refine((data) => data.password === data.confirmPassword, {
//     message: "Las contraseñas no coinciden",
//     path: ["confirmPassword"],
//   });

// export type RegisterFormData = z.infer<typeof registerSchema>;

export const registerSchema = z
  .object({
    // Empresa
    companyName: z
      .string()
      .min(1, "El nombre de la empresa es requerido")
      .min(2, "Mínimo 2 caracteres"),
    subdomain: z
      .string()
      .min(1, "El identificador es requerido")
      .min(3, "Mínimo 3 caracteres")
      .max(50, "Máximo 50 caracteres")
      .regex(/^[a-z0-9-]+$/, "Solo letras minúsculas, números y guiones"),

    // Admin
    firstName: z.string().min(1, "El nombre es requerido"),
    lastName: z.string().min(1, "El apellido es requerido"),
    email: z.string().min(1, "El correo es requerido").email("Correo inválido"),
    password: z
      .string()
      .min(1, "La contraseña es requerida")
      .min(8, "Mínimo 8 caracteres")
      .regex(
        /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/,
        "Debe contener mayúscula, minúscula y número",
      ),
    confirmPassword: z.string().min(1, "Confirma tu contraseña"),

    // Terms
    acceptTerms: z.boolean().refine((val) => val === true, {
      message: "Debes aceptar los términos y condiciones",
    }),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Las contraseñas no coinciden",
    path: ["confirmPassword"],
  });

export type RegisterFormData = z.infer<typeof registerSchema>;

// ============================================
// MY PROFILE (autoservicio — edición cuenta propia)
// ============================================

export const myProfileSchema = z.object({
  firstName: z
    .string()
    .min(1, "El nombre es requerido")
    .max(100, "Máximo 100 caracteres"),
  lastName: z
    .string()
    .min(1, "El apellido es requerido")
    .max(100, "Máximo 100 caracteres"),
});

export type MyProfileFormData = z.infer<typeof myProfileSchema>;

/** Sheet «Cambiar correo» — POST /auth/email-change */
export const emailChangeRequestSchema = z.object({
  newEmail: z
    .string()
    .min(1, "El correo es requerido")
    .email("Ingresa un correo electrónico válido"),
  currentPassword: z.string().min(1, "Ingresa tu contraseña actual"),
});

export type EmailChangeRequestFormData = z.infer<
  typeof emailChangeRequestSchema
>;

// ============================================
// CHANGE PASSWORD (sesión activa)
// ============================================

const newPasswordRules = z
  .string()
  .min(8, "Mínimo 8 caracteres")
  .regex(
    /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/,
    "Debe incluir mayúscula, minúscula y número",
  );

export const changePasswordFormSchema = z
  .object({
    currentPassword: z.string().min(1, "Ingresa tu contraseña actual"),
    newPassword: newPasswordRules,
    confirmNewPassword: z.string().min(1, "Confirma la nueva contraseña"),
  })
  .refine((data) => data.newPassword === data.confirmNewPassword, {
    message: "Las contraseñas no coinciden",
    path: ["confirmNewPassword"],
  });

export type ChangePasswordFormData = z.infer<typeof changePasswordFormSchema>;
