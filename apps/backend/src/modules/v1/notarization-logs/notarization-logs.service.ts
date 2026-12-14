import { Injectable } from "@nestjs/common"
import { ORPCError } from "@orpc/server"
import { and, count, desc, eq, inArray, isNotNull, ne, or, sql, type SQL } from "drizzle-orm"
import { alias } from "drizzle-orm/pg-core"

import {
	estimateSessionTokenCharge,
	type NotarizationLogsQuery,
	type NotarizationLogsResult,
	type NotarizationUploadsQuery,
	type NotarizationUploadsResult,
	type SessionQreditCharged,
} from "@repo/contracts"
import {
	appointments,
	clientTokenLedger,
	documentReviewEnpApprovals,
	documentReviewRequests,
	enpProfiles,
	quicksignProjects,
	registryActs,
	users,
} from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import {
	APPOINTMENT_QREDIT_CHARGE_TYPES,
	summarizeAppointmentQreditCharges,
} from "@/modules/v1/tokens/lib/qredit-charge-summary"
import {
	qreditUsageBillableAt,
	qreditUsageEndedSessionFilter,
} from "@/modules/v1/tokens/lib/qredit-usage-billable"
import { defaultSessionSignerRoles } from "@/modules/v1/tokens/lib/session-signer-roles"

import { notarizationLogEmailNotExcluded } from "./notarization-log-excluded-enps"
import {
	addIsoDays,
	assertIsoDate,
	inclusiveDayCount,
	manilaToday,
	NOTARIZATION_LOG_MAX_DAYS,
	NOTARIZATION_LOG_TIME_ZONE,
	partyNames,
	previousPeriod,
} from "./notarization-log-range"
import { resolveUploadLatestEvent } from "./upload-latest-event"

type LogRow = NotarizationLogsResult["rows"][number]
type ListedAct = Omit<
	LogRow,
	| "meetingDocumentCount"
	| "qreditsConsumed"
	| "approvedAt"
	| "syncedAt"
	| "approvalToCompletedSeconds"
	| "completedToSyncedSeconds"
> & { scSyncedAt: string | null }
type ActType = LogRow["actType"]
type CompletionStatus = LogRow["completionStatus"]
type ScStatus = LogRow["scStatus"]
type UploadStage = NotarizationUploadsResult["rows"][number]["stage"]

type ResolvedQuery = {
	from: string
	to: string
	q?: string
	enpUserId?: string
	actType?: ActType
	completionStatus?: CompletionStatus
	scStatus?: ScStatus
	limit: number
	offset: number
}

function num(value: unknown): number {
	const parsed = Number(value)
	return Number.isFinite(parsed) ? parsed : 0
}

/**
 * Timestamp columns arrive as Dates; computed SQL timestamps (greatest/coalesce) arrive as the
 * raw `timestamp without time zone` text, which holds the UTC clock time.
 */
function toIso(value: Date | string): string {
	if (value instanceof Date) return value.toISOString()
	const text = String(value).trim()
	const withZone = /([zZ]|[+-]\d{2}(:?\d{2})?)$/.test(text) ? text : `${text.replace(" ", "T")}Z`
	const parsed = new Date(withZone)
	return Number.isNaN(parsed.getTime()) ? text : parsed.toISOString()
}

function toIsoOrNull(value: Date | string | null): string | null {
	return value === null ? null : toIso(value)
}

function elapsedSeconds(start: Date | null, end: Date | null): number | null {
	if (!start || !end) return null
	const seconds = Math.round((end.getTime() - start.getTime()) / 1000)
	return Number.isFinite(seconds) && seconds >= 0 ? seconds : null
}

function likePattern(value: string): string {
	return `%${value.replace(/[%_\\]/g, "")}%`
}

