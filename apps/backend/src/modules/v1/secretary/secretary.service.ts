import { Injectable } from "@nestjs/common"
import { and, asc, count, desc, eq, gte, inArray, isNull, lte } from "drizzle-orm"

import type { SecretaryDocumentReviewRow, SecretaryListInput } from "@repo/contracts"
import {
	appointmentDocuments,
	appointments,
	clientProfiles,
	documentReviewRequestFiles,
	documentReviewRequests,
	enbAccessRequests,
	fileObjects,
	quicksignProjects,
	registryActs,
	secretaryEnpAssignments,
	users,
} from "@repo/db/schema"

import { db } from "@/common/database/database.client"

type SecretaryReportsInput = Partial<Pick<SecretaryListInput, "enpUserId" | "from" | "to">>

function parseDate(value: string | undefined): Date | undefined {
	if (!value) return undefined
	const date = new Date(value)
	return Number.isNaN(date.getTime()) ? undefined : date
}

function fullName(
	firstName: string | null | undefined,
	lastName: string | null | undefined
): string {
	return [firstName, lastName].filter(Boolean).join(" ").trim() || "Client"
}

@Injectable()
export class SecretaryService {
	private async assignedEnps(secretaryUserId: string, requestedEnpUserId?: string) {
		const rows = await db
			.select({
				id: users.id,
				name: users.name,
				email: users.email,
			})
			.from(secretaryEnpAssignments)
			.innerJoin(users, eq(users.id, secretaryEnpAssignments.enpUserId))
			.where(
				and(
					eq(secretaryEnpAssignments.secretaryUserId, secretaryUserId),
					isNull(secretaryEnpAssignments.deactivatedAt),
					isNull(users.deletedAt)
				)
			)
			.orderBy(users.name)

		if (!requestedEnpUserId) return rows
		return rows.filter(row => row.id === requestedEnpUserId)
	}

	private async userNames(userIds: string[]) {
		if (userIds.length === 0) return new Map<string, string>()
		const rows = await db
			.select({
				id: users.id,
				name: users.name,
				clientFirstName: clientProfiles.firstName,
				clientLastName: clientProfiles.lastName,
			})
			.from(users)
			.leftJoin(clientProfiles, eq(clientProfiles.userId, users.id))
			.where(inArray(users.id, [...new Set(userIds)]))
		return new Map(
			rows.map(row => [row.id, row.name || fullName(row.clientFirstName, row.clientLastName)])
		)
	}

	private async userEmails(userIds: string[]) {
		if (userIds.length === 0) return new Map<string, string>()
		const rows = await db
			.select({
				id: users.id,
				email: users.email,
			})
			.from(users)
			.where(inArray(users.id, [...new Set(userIds)]))
		return new Map(rows.map(row => [row.id, row.email]))
	}

	private listWhere(
		enpIds: string[],
		// Drizzle column builder metadata differs between timestamp columns with defaults
		// and required business timestamps; this helper only needs runtime SQL operators.
		column: typeof appointments.enpUserId,
		dateColumn: typeof appointments.createdAt | typeof appointments.scheduledAt,
		input: SecretaryListInput
	) {
		const from = parseDate(input.from)
		const to = parseDate(input.to)
		return and(
			inArray(column, enpIds),
			from ? gte(dateColumn, from) : undefined,
			to ? lte(dateColumn, to) : undefined
		)
	}

	private async countWhere(where: ReturnType<typeof and>, table: typeof appointments) {
		const [row] = await db.select({ n: count() }).from(table).where(where)
		return Number(row?.n ?? 0)
	}

