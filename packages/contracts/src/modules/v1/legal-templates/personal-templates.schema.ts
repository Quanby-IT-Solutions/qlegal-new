import { z } from "zod"

/**
 * Personal templates: an ENP's own DOCX, converted to HTML on upload and edited in the app
 * like a word processor.
 */

export const PERSONAL_TEMPLATE_TITLE_MAX = 160
export const PERSONAL_TEMPLATE_DESCRIPTION_MAX = 500
/** How many personal templates one ENP can keep. */
export const PERSONAL_TEMPLATE_LIMIT = 5
/**
 * Upper bound on a document's HTML. Generous because converted DOCX images are inlined as
 * data URIs; a text-only deed is a few tens of kilobytes.
 */
export const PERSONAL_TEMPLATE_CONTENT_MAX = 5_000_000

const TitleSchema = z.string().trim().min(1).max(PERSONAL_TEMPLATE_TITLE_MAX)
const DescriptionSchema = z.string().trim().max(PERSONAL_TEMPLATE_DESCRIPTION_MAX).nullable()
const ContentHtmlSchema = z.string().max(PERSONAL_TEMPLATE_CONTENT_MAX)

/** A card in the Personal Templates list; the document itself is fetched when opened. */
export const PersonalTemplateSummarySchema = z.object({
	id: z.string(),
	title: z.string(),
	description: z.string().nullable(),
	sourceFileName: z.string().nullable(),
	createdAt: z.string().datetime(),
	updatedAt: z.string().datetime(),
})

export const PersonalTemplateSchema = PersonalTemplateSummarySchema.extend({
	contentHtml: z.string(),
})

export type PersonalTemplateSummary = z.infer<typeof PersonalTemplateSummarySchema>
export type PersonalTemplate = z.infer<typeof PersonalTemplateSchema>

export const CreatePersonalTemplateInputSchema = z.object({
	title: TitleSchema,
	description: DescriptionSchema.optional(),
	/** The uploaded DOCX, from the legal-template upload endpoint. */
	fileObjectId: z.string().min(1),
	/** The DOCX's original name; stored files do not keep it. */
	fileName: z.string().trim().min(1).max(255),
})

/** A personal template started from an empty page instead of an uploaded DOCX. */
export const CreateBlankPersonalTemplateInputSchema = z.object({
	title: TitleSchema,
	description: DescriptionSchema.optional(),
})

export const UpdatePersonalTemplateInputSchema = z
	.object({
		id: z.string().min(1),
		title: TitleSchema.optional(),
		description: DescriptionSchema.optional(),
		contentHtml: ContentHtmlSchema.optional(),
	})
	.refine(
		input =>
			input.title !== undefined ||
			input.description !== undefined ||
			input.contentHtml !== undefined,
		{ message: "Nothing to update" }
	)

export const PersonalTemplateIdInputSchema = z.object({ id: z.string().min(1) })

export const DeletePersonalTemplateResultSchema = z.object({ id: z.string() })
