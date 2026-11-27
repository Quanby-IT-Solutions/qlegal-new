import { and, count, eq, isNull, ne, sql, type SQL } from "drizzle-orm"
import type { AnyPgColumn } from "drizzle-orm/pg-core"

import {
	resolveAccountRole,
	type AdminOverviewInsights,
	type AdminOverviewLeader,
	type AdminOverviewMonth,
} from "@repo/contracts"
import {
	appointments,
	documentReviewRequests,
	enpProfiles,
	paymentIntents,
	registryActs,
	users,
} from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import { notarizationLogEmailNotExcluded } from "@/modules/v1/notarization-logs/notarization-log-excluded-enps"

export const ADMIN_OVERVIEW_TIME_ZONE = "Asia/Manila"
export const ADMIN_OVERVIEW_MONTHS = 12
const LEADERBOARD_SIZE = 3

export type ManilaMonthWindow = {
	/** `YYYY-MM` keys, oldest first; the last one is the current Manila month. */
	keys: string[]
	/** `YYYY-MM-01` of the oldest month, for the SQL lower bound. */
	startDate: string
	thisMonth: string
	lastMonth: string
}

function monthKey(year: number, monthIndex: number): string {
	const d = new Date(Date.UTC(year, monthIndex, 1))
	return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`
}

/** The last `months` Asia/Manila calendar months ending with the one `now` falls in. */
export function manilaMonthWindow(now: Date, months = ADMIN_OVERVIEW_MONTHS): ManilaMonthWindow {
	const parts = new Intl.DateTimeFormat("en-CA", {
		timeZone: ADMIN_OVERVIEW_TIME_ZONE,
		year: "numeric",
		month: "2-digit",
	}).formatToParts(now)
	const year = Number(parts.find(p => p.type === "year")?.value)
	const monthIndex = Number(parts.find(p => p.type === "month")?.value) - 1
	const size = Math.max(2, months)
	const keys = Array.from({ length: size }, (_, i) => monthKey(year, monthIndex - (size - 1 - i)))
	return {
		keys,
		startDate: `${keys[0]}-01`,
		thisMonth: keys[keys.length - 1]!,
		lastMonth: keys[keys.length - 2]!,
	}
}

type MonthMetric = Exclude<keyof AdminOverviewMonth, "month">

/** Merge sparse per-metric month counts into a zero-filled series in window order. */
export function fillMonthlySeries(
	keys: string[],
	series: Partial<Record<MonthMetric, { month: string; value: number }[]>>
): AdminOverviewMonth[] {
	const rows = new Map<string, AdminOverviewMonth>(
		keys.map(month => [
			month,
			{ month, notarizations: 0, consultations: 0, revenuePhp: 0, newUsers: 0 },
		])
	)
	for (const [metric, points] of Object.entries(series) as [
		MonthMetric,
		{ month: string; value: number }[],
	][]) {
		for (const point of points ?? []) {
			const row = rows.get(point.month)
			if (row) row[metric] += point.value
		}
	}
	return keys.map(month => rows.get(month)!)
}

export function num(value: unknown): number {
	const parsed = Number(value)
	return Number.isFinite(parsed) ? parsed : 0
}

/** Leader display name: practice-profile name first, then the account name. */
export function leaderName(profileName: string | null | undefined, accountName: string | null) {
	return profileName?.trim() || accountName?.trim() || "Unnamed professional"
}

/**
 * `YYYY-MM` of a `timestamp without time zone` column that stores UTC clock time, in Manila.
 */
function manilaMonthOf(column: AnyPgColumn | SQL): SQL<string> {
	return sql<string>`to_char((${column} AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Manila', 'YYYY-MM')`
}

/** Manila midnight on `isoDate`, as the UTC clock time those columns store. */
function manilaDayStart(isoDate: string): SQL {
	return sql`((${isoDate}::date)::timestamp AT TIME ZONE 'Asia/Manila') AT TIME ZONE 'UTC'`
}

const profileName = sql<string>`concat_ws(' ', ${enpProfiles.prefix}, ${enpProfiles.firstName}, ${enpProfiles.lastName})`

/** Admin Overview insights: aggregates only (names, counts, sums), platform-wide. */
export async function loadAdminOverviewInsights(now = new Date()): Promise<AdminOverviewInsights> {
	const window = manilaMonthWindow(now)
	const windowStart = manilaDayStart(window.startDate)
	const thisMonthStart = manilaDayStart(`${window.thisMonth}-01`)

	const completedAct = and(
		eq(registryActs.completionStatus, "completed"),
		notarizationLogEmailNotExcluded(users.email)
	)!
	const consultationEndedAt = sql`coalesce(${appointments.enbSigningCompletedAt}, ${appointments.scheduledAt})`
	const endedConsultation = and(
		eq(appointments.appointmentPurpose, "consultation"),
		eq(appointments.status, "ended")
	)!
	const revenueAt = sql`coalesce(${paymentIntents.paidAt}, ${paymentIntents.createdAt})`

	const actMonth = manilaMonthOf(registryActs.executedAt)
	const consultMonth = manilaMonthOf(consultationEndedAt)
	const revenueMonth = manilaMonthOf(revenueAt)
	const userMonth = manilaMonthOf(users.createdAt)

	const [
		actMonthly,
		consultMonthly,
		revenueMonthly,
		userMonthly,
		professionals,
		actTotals,
		consultTotals,
		topNotaryRows,
		topConsultantRows,
		actTypeRows,
		statusRows,
	] = await Promise.all([
		db
			.select({ month: actMonth, value: count() })
			.from(registryActs)
			.innerJoin(users, eq(users.id, registryActs.enpUserId))
			.where(and(completedAct, sql`${registryActs.executedAt} >= ${windowStart}`))
			.groupBy(actMonth),
		db
			.select({ month: consultMonth, value: count() })
			.from(appointments)
			.where(and(endedConsultation, sql`${consultationEndedAt} >= ${windowStart}`))
			.groupBy(consultMonth),
		db
			.select({
				month: revenueMonth,
				value: sql<number>`coalesce(sum(${paymentIntents.amount}), 0)::bigint`,
			})
			.from(paymentIntents)
			.where(and(eq(paymentIntents.status, "succeeded"), sql`${revenueAt} >= ${windowStart}`))
			.groupBy(revenueMonth),
		db
			.select({ month: userMonth, value: count() })
			.from(users)
			.where(sql`${users.createdAt} >= ${windowStart}`)
			.groupBy(userMonth),
		db
			.select({
				activeEnps: sql<number>`count(*) filter (where ${enpProfiles.commissionCertificateStatus} = 'approved')::int`,
				activeLawyers: sql<number>`count(*) filter (where ${enpProfiles.commissionCertificateStatus} <> 'approved' and (${enpProfiles.courseCompletedAt} is not null or ${enpProfiles.lawyerVerificationStatus} = 'approved'))::int`,
			})
			.from(enpProfiles)
			.innerJoin(users, eq(users.id, enpProfiles.userId))
			.where(isNull(users.deletedAt))
			.then(r => r[0]),
		db
			.select({
				total: count(),
				activeThisMonth: sql<number>`count(distinct ${registryActs.enpUserId}) filter (where ${registryActs.executedAt} >= ${thisMonthStart})::int`,
				avgFeePhp: sql<number>`coalesce(round(avg(${registryActs.feePhp}) filter (where ${registryActs.feePhp} > 0)), 0)::int`,
			})
			.from(registryActs)
			.innerJoin(users, eq(users.id, registryActs.enpUserId))
			.where(completedAct)
			.then(r => r[0]),
		db
			.select({
				total: count(),
				activeThisMonth: sql<number>`count(distinct ${appointments.enpUserId}) filter (where ${consultationEndedAt} >= ${thisMonthStart})::int`,
			})
			.from(appointments)
			.where(endedConsultation)
			.then(r => r[0]),
		db
			.select({
				userId: registryActs.enpUserId,
				profileName,
				accountName: users.name,
				image: users.image,
				commissionCertificateStatus: enpProfiles.commissionCertificateStatus,
				courseCompletedAt: enpProfiles.courseCompletedAt,
				lawyerVerificationStatus: enpProfiles.lawyerVerificationStatus,
				count: count(),
				feePhp: sql<number>`coalesce(sum(${registryActs.feePhp}), 0)::bigint`,
			})
			.from(registryActs)
			.innerJoin(users, eq(users.id, registryActs.enpUserId))
			.leftJoin(enpProfiles, eq(enpProfiles.userId, registryActs.enpUserId))
			.where(and(completedAct, isNull(users.deletedAt)))
			.groupBy(
				registryActs.enpUserId,
				users.name,
				users.image,
				enpProfiles.prefix,
				enpProfiles.firstName,
				enpProfiles.lastName,
				enpProfiles.commissionCertificateStatus,
				enpProfiles.courseCompletedAt,
				enpProfiles.lawyerVerificationStatus
			)
			.orderBy(sql`count(*) desc`, sql`coalesce(sum(${registryActs.feePhp}), 0) desc`)
			.limit(LEADERBOARD_SIZE),
		db
			.select({
				userId: appointments.enpUserId,
				profileName,
				accountName: users.name,
				image: users.image,
				commissionCertificateStatus: enpProfiles.commissionCertificateStatus,
				courseCompletedAt: enpProfiles.courseCompletedAt,
				lawyerVerificationStatus: enpProfiles.lawyerVerificationStatus,
				count: sql<number>`count(distinct ${appointments.id})::int`,
				feePhp: sql<number>`coalesce(sum(${documentReviewRequests.quoteFeePhp}), 0)::bigint`,
			})
			.from(appointments)
			.innerJoin(users, eq(users.id, appointments.enpUserId))
			.leftJoin(enpProfiles, eq(enpProfiles.userId, appointments.enpUserId))
			.leftJoin(
				documentReviewRequests,
				eq(documentReviewRequests.approvedAppointmentId, appointments.id)
			)
			.where(and(endedConsultation, isNull(users.deletedAt)))
			.groupBy(
				appointments.enpUserId,
				users.name,
				users.image,
				enpProfiles.prefix,
				enpProfiles.firstName,
				enpProfiles.lastName,
				enpProfiles.commissionCertificateStatus,
				enpProfiles.courseCompletedAt,
				enpProfiles.lawyerVerificationStatus
			)
			.orderBy(
				sql`count(distinct ${appointments.id}) desc`,
				sql`coalesce(sum(${documentReviewRequests.quoteFeePhp}), 0) desc`
			)
			.limit(LEADERBOARD_SIZE),
		db
			.select({ actType: registryActs.actType, count: count() })
			.from(registryActs)
			.innerJoin(users, eq(users.id, registryActs.enpUserId))
			.where(completedAct)
			.groupBy(registryActs.actType),
		db
			.select({ status: appointments.status, count: count() })
			.from(appointments)
			.where(ne(appointments.kind, "commission_hearing"))
			.groupBy(appointments.status),
	])

	const toPoints = (rows: { month: string; value: unknown }[]) =>
		rows.map(row => ({ month: row.month, value: num(row.value) }))
	const monthly = fillMonthlySeries(window.keys, {
		notarizations: toPoints(actMonthly),
		consultations: toPoints(consultMonthly),
		revenuePhp: toPoints(revenueMonthly),
		newUsers: toPoints(userMonthly),
	})
	const thisMonth = monthly[monthly.length - 1]!
	const lastMonth = monthly[monthly.length - 2]!

	const toLeader = (row: (typeof topNotaryRows)[number]): AdminOverviewLeader => ({
		userId: row.userId,
		name: leaderName(row.profileName, row.accountName),
		image: row.image ?? null,
		role: resolveAccountRole({
			hasEnpProfile: row.commissionCertificateStatus !== null,
			commissionCertificateStatus: row.commissionCertificateStatus,
			courseCompletedAt: row.courseCompletedAt,
			lawyerVerificationStatus: row.lawyerVerificationStatus,
		}),
		count: num(row.count),
		feePhp: num(row.feePhp),
	})

	return {
		timeZone: ADMIN_OVERVIEW_TIME_ZONE,
		generatedAt: now.toISOString(),
		kpis: {
			activeEnps: num(professionals?.activeEnps),
			activeLawyers: num(professionals?.activeLawyers),
			notariesActiveThisMonth: num(actTotals?.activeThisMonth),
			lawyersActiveThisMonth: num(consultTotals?.activeThisMonth),
			notarizations: { thisMonth: thisMonth.notarizations, lastMonth: lastMonth.notarizations },
			consultations: { thisMonth: thisMonth.consultations, lastMonth: lastMonth.consultations },
			revenuePhp: { thisMonth: thisMonth.revenuePhp, lastMonth: lastMonth.revenuePhp },
			newUsers: { thisMonth: thisMonth.newUsers, lastMonth: lastMonth.newUsers },
			totalNotarizations: num(actTotals?.total),
			totalConsultations: num(consultTotals?.total),
			avgNotarizationFeePhp: num(actTotals?.avgFeePhp),
		},
		monthly,
		topNotaries: topNotaryRows.map(toLeader),
		topConsultants: topConsultantRows.map(toLeader),
		actTypes: actTypeRows
			.map(row => ({ actType: row.actType, count: num(row.count) }))
			.sort((a, b) => b.count - a.count),
		appointmentStatuses: statusRows
			.map(row => ({ status: row.status, count: num(row.count) }))
			.sort((a, b) => b.count - a.count),
	}
}
