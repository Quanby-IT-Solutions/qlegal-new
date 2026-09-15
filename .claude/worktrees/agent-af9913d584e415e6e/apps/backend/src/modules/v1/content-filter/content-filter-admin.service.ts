import { Injectable } from "@nestjs/common"
import { ORPCError } from "@orpc/server"
import { and, count, desc, eq, ilike, ne, or, type SQL } from "drizzle-orm"

import type {
	CreateFilterTermInput,
	ListFilterTermsInput,
	SetFilterTermActiveInput,
	UpdateFilterTermInput,
} from "@repo/contracts"
import { messageFilterTerms } from "@repo/db/schema"

import { ContentFilterService } from "@/common/content-filter/content-filter.service"
import { normalize } from "@/common/content-filter/normalize"
import { db } from "@/common/database/database.client"

const CONFLICT_ERROR_CODE = "CONFLICT" as never

function toDto(row: typeof messageFilterTerms.$inferSelect) {
	return {
		id: row.id,
		term: row.term,
		normalized: row.normalized,
		language: row.language,
		category: row.category,
		action: row.action,
		isActive: row.isActive,
		createdAt: row.createdAt.toISOString(),
		updatedAt: row.updatedAt.toISOString(),
	}
}

@Injectable()
export class ContentFilterAdminService {
	constructor(private readonly contentFilter: ContentFilterService) {}

	async list(input: ListFilterTermsInput) {
		const where = this.buildWhere(input)
		const page = input.page
		const pageSize = input.pageSize
		const offset = (page - 1) * pageSize

		const [{ total = 0 } = { total: 0 }] = await db
			.select({ total: count() })
			.from(messageFilterTerms)
			.where(where)

		const rows = await db
			.select()
			.from(messageFilterTerms)
			.where(where)
			.orderBy(desc(messageFilterTerms.updatedAt), desc(messageFilterTerms.createdAt))
			.limit(pageSize)
			.offset(offset)

		return {
			items: rows.map(toDto),
			total: Number(total),
			page,
			pageSize,
		}
	}

	async create(input: CreateFilterTermInput) {
		const normalized = normalize(input.term)
		await this.assertNormalizedAvailable(normalized)

		const now = new Date()
		const [created] = await db
			.insert(messageFilterTerms)
			.values({
				term: input.term,
				normalized,
				language: input.language,
				category: input.category,
				action: input.action,
				isActive: true,
				createdAt: now,
				updatedAt: now,
			})
			.returning()

		if (!created) throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Create failed" })
		await this.contentFilter.refresh()
		return toDto(created)
	}

	async update(input: UpdateFilterTermInput) {
		const existing = await this.getById(input.id)
		const normalized = input.term ? normalize(input.term) : existing.normalized
		await this.assertNormalizedAvailable(normalized, input.id)

		const [updated] = await db
			.update(messageFilterTerms)
			.set({
				...(input.term ? { term: input.term, normalized } : {}),
				...(input.language ? { language: input.language } : {}),
				...(input.category ? { category: input.category } : {}),
				...(input.action ? { action: input.action } : {}),
				updatedAt: new Date(),
			})
			.where(eq(messageFilterTerms.id, input.id))
			.returning()

		if (!updated) throw new ORPCError("NOT_FOUND", { message: "Filter term not found" })
		await this.contentFilter.refresh()
		return toDto(updated)
	}

	async setActive(input: SetFilterTermActiveInput) {
		const [updated] = await db
			.update(messageFilterTerms)
			.set({ isActive: input.isActive, updatedAt: new Date() })
			.where(eq(messageFilterTerms.id, input.id))
			.returning()

		if (!updated) throw new ORPCError("NOT_FOUND", { message: "Filter term not found" })
		await this.contentFilter.refresh()
		return toDto(updated)
	}

	async delete(id: string) {
		const [deleted] = await db
			.delete(messageFilterTerms)
			.where(eq(messageFilterTerms.id, id))
			.returning({ id: messageFilterTerms.id })

		if (!deleted) throw new ORPCError("NOT_FOUND", { message: "Filter term not found" })
		await this.contentFilter.refresh()
		return { ok: true as const, id: deleted.id }
	}

	private buildWhere(input: ListFilterTermsInput): SQL | undefined {
		const filters: SQL[] = []
		if (input.category) filters.push(eq(messageFilterTerms.category, input.category))
		if (input.language) filters.push(eq(messageFilterTerms.language, input.language))
		if (input.search) {
			const search = `%${input.search}%`
			filters.push(
				or(ilike(messageFilterTerms.term, search), ilike(messageFilterTerms.normalized, search))!
			)
		}
		return filters.length > 0 ? and(...filters) : undefined
	}

	private async getById(id: string) {
		const [row] = await db
			.select()
			.from(messageFilterTerms)
			.where(eq(messageFilterTerms.id, id))
			.limit(1)
		if (!row) throw new ORPCError("NOT_FOUND", { message: "Filter term not found" })
		return row
	}

	private async assertNormalizedAvailable(normalized: string, exceptId?: string) {
		const [duplicate] = await db
			.select({ id: messageFilterTerms.id })
			.from(messageFilterTerms)
			.where(
				exceptId
					? and(eq(messageFilterTerms.normalized, normalized), ne(messageFilterTerms.id, exceptId))
					: eq(messageFilterTerms.normalized, normalized)
			)
			.limit(1)

		if (duplicate) {
			throw new ORPCError(CONFLICT_ERROR_CODE, {
				message: "A filter term with the same normalized value already exists.",
			})
		}
	}
}
