import { z } from "zod"

export const EnterpriseRegisterInterestSchema = z.object({
	firstName: z.string().min(1, "First name is required").max(255),
	lastName: z.string().min(1, "Last name is required").max(255),
	title: z.string().min(1, "Title is required").max(255),
	email: z.email("Please enter a valid email"),
	phone: z.string().max(50).optional().default(""),
	companyName: z.string().min(1, "Firm name is required").max(255),
	address: z.string().min(1, "Firm address is required").max(1000),
	approxEnps: z.string().max(100).optional().default(""),
	notes: z.string().max(1500).optional().default(""),
	acceptedTerms: z.boolean().refine(value => value === true, {
		message: "Please agree to the Terms of Use and Privacy Policy",
	}),
})

export type EnterpriseRegisterInterest = z.infer<typeof EnterpriseRegisterInterestSchema>
