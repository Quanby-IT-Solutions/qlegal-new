import { Injectable } from "@nestjs/common"
import { and, count, desc, eq, gte, inArray, isNull, lte, type SQL } from "drizzle-orm"

import type {
	SecretaryAppointment,
	SecretaryAssignedEnp,
	SecretaryDocumentReview,
	SecretaryEnbAccessRequest,
	SecretaryOverview,
	SecretaryOverviewMetrics,
	SecretaryQuicksignProject,
	SecretaryRegistryAct,
	SecretaryReports,
	SecretaryRequestFile,
	SecretaryScopedFilterInput,
	SecretaryScopedListInput,
} from "@repo/contracts"
import {
	appointmentDocuments,
	appointments,
	documentReviewRequestFiles,
	documentReviewRequests,
	enbAccessRequests,
	enpProfiles,
	quicksignProjects,
	registryActs,
	secretarySubOrgMemberships,
	users,
} from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import { parseSecretaryStatusFilter } from "@/modules/v1/secretary/lib/secretary-status-filter"

type SecretaryDb = typeof db
type Page<T> = { items: T[]; total: number; limit: number; offset: number }

const EMPTY_METRICS: SecretaryOverviewMetrics = {
	appointments: 0,
	documentReviews: 0,
	quicksignProjects: 0,
	enbAccessRequests: 0,
	registryActs: 0,
	pendingScSyncs: 0,
}

function statusCondition(
	column:
		| typeof appointments.status
		| typeof documentReviewRequests.status
		| typeof quicksignProjects.status,
	status: string | undefined
): SQL | undefined {
	const values = parseSecretaryStatusFilter(status)
	if (values.length === 0) return undefined
	if (values.length === 1) {
		return eq(column, values[0] as never)
	}
	return inArray(column, values as never)
}

function toIso(value: Date | string | null | undefined): string | null {
	if (!value) return null
	const date = value instanceof Date ? value : new Date(value)
	if (Number.isNaN(date.getTime())) return null
	return date.toISOString()
}

function requiredIso(value: Date | string): string {
	return toIso(value) ?? new Date(value).toISOString()
}

function fromYmd(value: string | undefined): Date | undefined {
	if (!value) return undefined
	return new Date(`${value}T00:00:00.000Z`)
}

function throughYmd(value: string | undefined): Date | undefined {
	if (!value) return undefined
	return new Date(`${value}T23:59:59.999Z`)
}

function emptyPage<T>(input: Pick<SecretaryScopedListInput, "limit" | "offset">): Page<T> {
	return { items: [], total: 0, limit: input.limit, offset: input.offset }
}

@Injectable()
export class SecretaryService {
	private readonly database: SecretaryDb = db

	async listAssignedEnps(
		secretaryUserId: string,
		requestedEnpUserId?: string
	): Promise<SecretaryAssignedEnp[]> {
		const rows = await this.database
			.select({
				id: users.id,
				name: users.name,
				email: users.email,
				assignmentId: secretarySubOrgMemberships.id,
				assignedAt: secretarySubOrgMemberships.createdAt,
			})
			.from(secretarySubOrgMemberships)
			.innerJoin(enpProfiles, eq(enpProfiles.subOrgId, secretarySubOrgMemberships.subOrgId))
			.innerJoin(users, eq(users.id, enpProfiles.userId))
			.where(
				and(
					eq(secretarySubOrgMemberships.secretaryUserId, secretaryUserId),
					isNull(users.deletedAt)
				)
			)
			.orderBy(users.name)

		return rows
			.filter(row => !requestedEnpUserId || row.id === requestedEnpUserId)
			.map(row => ({
				id: row.id,
				name: row.name,
				email: row.email,
				assignmentId: row.assignmentId,
				assignedAt: requiredIso(row.assignedAt),
			}))
	}