	async overview(secretaryUserId: string, requestedEnpUserId?: string) {
		const enps = await this.assignedEnps(secretaryUserId, requestedEnpUserId)
		const enpIds = enps.map(enp => enp.id)
		if (enpIds.length === 0) {
			return {
				assignedEnps: enps,
				metrics: {
					appointments: 0,
					pendingAppointments: 0,
					documentReviews: 0,
					openDocumentReviews: 0,
					quicksignProjects: 0,
					completedQuicksignProjects: 0,
					enbAccessRequests: 0,
					pendingEnbAccessRequests: 0,
					registryActs: 0,
				},
			}
		}

		const [
			appointmentTotal,
			pendingAppointments,
			documentReviewsTotal,
			openDocumentReviews,
			quicksignTotal,
			completedQuicksignProjects,
			enbAccessTotal,
			pendingEnbAccessRequests,
			registryTotal,
		] = await Promise.all([
			this.countWhere(inArray(appointments.enpUserId, enpIds), appointments),
			this.countWhere(
				and(inArray(appointments.enpUserId, enpIds), eq(appointments.status, "pending")),
				appointments
			),
			this.countWhere(
				inArray(documentReviewRequests.enpUserId, enpIds),
				documentReviewRequests as never
			),
			this.countWhere(
				and(
					inArray(documentReviewRequests.enpUserId, enpIds),
					inArray(documentReviewRequests.status, ["open", "pending"])
				),
				documentReviewRequests as never
			),
			this.countWhere(inArray(quicksignProjects.enpUserId, enpIds), quicksignProjects as never),
			this.countWhere(
				and(
					inArray(quicksignProjects.enpUserId, enpIds),
					eq(quicksignProjects.status, "completed")
				),
				quicksignProjects as never
			),
			this.countWhere(inArray(enbAccessRequests.enpUserId, enpIds), enbAccessRequests as never),
			this.countWhere(
				and(inArray(enbAccessRequests.enpUserId, enpIds), eq(enbAccessRequests.outcome, "pending")),
				enbAccessRequests as never
			),
			this.countWhere(inArray(registryActs.enpUserId, enpIds), registryActs as never),
		])

		return {
			assignedEnps: enps,
			metrics: {
				appointments: appointmentTotal,
				pendingAppointments,
				documentReviews: documentReviewsTotal,
				openDocumentReviews,
				quicksignProjects: quicksignTotal,
				completedQuicksignProjects,
				enbAccessRequests: enbAccessTotal,
				pendingEnbAccessRequests,
				registryActs: registryTotal,
			},
		}
	}

	async appointments(secretaryUserId: string, input: SecretaryListInput) {
		const enps = await this.assignedEnps(secretaryUserId, input.enpUserId)
		const enpIds = enps.map(enp => enp.id)
		if (enpIds.length === 0) return []
		const enpNameById = new Map(enps.map(enp => [enp.id, enp.name]))
		const rows = await db
			.select()
			.from(appointments)
			.where(
				and(
					this.listWhere(enpIds, appointments.enpUserId, appointments.scheduledAt, input),
					input.status
						? eq(appointments.status, input.status as typeof appointments.$inferSelect.status)
						: undefined
				)
			)
			.orderBy(desc(appointments.scheduledAt))
			.limit(input.limit)
			.offset(input.offset)
		const clientNames = await this.userNames(rows.map(row => row.clientUserId))
		const filesByAppointment = await this.appointmentFiles(rows.map(row => row.id))
		return rows.map(row => ({
			id: row.id,
			title: row.title,
			enpUserId: row.enpUserId,
			enpName: enpNameById.get(row.enpUserId) ?? "ENP",
			clientUserId: row.clientUserId,
			clientName: clientNames.get(row.clientUserId) ?? "Client",
			status: row.status,
			fileObjectId: filesByAppointment.get(row.id)?.fileObjectId ?? null,
			fileName: filesByAppointment.get(row.id)?.fileName ?? null,
			scheduledAt: row.scheduledAt.toISOString(),
			createdAt: row.createdAt.toISOString(),
		}))
	}