@Injectable()
export class NotarizationLogsService {
	async list(input: NotarizationLogsQuery): Promise<NotarizationLogsResult> {
		const query = this.resolveQuery(input)
		const singleDay = query.from === query.to
		const prior = previousPeriod(query.from, query.to)

		const [
			summaryBase,
			previousCompleted,
			byActType,
			byEnpBase,
			enpOptions,
			hourRows,
			rowsBase,
			qreditTotals,
		] = await Promise.all([
			this.summarize(query),
			this.countCompleted({ ...query, from: prior.from, to: prior.to }),
			this.countByActType(query),
			this.countByEnp(query),
			this.listEnpOptions(query),
			singleDay ? this.countByHour(query) : Promise.resolve([]),
			this.selectRows(query),
			this.sumQreditsByEnp(query),
		])

		const pageAppointmentIds = [
			...new Set(rowsBase.map(row => row.appointmentId).filter((id): id is string => Boolean(id))),
		]
		const [chargedByAppointment, approvedAtByAct, meetingDocumentCountByAppointment] =
			await Promise.all([
				this.loadQreditsConsumedByAppointment(pageAppointmentIds),
				this.loadApprovedAtByAct(rowsBase),
				this.loadMeetingDocumentCountsByAppointment(pageAppointmentIds),
			])

		const rows: LogRow[] = rowsBase.map(row => {
			const approvedAt =
				(row.appointmentId
					? (approvedAtByAct.get(`${row.appointmentId}:${row.enpUserId}`) ??
						approvedAtByAct.get(row.appointmentId))
					: null) ?? null
			const completedAt = row.completionStatus === "completed" ? new Date(row.executedAt) : null
			const syncedAt = row.scSyncedAt ? new Date(row.scSyncedAt) : null
			const { scSyncedAt, ...rest } = row
			return {
				...rest,
				meetingDocumentCount: row.appointmentId
					? (meetingDocumentCountByAppointment.get(row.appointmentId) ?? 1)
					: 1,
				qreditsConsumed: row.appointmentId
					? (chargedByAppointment.get(row.appointmentId) ?? null)
					: null,
				approvedAt: approvedAt ? approvedAt.toISOString() : null,
				syncedAt: scSyncedAt,
				approvalToCompletedSeconds: elapsedSeconds(approvedAt, completedAt),
				completedToSyncedSeconds: elapsedSeconds(completedAt, syncedAt),
			}
		})

		const byEnp = byEnpBase.map(row => ({
			...row,
			qreditsConsumed: qreditTotals.byEnp.get(row.enpUserId) ?? 0,
		}))

		const hourMap = new Map(hourRows.map(row => [row.hour, row.count]))

		return {
			timeZone: NOTARIZATION_LOG_TIME_ZONE,
			from: query.from,
			to: query.to,
			generatedAt: new Date().toISOString(),
			summary: {
				...summaryBase,
				qreditsConsumed: qreditTotals.total,
				previousCompleted,
			},
			byHour: singleDay
				? Array.from({ length: 24 }, (_, hour) => ({
						hour,
						count: hourMap.get(hour) ?? 0,
					}))
				: [],
			byActType,
			byEnp,
			enpOptions,
			total: summaryBase.total,
			limit: query.limit,
			offset: query.offset,
			rows,
		}
	}

