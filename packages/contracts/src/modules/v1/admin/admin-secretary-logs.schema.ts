import { z } from "zod"

/**
 * Enterprise admin "Secretary logs": every audited action by the secretaries of the admin's own
 * enterprise or sub-organization, newest first.
 */
export const SECRETARY_LOG_CATEGORIES = [
	"documents",
	"quotes",
	"notarial_book",
	"record_requests",
	"appointments",
	"messages",
	"signing",
	"billing",
	"account",
	"other",
] as const

export const SecretaryLogCategorySchema = z.enum(SECRETARY_LOG_CATEGORIES)
export type SecretaryLogCategory = z.infer<typeof SecretaryLogCategorySchema>

export const SECRETARY_LOG_CATEGORY_LABELS: Record<SecretaryLogCategory, string> = {
	documents: "Documents and uploads",
	quotes: "Quotes",
	notarial_book: "Notarial book (ENB)",
	record_requests: "Record and ENB access requests",
	appointments: "Schedules and appointments",
	messages: "QChat and messages",
	signing: "Signing and field placement",
	billing: "Billing and payments",
	account: "Account and settings",
	other: "Other",
}

const YmdSchema = z
	.string()
	.regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD")
	.optional()

export const AdminListSecretaryLogsInputSchema = z.object({
	page: z.coerce.number().int().min(1).max(10_000).default(1),
	limit: z.coerce.number().int().min(1).max(100).default(25),
	secretaryUserId: z.string().trim().min(1).max(128).optional(),
	category: SecretaryLogCategorySchema.optional(),
	enpUserId: z.string().trim().min(1).max(128).optional(),
	/** Inclusive start day, Asia/Manila. */
	from: YmdSchema,
	/** Inclusive end day, Asia/Manila. */
	to: YmdSchema,
})
export type AdminListSecretaryLogsInput = z.infer<typeof AdminListSecretaryLogsInputSchema>

export const SecretaryLogPersonSchema = z.object({
	id: z.string(),
	name: z.string().nullable(),
	email: z.string().nullable(),
})
export type SecretaryLogPerson = z.infer<typeof SecretaryLogPersonSchema>

export const SecretaryLogDetailSchema = z.object({
	label: z.string(),
	value: z.string(),
})
export type SecretaryLogDetail = z.infer<typeof SecretaryLogDetailSchema>

export const SecretaryLogItemSchema = z.object({
	id: z.string(),
	occurredAt: z.string(),
	secretary: SecretaryLogPersonSchema.nullable(),
	/** Plain-words action, e.g. "Sent a quote to the client". */
	action: z.string(),
	category: SecretaryLogCategorySchema,
	eventType: z.string(),
	enp: SecretaryLogPersonSchema.nullable(),
	/** What the action was on, e.g. "Request 1a2b…" or "Book month 2026-12". */
	target: z.string().nullable(),
	details: z.array(SecretaryLogDetailSchema),
})
export type SecretaryLogItem = z.infer<typeof SecretaryLogItemSchema>

export const AdminListSecretaryLogsResultSchema = z.object({
	items: z.array(SecretaryLogItemSchema),
	total: z.number().int(),
	page: z.number().int(),
	limit: z.number().int(),
	secretaries: z.array(SecretaryLogPersonSchema),
	enps: z.array(SecretaryLogPersonSchema),
})
export type AdminListSecretaryLogsResult = z.infer<typeof AdminListSecretaryLogsResultSchema>
