import {
	BadRequestException,
	ConflictException,
	ForbiddenException,
	Injectable,
	NotFoundException,
} from "@nestjs/common"
import {
	and,
	count,
	desc,
	eq,
	gte,
	ilike,
	inArray,
	isNotNull,
	isNull,
	lte,
	ne,
	or,
	sql,
	type SQL,
} from "drizzle-orm"

import type {
	AppointmentReassignmentProposal,
	CreateSecretaryDocumentReviewInput,
	CreateSecretaryReassignmentProposalInput,
	GetMyEnpAvailabilityInput,
	GetMyEnpAvailabilityResult,
	SecretaryAppointment,
	SecretaryAssignedEnp,
	SecretaryCancelledAppointment,
	SecretaryDocumentReview,
	SecretaryEnbAccessRequest,
	SecretaryFirmClient,
	SecretaryFirmClientsInput,
	SecretaryOverview,
	SecretaryOverviewMetrics,
	SecretaryQuicksignProject,
	SecretaryReassignment,
	SecretaryReassignmentCandidate,
	SecretaryRegistryAct,
	SecretaryReports,
	SecretaryRequestFile,
	SecretaryScopedFilterInput,
	SecretaryScopedListInput,
	UpdateMyEnpAvailability,
} from "@repo/contracts"
import {
	appointmentDocuments,
	appointmentReassignmentProposals,
	appointments,
	clientProfiles,
	clientTokenLedger,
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
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import {
	readEnpAvailabilityRecord,
	writeEnpAvailabilityRecord,
} from "@/modules/v1/appointments/lib/enp-availability-record"
import { DocumentReviewRequestsService } from "@/modules/v1/document-review-requests/document-review-requests.service"
import { EventsService } from "@/modules/v1/events/events.service"
import { enpInSecretaryOrg, enpInSubOrg } from "@/modules/v1/secretary/lib/enp-in-secretary-org"
import { parseSecretaryStatusFilter } from "@/modules/v1/secretary/lib/secretary-status-filter"
import { reassignedJobStamp } from "@/modules/v1/sub-orgs/lib/firm-scope"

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

const OVERVIEW_DATE_LABELS = {
	appointments: "Scheduled on selected date",
	documentReviews: "Created on selected date",
	enbAccessRequests: "Requested on selected date",
	registryActs: "Executed on selected date",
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

	constructor(
		private readonly events: EventsService,
		private readonly documentReviews: DocumentReviewRequestsService
	) {}

	async listAssignedEnps(
		secretaryUserId: string,
		requestedEnpUserId?: string
	): Promise<SecretaryAssignedEnp[]> {
		const rows = await this.database
			.select({
				id: users.id,
				name: users.name,
				email: users.email,
				subOrgId: enpProfiles.subOrgId,
				subOrgJoinedAt: enpProfiles.subOrgJoinedAt,
				assignmentId: secretarySubOrgMemberships.id,
				assignedAt: secretarySubOrgMemberships.createdAt,
			})
			.from(secretarySubOrgMemberships)
			.innerJoin(enpProfiles, enpInSecretaryOrg())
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

	async getEnpAvailability(
		secretaryUserId: string,
		input: GetMyEnpAvailabilityInput & { enpUserId: string }
	): Promise<GetMyEnpAvailabilityResult> {
		await this.assertEnpInSubOrg(secretaryUserId, input.enpUserId)
		if (input.toDate < input.fromDate) {
			throw new BadRequestException("toDate must be on or after fromDate")
		}
		const result = await readEnpAvailabilityRecord({
			enpUserId: input.enpUserId,
			fromDate: input.fromDate,
			toDate: input.toDate,
		})
		if (!result) throw new NotFoundException("ENP not found")
		return result
	}

	async updateEnpAvailability(
		secretaryUserId: string,
		input: UpdateMyEnpAvailability & { enpUserId: string }
	): Promise<GetMyEnpAvailabilityResult> {
		await this.assertEnpInSubOrg(secretaryUserId, input.enpUserId)
		const { enpUserId, ...patch } = input
		const result = await writeEnpAvailabilityRecord({ enpUserId, patch })
		if (!result) throw new NotFoundException("ENP not found")
		return result
	}

	private async assertEnpInSubOrg(secretaryUserId: string, enpUserId: string): Promise<void> {
		const assigned = await this.listAssignedEnps(secretaryUserId, enpUserId)
		if (assigned.length === 0) {
			throw new ForbiddenException("That ENP is not in your sub-organization.")
		}
	}

	async listFirmClients(
		secretaryUserId: string,
		input: SecretaryFirmClientsInput
	): Promise<SecretaryFirmClient[]> {
		const memberships = await this.database
			.selectDistinct({ subOrgId: secretarySubOrgMemberships.subOrgId })
			.from(secretarySubOrgMemberships)
			.where(eq(secretarySubOrgMemberships.secretaryUserId, secretaryUserId))
		const subOrgIds = memberships.map(row => row.subOrgId)
		if (subOrgIds.length === 0) return []

		const query = input.q?.trim() ?? ""
		const pattern = query ? `%${query}%` : null
		const search = pattern
			? or(
					ilike(users.name, pattern),
					ilike(users.email, pattern),
					ilike(clientProfiles.firstName, pattern),
					ilike(clientProfiles.lastName, pattern),
					sql`trim(coalesce(${clientProfiles.firstName}, '') || ' ' || coalesce(${clientProfiles.lastName}, '')) ilike ${pattern}`
				)
			: undefined

		const rows = await this.database
			.select({
				id: users.id,
				name: users.name,
				email: users.email,
				firstName: clientProfiles.firstName,
				lastName: clientProfiles.lastName,
			})
			.from(clientProfiles)
			.innerJoin(users, eq(users.id, clientProfiles.userId))
			.where(and(inArray(clientProfiles.firmSubOrgId, subOrgIds), isNull(users.deletedAt), search))
			.orderBy(users.name)
			.limit(input.limit)

		return rows.map(row => {
			const profileName = [row.firstName, row.lastName].filter(Boolean).join(" ").trim()
			return {
				id: row.id,
				name: profileName || row.name || row.email,
				email: row.email,
			}
		})
	}

	async createDocumentReview(
		ctx: QlegalSessionContext | null,
		secretaryUserId: string,
		input: CreateSecretaryDocumentReviewInput
	): Promise<SecretaryDocumentReview> {
		const created = await this.documentReviews.createOnBehalfOfClient(ctx, {
			...input,
			hybridParticipants: [],
			enpId: input.enpId,
			clientUserId: input.clientUserId,
		})
		const assignedEnps = await this.listAssignedEnps(secretaryUserId, created.enpId ?? undefined)
		const enpName = assignedEnps[0]?.name ?? "ENP"
		const filesByReview = await this.reviewFilesById([created.id])
		return {
			id: created.id,
			enpUserId: created.enpId,
			enpName,
			clientUserId: created.clientId,
			title: created.title,
			status: created.status,
			notarizationType: created.notarizationType,
			sessionMode: created.sessionMode,
			signingMode: created.signingMode,
			quoteAppointmentId: created.quoteAppointmentId ?? null,
			files: filesByReview.get(created.id) ?? [],
			createdAt: created.createdAt,
			updatedAt: created.updatedAt,
		}
	}

	async getOverview(
		secretaryUserId: string,
		input: SecretaryScopedFilterInput
	): Promise<SecretaryOverview> {
		const assignedEnps = await this.listAssignedEnps(secretaryUserId, input.enpUserId)
		const enpIds = assignedEnps.map(enp => enp.id)
		if (enpIds.length === 0) {
			return {
				selectedDate: this.selectedDateFromInput(input),
				dateLabels: OVERVIEW_DATE_LABELS,
				assignedEnps: [],
				metrics: { ...EMPTY_METRICS },
				currentAppointments: [],
				upcomingAppointments: [],
				actionQueue: {
					needsQuote: 0,
					quoteSent: 0,
					needsReassignment: 0,
					awaitingClientReassignment: 0,
					pendingEnbAccess: 0,
					pendingScSyncs: 0,
				},
				enpWorkload: [],
			}
		}

		const [appointmentsTotal, reviewsTotal, quicksignTotal, enbTotal, registryTotal, pendingSc] =
			await Promise.all([
				this.countAppointments(enpIds, input),
				this.countDocumentReviews(enpIds, input),
				this.countQuicksignProjects(enpIds, input),
				this.countEnbAccessRequests(enpIds, input),
				this.countRegistryActs(enpIds, input),
				this.countRegistryActs(enpIds, { ...input, status: "sync_failed" }),
			])
		const listInput = this.overviewListInput(input)
		const [
			overviewAppointments,
			needsQuote,
			quoteSent,
			pendingEnbAccess,
			cancelledStats,
			documentReviewsByEnp,
			appointmentsByEnp,
			inSessionByEnp,
		] = await Promise.all([
			this.listOverviewAppointments(enpIds, assignedEnps, listInput),
			this.countDocumentReviews(enpIds, { ...input, status: "pending" }),
			this.countDocumentReviews(enpIds, { ...input, status: "quote_sent" }),
			this.countEnbAccessRequests(enpIds, { ...input, status: "pending" }),
			this.overviewCancelledStats(enpIds, input),
			this.documentReviewCountsByEnp(assignedEnps, input),
			this.appointmentCountsByEnp(assignedEnps, input),
			this.appointmentCountsByEnp(assignedEnps, { ...input, status: "in_session" }),
		])

		const { currentAppointments, upcomingAppointments } =
			this.splitOverviewAppointments(overviewAppointments)

		return {
			selectedDate: this.selectedDateFromInput(input),
			dateLabels: OVERVIEW_DATE_LABELS,
			assignedEnps,
			metrics: {
				appointments: appointmentsTotal,
				documentReviews: reviewsTotal,
				quicksignProjects: quicksignTotal,
				enbAccessRequests: enbTotal,
				registryActs: registryTotal,
				pendingScSyncs: pendingSc,
			},
			currentAppointments,
			upcomingAppointments,
			actionQueue: {
				needsQuote,
				quoteSent,
				needsReassignment: cancelledStats.needsReassignment,
				awaitingClientReassignment: cancelledStats.awaitingClientReassignment,
				pendingEnbAccess,
				pendingScSyncs: pendingSc,
			},
			enpWorkload: assignedEnps.map(enp => ({
				enpUserId: enp.id,
				enpName: enp.name,
				appointments: appointmentsByEnp.get(enp.id) ?? 0,
				inSession: inSessionByEnp.get(enp.id) ?? 0,
				documentReviews: documentReviewsByEnp.get(enp.id) ?? 0,
				needsReassignment: cancelledStats.totalByEnp.get(enp.id) ?? 0,
			})),
		}
	}

	private selectedDateFromInput(input: SecretaryScopedFilterInput): string {
		return input.from ?? input.to ?? new Date().toISOString().slice(0, 10)
	}

	private overviewListInput(input: SecretaryScopedFilterInput): SecretaryScopedListInput {
		return {
			...input,
			limit: 100,
			offset: 0,
		}
	}

	private splitOverviewAppointments(rows: SecretaryAppointment[]): {
		currentAppointments: SecretaryAppointment[]
		upcomingAppointments: SecretaryAppointment[]
	} {
		const currentAppointments = rows
			.filter(row => row.status === "in_session")
			.sort((a, b) => new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime())
		const upcomingAppointments = rows
			.filter(row => row.status === "confirmed")
			.sort((a, b) => new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime())
			.slice(0, 12)
		return { currentAppointments, upcomingAppointments }
	}

	private async listOverviewAppointments(
		enpIds: string[],
		assignedEnps: SecretaryAssignedEnp[],
		input: SecretaryScopedListInput
	): Promise<SecretaryAppointment[]> {
		const names = new Map(assignedEnps.map(enp => [enp.id, enp.name]))
		const selection = {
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
		}
		const [currentRows, upcomingRows] = await Promise.all([
			this.database
				.select(selection)
				.from(appointments)
				.where(this.appointmentWhere(enpIds, { ...input, status: "in_session" }))
				.orderBy(appointments.scheduledAt),
			this.database
				.select(selection)
				.from(appointments)
				.where(this.appointmentWhere(enpIds, { ...input, status: "confirmed" }))
				.orderBy(appointments.scheduledAt)
				.limit(12),
		])
		const rows = [...currentRows, ...upcomingRows]
		const filesByAppointment = await this.appointmentFilesById(rows.map(row => row.id))

		return rows.map(row => ({
			...row,
			enpName: names.get(row.enpUserId) ?? "ENP",
			scheduledAt: requiredIso(row.scheduledAt),
			createdAt: requiredIso(row.createdAt),
			files: filesByAppointment.get(row.id) ?? [],
		}))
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

	async listCancelledAppointments(
		secretaryUserId: string,
		input: SecretaryScopedListInput
	): Promise<Page<SecretaryCancelledAppointment>> {
		const assignedEnps = await this.listAssignedEnps(secretaryUserId, input.enpUserId)
		const enpIds = assignedEnps.map(enp => enp.id)
		if (enpIds.length === 0) return emptyPage(input)
		const names = new Map(assignedEnps.map(enp => [enp.id, enp.name]))
		const where = this.cancelledAppointmentWhere(enpIds, input)
		const [total, rows] = await Promise.all([
			this.countCancelledAppointments(enpIds, input),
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
					cancelledBy: appointments.cancelledBy,
					cancelReasonCode: appointments.cancelReasonCode,
					declineReason: appointments.declineReason,
					reassignmentClosedAt: appointments.reassignmentClosedAt,
					quoteSentAt: appointments.quoteSentAt,
					bookingPaymentMethod: appointments.bookingPaymentMethod,
					createdAt: appointments.createdAt,
				})
				.from(appointments)
				.where(where)
				.orderBy(desc(appointments.updatedAt))
				.limit(input.limit)
				.offset(input.offset),
		])
		const ids = rows.map(row => row.id)
		const [filesByAppointment, proposalMap, creditMap, quoteTotals] = await Promise.all([
			this.appointmentFilesById(ids),
			this.activeProposalMap(ids),
			this.cancelCreditPhpByAppointmentId(ids),
			this.appointmentQuoteTotalsById(ids),
		])
		const replacementStatusMap = await this.replacementAppointmentStatusMap(proposalMap.values())

		return {
			items: rows.map(row => ({
				...this.shapeCancelledAppointment({
					row,
					enpName: names.get(row.enpUserId) ?? "ENP",
					files: filesByAppointment.get(row.id) ?? [],
					proposal: proposalMap.get(row.id) ?? null,
					replacementStatusMap,
					quoteTotalPhp: row.quoteSentAt ? (quoteTotals.get(row.id) ?? 0) : null,
					releasedPaymentCreditPhp: creditMap.get(row.id) ?? null,
				}),
			})),
			total,
			limit: input.limit,
			offset: input.offset,
		}
	}

	async listAppointmentReassignments(
		secretaryUserId: string,
		input: SecretaryScopedListInput
	): Promise<Page<SecretaryReassignment>> {
		const assignedEnps = await this.listAssignedEnps(secretaryUserId, input.enpUserId)
		const enpIds = assignedEnps.map(enp => enp.id)
		if (!enpIds.length) return emptyPage(input)

		const proposalRows = await this.database
			.select()
			.from(appointmentReassignmentProposals)
			.where(
				and(
					inArray(
						appointmentReassignmentProposals.status,
						input.status === "denied" ? ["denied"] : ["pending", "accepted"]
					),
					or(
						inArray(appointmentReassignmentProposals.originalEnpUserId, enpIds),
						inArray(appointmentReassignmentProposals.proposedEnpUserId, enpIds)
					) as SQL
				)
			)
			.orderBy(desc(appointmentReassignmentProposals.updatedAt))

		if (!proposalRows.length) return emptyPage(input)

		const sourceIds = proposalRows.map(row => row.appointmentId)
		const replacementIds = proposalRows
			.map(row => row.acceptedReplacementAppointmentId)
			.filter(Boolean) as string[]
		const [sourceRows, replacementRows] = await Promise.all([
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
					cancelledBy: appointments.cancelledBy,
					cancelReasonCode: appointments.cancelReasonCode,
					declineReason: appointments.declineReason,
					reassignmentClosedAt: appointments.reassignmentClosedAt,
					quoteSentAt: appointments.quoteSentAt,
					bookingPaymentMethod: appointments.bookingPaymentMethod,
					createdAt: appointments.createdAt,
				})
				.from(appointments)
				.where(inArray(appointments.id, sourceIds)),
			replacementIds.length
				? this.database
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
						.where(inArray(appointments.id, replacementIds))
				: [],
		])

		const sourceById = new Map(sourceRows.map(row => [row.id, row]))
		const replacementById = new Map(replacementRows.map(row => [row.id, row]))
		const allUserIds = [
			...new Set(
				proposalRows
					.flatMap(row => [row.originalEnpUserId, row.proposedEnpUserId])
					.concat(
						sourceRows.flatMap(row => [row.enpUserId, row.clientUserId]),
						replacementRows.flatMap(row => [row.enpUserId, row.clientUserId])
					)
			),
		]
		const nameRows = await this.database
			.select({ id: users.id, name: users.name })
			.from(users)
			.where(inArray(users.id, allUserIds))
		const names = new Map(nameRows.map(row => [row.id, row.name]))
		const filesByAppointment = await this.appointmentFilesById([
			...sourceRows.map(row => row.id),
			...replacementRows.map(row => row.id),
		])
		const [creditMap, quoteTotals] = await Promise.all([
			this.cancelCreditPhpByAppointmentId(sourceRows.map(row => row.id)),
			this.appointmentQuoteTotalsById(sourceRows.map(row => row.id)),
		])

		const items = proposalRows.flatMap(row => {
			const source = sourceById.get(row.appointmentId)
			if (!source || source.status !== "cancelled" || source.cancelledBy !== "enp") return []
			const scheduledMs = new Date(source.scheduledAt).getTime()
			const from = fromYmd(input.from)?.getTime()
			const to = throughYmd(input.to)?.getTime()
			if ((from !== undefined && scheduledMs < from) || (to !== undefined && scheduledMs > to)) {
				return []
			}
			const proposal = this.shapeReassignmentProposal(row, names)
			const sourceAppointment = this.shapeCancelledAppointment({
				row: source,
				enpName: names.get(source.enpUserId) ?? "ENP",
				files: filesByAppointment.get(source.id) ?? [],
				proposal,
				replacementStatusMap: new Map(),
				quoteTotalPhp: source.quoteSentAt ? (quoteTotals.get(source.id) ?? 0) : null,
				releasedPaymentCreditPhp: creditMap.get(source.id) ?? null,
			})
			const replacement = row.acceptedReplacementAppointmentId
				? replacementById.get(row.acceptedReplacementAppointmentId)
				: undefined
			return [
				{
					proposal,
					sourceAppointment,
					replacementAppointment: replacement
						? {
								id: replacement.id,
								enpUserId: replacement.enpUserId,
								enpName: names.get(replacement.enpUserId) ?? "ENP",
								clientUserId: replacement.clientUserId,
								title: replacement.title,
								status: replacement.status,
								scheduledAt: requiredIso(replacement.scheduledAt),
								durationMinutes: replacement.durationMinutes,
								sessionMode: replacement.sessionMode,
								notarizationType: replacement.notarizationType,
								files: filesByAppointment.get(replacement.id) ?? [],
								createdAt: requiredIso(replacement.createdAt),
							}
						: null,
				},
			] satisfies SecretaryReassignment[]
		})

		return {
			items: items.slice(input.offset, input.offset + input.limit),
			total: items.length,
			limit: input.limit,
			offset: input.offset,
		}
	}

	private shapeCancelledAppointment(input: {
		row: {
			id: string
			enpUserId: string
			clientUserId: string
			title: string
			status: (typeof appointments.$inferSelect)["status"]
			scheduledAt: Date | string
			durationMinutes: number
			sessionMode: (typeof appointments.$inferSelect)["sessionMode"]
			notarizationType: string
			cancelledBy: (typeof appointments.$inferSelect)["cancelledBy"]
			cancelReasonCode: string | null
			declineReason: string | null
			reassignmentClosedAt: Date | string | null
			bookingPaymentMethod: (typeof appointments.$inferSelect)["bookingPaymentMethod"]
			createdAt: Date | string
		}
		enpName: string
		files: SecretaryRequestFile[]
		proposal: AppointmentReassignmentProposal | null
		replacementStatusMap: Map<string, (typeof appointments.$inferSelect)["status"]>
		quoteTotalPhp: number | null
		releasedPaymentCreditPhp: number | null
	}): SecretaryCancelledAppointment {
		const row = input.row
		const replacementId = input.proposal?.acceptedReplacementAppointmentId
		return {
			id: row.id,
			enpUserId: row.enpUserId,
			enpName: input.enpName,
			clientUserId: row.clientUserId,
			title: row.title,
			status: row.status,
			scheduledAt: requiredIso(row.scheduledAt),
			durationMinutes: row.durationMinutes,
			sessionMode: row.sessionMode,
			notarizationType: row.notarizationType,
			files: input.files,
			createdAt: requiredIso(row.createdAt),
			cancelledBy: row.cancelledBy ?? null,
			cancelReasonCode: row.cancelReasonCode ?? null,
			declineReason: row.declineReason ?? null,
			reassignmentClosedAt: toIso(row.reassignmentClosedAt),
			quoteTotalPhp: input.quoteTotalPhp,
			bookingPaymentMethod: row.bookingPaymentMethod ?? null,
			releasedPaymentCreditPhp: input.releasedPaymentCreditPhp,
			activeReassignmentProposal: input.proposal,
			replacementAppointmentStatus: replacementId
				? (input.replacementStatusMap.get(replacementId) ?? null)
				: null,
		}
	}

	async listReassignmentCandidates(
		secretaryUserId: string,
		appointmentId: string
	): Promise<SecretaryReassignmentCandidate[]> {
		const appointment = await this.loadSecretaryCancelledAppointment(secretaryUserId, appointmentId)
		const [originalProfile] = await this.database
			.select({ subOrgId: enpProfiles.subOrgId, firmSubOrgId: enpProfiles.firmSubOrgId })
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, appointment.enpUserId))
			.limit(1)
		const poolSubOrgId = originalProfile?.firmSubOrgId ?? originalProfile?.subOrgId
		if (!poolSubOrgId) return []

		const rows = await this.database
			.select({
				id: users.id,
				name: users.name,
				email: users.email,
				subOrgId: enpProfiles.subOrgId,
			})
			.from(enpProfiles)
			.innerJoin(users, eq(users.id, enpProfiles.userId))
			.where(
				and(
					enpInSubOrg(poolSubOrgId),
					ne(enpProfiles.userId, appointment.enpUserId),
					isNull(users.deletedAt)
				)
			)
			.orderBy(users.name)

		const counts = await this.activeAppointmentCounts(rows.map(row => row.id))
		return rows
			.filter(row => row.subOrgId)
			.map(row => ({
				id: row.id,
				name: row.name,
				email: row.email,
				subOrgId: row.subOrgId!,
				activeAppointmentCount: counts.get(row.id) ?? 0,
			}))
	}

	async createReassignmentProposal(
		secretaryUserId: string,
		input: CreateSecretaryReassignmentProposalInput
	): Promise<SecretaryCancelledAppointment> {
		const appointment = await this.loadSecretaryCancelledAppointment(
			secretaryUserId,
			input.appointmentId
		)
		if (input.proposedEnpUserId === appointment.enpUserId) {
			throw new BadRequestException("Choose a different ENP for reassignment")
		}

		const candidates = await this.listReassignmentCandidates(secretaryUserId, appointment.id)
		if (!candidates.some(candidate => candidate.id === input.proposedEnpUserId)) {
			throw new ForbiddenException(
				"Replacement ENP must belong to the same secretary sub-organization"
			)
		}
		// T-014 L-c: the client must be able to pair with the proposed ENP (same rule as accept), so
		// a client is never asked to approve a change that accept would refuse.
		const [job] = await this.database
			.select({
				clientUserId: appointments.clientUserId,
				workspaceSubOrgId: appointments.workspaceSubOrgId,
				pairingBasis: appointments.pairingBasis,
				enpFirmSubOrgId: appointments.enpFirmSubOrgId,
			})
			.from(appointments)
			.where(eq(appointments.id, appointment.id))
			.limit(1)
		if (job) await reassignedJobStamp(input.proposedEnpUserId, job)

		const [existing] = await this.database
			.select({ id: appointmentReassignmentProposals.id })
			.from(appointmentReassignmentProposals)
			.where(
				and(
					eq(appointmentReassignmentProposals.appointmentId, appointment.id),
					eq(appointmentReassignmentProposals.status, "pending")
				)
			)
			.limit(1)
		if (existing) {
			throw new ConflictException("This appointment already has a pending ENP change request")
		}

		const [proposal] = await this.database
			.insert(appointmentReassignmentProposals)
			.values({
				appointmentId: appointment.id,
				originalEnpUserId: appointment.enpUserId,
				proposedEnpUserId: input.proposedEnpUserId,
				requestedByUserId: secretaryUserId,
				secretaryNote: input.secretaryNote?.trim() || null,
				updatedAt: new Date(),
			})
			.returning()

		this.events.emitToUser(appointment.clientUserId, "appointment-reassignment:requested", {
			appointmentId: appointment.id,
			proposalId: proposal?.id ?? null,
			originalEnpUserId: appointment.enpUserId,
			proposedEnpUserId: input.proposedEnpUserId,
		})

		return this.loadSecretaryCancelledAppointment(secretaryUserId, appointment.id)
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
					quoteAppointmentId: documentReviewRequests.quoteAppointmentId,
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
				quoteAppointmentId: row.quoteAppointmentId ?? null,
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
				.leftJoin(appointments, eq(registryActs.appointmentId, appointments.id))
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
		const conditions: SQL[] = [
			inArray(appointments.enpUserId, enpIds),
			this.notAcceptedReassignmentSource(),
		]
		if (!input.includeInPersonQuicksign) {
			conditions.push(
				or(ne(appointments.kind, "quicksign"), ne(appointments.sessionMode, "in_person")) as SQL
			)
		}
		const statusSql = statusCondition(appointments.status, input.status)
		if (statusSql) conditions.push(statusSql)
		const from = fromYmd(input.from)
		const to = throughYmd(input.to)
		if (from) conditions.push(gte(appointments.scheduledAt, from))
		if (to) conditions.push(lte(appointments.scheduledAt, to))
		return and(...conditions) as SQL
	}

	private cancelledAppointmentWhere(
		enpIds: string[],
		input: SecretaryScopedFilterInput & { status?: string }
	): SQL {
		const historyOnly = input.status === "history"
		const conditions: SQL[] = [
			inArray(appointments.enpUserId, enpIds),
			sql`${appointments.updatedAt} >= (
				select ${enpProfiles.subOrgJoinedAt}
				from ${enpProfiles}
				where ${enpProfiles.userId} = ${appointments.enpUserId}
				limit 1
			)`,
			eq(appointments.status, "cancelled"),
			eq(appointments.cancelledBy, "enp"),
			historyOnly
				? isNotNull(appointments.reassignmentClosedAt)
				: isNull(appointments.reassignmentClosedAt),
			this.notAcceptedReassignmentSource(),
		]
		if (!historyOnly) {
			conditions.push(
				or(
					isNull(appointments.cancelReasonCode),
					ne(appointments.cancelReasonCode, "client_unresponsive")
				) as SQL
			)
		}
		const from = fromYmd(input.from)
		const to = throughYmd(input.to)
		if (from) conditions.push(gte(appointments.scheduledAt, from))
		if (to) conditions.push(lte(appointments.scheduledAt, to))
		return and(...conditions) as SQL
	}

	private notAcceptedReassignmentSource(): SQL {
		return sql`not exists (
			select 1
			from ${appointmentReassignmentProposals}
			where ${appointmentReassignmentProposals.appointmentId} = ${appointments.id}
				and ${appointmentReassignmentProposals.status} = 'accepted'
		)`
	}

	private async loadSecretaryCancelledAppointment(
		secretaryUserId: string,
		appointmentId: string
	): Promise<SecretaryCancelledAppointment> {
		const assignedEnps = await this.listAssignedEnps(secretaryUserId)
		const enpIds = assignedEnps.map(enp => enp.id)
		if (enpIds.length === 0) {
			throw new ForbiddenException("This appointment is outside your secretary sub-organization")
		}

		const names = new Map(assignedEnps.map(enp => [enp.id, enp.name]))
		const [row] = await this.database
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
				cancelledBy: appointments.cancelledBy,
				cancelReasonCode: appointments.cancelReasonCode,
				declineReason: appointments.declineReason,
				reassignmentClosedAt: appointments.reassignmentClosedAt,
				quoteSentAt: appointments.quoteSentAt,
				bookingPaymentMethod: appointments.bookingPaymentMethod,
				createdAt: appointments.createdAt,
			})
			.from(appointments)
			.where(and(eq(appointments.id, appointmentId), this.cancelledAppointmentWhere(enpIds, {})))
			.limit(1)
		if (!row) {
			throw new NotFoundException("ENP-cancelled appointment is not available for reassignment")
		}

		const [filesByAppointment, proposalMap, creditMap, quoteTotals] = await Promise.all([
			this.appointmentFilesById([row.id]),
			this.activeProposalMap([row.id]),
			this.cancelCreditPhpByAppointmentId([row.id]),
			this.appointmentQuoteTotalsById([row.id]),
		])
		const replacementStatusMap = await this.replacementAppointmentStatusMap(proposalMap.values())

		return this.shapeCancelledAppointment({
			row,
			enpName: names.get(row.enpUserId) ?? "ENP",
			files: filesByAppointment.get(row.id) ?? [],
			proposal: proposalMap.get(row.id) ?? null,
			replacementStatusMap,
			quoteTotalPhp: row.quoteSentAt ? (quoteTotals.get(row.id) ?? 0) : null,
			releasedPaymentCreditPhp: creditMap.get(row.id) ?? null,
		})
	}

	private async activeProposalMap(
		appointmentIds: string[]
	): Promise<Map<string, AppointmentReassignmentProposal>> {
		if (!appointmentIds.length) return new Map()

		const rows = await this.database
			.select()
			.from(appointmentReassignmentProposals)
			.where(
				and(
					inArray(appointmentReassignmentProposals.appointmentId, appointmentIds),
					eq(appointmentReassignmentProposals.status, "pending")
				)
			)
			.orderBy(desc(appointmentReassignmentProposals.createdAt))

		const userIds = [
			...new Set(rows.flatMap(row => [row.originalEnpUserId, row.proposedEnpUserId])),
		]
		const nameRows = userIds.length
			? await this.database
					.select({ id: users.id, name: users.name })
					.from(users)
					.where(inArray(users.id, userIds))
			: []
		const names = new Map(nameRows.map(row => [row.id, row.name]))
		const map = new Map<string, AppointmentReassignmentProposal>()
		for (const row of rows) {
			if (map.has(row.appointmentId)) continue
			map.set(row.appointmentId, {
				id: row.id,
				appointmentId: row.appointmentId,
				originalEnpUserId: row.originalEnpUserId,
				originalEnpName: names.get(row.originalEnpUserId) ?? "Original ENP",
				proposedEnpUserId: row.proposedEnpUserId,
				proposedEnpName: names.get(row.proposedEnpUserId) ?? "Replacement ENP",
				status: row.status,
				secretaryNote: row.secretaryNote ?? null,
				clientDecisionReason: row.clientDecisionReason ?? null,
				acceptedReplacementAppointmentId: row.acceptedReplacementAppointmentId ?? null,
				decidedAt: toIso(row.decidedAt),
				expiresAt: toIso(row.expiresAt),
				createdAt: requiredIso(row.createdAt),
				updatedAt: requiredIso(row.updatedAt),
			})
		}
		return map
	}

	private shapeReassignmentProposal(
		row: typeof appointmentReassignmentProposals.$inferSelect,
		names: Map<string, string>
	): AppointmentReassignmentProposal {
		return {
			id: row.id,
			appointmentId: row.appointmentId,
			originalEnpUserId: row.originalEnpUserId,
			originalEnpName: names.get(row.originalEnpUserId) ?? "Original ENP",
			proposedEnpUserId: row.proposedEnpUserId,
			proposedEnpName: names.get(row.proposedEnpUserId) ?? "Replacement ENP",
			status: row.status,
			secretaryNote: row.secretaryNote ?? null,
			clientDecisionReason: row.clientDecisionReason ?? null,
			acceptedReplacementAppointmentId: row.acceptedReplacementAppointmentId ?? null,
			decidedAt: toIso(row.decidedAt),
			expiresAt: toIso(row.expiresAt),
			createdAt: requiredIso(row.createdAt),
			updatedAt: requiredIso(row.updatedAt),
		}
	}

	private async replacementAppointmentStatusMap(
		proposals: Iterable<AppointmentReassignmentProposal>
	): Promise<Map<string, (typeof appointments.$inferSelect)["status"]>> {
		const replacementIds = [
			...new Set(
				Array.from(proposals)
					.map(proposal => proposal.acceptedReplacementAppointmentId)
					.filter(Boolean) as string[]
			),
		]
		if (!replacementIds.length) return new Map()

		const rows = await this.database
			.select({ id: appointments.id, status: appointments.status })
			.from(appointments)
			.where(inArray(appointments.id, replacementIds))

		return new Map(rows.map(row => [row.id, row.status]))
	}

	private async cancelCreditPhpByAppointmentId(
		appointmentIds: string[]
	): Promise<Map<string, number>> {
		if (!appointmentIds.length) return new Map()
		const rows = await this.database
			.select({
				appointmentId: clientTokenLedger.appointmentId,
				total: sql<number>`coalesce(sum(${clientTokenLedger.creditValuePhp}), 0)`,
			})
			.from(clientTokenLedger)
			.where(
				and(
					inArray(clientTokenLedger.appointmentId, appointmentIds),
					inArray(clientTokenLedger.entryType, ["cancel_credit", "cancel_credit_migration"])
				)
			)
			.groupBy(clientTokenLedger.appointmentId)

		return new Map(
			rows
				.filter(row => row.appointmentId)
				.map(row => [row.appointmentId!, Math.max(0, Math.floor(Number(row.total) || 0))])
		)
	}

	private async appointmentQuoteTotalsById(appointmentIds: string[]): Promise<Map<string, number>> {
		if (!appointmentIds.length) return new Map()
		const rows = await this.database
			.select({
				appointmentId: appointmentDocuments.appointmentId,
				total: sql<number>`coalesce(sum(${appointmentDocuments.feePhp}), 0)`,
			})
			.from(appointmentDocuments)
			.where(inArray(appointmentDocuments.appointmentId, appointmentIds))
			.groupBy(appointmentDocuments.appointmentId)

		return new Map(
			rows.map(row => [row.appointmentId, Math.max(0, Math.floor(Number(row.total) || 0))])
		)
	}

	private async activeAppointmentCounts(enpUserIds: string[]): Promise<Map<string, number>> {
		if (!enpUserIds.length) return new Map()
		const rows = await this.database
			.select({
				enpUserId: appointments.enpUserId,
				total: count(),
			})
			.from(appointments)
			.where(
				and(
					inArray(appointments.enpUserId, enpUserIds),
					inArray(appointments.status, ["pending", "quote_sent", "confirmed", "in_session"])
				)
			)
			.groupBy(appointments.enpUserId)
		return new Map(rows.map(row => [row.enpUserId, Number(row.total)]))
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
		const status =
			"status" in input && typeof (input as { status?: unknown }).status === "string"
				? (input as { status?: string }).status
				: undefined
		if (status) {
			const statusSql = statusCondition(quicksignProjects.status, status)
			if (statusSql) conditions.push(statusSql)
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
		const conditions: SQL[] = [
			inArray(registryActs.enpUserId, enpIds),
			// Match ENP notarial book: hide mid-session incomplete drafts and in-session meetings.
			or(
				and(isNull(registryActs.appointmentId), ne(registryActs.completionStatus, "incomplete")),
				eq(appointments.status, "ended")
			) as SQL,
		]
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
			.where(
				and(
					inArray(documentReviewRequestFiles.reviewRequestId, reviewIds),
					isNull(documentReviewRequestFiles.removedAt)
				)
			)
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

	private async appointmentCountsByEnp(
		assignedEnps: SecretaryAssignedEnp[],
		input: SecretaryScopedFilterInput & { status?: string }
	): Promise<Map<string, number>> {
		const entries = await Promise.all(
			assignedEnps.map(
				async enp => [enp.id, await this.countAppointments([enp.id], input)] as const
			)
		)
		return new Map(entries)
	}

	private async countCancelledAppointments(
		enpIds: string[],
		input: SecretaryScopedFilterInput
	): Promise<number> {
		const [row] = await this.database
			.select({ total: count() })
			.from(appointments)
			.where(this.cancelledAppointmentWhere(enpIds, input))
		return Number(row?.total ?? 0)
	}

	private async countDocumentReviews(
		enpIds: string[],
		input: SecretaryScopedFilterInput & { status?: string }
	): Promise<number> {
		const [row] = await this.database
			.select({ total: count() })
			.from(documentReviewRequests)
			.where(this.documentReviewWhere(enpIds, input))
		return Number(row?.total ?? 0)
	}

	private async documentReviewCountsByEnp(
		assignedEnps: SecretaryAssignedEnp[],
		input: SecretaryScopedFilterInput & { status?: string }
	): Promise<Map<string, number>> {
		const entries = await Promise.all(
			assignedEnps.map(
				async enp => [enp.id, await this.countDocumentReviews([enp.id], input)] as const
			)
		)
		return new Map(entries)
	}

	private async overviewCancelledStats(
		enpIds: string[],
		input: SecretaryScopedFilterInput
	): Promise<{
		needsReassignment: number
		awaitingClientReassignment: number
		totalByEnp: Map<string, number>
	}> {
		const rows = await this.database
			.select({
				id: appointments.id,
				enpUserId: appointments.enpUserId,
			})
			.from(appointments)
			.where(this.cancelledAppointmentWhere(enpIds, input))
		const proposalMap = await this.activeProposalMap(rows.map(row => row.id))
		const totalByEnp = new Map<string, number>()
		let needsReassignment = 0
		let awaitingClientReassignment = 0

		for (const row of rows) {
			totalByEnp.set(row.enpUserId, (totalByEnp.get(row.enpUserId) ?? 0) + 1)
			const proposal = proposalMap.get(row.id)
			if (proposal?.status === "pending") {
				awaitingClientReassignment += 1
			} else {
				needsReassignment += 1
			}
		}

		return { needsReassignment, awaitingClientReassignment, totalByEnp }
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
		input: SecretaryScopedFilterInput & { status?: string }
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
			.leftJoin(appointments, eq(registryActs.appointmentId, appointments.id))
			.where(this.registryWhere(enpIds, input))
		return Number(row?.total ?? 0)
	}
}