	async documentReviews(secretaryUserId: string, input: SecretaryListInput) {
		const enps = await this.assignedEnps(secretaryUserId, input.enpUserId)
		const enpIds = enps.map(enp => enp.id)
		if (enpIds.length === 0) return []
		const enpNameById = new Map(enps.map(enp => [enp.id, enp.name]))
		const rows = await db
			.select()
			.from(documentReviewRequests)
			.where(
				and(
					inArray(documentReviewRequests.enpUserId, enpIds),
					input.status
						? eq(
								documentReviewRequests.status,
								input.status as typeof documentReviewRequests.$inferSelect.status
							)
						: inArray(documentReviewRequests.status, ["open", "pending"]),
					parseDate(input.from)
						? gte(documentReviewRequests.createdAt, parseDate(input.from)!)
						: undefined,
					parseDate(input.to)
						? lte(documentReviewRequests.createdAt, parseDate(input.to)!)
						: undefined
				)
			)
			.orderBy(desc(documentReviewRequests.createdAt))
			.limit(input.limit)
			.offset(input.offset)
		const clientNames = await this.userNames(rows.map(row => row.clientUserId))
		const clientEmails = await this.userEmails(rows.map(row => row.clientUserId))
		const filesByRequest = await this.documentReviewFiles(rows.map(row => row.id))
		return rows.map(row => ({
			id: row.id,
			clientId: row.clientUserId,
			title: row.title,
			note: row.note,
			enpUserId: row.enpUserId,
			enpId: row.enpUserId,
			enpName: row.enpUserId ? (enpNameById.get(row.enpUserId) ?? "ENP") : null,
			clientUserId: row.clientUserId,
			clientName: clientNames.get(row.clientUserId) ?? "Client",
			clientEmail: clientEmails.get(row.clientUserId),
			notarizationType: row.notarizationType,
			sessionMode: row.sessionMode,
			signingMode: row.signingMode,
			appointmentPurpose: row.appointmentPurpose ?? "notarization",
			status: row.status,
			proposedSlots: Array.isArray(row.proposedSlots) ? row.proposedSlots : [],
			rejectionReason: row.rejectionReason,
			declineReason: row.declineReason,
			quoteSentAt: row.quoteSentAt?.toISOString() ?? null,
			quoteNotes: row.quoteNotes,
			quoteProposedSlots: Array.isArray(row.quoteProposedSlots) ? row.quoteProposedSlots : [],
			quoteScheduledAt: row.quoteScheduledAt?.toISOString() ?? null,
			quoteDurationMinutes: row.quoteDurationMinutes,
			quoteTotalPhp:
				(filesByRequest.get(row.id) ?? []).reduce((sum, file) => sum + (file.feePhp ?? 0), 0) ||
				null,
			quoteAppointmentId: row.quoteAppointmentId,
			approvedAppointmentId: row.approvedAppointmentId,
			approvedPath: row.approvedPath ?? null,
			activeQuicksignProjectId: row.activeQuicksignProjectId ?? null,
			quicksignQueue: null,
			notarizationComplete: false,
			respondedAt: row.respondedAt?.toISOString() ?? null,
			files: filesByRequest.get(row.id) ?? [],
			createdAt: row.createdAt.toISOString(),
			updatedAt: row.updatedAt.toISOString(),
		}))
	}

	private async appointmentFiles(appointmentIds: string[]) {
		if (appointmentIds.length === 0) {
			return new Map<string, { fileObjectId: string; fileName: string | null }>()
		}

		const rows = await db
			.select({
				appointmentId: appointmentDocuments.appointmentId,
				fileObjectId: appointmentDocuments.fileObjectId,
				displayName: appointmentDocuments.displayName,
				mime: fileObjects.mime,
				createdAt: appointmentDocuments.createdAt,
			})
			.from(appointmentDocuments)
			.innerJoin(fileObjects, eq(fileObjects.id, appointmentDocuments.fileObjectId))
			.where(
				and(
					inArray(appointmentDocuments.appointmentId, appointmentIds),
					isNull(fileObjects.deletedAt)
				)
			)
			.orderBy(asc(appointmentDocuments.createdAt))

		const byAppointment = new Map<string, { fileObjectId: string; fileName: string | null }>()
		for (const row of rows) {
			if (byAppointment.has(row.appointmentId)) continue
			byAppointment.set(row.appointmentId, {
				fileObjectId: row.fileObjectId,
				fileName: row.displayName ?? null,
			})
		}
		return byAppointment
	}

	private async documentReviewFiles(reviewRequestIds: string[]) {
		if (reviewRequestIds.length === 0) {
			return new Map<string, SecretaryDocumentReviewRow["files"]>()
		}

		const rows = await db
			.select({
				reviewRequestId: documentReviewRequestFiles.reviewRequestId,
				fileObjectId: documentReviewRequestFiles.fileObjectId,
				displayName: documentReviewRequestFiles.displayName,
				sortOrder: documentReviewRequestFiles.sortOrder,
				notarizationType: documentReviewRequestFiles.notarizationType,
				feePhp: documentReviewRequestFiles.feePhp,
				enpDocumentTypeId: documentReviewRequestFiles.enpDocumentTypeId,
				quicksignProjectId: documentReviewRequestFiles.quicksignProjectId,
				mime: fileObjects.mime,
				sizeBytes: fileObjects.sizeBytes,
				createdAt: documentReviewRequestFiles.createdAt,
			})
			.from(documentReviewRequestFiles)
			.innerJoin(fileObjects, eq(fileObjects.id, documentReviewRequestFiles.fileObjectId))
			.where(inArray(documentReviewRequestFiles.reviewRequestId, reviewRequestIds))
			.orderBy(asc(documentReviewRequestFiles.sortOrder), asc(documentReviewRequestFiles.createdAt))

		const byRequest = new Map<string, SecretaryDocumentReviewRow["files"]>()
		for (const row of rows) {
			const files = byRequest.get(row.reviewRequestId) ?? []
			const sizeBytes =
				typeof row.sizeBytes === "number" && Number.isFinite(row.sizeBytes) && row.sizeBytes >= 0
					? Math.floor(row.sizeBytes)
					: 0
			files.push({
				fileObjectId: row.fileObjectId,
				displayName: row.displayName ?? null,
				mimeType: row.mime ?? "application/octet-stream",
				sizeBytes,
				sortOrder: row.sortOrder ?? 0,
				notarizationType: row.notarizationType ?? null,
				feePhp: typeof row.feePhp === "number" ? Math.floor(row.feePhp) : null,
				enpDocumentTypeId: row.enpDocumentTypeId ?? null,
				quicksignProjectId: row.quicksignProjectId ?? null,
				createdAt: row.createdAt.toISOString(),
			})
			byRequest.set(row.reviewRequestId, files)
		}
		return byRequest
	}