	async getOverview(
		secretaryUserId: string,
		input: SecretaryScopedFilterInput
	): Promise<SecretaryOverview> {
		const assignedEnps = await this.listAssignedEnps(secretaryUserId, input.enpUserId)
		const enpIds = assignedEnps.map(enp => enp.id)
		if (enpIds.length === 0) return { assignedEnps: [], metrics: { ...EMPTY_METRICS } }

		const [appointmentsTotal, reviewsTotal, quicksignTotal, enbTotal, registryTotal, pendingSc] =
			await Promise.all([
				this.countAppointments(enpIds, input),
				this.countDocumentReviews(enpIds, input),
				this.countQuicksignProjects(enpIds, input),
				this.countEnbAccessRequests(enpIds, input),
				this.countRegistryActs(enpIds, input),
				this.countRegistryActs(enpIds, { ...input, status: "sync_failed" }),
			])

		return {
			assignedEnps,
			metrics: {
				appointments: appointmentsTotal,
				documentReviews: reviewsTotal,
				quicksignProjects: quicksignTotal,
				enbAccessRequests: enbTotal,
				registryActs: registryTotal,
				pendingScSyncs: pendingSc,
			},
		}
	}

	async listAppointments(
		secretaryUserId: string,
		input: SecretaryScopedListInput
	): Promise<Page<SecretaryAppointment>> {
		const assignedEnps = await this.listAssignedEnps(secretaryUserId, input.enpUserId)
		const enpIds = assignedEnps.map(enp => enp.id)
		if (enpIds.length === 0) return emptyPage(input)
		const names = new Map(assignedEnps.map(enp => [enp.id, enp.name]))
		const where = this.appointmentWhere(enpIds, input)
		const [total, rows] = await Promise.all([
			this.countAppointments(enpIds, input),
			this.database
				.select({
					id: appointments.id,
					enpUserId: appointments.enpUserId,
					clientUserId: appointments.clientUserId,
					title: appointments.title,
					status: appointments.status,
					scheduledAt: appointments.scheduledAt,
					durationMinutes: appointments.durationMinutes,
					sessionMode: appointments.sessionMode,
					notarizationType: appointments.notarizationType,
					createdAt: appointments.createdAt,
				})
				.from(appointments)
				.where(where)
				.orderBy(desc(appointments.scheduledAt))
				.limit(input.limit)
				.offset(input.offset),
		])
		const filesByAppointment = await this.appointmentFilesById(rows.map(row => row.id))

		return {
			items: rows.map(row => ({
				...row,
				enpName: names.get(row.enpUserId) ?? "ENP",
				scheduledAt: requiredIso(row.scheduledAt),
				createdAt: requiredIso(row.createdAt),
				files: filesByAppointment.get(row.id) ?? [],
			})),
			total,
			limit: input.limit,
			offset: input.offset,
		}
	}

	async listDocumentReviews(
		secretaryUserId: string,
		input: SecretaryScopedListInput
	): Promise<Page<SecretaryDocumentReview>> {
		const assignedEnps = await this.listAssignedEnps(secretaryUserId, input.enpUserId)
		const enpIds = assignedEnps.map(enp => enp.id)
		if (enpIds.length === 0) return emptyPage(input)
		const names = new Map(assignedEnps.map(enp => [enp.id, enp.name]))
		const where = this.documentReviewWhere(enpIds, input)
		const [total, rows] = await Promise.all([
			this.countDocumentReviews(enpIds, input),
			this.database
				.select({
					id: documentReviewRequests.id,
					enpUserId: documentReviewRequests.enpUserId,
					clientUserId: documentReviewRequests.clientUserId,
					title: documentReviewRequests.title,
					status: documentReviewRequests.status,
					notarizationType: documentReviewRequests.notarizationType,
					sessionMode: documentReviewRequests.sessionMode,
					signingMode: documentReviewRequests.signingMode,
					createdAt: documentReviewRequests.createdAt,
					updatedAt: documentReviewRequests.updatedAt,
				})
				.from(documentReviewRequests)
				.where(where)
				.orderBy(desc(documentReviewRequests.createdAt))
				.limit(input.limit)
				.offset(input.offset),
		])
		const filesByReview = await this.reviewFilesById(rows.map(row => row.id))

		return {
			items: rows.map(row => ({
				...row,
				enpName: row.enpUserId ? (names.get(row.enpUserId) ?? "ENP") : "ENP",
				createdAt: requiredIso(row.createdAt),
				updatedAt: requiredIso(row.updatedAt),
				files: filesByReview.get(row.id) ?? [],
			})),
			total,
			limit: input.limit,
			offset: input.offset,
		}
	}

