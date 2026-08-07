import { z } from "zod"

export const BusinessRegisterSchema = z.object({
	firstName: z.string().min(1, "First name is required"),
	lastName: z.string().min(1, "Last name is required"),
	businessName: z.string().min(1, "Business name is required"),
	email: z.email("Please enter a valid business email"),
	password: z.string().min(8, "Password must be at least 8 characters"),
})

export type BusinessRegister = z.infer<typeof BusinessRegisterSchema>
