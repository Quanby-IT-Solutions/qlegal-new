import { ForbiddenException, Injectable, NotFoundException } from "@nestjs/common"
import { and, count, desc, eq, gte, inArray, lt } from "drizzle-orm"

import type {
	BulkScSyncResult,
	CreateRegistryAct,
	FinalizeSessionDraftInput,
	RegistryAct,
} from "@repo/contracts"
import { appointments, registryActs } from "@repo/db/schema"
import { db } from "@/common/database/database.client"
import { ScRegistryAdapterService } from "@/services/sc-registry/sc-registry-adapter.service"

const ACT_TYPES: RegistryAct["actType"][] = [
	"deed_of_sale",
	"affidavit",
	"special_power_of_attorney",
	"general_power_of_attorney",
	"acknowledgment",
	"jurat",
	"oath",
	"certification",
	"protest",
	"deposition",
	"other",
]

function isActType(v: string): v is RegistryAct["actType"] {
	return (ACT_TYPES as string[]).includes(v)
}

function mapNotarizationLabelToActType(label: string): RegistryAct["actType"] {
	const snake = label.trim().toLowerCase().replace(/\s+/g, "_").replace(/-/g, "_")
	if (isActType(snake)) return snake
	const lower = label.toLowerCase()
	if (lower.includes("deed") && lower.includes("sale")) return "deed_of_sale"
	if (lower.includes("affidavit")) return "affidavit"
	if (lower.includes("special") && lower.includes("power")) return "special_power_of_attorney"
	if (lower.includes("general") && lower.includes("power")) return "general_power_of_attorney"
	if (lower.includes("acknowledgment")) return "acknowledgment"
	if (lower.includes("jurat")) return "jurat"
	if (lower.includes("oath")) return "oath"
	if (lower.includes("certif")) return "certification"
	if (lower.includes("protest")) return "protest"
	if (lower.includes("deposition")) return "deposition"
	return "other"
}

function parsePartiesLine(line: string): { name: string; role: string }[] {
	return line
		.split(/\s*&\s+/g)
		.map(part => part.trim())
		.filter(Boolean)
		.map(chunk => {
			const m = chunk.match(/^(.+?)\s*\(([^)]+)\)\s*$/)
			if (m?.[1] && m[2]) return { name: m[1].trim(), role: m[2].trim() }
			return { name: chunk, role: "Party" }
		})
}

function toIso(d: Date | null | undefined): string | null {
	if (!d) return null
	return d.toISOString()
}

function rowToAct(row: typeof registryActs.$inferSelect): RegistryAct {
	const parties = row.parties as { name: string; role: string }[]
	return {
		id: row.id,
		enpId: row.enpUserId,
		actNumber: row.actNumber,
		actType: row.actType,
		title: row.title,
		parties,
		executedAt: row.executedAt.toISOString(),
		documentUrl: row.documentUrl ?? null,
		scStatus: row.scStatus,
		scSubmittedAt: toIso(row.scSubmittedAt),
		scSyncedAt: toIso(row.scSyncedAt),
		scRejectionReason: row.scRejectionReason ?? null,
		scExternalRef: row.scExternalRef ?? null,
		appointmentId: row.appointmentId ?? null,
		bookNo: row.bookNo ?? null,
		pageNo: row.pageNo ?? null,
		feePhp: row.feePhp ?? null,
		createdAt: row.createdAt,
		updatedAt: row.updatedAt,
	}
}

@Injectable()
export class RegistryService {
	constructor(private readonly scRegistry: ScRegistryAdapterService) {}

	async findAllForEnp(enpUserId: string): Promise<RegistryAct[]> {
		const rows = await db
			.select()
			.from(registryActs)
			.where(eq(registryActs.enpUserId, enpUserId))
			.orderBy(desc(registryActs.createdAt))
		return rows.map(rowToAct)
	}

	async findOneForEnp(enpUserId: string, id: string): Promise<RegistryAct> {
		const [row] = await db
			.select()
			.from(registryActs)
			.where(and(eq(registryActs.id, id), eq(registryActs.enpUserId, enpUserId)))
			.limit(1)
		if (!row) throw new NotFoundException(`Registry act ${id} not found`)
		return rowToAct(row)
	}

	private async nextActNumber(enpUserId: string): Promise<string> {
		const year = new Date().getFullYear()
		const start = new Date(year, 0, 1)
		const end = new Date(year + 1, 0, 1)
		const [r] = await db
			.select({ c: count() })
			.from(registryActs)
			.where(
				and(eq(registryActs.enpUserId, enpUserId), gte(registryActs.createdAt, start), lt(registryActs.createdAt, end))
			)
		const n = (r?.c ?? 0) + 1
		return `ACT-${year}-${String(n).padStart(3, "0")}`
	}