	async listQuicksignProjects(
		secretaryUserId: string,
		input: SecretaryScopedListInput
	): Promise<Page<SecretaryQuicksignProject>> {
		const assignedEnps = await this.listAssignedEnps(secretaryUserId, input.enpUserId)
		const enpIds = assignedEnps.map(enp => enp.id)
		if (enpIds.length === 0) return emptyPage(input)
		const names = new Map(assignedEnps.map(enp => [enp.id, enp.name]))
		const where = this.quicksignWhere(enpIds, input)
		const [total, rows] = await Promise.all([
			this.countQuicksignProjects(enpIds, input),
			this.database
				.select({
					id: quicksignProjects.id,
					enpUserId: quicksignProjects.enpUserId,
					clientUserId: appointments.clientUserId,
					title: quicksignProjects.title,
					status: quicksignProjects.status,
					signingMode: quicksignProjects.signingMode,
					appointmentId: quicksignProjects.appointmentId,
					documentFileObjectId: quicksignProjects.documentFileObjectId,
					expiresAt: quicksignProjects.expiresAt,
					completedAt: quicksignProjects.completedAt,
					createdAt: quicksignProjects.createdAt,
					updatedAt: quicksignProjects.updatedAt,
				})
				.from(quicksignProjects)
				.leftJoin(appointments, eq(appointments.id, quicksignProjects.appointmentId))
				.where(where)
				.orderBy(desc(quicksignProjects.createdAt))
				.limit(input.limit)
				.offset(input.offset),
		])

		return {
			items: rows.map(row => ({
				...row,
				clientUserId: row.clientUserId ?? null,
				enpName: names.get(row.enpUserId) ?? "ENP",
				expiresAt: toIso(row.expiresAt),
				completedAt: toIso(row.completedAt),
				createdAt: requiredIso(row.createdAt),
				updatedAt: requiredIso(row.updatedAt),
			})),
			total,
			limit: input.limit,
			offset: input.offset,
		}
	}

	async listEnbAccessRequests(
		secretaryUserId: string,
		input: SecretaryScopedListInput
	): Promise<Page<SecretaryEnbAccessRequest>> {
		const assignedEnps = await this.listAssignedEnps(secretaryUserId, input.enpUserId)
		const enpIds = assignedEnps.map(enp => enp.id)
		if (enpIds.length === 0) return emptyPage(input)
		const names = new Map(assignedEnps.map(enp => [enp.id, enp.name]))
		const where = this.enbAccessWhere(enpIds, input)
		const [total, rows] = await Promise.all([
			this.countEnbAccessRequests(enpIds, input),
			this.database
				.select({
					id: enbAccessRequests.id,
					enpUserId: enbAccessRequests.enpUserId,
					registryActId: enbAccessRequests.registryActId,
					requestType: enbAccessRequests.requestType,
					requestMode: enbAccessRequests.requestMode,
					certifiedTrueCopy: enbAccessRequests.certifiedTrueCopy,
					requesterName: enbAccessRequests.requesterName,
					outcome: enbAccessRequests.outcome,
					requestedAt: enbAccessRequests.requestedAt,
					decidedAt: enbAccessRequests.decidedAt,
				})
				.from(enbAccessRequests)
				.where(where)
				.orderBy(desc(enbAccessRequests.requestedAt))
				.limit(input.limit)
				.offset(input.offset),
		])

		return {
			items: rows.map(row => ({
				...row,
				enpName: names.get(row.enpUserId) ?? "ENP",
				requestedAt: requiredIso(row.requestedAt),
				decidedAt: toIso(row.decidedAt),
			})),
			total,
			limit: input.limit,
			offset: input.offset,
		}
	}