	async quicksign(secretaryUserId: string, input: SecretaryListInput) {
		const enps = await this.assignedEnps(secretaryUserId, input.enpUserId)
		const enpIds = enps.map(enp => enp.id)
		if (enpIds.length === 0) return []
		const enpNameById = new Map(enps.map(enp => [enp.id, enp.name]))
		const rows = await db
			.select({
				id: quicksignProjects.id,
				title: quicksignProjects.title,
				enpUserId: quicksignProjects.enpUserId,
				status: quicksignProjects.status,
				signingMode: quicksignProjects.signingMode,
				appointmentId: quicksignProjects.appointmentId,
				documentFileObjectId: quicksignProjects.documentFileObjectId,
				completedAt: quicksignProjects.completedAt,
				createdAt: quicksignProjects.createdAt,
				clientUserId: appointments.clientUserId,
			})
			.from(quicksignProjects)
			.leftJoin(appointments, eq(appointments.id, quicksignProjects.appointmentId))
			.where(
				and(
					inArray(quicksignProjects.enpUserId, enpIds),
					input.status
						? eq(
								quicksignProjects.status,
								input.status as typeof quicksignProjects.$inferSelect.status
							)
						: undefined,
					parseDate(input.from)
						? gte(quicksignProjects.createdAt, parseDate(input.from)!)
						: undefined,
					parseDate(input.to) ? lte(quicksignProjects.createdAt, parseDate(input.to)!) : undefined
				)
			)
			.orderBy(desc(quicksignProjects.createdAt))
			.limit(input.limit)
			.offset(input.offset)
		const clientNames = await this.userNames(
			rows.map(row => row.clientUserId).filter((id): id is string => Boolean(id))
		)
		return rows.map(row => ({
			id: row.id,
			title: row.title,
			enpUserId: row.enpUserId,
			enpName: enpNameById.get(row.enpUserId) ?? "ENP",
			clientUserId: row.clientUserId ?? null,
			clientName: row.clientUserId ? (clientNames.get(row.clientUserId) ?? "Client") : null,
			status: row.status,
			signingMode: row.signingMode,
			appointmentId: row.appointmentId ?? null,
			documentFileObjectId: row.documentFileObjectId,
			documentName: row.title,
			completedAt: row.completedAt?.toISOString() ?? null,
			createdAt: row.createdAt.toISOString(),
		}))
	}

	async enbAccess(secretaryUserId: string, input: SecretaryListInput) {
		const enps = await this.assignedEnps(secretaryUserId, input.enpUserId)
		const enpIds = enps.map(enp => enp.id)
		if (enpIds.length === 0) return []
		const enpNameById = new Map(enps.map(enp => [enp.id, enp.name]))
		const rows = await db
			.select()
			.from(enbAccessRequests)
			.where(
				and(
					inArray(enbAccessRequests.enpUserId, enpIds),
					input.status
						? eq(
								enbAccessRequests.outcome,
								input.status as typeof enbAccessRequests.$inferSelect.outcome
							)
						: undefined,
					parseDate(input.from)
						? gte(enbAccessRequests.requestedAt, parseDate(input.from)!)
						: undefined,
					parseDate(input.to) ? lte(enbAccessRequests.requestedAt, parseDate(input.to)!) : undefined
				)
			)
			.orderBy(desc(enbAccessRequests.requestedAt))
			.limit(input.limit)
			.offset(input.offset)
		return rows.map(row => ({
			id: row.id,
			enpUserId: row.enpUserId,
			enpName: enpNameById.get(row.enpUserId) ?? "ENP",
			requesterUserId: row.requesterUserId ?? null,
			requesterName: row.requesterName,
			requestType: row.requestType,
			certifiedTrueCopy: row.certifiedTrueCopy,
			outcome: row.outcome,
			requestedAt: row.requestedAt.toISOString(),
		}))
	}