	/**
	 * Uploaded documents whose milestone “latest event” falls in the Manila date range,
	 * and how far each is toward notarization. Stage pill counts use the same window.
	 */
	async listUploads(input: NotarizationUploadsQuery): Promise<NotarizationUploadsResult> {
		const { from, to } = this.resolveRange(input.from, input.to)
		const endExclusive = addIsoDays(to, 1)
		const client = alias(users, "upload_client")
		const enp = alias(users, "upload_enp")

		// The upload's own status stops at `approved`; after that the appointment and the
		// QuickSign project say whether it is being notarized or done.
		const stage = sql<UploadStage>`case
			when ${documentReviewRequests.status} in ('cancelled', 'declined', 'rejected') then 'cancelled'
			when ${documentReviewRequests.status} = 'open' then 'awaiting_notary'
			when ${documentReviewRequests.status} = 'pending' then 'under_review'
			when ${documentReviewRequests.status} = 'quote_sent' then 'quote_sent'
			when ${appointments.status} = 'ended' or ${quicksignProjects.status} = 'completed' then 'notarized'
			when ${appointments.status} = 'in_session'
				or ${appointments.enbSigningStatus} = 'active'
				or ${quicksignProjects.status} = 'partially_signed' then 'in_session'
			else 'approved'
		end`
		const sessionStartedAt = sql<Date | null>`coalesce(
			${appointments.enbSigningStartedAt},
			${quicksignProjects.principalSigningInviteSentAt},
			${appointments.confirmedAt}
		)`
		const completedAt = sql<Date | null>`coalesce(
			${quicksignProjects.completedAt},
			${appointments.enbSigningCompletedAt}
		)`
		// Same milestone timestamps as resolveUploadLatestEvent (Latest event column).
		const latestEventAt = sql<Date>`case
			when ${documentReviewRequests.status} in ('cancelled', 'declined', 'rejected') then coalesce(
				${documentReviewRequests.respondedAt},
				${appointments.confirmedAt},
				${documentReviewRequests.createdAt}
			)
			when ${documentReviewRequests.status} = 'open' then ${documentReviewRequests.createdAt}
			when ${documentReviewRequests.status} = 'pending' then ${documentReviewRequests.createdAt}
			when ${documentReviewRequests.status} = 'quote_sent' then coalesce(
				${documentReviewRequests.quoteSentAt},
				${documentReviewRequests.createdAt}
			)
			when ${appointments.status} = 'ended' or ${quicksignProjects.status} = 'completed' then coalesce(
				${completedAt},
				${documentReviewRequests.respondedAt},
				${documentReviewRequests.createdAt}
			)
			when ${appointments.status} = 'in_session'
				or ${appointments.enbSigningStatus} = 'active'
				or ${quicksignProjects.status} = 'partially_signed' then coalesce(
				${sessionStartedAt},
				${appointments.confirmedAt},
				${documentReviewRequests.respondedAt},
				${documentReviewRequests.createdAt}
			)
			else coalesce(
				${documentReviewRequests.respondedAt},
				${appointments.confirmedAt},
				${documentReviewRequests.createdAt}
			)
		end`

		// Timestamps are timestamp without time zone holding the UTC clock time (see `conditions`).
		const conditions: SQL[] = [
			sql`${latestEventAt} >= ((${from}::date)::timestamp AT TIME ZONE 'Asia/Manila') AT TIME ZONE 'UTC'`,
			sql`${latestEventAt} < ((${endExclusive}::date)::timestamp AT TIME ZONE 'Asia/Manila') AT TIME ZONE 'UTC'`,
			// Uploads for excluded ENPs stay out of the notarization-log upload board.
			or(sql`${enp.id} is null`, notarizationLogEmailNotExcluded(enp.email))!,
		]
		if (input.q) {
			const pattern = likePattern(input.q)
			conditions.push(
				sql`(
					${documentReviewRequests.title} ilike ${pattern}
					or coalesce(${client.name}, '') ilike ${pattern}
					or coalesce(${client.email}, '') ilike ${pattern}
					or coalesce(${enp.name}, '') ilike ${pattern}
					or coalesce(${enp.email}, '') ilike ${pattern}
				)`
			)
		}
		if (input.enpUserId) {
			conditions.push(eq(documentReviewRequests.enpUserId, input.enpUserId))
		}

		const base = () =>
			db
				.select({
					id: documentReviewRequests.id,
					title: documentReviewRequests.title,
					stage,
					appointmentPurpose: documentReviewRequests.appointmentPurpose,
					sessionMode: documentReviewRequests.sessionMode,
					clientName: client.name,
					clientEmail: client.email,
					enpName: enp.name,
					scheduledAt: sql<Date | null>`coalesce(${appointments.scheduledAt}, ${documentReviewRequests.quoteScheduledAt})`,
					createdAt: documentReviewRequests.createdAt,
					drrStatus: documentReviewRequests.status,
					appointmentStatus: appointments.status,
					signingStatus: appointments.enbSigningStatus,
					quicksignStatus: quicksignProjects.status,
					approvedPath: documentReviewRequests.approvedPath,
					appointmentId: documentReviewRequests.approvedAppointmentId,
					cancelledBy: appointments.cancelledBy,
					cancelReason: sql<
						string | null
					>`coalesce(${appointments.declineReason}, ${appointments.cancelReasonCode}, ${documentReviewRequests.declineReason}, ${documentReviewRequests.rejectionReason})`,
					quoteSentAt: documentReviewRequests.quoteSentAt,
					respondedAt: documentReviewRequests.respondedAt,
					confirmedAt: appointments.confirmedAt,
					sessionStartedAt,
					completedAt,
					paymentChannel: sql<
						string | null
					>`coalesce(${appointments.quotePaymentChannel}, ${documentReviewRequests.quotePaymentChannel})`,
				})
				.from(documentReviewRequests)
				.innerJoin(client, eq(client.id, documentReviewRequests.clientUserId))
				.leftJoin(enp, eq(enp.id, documentReviewRequests.enpUserId))
				.leftJoin(appointments, eq(appointments.id, documentReviewRequests.approvedAppointmentId))
				.leftJoin(
					quicksignProjects,
					eq(quicksignProjects.id, documentReviewRequests.activeQuicksignProjectId)
				)

		const [countRows, rows] = await Promise.all([
			db
				.select({ stage, count: count() })
				.from(documentReviewRequests)
				.innerJoin(client, eq(client.id, documentReviewRequests.clientUserId))
				.leftJoin(enp, eq(enp.id, documentReviewRequests.enpUserId))
				.leftJoin(appointments, eq(appointments.id, documentReviewRequests.approvedAppointmentId))
				.leftJoin(
					quicksignProjects,
					eq(quicksignProjects.id, documentReviewRequests.activeQuicksignProjectId)
				)
				.where(and(...conditions))
				.groupBy(stage),
			base()
				.where(and(...conditions, ...(input.stage ? [sql`${stage} = ${input.stage}`] : [])))
				.orderBy(desc(latestEventAt))
				.limit(input.limit)
				.offset(input.offset),
		])

		const stageCounts: NotarizationUploadsResult["stageCounts"] = {
			awaiting_notary: 0,
			under_review: 0,
			quote_sent: 0,
			approved: 0,
			in_session: 0,
			notarized: 0,
			cancelled: 0,
		}
		for (const row of countRows) {
			if (row.stage in stageCounts) stageCounts[row.stage] = num(row.count)
		}
		const total = input.stage
			? stageCounts[input.stage]
			: Object.values(stageCounts).reduce((sum, value) => sum + value, 0)

		return {
			timeZone: NOTARIZATION_LOG_TIME_ZONE,
			from,
			to,
			generatedAt: new Date().toISOString(),
			stageCounts,
			total,
			limit: input.limit,
			offset: input.offset,
			rows: rows.map(row => {
				const createdAt = toIso(row.createdAt)
				const latestEvent = resolveUploadLatestEvent({
					stage: row.stage,
					appointmentPurpose: row.appointmentPurpose,
					createdAt,
					quoteSentAt: toIsoOrNull(row.quoteSentAt ?? null),
					respondedAt: toIsoOrNull(row.respondedAt ?? null),
					confirmedAt: toIsoOrNull(row.confirmedAt ?? null),
					sessionStartedAt: toIsoOrNull(row.sessionStartedAt ?? null),
					completedAt: toIsoOrNull(row.completedAt ?? null),
				})
				return {
					id: row.id,
					title: row.title,
					stage: row.stage,
					appointmentPurpose: row.appointmentPurpose,
					sessionMode: row.sessionMode,
					clientName: row.clientName?.trim() || row.clientEmail,
					clientEmail: row.clientEmail,
					enpName: row.enpName?.trim() || null,
					scheduledAt: toIsoOrNull(row.scheduledAt),
					createdAt,
					latestEventLabel: latestEvent.label,
					latestEventAt: latestEvent.at,
					drrStatus: row.drrStatus,
					appointmentStatus: row.appointmentStatus ?? null,
					signingStatus: row.signingStatus ?? null,
					quicksignStatus: row.quicksignStatus ?? null,
					approvedPath: row.approvedPath ?? null,
					appointmentId: row.appointmentId ?? null,
					cancelledBy: row.cancelledBy ?? null,
					cancelReason: row.cancelReason ?? null,
					quoteSentAt: toIsoOrNull(row.quoteSentAt ?? null),
					respondedAt: toIsoOrNull(row.respondedAt ?? null),
					paymentChannel: row.paymentChannel ?? null,
				}
			}),
		}
	}

