import { z } from "zod"

import { PasswordPolicySchema } from "@repo/auth/password-policy"

export const ResetPasswordSchema = z
	.object({
		password: PasswordPolicySchema,
		confirmPassword: z.string().min(1, "Please confirm your password"),
	})
	.refine(data => data.password === data.confirmPassword, {
		message: "Passwords do not match",
		path: ["confirmPassword"],
	})

export type ResetPassword = z.infer<typeof ResetPasswordSchema>
