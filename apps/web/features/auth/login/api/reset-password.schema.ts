import { z } from "zod"

export const ResetPasswordSchema = z
	.object({
		password: z.string().min(8, "Password must be at least 8 characters").max(128),
		confirmPassword: z.string().min(1, "Please confirm your password"),
	})
	.refine(data => data.password === data.confirmPassword, {
		message: "Passwords do not match",
		path: ["confirmPassword"],
	})

export type ResetPassword = z.infer<typeof ResetPasswordSchema>