	private resolveRange(fromInput?: string, toInput?: string): { from: string; to: string } {
		const today = manilaToday()
		let from: string
		let to: string
		try {
			from = assertIsoDate(fromInput ?? today)
			to = assertIsoDate(toInput ?? today)
		} catch {
			throw new ORPCError("BAD_REQUEST", { message: "Use a real calendar date (YYYY-MM-DD)." })
		}
		if (from > to) {
			throw new ORPCError("BAD_REQUEST", {
				message: "The start date must be on or before the end date.",
			})
		}
		if (inclusiveDayCount(from, to) > NOTARIZATION_LOG_MAX_DAYS) {
			throw new ORPCError("BAD_REQUEST", {
				message: `Choose a range of ${NOTARIZATION_LOG_MAX_DAYS} days or fewer.`,
			})
		}
		return { from, to }
	}

	private resolveQuery(input: NotarizationLogsQuery): ResolvedQuery {
		const { from, to } = this.resolveRange(input.from, input.to)
		return {
			from,
			to,
			q: input.q,
			enpUserId: input.enpUserId,
			actType: input.actType,
			completionStatus: input.completionStatus,
			scStatus: input.scStatus,
			limit: input.limit,
			offset: input.offset,
		}
	}

	private conditions(
		query: Pick<
			ResolvedQuery,
			"from" | "to" | "q" | "enpUserId" | "actType" | "completionStatus" | "scStatus"
		>
	): SQL[] {
		const endExclusive = addIsoDays(query.to, 1)
		// executed_at is timestamp without time zone and stores the UTC clock time.
		// Convert Manila midnight to that same UTC clock time so the session TimeZone cannot shift the day.
		const conditions: SQL[] = [
			sql`${registryActs.executedAt} >= ((${query.from}::date)::timestamp AT TIME ZONE 'Asia/Manila') AT TIME ZONE 'UTC'`,
			sql`${registryActs.executedAt} < ((${endExclusive}::date)::timestamp AT TIME ZONE 'Asia/Manila') AT TIME ZONE 'UTC'`,
			// Internal/test ENPs stay out of platform notarization-log analytics.
			notarizationLogEmailNotExcluded(users.email),
		]
		if (query.enpUserId) conditions.push(eq(registryActs.enpUserId, query.enpUserId))
		if (query.actType) conditions.push(eq(registryActs.actType, query.actType))
		if (query.completionStatus)
			conditions.push(eq(registryActs.completionStatus, query.completionStatus))
		if (query.scStatus) conditions.push(eq(registryActs.scStatus, query.scStatus))
		if (query.q) {
			const pattern = likePattern(query.q)
			conditions.push(
				sql`(
					${registryActs.title} ilike ${pattern}
					or ${registryActs.actNumber} ilike ${pattern}
					or coalesce(${registryActs.entryNumber}, '') ilike ${pattern}
					or concat_ws(' ', ${enpProfiles.prefix}, ${enpProfiles.firstName}, ${enpProfiles.lastName}) ilike ${pattern}
					or coalesce(${users.email}, '') ilike ${pattern}
					or ${registryActs.parties}::text ilike ${pattern}
				)`
			)
		}
		return conditions
	}