	async listRegistryActs(
		secretaryUserId: string,
		input: SecretaryScopedListInput
	): Promise<Page<SecretaryRegistryAct>> {
		const assignedEnps = await this.listAssignedEnps(secretaryUserId, input.enpUserId)
		const enpIds = assignedEnps.map(enp => enp.id)
		if (enpIds.length === 0) return emptyPage(input)
		const names = new Map(assignedEnps.map(enp => [enp.id, enp.name]))
		const where = this.registryWhere(enpIds, input)
		const [total, rows] = await Promise.all([
			this.countRegistryActs(enpIds, input),
			this.database
				.select({
					id: registryActs.id,
					enpUserId: registryActs.enpUserId,
					appointmentId: registryActs.appointmentId,
					actNumber: registryActs.actNumber,
					actType: registryActs.actType,
					title: registryActs.title,
					executedAt: registryActs.executedAt,
					bookNo: registryActs.bookNo,
					pageNo: registryActs.pageNo,
					feePhp: registryActs.feePhp,
					scStatus: registryActs.scStatus,
					entryNumber: registryActs.entryNumber,
					completionStatus: registryActs.completionStatus,
					createdAt: registryActs.createdAt,
				})
				.from(registryActs)
				.where(where)
				.orderBy(desc(registryActs.executedAt))
				.limit(input.limit)
				.offset(input.offset),
		])

		return {
			items: rows.map(row => ({
				...row,
				enpName: names.get(row.enpUserId) ?? "ENP",
				executedAt: requiredIso(row.executedAt),
				createdAt: requiredIso(row.createdAt),
			})),
			total,
			limit: input.limit,
			offset: input.offset,
		}
	}

	async getReports(
		secretaryUserId: string,
		input: SecretaryScopedFilterInput
	): Promise<SecretaryReports> {
		const overview = await this.getOverview(secretaryUserId, input)
		if (overview.assignedEnps.length === 0) {
			return {
				assignedEnps: [],
				metrics: { ...EMPTY_METRICS },
				recentAppointments: [],
				recentRegistryActs: [],
			}
		}
		const listInput = { ...input, limit: 5, offset: 0 }
		const [recentAppointments, recentRegistryActs] = await Promise.all([
			this.listAppointments(secretaryUserId, listInput),
			this.listRegistryActs(secretaryUserId, listInput),
		])
		return {
			assignedEnps: overview.assignedEnps,
			metrics: overview.metrics,
			recentAppointments: recentAppointments.items,
			recentRegistryActs: recentRegistryActs.items,
		}
	}

	private appointmentWhere(
		enpIds: string[],
		input: SecretaryScopedFilterInput & { status?: string }
	): SQL {
		const conditions: SQL[] = [inArray(appointments.enpUserId, enpIds)]
		const statusSql = statusCondition(appointments.status, input.status)
		if (statusSql) conditions.push(statusSql)
		const from = fromYmd(input.from)
		const to = throughYmd(input.to)
		if (from) conditions.push(gte(appointments.scheduledAt, from))
		if (to) conditions.push(lte(appointments.scheduledAt, to))
		return and(...conditions) as SQL
	}

	private documentReviewWhere(
		enpIds: string[],
		input: SecretaryScopedFilterInput & { status?: string }
	): SQL {
		const conditions: SQL[] = [inArray(documentReviewRequests.enpUserId, enpIds)]
		const statusSql = statusCondition(documentReviewRequests.status, input.status)
		if (statusSql) conditions.push(statusSql)
		const from = fromYmd(input.from)
		const to = throughYmd(input.to)
		if (from) conditions.push(gte(documentReviewRequests.createdAt, from))
		if (to) conditions.push(lte(documentReviewRequests.createdAt, to))
		return and(...conditions) as SQL
	}

	private quicksignWhere(enpIds: string[], input: SecretaryScopedFilterInput): SQL {
		const conditions: SQL[] = [inArray(quicksignProjects.enpUserId, enpIds)]
		if ("status" in input && input.status) {
			conditions.push(
				eq(quicksignProjects.status, input.status as typeof quicksignProjects.$inferSelect.status)
			)
		}
		const from = fromYmd(input.from)
		const to = throughYmd(input.to)
		if (from) conditions.push(gte(quicksignProjects.createdAt, from))
		if (to) conditions.push(lte(quicksignProjects.createdAt, to))
		return and(...conditions) as SQL
	}

	private enbAccessWhere(enpIds: string[], input: SecretaryScopedFilterInput): SQL {
		const conditions: SQL[] = [inArray(enbAccessRequests.enpUserId, enpIds)]
		if ("status" in input && input.status) {
			conditions.push(
				eq(enbAccessRequests.outcome, input.status as typeof enbAccessRequests.$inferSelect.outcome)
			)
		}
		const from = fromYmd(input.from)
		const to = throughYmd(input.to)
		if (from) conditions.push(gte(enbAccessRequests.requestedAt, from))
		if (to) conditions.push(lte(enbAccessRequests.requestedAt, to))
		return and(...conditions) as SQL
	}

