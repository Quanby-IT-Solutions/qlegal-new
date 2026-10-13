import { z } from "zod"

import { PasswordPolicySchema } from "@repo/auth/password-policy"

export const BusinessRegisterSchema = z.object({
	firstName: z.string().min(1, "First name is required"),
	lastName: z.string().min(1, "Last name is required"),
	businessName: z.string().min(1, "Business name is required"),
	email: z.email("Please enter a valid business email"),
	password: PasswordPolicySchema,
})

export type BusinessRegister = z.infer<typeof BusinessRegisterSchema>