	private async summarize(query: ResolvedQuery) {
		const [row] = await db
			.select({
				total: count(),
				completed: sql<number>`count(*) filter (where ${registryActs.completionStatus} = 'completed')::int`,
				incomplete: sql<number>`count(*) filter (where ${registryActs.completionStatus} = 'incomplete')::int`,
				voided: sql<number>`count(*) filter (where ${registryActs.completionStatus} = 'void')::int`,
				uniqueEnps: sql<number>`count(distinct ${registryActs.enpUserId})::int`,
				feePhp: sql<number>`coalesce(sum(${registryActs.feePhp}), 0)::int`,
			})
			.from(registryActs)
			.innerJoin(enpProfiles, eq(enpProfiles.userId, registryActs.enpUserId))
			.innerJoin(users, eq(users.id, registryActs.enpUserId))
			.where(and(...this.conditions(query)))

		return {
			total: num(row?.total),
			completed: num(row?.completed),
			incomplete: num(row?.incomplete),
			voided: num(row?.voided),
			uniqueEnps: num(row?.uniqueEnps),
			feePhp: num(row?.feePhp),
		}
	}

	private async countCompleted(query: ResolvedQuery): Promise<number> {
		const [row] = await db
			.select({
				completed: sql<number>`count(*) filter (where ${registryActs.completionStatus} = 'completed')::int`,
			})
			.from(registryActs)
			.innerJoin(enpProfiles, eq(enpProfiles.userId, registryActs.enpUserId))
			.innerJoin(users, eq(users.id, registryActs.enpUserId))
			.where(and(...this.conditions(query)))
		return num(row?.completed)
	}

	private async countByHour(query: ResolvedQuery): Promise<{ hour: number; count: number }[]> {
		const hour = sql<number>`extract(hour from (${registryActs.executedAt} at time zone 'UTC') at time zone 'Asia/Manila')::int`
		const rows = await db
			.select({ hour, count: count() })
			.from(registryActs)
			.innerJoin(enpProfiles, eq(enpProfiles.userId, registryActs.enpUserId))
			.innerJoin(users, eq(users.id, registryActs.enpUserId))
			.where(and(...this.conditions(query)))
			.groupBy(hour)
		return rows.map(row => ({ hour: num(row.hour), count: num(row.count) }))
	}

	private async countByActType(query: ResolvedQuery): Promise<NotarizationLogsResult["byActType"]> {
		const rows = await db
			.select({
				actType: registryActs.actType,
				count: count(),
			})
			.from(registryActs)
			.innerJoin(enpProfiles, eq(enpProfiles.userId, registryActs.enpUserId))
			.innerJoin(users, eq(users.id, registryActs.enpUserId))
			.where(and(...this.conditions(query)))
			.groupBy(registryActs.actType)
		return rows
			.map(row => ({ actType: row.actType, count: num(row.count) }))
			.sort((a, b) => b.count - a.count)
	}

	private async countByEnp(
		query: ResolvedQuery
	): Promise<Omit<NotarizationLogsResult["byEnp"][number], "qreditsConsumed">[]> {
		const rows = await db
			.select({
				enpUserId: registryActs.enpUserId,
				enpName: sql<string>`concat_ws(' ', ${enpProfiles.prefix}, ${enpProfiles.firstName}, ${enpProfiles.lastName})`,
				count: count(),
				completed: sql<number>`count(*) filter (where ${registryActs.completionStatus} = 'completed')::int`,
				feePhp: sql<number>`coalesce(sum(${registryActs.feePhp}), 0)::int`,
			})
			.from(registryActs)
			.innerJoin(enpProfiles, eq(enpProfiles.userId, registryActs.enpUserId))
			.innerJoin(users, eq(users.id, registryActs.enpUserId))
			.where(and(...this.conditions(query)))
			.groupBy(
				registryActs.enpUserId,
				enpProfiles.prefix,
				enpProfiles.firstName,
				enpProfiles.lastName
			)
		return rows
			.map(row => ({
				enpUserId: row.enpUserId,
				enpName: row.enpName.trim() || "Unnamed notary",
				count: num(row.count),
				completed: num(row.completed),
				feePhp: num(row.feePhp),
			}))
			.sort((a, b) => b.count - a.count || b.completed - a.completed)
			.slice(0, 8)
	}

