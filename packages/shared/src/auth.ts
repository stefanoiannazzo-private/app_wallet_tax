import { z } from 'zod';

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email({ message: 'Email non valida' }).max(254));

export const passwordSchema = z
  .string()
  .min(10, 'La password deve avere almeno 10 caratteri')
  .max(200, 'Password troppo lunga');

export const registerSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
  /** Accettazione di termini, privacy e natura di stima dei calcoli (F1-14). */
  acceptTerms: z.literal(true, { message: 'Devi accettare termini e informativa' }),
});
export type RegisterInput = z.infer<typeof registerSchema>;

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Inserisci la password').max(200),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const tokenSchema = z.object({ token: z.string().min(20).max(200) });

export const forgotPasswordSchema = z.object({ email: emailSchema });

export const resetPasswordSchema = z.object({
  token: z.string().min(20).max(200),
  password: passwordSchema,
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(200),
  newPassword: passwordSchema,
});

import type { Entitlements } from './billing.js';

export interface Me {
  id: string;
  email: string;
  emailVerified: boolean;
  role: 'user' | 'superadmin';
  hasProfile: boolean;
  createdAt: string;
  entitlements: Entitlements;
}
