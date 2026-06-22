import { z } from "zod"

export const FilterTermLanguageSchema = z.enum(["en", "tl", "ceb", "ilo", "hil", "other"])
export const FilterTermCategorySchema = z.enum(["profanity", "slur", "competitor"])
export const FilterTermActionSchema = z.enum(["mask", "block"])

export const FilterTermSchema = z.object({
	id: z.string(),
	term: z.string(),
	normalized: z.string(),
	language: FilterTermLanguageSchema,
	category: FilterTermCategorySchema,
	action: FilterTermActionSchema,
	isActive: z.boolean(),
	createdAt: z.string(),
	updatedAt: z.string(),
})

export const ListFilterTermsSchema = z.object({
	category: FilterTermCategorySchema.optional(),
	language: FilterTermLanguageSchema.optional(),
	search: z.string().trim().min(1).max(80).optional(),
	page: z.coerce.number().int().min(1).default(1),
	pageSize: z.coerce.number().int().min(1).max(100).default(50),
})

export const FilterTermListResultSchema = z.object({
	items: z.array(FilterTermSchema),
	total: z.number().int().nonnegative(),
	page: z.number().int().positive(),
	pageSize: z.number().int().positive(),
})

export const CreateFilterTermSchema = z.object({
	term: z.string().trim().min(1).max(120),
	language: FilterTermLanguageSchema.default("other"),
	category: FilterTermCategorySchema.default("profanity"),
	action: FilterTermActionSchema.default("mask"),
})

export const FilterTermIdSchema = z.object({
	id: z.string().min(1),
})

export const UpdateFilterTermSchema = FilterTermIdSchema.extend({
	term: z.string().trim().min(1).max(120).optional(),
	language: FilterTermLanguageSchema.optional(),
	category: FilterTermCategorySchema.optional(),
	action: FilterTermActionSchema.optional(),
})

export const SetFilterTermActiveSchema = FilterTermIdSchema.extend({
	isActive: z.boolean(),
})

export const DeleteFilterTermResultSchema = z.object({
	ok: z.literal(true),
	id: z.string(),
})

export type FilterTerm = z.infer<typeof FilterTermSchema>
export type FilterTermListResult = z.infer<typeof FilterTermListResultSchema>
export type ListFilterTermsInput = z.infer<typeof ListFilterTermsSchema>
export type CreateFilterTermInput = z.infer<typeof CreateFilterTermSchema>
export type UpdateFilterTermInput = z.infer<typeof UpdateFilterTermSchema>
export type SetFilterTermActiveInput = z.infer<typeof SetFilterTermActiveSchema>
