import {
	BadRequestException,
	ConflictException,
	Injectable,
	NotFoundException,
} from "@nestjs/common"
import { and, desc, eq, isNull, sql } from "drizzle-orm"

import { PERSONAL_TEMPLATE_LIMIT } from "@repo/contracts"
import { fileObjects, personalTemplates } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import type { V1Inputs, V1Outputs } from "@/config/contract-types"
import { FilesService } from "@/modules/v1/files/files.service"

import {
	convertDocxToPersonalTemplateHtml,
	hasVisibleContent,
	isDocxUpload,
	sanitizePersonalTemplateHtml,
} from "./lib/personal-template-html"

type PersonalTemplate = V1Outputs["legalTemplates"]["getPersonalTemplate"]
type PersonalTemplateSummary = V1Outputs["legalTemplates"]["listPersonalTemplates"][number]
type CreateInput = V1Inputs["legalTemplates"]["createPersonalTemplate"]
type CreateBlankInput = V1Inputs["legalTemplates"]["createBlankPersonalTemplate"]
type NewTemplate = Omit<typeof personalTemplates.$inferInsert, "id" | "userId">
type UpdateInput = V1Inputs["legalTemplates"]["updatePersonalTemplate"]
type Row = typeof personalTemplates.$inferSelect
type SummaryRow = Pick<
	Row,
	"id" | "title" | "description" | "sourceFileName" | "createdAt" | "updatedAt"
>

function toSummary(row: SummaryRow): PersonalTemplateSummary {
	return {
		id: row.id,
		title: row.title,
		description: row.description,
		sourceFileName: row.sourceFileName,
		createdAt: row.createdAt.toISOString(),
		updatedAt: row.updatedAt.toISOString(),
	}
}

function toTemplate(row: Row): PersonalTemplate {
	return { ...toSummary(row), contentHtml: row.contentHtml }
}

/** An ENP's own DOCX documents, converted once on upload and edited in the app from then on. */
@Injectable()
export class PersonalTemplatesService {
	constructor(private readonly filesService: FilesService) {}

	async list({ userId }: { userId: string }): Promise<PersonalTemplateSummary[]> {
		const rows = await db
			.select({
				id: personalTemplates.id,
				title: personalTemplates.title,
				description: personalTemplates.description,
				sourceFileName: personalTemplates.sourceFileName,
				createdAt: personalTemplates.createdAt,
				updatedAt: personalTemplates.updatedAt,
			})
			.from(personalTemplates)
			.where(eq(personalTemplates.userId, userId))
			.orderBy(desc(personalTemplates.updatedAt))
		return rows.map(toSummary)
	}

	async get({ userId, id }: { userId: string; id: string }): Promise<PersonalTemplate> {
		const [row] = await db
			.select()
			.from(personalTemplates)
			.where(and(eq(personalTemplates.id, id), eq(personalTemplates.userId, userId)))
			.limit(1)
		if (!row) throw new NotFoundException("Personal template not found")
		return toTemplate(row)
	}

	async create({
		userId,
		input,
	}: {
		userId: string
		input: CreateInput
	}): Promise<PersonalTemplate> {
		const [file] = await db
			.select({ id: fileObjects.id, mime: fileObjects.mime })
			.from(fileObjects)
			.where(
				and(
					eq(fileObjects.id, input.fileObjectId),
					eq(fileObjects.ownerUserId, userId),
					eq(fileObjects.purpose, "legal_template_upload"),
					isNull(fileObjects.deletedAt)
				)
			)
			.limit(1)
		if (!file) throw new NotFoundException("Uploaded file not found")
		if (!isDocxUpload({ mime: file.mime, fileName: input.fileName })) {
			throw new BadRequestException("Personal templates must be Word documents (.docx).")
		}

		let contentHtml: string
		try {
			contentHtml = await convertDocxToPersonalTemplateHtml(
				await this.filesService.readStoredFileBuffer(file.id)
			)
		} catch {
			throw new BadRequestException(
				"This Word file could not be read. Open it in Word, save it again as .docx, and retry."
			)
		}
		if (!hasVisibleContent(contentHtml)) {
			throw new BadRequestException("This Word file has no text to edit.")
		}

		return this.insertWithinLimit(userId, {
			title: input.title,
			description: input.description ?? null,
			contentHtml,
			sourceFileObjectId: file.id,
			sourceFileName: input.fileName,
		})
	}

	/** An empty page to write from scratch, without uploading a Word file. */
	async createBlank({
		userId,
		input,
	}: {
		userId: string
		input: CreateBlankInput
	}): Promise<PersonalTemplate> {
		return this.insertWithinLimit(userId, {
			title: input.title,
			description: input.description ?? null,
			contentHtml: "<p></p>",
			sourceFileObjectId: null,
			sourceFileName: null,
		})
	}

	private insertWithinLimit(userId: string, values: NewTemplate): Promise<PersonalTemplate> {
		return db.transaction(async tx => {
			// One create per user at a time, so two quick creates cannot both slip under the limit.
			await tx.execute(
				sql`SELECT pg_advisory_xact_lock(hashtext(${`personal_templates:${userId}`}))`
			)
			const [existing] = await tx
				.select({ count: sql<number>`count(*)::int` })
				.from(personalTemplates)
				.where(eq(personalTemplates.userId, userId))
			if ((existing?.count ?? 0) >= PERSONAL_TEMPLATE_LIMIT) {
				throw new ConflictException(
					`You can keep up to ${PERSONAL_TEMPLATE_LIMIT} personal templates. Delete one to add another.`
				)
			}
			const [row] = await tx
				.insert(personalTemplates)
				.values({ ...values, userId })
				.returning()
			if (!row) throw new Error("Failed to create personal template")
			return toTemplate(row)
		})
	}

	async update({
		userId,
		input,
	}: {
		userId: string
		input: UpdateInput
	}): Promise<PersonalTemplate> {
		const [row] = await db
			.update(personalTemplates)
			.set({
				...(input.title !== undefined ? { title: input.title } : {}),
				...(input.description !== undefined ? { description: input.description } : {}),
				...(input.contentHtml !== undefined
					? { contentHtml: sanitizePersonalTemplateHtml(input.contentHtml) }
					: {}),
				updatedAt: new Date(),
			})
			.where(and(eq(personalTemplates.id, input.id), eq(personalTemplates.userId, userId)))
			.returning()
		if (!row) throw new NotFoundException("Personal template not found")
		return toTemplate(row)
	}

	async delete({ userId, id }: { userId: string; id: string }) {
		const [row] = await db
			.delete(personalTemplates)
			.where(and(eq(personalTemplates.id, id), eq(personalTemplates.userId, userId)))
			.returning({ id: personalTemplates.id })
		if (!row) throw new NotFoundException("Personal template not found")
		return { id: row.id }
	}
}