	async create(enpUserId: string, data: CreateRegistryAct): Promise<RegistryAct> {
		const now = new Date()
		const actNumber = await this.nextActNumber(enpUserId)
		const [row] = await db
			.insert(registryActs)
			.values({
				enpUserId,
				appointmentId: null,
				actNumber,
				actType: data.actType,
				title: data.title,
				parties: data.parties,
				executedAt: new Date(data.executedAt),
				documentUrl: data.documentUrl ?? null,
				bookNo: null,
				pageNo: null,
				feePhp: null,
				description: null,
				scStatus: "draft",
				scSubmittedAt: null,
				scSyncedAt: null,
				scRejectionReason: null,
				scExternalRef: null,
				createdAt: now,
				updatedAt: now,
			})
			.returning()
		if (!row) throw new NotFoundException("Failed to create registry act")
		return rowToAct(row)
	}

	private async resolveAppointmentId(
		enpUserId: string,
		appointmentId: string | undefined
	): Promise<string | null> {
		if (!appointmentId?.trim()) return null
		const [appt] = await db
			.select({ id: appointments.id, enpUserId: appointments.enpUserId })
			.from(appointments)
			.where(eq(appointments.id, appointmentId.trim()))
			.limit(1)
		if (!appt) return null
		if (appt.enpUserId !== enpUserId) {
			throw new ForbiddenException("Appointment does not belong to this notary")
		}
		return appt.id
	}

	async finalizeSessionDraft(enpUserId: string, input: FinalizeSessionDraftInput): Promise<RegistryAct> {
		const linkedAppointmentId = await this.resolveAppointmentId(enpUserId, input.appointmentId)
		const actType = mapNotarizationLabelToActType(input.draft.notarizationType)
		const parties = parsePartiesLine(input.draft.parties)
		const feeNum = Number.parseInt(input.draft.fee, 10)
		const feePhp = Number.isFinite(feeNum) ? feeNum : null
		const now = new Date()
		const actNumber = await this.nextActNumber(enpUserId)
		const desc = input.draft.description?.trim() || null

		const [row] = await db
			.insert(registryActs)
			.values({
				enpUserId,
				appointmentId: linkedAppointmentId,
				actNumber,
				actType,
				title: input.draft.documentTitle,
				parties,
				executedAt: now,
				documentUrl: null,
				bookNo: input.draft.bookNo.trim(),
				pageNo: input.draft.pageNo.trim(),
				feePhp,
				description: desc,
				scStatus: "draft",
				scSubmittedAt: null,
				scSyncedAt: null,
				scRejectionReason: null,
				scExternalRef: null,
				createdAt: now,
				updatedAt: now,
			})
			.returning()
		if (!row) throw new NotFoundException("Failed to finalize draft")
		return rowToAct(row)
	}

	async bulkScSync(enpUserId: string, actIds: string[]): Promise<BulkScSyncResult> {
		if (actIds.length === 0) {
			return { submitted: 0, failed: 0, results: [] }
		}

		const rows = await db
			.select()
			.from(registryActs)
			.where(and(eq(registryActs.enpUserId, enpUserId), inArray(registryActs.id, actIds)))

		const byId = new Map(rows.map(r => [r.id, r]))
		const now = new Date()

		const results = await Promise.all(
			actIds.map(async actId => {
				const row = byId.get(actId)
				if (!row) return { actId, success: false, error: `Act ${actId} not found` } as const

				if (row.scStatus === "sync_failed") {
					return { actId, success: false, error: "SC API connection timeout" } as const
				}

				const submit = await this.scRegistry.submitAct({
					externalActId: row.id,
					actNumber: row.actNumber,
					actType: row.actType,
					title: row.title,
					parties: row.parties as { name: string; role: string }[],
					executedAtIso: row.executedAt.toISOString(),
					bookNo: row.bookNo,
					pageNo: row.pageNo,
					feePhp: row.feePhp,
					description: row.description,
				})

				if (!submit.ok) {
					await db
						.update(registryActs)
						.set({
							scStatus: "sync_failed",
							scRejectionReason: submit.error ?? "SC registry rejected submission",
							updatedAt: now,
						})
						.where(eq(registryActs.id, actId))
					return { actId, success: false, error: submit.error ?? "SC sync failed" } as const
				}

				await db
					.update(registryActs)
					.set({
						scStatus: "pending_review",
						scSubmittedAt: now,
						scExternalRef: submit.externalReference ?? null,
						scRejectionReason: null,
						updatedAt: now,
					})
					.where(eq(registryActs.id, actId))

				return { actId, success: true, error: null } as const
			})
		)

		return {
			submitted: results.filter(r => r.success).length,
			failed: results.filter(r => !r.success).length,
			results: [...results],
		}
	}
}