	async registry(secretaryUserId: string, input: SecretaryListInput) {
		const enps = await this.assignedEnps(secretaryUserId, input.enpUserId)
		const enpIds = enps.map(enp => enp.id)
		if (enpIds.length === 0) return []
		const enpNameById = new Map(enps.map(enp => [enp.id, enp.name]))
		const rows = await db
			.select()
			.from(registryActs)
			.where(
				and(
					inArray(registryActs.enpUserId, enpIds),
					input.status
						? eq(registryActs.scStatus, input.status as typeof registryActs.$inferSelect.scStatus)
						: undefined,
					parseDate(input.from) ? gte(registryActs.executedAt, parseDate(input.from)!) : undefined,
					parseDate(input.to) ? lte(registryActs.executedAt, parseDate(input.to)!) : undefined
				)
			)
			.orderBy(desc(registryActs.executedAt))
			.limit(input.limit)
			.offset(input.offset)
		return rows.map(row => ({
			id: row.id,
			enpUserId: row.enpUserId,
			enpName: enpNameById.get(row.enpUserId) ?? "ENP",
			actNumber: row.actNumber,
			entryNumber: row.entryNumber ?? null,
			actType: row.actType,
			title: row.title,
			scStatus: row.scStatus,
			executedAt: row.executedAt.toISOString(),
			createdAt: row.createdAt.toISOString(),
		}))
	}

	async reports(secretaryUserId: string, input: SecretaryReportsInput) {
		const enps = await this.assignedEnps(secretaryUserId, input.enpUserId)
		const enpIds = enps.map(enp => enp.id)
		if (enpIds.length === 0) return { volumeByEnp: [], statusCounts: [] }

		const volumeByEnp = []
		for (const enp of enps) {
			const [appointmentsRow] = await db
				.select({ n: count() })
				.from(appointments)
				.where(eq(appointments.enpUserId, enp.id))
			const [reviewRow] = await db
				.select({ n: count() })
				.from(documentReviewRequests)
				.where(eq(documentReviewRequests.enpUserId, enp.id))
			const [quicksignRow] = await db
				.select({ n: count() })
				.from(quicksignProjects)
				.where(eq(quicksignProjects.enpUserId, enp.id))
			const [registryRow] = await db
				.select({ n: count() })
				.from(registryActs)
				.where(eq(registryActs.enpUserId, enp.id))
			const [enbRow] = await db
				.select({ n: count() })
				.from(enbAccessRequests)
				.where(eq(enbAccessRequests.enpUserId, enp.id))
			volumeByEnp.push({
				enpUserId: enp.id,
				enpName: enp.name,
				appointments: Number(appointmentsRow?.n ?? 0),
				documentReviews: Number(reviewRow?.n ?? 0),
				quicksignProjects: Number(quicksignRow?.n ?? 0),
				registryActs: Number(registryRow?.n ?? 0),
				enbAccessRequests: Number(enbRow?.n ?? 0),
			})
		}

		const [appointmentStatuses, reviewStatuses, quicksignStatuses, enbStatuses, registryStatuses] =
			await Promise.all([
				db
					.select({ status: appointments.status, n: count() })
					.from(appointments)
					.where(inArray(appointments.enpUserId, enpIds))
					.groupBy(appointments.status),
				db
					.select({ status: documentReviewRequests.status, n: count() })
					.from(documentReviewRequests)
					.where(inArray(documentReviewRequests.enpUserId, enpIds))
					.groupBy(documentReviewRequests.status),
				db
					.select({ status: quicksignProjects.status, n: count() })
					.from(quicksignProjects)
					.where(inArray(quicksignProjects.enpUserId, enpIds))
					.groupBy(quicksignProjects.status),
				db
					.select({ status: enbAccessRequests.outcome, n: count() })
					.from(enbAccessRequests)
					.where(inArray(enbAccessRequests.enpUserId, enpIds))
					.groupBy(enbAccessRequests.outcome),
				db
					.select({ status: registryActs.scStatus, n: count() })
					.from(registryActs)
					.where(inArray(registryActs.enpUserId, enpIds))
					.groupBy(registryActs.scStatus),
			])

		return {
			volumeByEnp,
			statusCounts: [
				...appointmentStatuses.map(row => ({
					group: "Appointments",
					status: row.status,
					count: Number(row.n),
				})),
				...reviewStatuses.map(row => ({
					group: "Document reviews",
					status: row.status,
					count: Number(row.n),
				})),
				...quicksignStatuses.map(row => ({
					group: "QuickSign",
					status: row.status,
					count: Number(row.n),
				})),
				...enbStatuses.map(row => ({
					group: "ENB access",
					status: row.status,
					count: Number(row.n),
				})),
				...registryStatuses.map(row => ({
					group: "Registry",
					status: row.status,
					count: Number(row.n),
				})),
			],
		}
	}
}
