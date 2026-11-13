import { z } from "zod"

export const HELP_OPTIONS = [
	{ value: "demo", label: "Request a product demo" },
	{ value: "enterprise", label: "Enterprise firm setup / pricing" },
	{ value: "integration", label: "API / system integration" },
	{ value: "partnership", label: "Partnership opportunity" },
	{ value: "other", label: "Something else" },
] as const

export const TalkToSalesSchema = z
	.object({
		firstName: z.string().min(1, "First name is required"),
		lastName: z.string().min(1, "Last name is required"),
		companyName: z.string().min(1, "Company name is required"),
		title: z.string().min(1, "Title is required"),
		email: z.email("Please enter a valid email"),
		phone: z.string(),
		helpTopic: z.string().min(1, "Please select how we can help"),
		helpDetails: z.string().max(2000, "Please keep this under 2000 characters"),
		acceptedTerms: z.boolean().refine(value => value === true, {
			message: "Please agree to the Terms of Use, Privacy Policy, and data sharing guidelines",
		}),
	})
	.superRefine((data, ctx) => {
		if (data.helpTopic === "other" && !data.helpDetails.trim()) {
			ctx.addIssue({
				code: "custom",
				message: "Please tell us how we can help you today",
				path: ["helpDetails"],
			})
		}
	})

export type TalkToSales = z.infer<typeof TalkToSalesSchema>