	/** Every notary in the range, so the dropdown stays complete after one notary is selected. */
	private async listEnpOptions(
		query: ResolvedQuery
	): Promise<NotarizationLogsResult["enpOptions"]> {
		const rows = await db
			.select({
				enpUserId: registryActs.enpUserId,
				enpName: sql<string>`concat_ws(' ', ${enpProfiles.prefix}, ${enpProfiles.firstName}, ${enpProfiles.lastName})`,
			})
			.from(registryActs)
			.innerJoin(enpProfiles, eq(enpProfiles.userId, registryActs.enpUserId))
			.innerJoin(users, eq(users.id, registryActs.enpUserId))
			.where(and(...this.conditions({ ...query, enpUserId: undefined })))
			.groupBy(
				registryActs.enpUserId,
				enpProfiles.prefix,
				enpProfiles.firstName,
				enpProfiles.lastName
			)
		return rows
			.map(row => ({
				enpUserId: row.enpUserId,
				enpName: row.enpName.trim() || "Unnamed notary",
			}))
			.sort((a, b) => a.enpName.localeCompare(b.enpName))
	}

	/**
	 * Start of the notarization clock: the review's approval time for this appointment,
	 * or the ENP's claim time when the review was never marked approved.
	 */
	private async loadApprovedAtByAct(
		rows: { appointmentId: string | null; enpUserId: string }[]
	): Promise<Map<string, Date>> {
		const approvedAt = new Map<string, Date>()
		const appointmentIds = [
			...new Set(rows.map(row => row.appointmentId).filter((id): id is string => Boolean(id))),
		]
		if (appointmentIds.length === 0) return approvedAt

		const reviews = await db
			.select({
				id: documentReviewRequests.id,
				enpUserId: documentReviewRequests.enpUserId,
				status: documentReviewRequests.status,
				respondedAt: documentReviewRequests.respondedAt,
				approvedAppointmentId: documentReviewRequests.approvedAppointmentId,
				quoteAppointmentId: documentReviewRequests.quoteAppointmentId,
			})
			.from(documentReviewRequests)
			.where(
				or(
					inArray(documentReviewRequests.approvedAppointmentId, appointmentIds),
					inArray(documentReviewRequests.quoteAppointmentId, appointmentIds)
				)
			)
		if (reviews.length === 0) return approvedAt

		const approvals = await db
			.select({
				reviewRequestId: documentReviewEnpApprovals.reviewRequestId,
				enpUserId: documentReviewEnpApprovals.enpUserId,
				approvedAt: documentReviewEnpApprovals.approvedAt,
			})
			.from(documentReviewEnpApprovals)
			.where(
				inArray(
					documentReviewEnpApprovals.reviewRequestId,
					reviews.map(review => review.id)
				)
			)
		const approvalsByReview = new Map<string, { enpUserId: string; approvedAt: Date }[]>()
		for (const approval of approvals) {
			const list = approvalsByReview.get(approval.reviewRequestId) ?? []
			list.push(approval)
			approvalsByReview.set(approval.reviewRequestId, list)
		}

		const remember = (appointmentId: string | null, enpUserId: string | null, at: Date | null) => {
			if (!appointmentId || !at) return
			const keys = enpUserId ? [`${appointmentId}:${enpUserId}`, appointmentId] : [appointmentId]
			for (const key of keys) {
				const existing = approvedAt.get(key)
				if (!existing || at.getTime() < existing.getTime()) approvedAt.set(key, at)
			}
		}

		for (const review of reviews) {
			const appointmentId = review.approvedAppointmentId ?? review.quoteAppointmentId
			if (review.status === "approved" && review.respondedAt) {
				remember(appointmentId, review.enpUserId, review.respondedAt)
				continue
			}
			for (const approval of approvalsByReview.get(review.id) ?? []) {
				remember(appointmentId, approval.enpUserId, approval.approvedAt)
			}
		}
		return approvedAt
	}

