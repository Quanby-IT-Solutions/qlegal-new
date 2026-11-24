import { Injectable } from "@nestjs/common"
import { ORPCError } from "@orpc/server"
import { and, count, desc, eq, sql, type SQL } from "drizzle-orm"
import { alias } from "drizzle-orm/pg-core"

import type {
	ConsultationLogRow,
	ConsultationLogsQuery,
	ConsultationLogsResult,
	ConsultationLogStage,
} from "@repo/contracts"
import { appointments, documentReviewRequests, enpProfiles, users } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import {
	addIsoDays,
	assertIsoDate,
	inclusiveDayCount,
	manilaToday,
	NOTARIZATION_LOG_MAX_DAYS,
	NOTARIZATION_LOG_TIME_ZONE,
	previousPeriod,
} from "@/modules/v1/notarization-logs/notarization-log-range"
import { resolveUploadLatestEvent } from "@/modules/v1/notarization-logs/upload-latest-event"

function num(value: unknown): number {
	const parsed = Number(value)
	return Number.isFinite(parsed) ? parsed : 0
}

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

function likePattern(value: string): string {
	return `%${value.replace(/[%_\\]/g, "")}%`
}

@Injectable()
export class ConsultationLogsService {
	async list(input: ConsultationLogsQuery): Promise<ConsultationLogsResult> {
		const { from, to } = this.resolveRange(input.from, input.to)
		const endExclusive = addIsoDays(to, 1)
		const prior = previousPeriod(from, to)
		const client = alias(users, "consult_client")
		const enp = alias(users, "consult_enp")
		const enpProfile = alias(enpProfiles, "consult_enp_profile")

		const stage = sql<ConsultationLogStage>`case
			when ${documentReviewRequests.status} in ('cancelled', 'declined', 'rejected') then 'cancelled'
			when ${documentReviewRequests.status} = 'open' then 'awaiting_lawyer'
			when ${documentReviewRequests.status} = 'pending' then 'under_review'
			when ${documentReviewRequests.status} = 'quote_sent' then 'quote_sent'
			when ${appointments.status} = 'ended' then 'completed'
			when ${appointments.status} = 'in_session' then 'in_session'
			else 'approved'
		end`

		const lastActivity = sql<Date>`greatest(
			${documentReviewRequests.updatedAt},
			coalesce(${appointments.updatedAt}, ${documentReviewRequests.updatedAt})
		)`

		const baseConditions: SQL[] = [
			eq(documentReviewRequests.appointmentPurpose, "consultation"),
			sql`${lastActivity} >= ((${from}::date)::timestamp AT TIME ZONE 'Asia/Manila') AT TIME ZONE 'UTC'`,
			sql`${documentReviewRequests.createdAt} < ((${endExclusive}::date)::timestamp AT TIME ZONE 'Asia/Manila') AT TIME ZONE 'UTC'`,
		]
		if (input.q) {
			const pattern = likePattern(input.q)
			baseConditions.push(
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
			baseConditions.push(eq(documentReviewRequests.enpUserId, input.enpUserId))
		}

		const joins = () =>
			db
				.select()
				.from(documentReviewRequests)
				.innerJoin(client, eq(client.id, documentReviewRequests.clientUserId))
				.leftJoin(enp, eq(enp.id, documentReviewRequests.enpUserId))
				.leftJoin(appointments, eq(appointments.id, documentReviewRequests.approvedAppointmentId))

		const [countRows, summaryRow, prevRow, enpRows, rows] = await Promise.all([
			db
				.select({ stage, count: count() })
				.from(documentReviewRequests)
				.innerJoin(client, eq(client.id, documentReviewRequests.clientUserId))
				.leftJoin(enp, eq(enp.id, documentReviewRequests.enpUserId))
				.leftJoin(appointments, eq(appointments.id, documentReviewRequests.approvedAppointmentId))
				.where(and(...baseConditions))
				.groupBy(stage),

			db
				.select({
					total: count(),
					completed: sql<number>`count(*) filter (where ${appointments.status} = 'ended')::int`,
					inSession: sql<number>`count(*) filter (where ${appointments.status} = 'in_session')::int`,
					cancelled: sql<number>`count(*) filter (where ${documentReviewRequests.status} in ('cancelled', 'declined', 'rejected'))::int`,
					uniqueLawyers: sql<number>`count(distinct ${documentReviewRequests.enpUserId})::int`,
					totalFeePhp: sql<number>`coalesce(sum(${documentReviewRequests.quoteFeePhp}), 0)::int`,
				})
				.from(documentReviewRequests)
				.innerJoin(client, eq(client.id, documentReviewRequests.clientUserId))
				.leftJoin(enp, eq(enp.id, documentReviewRequests.enpUserId))
				.leftJoin(appointments, eq(appointments.id, documentReviewRequests.approvedAppointmentId))
				.where(and(...baseConditions))
				.then(r => r[0]),

			db
				.select({
					completed: sql<number>`count(*) filter (where ${appointments.status} = 'ended')::int`,
				})
				.from(documentReviewRequests)
				.innerJoin(client, eq(client.id, documentReviewRequests.clientUserId))
				.leftJoin(enp, eq(enp.id, documentReviewRequests.enpUserId))
				.leftJoin(appointments, eq(appointments.id, documentReviewRequests.approvedAppointmentId))
				.where(
					and(
						eq(documentReviewRequests.appointmentPurpose, "consultation"),
						sql`greatest(${documentReviewRequests.updatedAt}, coalesce(${appointments.updatedAt}, ${documentReviewRequests.updatedAt})) >= ((${prior.from}::date)::timestamp AT TIME ZONE 'Asia/Manila') AT TIME ZONE 'UTC'`,
						sql`${documentReviewRequests.createdAt} < ((${addIsoDays(prior.to, 1)}::date)::timestamp AT TIME ZONE 'Asia/Manila') AT TIME ZONE 'UTC'`
					)
				)
				.then(r => r[0]),

			db
				.select({
					enpUserId: documentReviewRequests.enpUserId,
					enpName: sql<string>`concat_ws(' ', ${enpProfile.prefix}, ${enpProfile.firstName}, ${enpProfile.lastName})`,
					count: count(),
					completed: sql<number>`count(*) filter (where ${appointments.status} = 'ended')::int`,
					feePhp: sql<number>`coalesce(sum(${documentReviewRequests.quoteFeePhp}), 0)::int`,
				})
				.from(documentReviewRequests)
				.innerJoin(client, eq(client.id, documentReviewRequests.clientUserId))
				.leftJoin(enp, eq(enp.id, documentReviewRequests.enpUserId))
				.leftJoin(enpProfile, eq(enpProfile.userId, documentReviewRequests.enpUserId))
				.leftJoin(appointments, eq(appointments.id, documentReviewRequests.approvedAppointmentId))
				.where(and(...baseConditions, sql`${documentReviewRequests.enpUserId} is not null`))
				.groupBy(
					documentReviewRequests.enpUserId,
					enpProfile.prefix,
					enpProfile.firstName,
					enpProfile.lastName
				),

			db
				.select({
					id: documentReviewRequests.id,
					title: documentReviewRequests.title,
					stage,
					sessionMode: documentReviewRequests.sessionMode,
					clientName: client.name,
					clientEmail: client.email,
					enpName: enp.name,
					enpEmail: enp.email,
					scheduledAt: sql<Date | null>`coalesce(${appointments.scheduledAt}, ${documentReviewRequests.quoteScheduledAt})`,
					createdAt: documentReviewRequests.createdAt,
					lastActivityAt: lastActivity,
					drrStatus: documentReviewRequests.status,
					appointmentStatus: appointments.status,
					appointmentId: documentReviewRequests.approvedAppointmentId,
					cancelledBy: appointments.cancelledBy,
					cancelReason: sql<
						string | null
					>`coalesce(${appointments.declineReason}, ${appointments.cancelReasonCode}, ${documentReviewRequests.declineReason}, ${documentReviewRequests.rejectionReason})`,
					quoteSentAt: documentReviewRequests.quoteSentAt,
					respondedAt: documentReviewRequests.respondedAt,
					confirmedAt: appointments.confirmedAt,
					sessionStartedAt: appointments.enbSigningStartedAt,
					completedAt: appointments.enbSigningCompletedAt,
					paymentChannel: sql<
						string | null
					>`coalesce(${appointments.quotePaymentChannel}, ${documentReviewRequests.quotePaymentChannel})`,
					feePhp: documentReviewRequests.quoteFeePhp,
					durationMinutes: appointments.durationMinutes,
				})
				.from(documentReviewRequests)
				.innerJoin(client, eq(client.id, documentReviewRequests.clientUserId))
				.leftJoin(enp, eq(enp.id, documentReviewRequests.enpUserId))
				.leftJoin(appointments, eq(appointments.id, documentReviewRequests.approvedAppointmentId))
				.where(and(...baseConditions, ...(input.stage ? [sql`${stage} = ${input.stage}`] : [])))
				.orderBy(desc(lastActivity))
				.limit(input.limit)
				.offset(input.offset),
		])

		const stageCounts: ConsultationLogsResult["stageCounts"] = {
			awaiting_lawyer: 0,
			under_review: 0,
			quote_sent: 0,
			approved: 0,
			in_session: 0,
			completed: 0,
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
			summary: {
				total: num(summaryRow?.total),
				completed: num(summaryRow?.completed),
				inSession: num(summaryRow?.inSession),
				cancelled: num(summaryRow?.cancelled),
				uniqueLawyers: num(summaryRow?.uniqueLawyers),
				totalFeePhp: num(summaryRow?.totalFeePhp),
				previousCompleted: num(prevRow?.completed),
			},
			stageCounts,
			byEnp: enpRows
				.filter(row => row.enpUserId !== null)
				.map(row => ({
					enpUserId: row.enpUserId!,
					enpName: row.enpName?.trim() || "Unnamed lawyer",
					count: num(row.count),
					completed: num(row.completed),
					feePhp: num(row.feePhp),
				}))
				.sort((a, b) => b.count - a.count || b.completed - a.completed)
				.slice(0, 8),
			total,
			limit: input.limit,
			offset: input.offset,
			rows: rows.map(row => {
				const createdAt = toIso(row.createdAt)
				const latestEvent = resolveUploadLatestEvent({
					stage: row.stage,
					appointmentPurpose: "consultation",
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
					sessionMode: row.sessionMode,
					clientName: row.clientName?.trim() || row.clientEmail,
					clientEmail: row.clientEmail,
					enpName: row.enpName?.trim() || null,
					enpEmail: row.enpEmail || null,
					scheduledAt: toIsoOrNull(row.scheduledAt),
					createdAt,
					latestEventLabel: latestEvent.label,
					latestEventAt: latestEvent.at,
					drrStatus: row.drrStatus,
					appointmentStatus: row.appointmentStatus ?? null,
					appointmentId: row.appointmentId ?? null,
					cancelledBy: row.cancelledBy ?? null,
					cancelReason: row.cancelReason ?? null,
					quoteSentAt: toIsoOrNull(row.quoteSentAt ?? null),
					respondedAt: toIsoOrNull(row.respondedAt ?? null),
					confirmedAt: toIsoOrNull(row.confirmedAt ?? null),
					paymentChannel: row.paymentChannel ?? null,
					feePhp: row.feePhp ?? null,
					durationMinutes: row.durationMinutes ?? null,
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
}
