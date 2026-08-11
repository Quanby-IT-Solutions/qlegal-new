import { z } from "zod"

import { normalizePhilippineMobile } from "@/core/lib/phone-input"

/** Required Philippine mobile — local `09…`, `9…`, or E.164 `+639…` / `639…`. */
const PhilippinePhoneSchema = z
	.string()
	.min(1, "Contact number is required")
	.max(32)
	.refine(value => normalizePhilippineMobile(value) !== null, {
		message: "Enter a valid Philippine mobile number (e.g. 09XXXXXXXXX or +639XXXXXXXXX)",
	})

export const RegisterSchema = z.object({
	name: z.string().min(1, "Name is required"),
	email: z.email("Please enter a valid email address"),
	phone: PhilippinePhoneSchema,
	password: z.string().min(8, "Password must be at least 8 characters"),
})

export type Register = z.infer<typeof RegisterSchema>