	/**
	 * Sum ENP session Qredits the same way Accounting does: bill by session
	 * `scheduled_at` (fallback ledger `created_at`), only `ended` appointments.
	 * Act filters (completed/void/fees) stay separate — this KPI is usage, not act count.
	 */
	private async sumQreditsByEnp(
		query: ResolvedQuery
	): Promise<{ total: number; byEnp: Map<string, number> }> {
		const endExclusive = addIsoDays(query.to, 1)
		const filters: SQL[] = [
			inArray(clientTokenLedger.entryType, [...APPOINTMENT_QREDIT_CHARGE_TYPES]),
			ne(clientTokenLedger.amountTokens, 0),
			eq(clientTokenLedger.userId, appointments.enpUserId),
			qreditUsageEndedSessionFilter(),
			notarizationLogEmailNotExcluded(users.email),
			// Match Manila calendar days used for act filters; columns store UTC clock time.
			sql`${qreditUsageBillableAt} >= ((${query.from}::date)::timestamp AT TIME ZONE 'Asia/Manila') AT TIME ZONE 'UTC'`,
			sql`${qreditUsageBillableAt} < ((${endExclusive}::date)::timestamp AT TIME ZONE 'Asia/Manila') AT TIME ZONE 'UTC'`,
		]
		if (query.enpUserId) {
			filters.push(eq(clientTokenLedger.userId, query.enpUserId))
		}

		const rows = await db
			.select({
				enpUserId: clientTokenLedger.userId,
				qredits: sql<number>`coalesce(sum(abs(${clientTokenLedger.amountTokens})), 0)::int`,
			})
			.from(clientTokenLedger)
			.innerJoin(users, eq(users.id, clientTokenLedger.userId))
			.leftJoin(appointments, eq(appointments.id, clientTokenLedger.appointmentId))
			.where(and(...filters))
			.groupBy(clientTokenLedger.userId)

		const byEnp = new Map<string, number>()
		let total = 0
		for (const row of rows) {
			const qredits = num(row.qredits)
			byEnp.set(row.enpUserId, qredits)
			total += qredits
		}
		return { total, byEnp }
	}

	private async selectRows(query: ResolvedQuery): Promise<ListedAct[]> {
		const rows = await db
			.select({
				id: registryActs.id,
				executedAt: registryActs.executedAt,
				actNumber: registryActs.actNumber,
				entryNumber: registryActs.entryNumber,
				title: registryActs.title,
				actType: registryActs.actType,
				enpUserId: registryActs.enpUserId,
				enpName: sql<string>`concat_ws(' ', ${enpProfiles.prefix}, ${enpProfiles.firstName}, ${enpProfiles.lastName})`,
				enpEmail: users.email,
				parties: registryActs.parties,
				bookNo: registryActs.bookNo,
				pageNo: registryActs.pageNo,
				feePhp: registryActs.feePhp,
				completionStatus: registryActs.completionStatus,
				scStatus: registryActs.scStatus,
				scSyncedAt: registryActs.scSyncedAt,
				appointmentId: registryActs.appointmentId,
			})
			.from(registryActs)
			.innerJoin(enpProfiles, eq(enpProfiles.userId, registryActs.enpUserId))
			.innerJoin(users, eq(users.id, registryActs.enpUserId))
			.where(and(...this.conditions(query)))
			.orderBy(desc(registryActs.executedAt), desc(registryActs.createdAt))
			.limit(query.limit)
			.offset(query.offset)

		return rows.map(row => ({
			id: row.id,
			executedAt: row.executedAt.toISOString(),
			actNumber: row.actNumber,
			entryNumber: row.entryNumber,
			title: row.title,
			actType: row.actType,
			enpUserId: row.enpUserId,
			enpName: row.enpName.trim() || "Unnamed notary",
			enpEmail: row.enpEmail,
			parties: partyNames(row.parties),
			bookNo: row.bookNo,
			pageNo: row.pageNo,
			feePhp: row.feePhp,
			completionStatus: row.completionStatus,
			scStatus: row.scStatus,
			scSyncedAt: toIsoOrNull(row.scSyncedAt),
			appointmentId: row.appointmentId,
		}))
	}

	/**
	 * How many registry acts share each appointment (meeting), including acts outside the
	 * current page so the Entries label stays accurate across pagination.
	 */
	private async loadMeetingDocumentCountsByAppointment(
		appointmentIds: string[]
	): Promise<Map<string, number>> {
		const counts = new Map<string, number>()
		if (appointmentIds.length === 0) return counts

		const rows = await db
			.select({
				appointmentId: registryActs.appointmentId,
				n: count(),
			})
			.from(registryActs)
			.where(
				and(
					inArray(registryActs.appointmentId, appointmentIds),
					isNotNull(registryActs.appointmentId)
				)
			)
			.groupBy(registryActs.appointmentId)

		for (const row of rows) {
			if (!row.appointmentId) continue
			counts.set(row.appointmentId, Math.max(1, num(row.n)))
		}
		return counts
	}

