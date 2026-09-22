import { z } from "zod"

export const SALES_LEAD_HELP_OPTIONS = [
	{ value: "demo", label: "Request a product demo" },
	{ value: "enterprise", label: "Enterprise firm setup / pricing" },
	{ value: "integration", label: "API / system integration" },
	{ value: "partnership", label: "Partnership opportunity" },
	{ value: "other", label: "Something else" },
] as const

export const SalesLeadHelpTopicSchema = z.enum([
	"demo",
	"enterprise",
	"integration",
	"partnership",
	"other",
])

export const SalesLeadStatusSchema = z.enum(["new", "contacted", "qualified", "closed"])

const baseSalesLeadSchema = z.object({
	id: z.number().int().positive(),
	firstName: z.string().min(1, "First name is required").max(255),
	lastName: z.string().min(1, "Last name is required").max(255),
	companyName: z.string().min(1, "Company name is required").max(255),
	title: z.string().min(1, "Title is required").max(255),
	email: z.string().email("Please enter a valid email"),
	phone: z.string().max(50).nullable(),
	helpTopic: SalesLeadHelpTopicSchema,
	helpDetails: z.string().max(2000).nullable(),
	status: SalesLeadStatusSchema.default("new"),
	createdAt: z
		.union([z.date(), z.string()])
		.transform(val => (typeof val === "string" ? new Date(val) : val)),
	updatedAt: z
		.union([z.date(), z.string()])
		.transform(val => (typeof val === "string" ? new Date(val) : val)),
})

export const SalesLeadSchema = baseSalesLeadSchema

export const SalesLeadIdSchema = z.object({
	id: z.coerce.number().int().positive(),
})

export const CreateSalesLeadSchema = SalesLeadSchema.pick({
	firstName: true,
	lastName: true,
	companyName: true,
	title: true,
	email: true,
	helpTopic: true,
})
	.extend({
		phone: z.string().max(50).optional().default(""),
		helpDetails: z.string().max(2000).optional().default(""),
	})
	.superRefine((data, ctx) => {
		if (data.helpTopic === "other" && !data.helpDetails.trim()) {
			ctx.addIssue({
				code: "custom",
				message: "Please tell us how we can help",
				path: ["helpDetails"],
			})
		}
	})

export type SalesLead = z.infer<typeof SalesLeadSchema>
export type CreateSalesLeadInput = z.infer<typeof CreateSalesLeadSchema>
export type SalesLeadHelpTopic = z.infer<typeof SalesLeadHelpTopicSchema>
export type SalesLeadStatus = z.infer<typeof SalesLeadStatusSchema>
