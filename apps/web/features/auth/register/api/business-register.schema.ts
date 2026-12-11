import { z } from "zod"

import { PasswordPolicySchema } from "@repo/auth/password-policy"

import { RegisterMobileSchema } from "./register-mobile"

export const BusinessRegisterSchema = z.object({
	firstName: z.string().min(1, "First name is required"),
	lastName: z.string().min(1, "Last name is required"),
	businessName: z.string().min(1, "Business name is required"),
	email: z.email("Please enter a valid business email"),
	mobileNumber: RegisterMobileSchema,
	password: PasswordPolicySchema,
})

export type BusinessRegister = z.infer<typeof BusinessRegisterSchema>