	private async loadQreditsConsumedByAppointment(
		appointmentIds: string[]
	): Promise<Map<string, SessionQreditCharged>> {
		const charged = new Map<string, SessionQreditCharged>()
		if (appointmentIds.length === 0) return charged

		const [apptRows, ledgerRows, uploadLimitRows] = await Promise.all([
			db
				.select({
					id: appointments.id,
					enpUserId: appointments.enpUserId,
					sessionMode: appointments.sessionMode,
					appointmentPurpose: appointments.appointmentPurpose,
					expectedSessionSignerCount: appointments.expectedSessionSignerCount,
					sessionSignerRoles: appointments.sessionSignerRoles,
					clientRecordingRequested: appointments.clientRecordingRequested,
					enpRecordingRequested: appointments.enpRecordingRequested,
					durationMinutes: appointments.durationMinutes,
				})
				.from(appointments)
				.where(inArray(appointments.id, appointmentIds)),
			db
				.select({
					appointmentId: clientTokenLedger.appointmentId,
					userId: clientTokenLedger.userId,
					entryType: clientTokenLedger.entryType,
					amountTokens: clientTokenLedger.amountTokens,
					postpaidTokens: clientTokenLedger.postpaidTokens,
					createdAt: clientTokenLedger.createdAt,
				})
				.from(clientTokenLedger)
				.where(
					and(
						inArray(clientTokenLedger.appointmentId, appointmentIds),
						inArray(clientTokenLedger.entryType, [...APPOINTMENT_QREDIT_CHARGE_TYPES])
					)
				),
			db
				.select({
					quoteAppointmentId: documentReviewRequests.quoteAppointmentId,
					approvedAppointmentId: documentReviewRequests.approvedAppointmentId,
					uploadLimitMb: documentReviewRequests.uploadLimitMb,
				})
				.from(documentReviewRequests)
				.where(
					or(
						inArray(documentReviewRequests.quoteAppointmentId, appointmentIds),
						inArray(documentReviewRequests.approvedAppointmentId, appointmentIds)
					)
				),
		])

		const uploadLimitByAppointment = new Map<string, number | null>()
		for (const id of appointmentIds) uploadLimitByAppointment.set(id, null)
		for (const row of uploadLimitRows) {
			if (row.approvedAppointmentId && uploadLimitByAppointment.has(row.approvedAppointmentId)) {
				uploadLimitByAppointment.set(row.approvedAppointmentId, row.uploadLimitMb)
			}
			if (
				row.quoteAppointmentId &&
				uploadLimitByAppointment.has(row.quoteAppointmentId) &&
				(uploadLimitByAppointment.get(row.quoteAppointmentId) ?? null) === null
			) {
				uploadLimitByAppointment.set(row.quoteAppointmentId, row.uploadLimitMb)
			}
		}

		const ledgerByAppointment = new Map<
			string,
			{
				entryType: string
				amountTokens: number
				postpaidTokens: number
				createdAt: Date
			}[]
		>()
		const apptById = new Map(apptRows.map(row => [row.id, row]))
		for (const row of ledgerRows) {
			if (!row.appointmentId) continue
			const appt = apptById.get(row.appointmentId)
			if (!appt || row.userId !== appt.enpUserId) continue
			const list = ledgerByAppointment.get(row.appointmentId) ?? []
			list.push({
				entryType: row.entryType,
				amountTokens: row.amountTokens,
				postpaidTokens: row.postpaidTokens,
				createdAt: row.createdAt,
			})
			ledgerByAppointment.set(row.appointmentId, list)
		}

		for (const appt of apptRows) {
			const rows = ledgerByAppointment.get(appt.id)
			if (!rows?.length) continue
			const declaredCount = Math.max(2, appt.expectedSessionSignerCount ?? 2)
			const declaredRoles = appt.sessionSignerRoles ?? defaultSessionSignerRoles(declaredCount)
			const estimate = estimateSessionTokenCharge({
				expectedSessionSignerCount: declaredCount,
				sessionSignerRoles: declaredRoles,
				documentCount: 0,
				sessionMode: appt.sessionMode,
				appointmentPurpose: appt.appointmentPurpose ?? "notarization",
				durationMinutes: appt.durationMinutes,
				clientRecordingRequested: Boolean(appt.clientRecordingRequested),
				enpRecordingRequested: Boolean(appt.enpRecordingRequested),
				uploadLimitMb: uploadLimitByAppointment.get(appt.id) ?? null,
				enpUserId: appt.enpUserId,
			})
			const summary = summarizeAppointmentQreditCharges(rows, estimate.breakdown)
			if (summary) charged.set(appt.id, summary)
		}

		return charged
	}
}