	private registryWhere(enpIds: string[], input: SecretaryScopedFilterInput): SQL {
		const conditions: SQL[] = [inArray(registryActs.enpUserId, enpIds)]
		if ("status" in input && input.status) {
			conditions.push(
				eq(registryActs.scStatus, input.status as typeof registryActs.$inferSelect.scStatus)
			)
		}
		const from = fromYmd(input.from)
		const to = throughYmd(input.to)
		if (from) conditions.push(gte(registryActs.executedAt, from))
		if (to) conditions.push(lte(registryActs.executedAt, to))
		return and(...conditions) as SQL
	}

	private async appointmentFilesById(
		appointmentIds: string[]
	): Promise<Map<string, SecretaryRequestFile[]>> {
		const filesById = new Map<string, SecretaryRequestFile[]>()
		if (appointmentIds.length === 0) return filesById
		const rows = await this.database
			.select({
				appointmentId: appointmentDocuments.appointmentId,
				fileObjectId: appointmentDocuments.fileObjectId,
				displayName: appointmentDocuments.displayName,
			})
			.from(appointmentDocuments)
			.where(inArray(appointmentDocuments.appointmentId, appointmentIds))
		for (const row of rows) {
			const files = filesById.get(row.appointmentId) ?? []
			files.push({
				fileObjectId: row.fileObjectId,
				displayName: row.displayName?.trim() || "Document",
			})
			filesById.set(row.appointmentId, files)
		}
		return filesById
	}

	private async reviewFilesById(reviewIds: string[]): Promise<Map<string, SecretaryRequestFile[]>> {
		const filesById = new Map<string, SecretaryRequestFile[]>()
		if (reviewIds.length === 0) return filesById
		const rows = await this.database
			.select({
				reviewRequestId: documentReviewRequestFiles.reviewRequestId,
				fileObjectId: documentReviewRequestFiles.fileObjectId,
				displayName: documentReviewRequestFiles.displayName,
			})
			.from(documentReviewRequestFiles)
			.where(inArray(documentReviewRequestFiles.reviewRequestId, reviewIds))
		for (const row of rows) {
			const files = filesById.get(row.reviewRequestId) ?? []
			files.push({
				fileObjectId: row.fileObjectId,
				displayName: row.displayName?.trim() || "Document",
			})
			filesById.set(row.reviewRequestId, files)
		}
		return filesById
	}

	private async countAppointments(
		enpIds: string[],
		input: SecretaryScopedFilterInput
	): Promise<number> {
		const [row] = await this.database
			.select({ total: count() })
			.from(appointments)
			.where(this.appointmentWhere(enpIds, input))
		return Number(row?.total ?? 0)
	}

	private async countDocumentReviews(
		enpIds: string[],
		input: SecretaryScopedFilterInput
	): Promise<number> {
		const [row] = await this.database
			.select({ total: count() })
			.from(documentReviewRequests)
			.where(this.documentReviewWhere(enpIds, input))
		return Number(row?.total ?? 0)
	}

	private async countQuicksignProjects(
		enpIds: string[],
		input: SecretaryScopedFilterInput
	): Promise<number> {
		const [row] = await this.database
			.select({ total: count() })
			.from(quicksignProjects)
			.where(this.quicksignWhere(enpIds, input))
		return Number(row?.total ?? 0)
	}

	private async countEnbAccessRequests(
		enpIds: string[],
		input: SecretaryScopedFilterInput
	): Promise<number> {
		const [row] = await this.database
			.select({ total: count() })
			.from(enbAccessRequests)
			.where(this.enbAccessWhere(enpIds, input))
		return Number(row?.total ?? 0)
	}

	private async countRegistryActs(
		enpIds: string[],
		input: SecretaryScopedFilterInput & { status?: string }
	): Promise<number> {
		const [row] = await this.database
			.select({ total: count() })
			.from(registryActs)
			.where(this.registryWhere(enpIds, input))
		return Number(row?.total ?? 0)
	}
}
