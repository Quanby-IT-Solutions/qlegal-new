import { Injectable } from "@nestjs/common"
import { ORPCError } from "@orpc/server"
import { and, count, desc, eq, sql, type SQL } from "drizzle-orm"

import type { NotarizationLogsQuery, NotarizationLogsResult } from "@repo/contracts"
import { enpProfiles, registryActs, users } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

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

type LogRow = NotarizationLogsResult["rows"][number]
type ActType = LogRow["actType"]
type CompletionStatus = LogRow["completionStatus"]
type ScStatus = LogRow["scStatus"]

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

function likePattern(value: string): string {
	return `%${value.replace(/[%_\\]/g, "")}%`
}

@Injectable()
export class NotarizationLogsService {
	async list(input: NotarizationLogsQuery): Promise<NotarizationLogsResult> {
		const query = this.resolveQuery(input)
		const singleDay = query.from === query.to
		const prior = previousPeriod(query.from, query.to)

		const [summary, previousCompleted, byActType, byEnp, hourRows, rows] = await Promise.all([
			this.summarize(query),
			this.countCompleted({ ...query, from: prior.from, to: prior.to }),
			this.countByActType(query),
			this.countByEnp(query),
			singleDay ? this.countByHour(query) : Promise.resolve([]),
			this.selectRows(query),
		])

		const hourMap = new Map(hourRows.map(row => [row.hour, row.count]))

		return {
			timeZone: NOTARIZATION_LOG_TIME_ZONE,
			from: query.from,
			to: query.to,
			generatedAt: new Date().toISOString(),
			summary: {
				...summary,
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
			total: summary.total,
			limit: query.limit,
			offset: query.offset,
			rows,
		}
	}

	private resolveQuery(input: NotarizationLogsQuery): ResolvedQuery {
		const today = manilaToday()
		let from: string
		let to: string
		try {
			from = assertIsoDate(input.from ?? today)
			to = assertIsoDate(input.to ?? today)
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

	private async countByEnp(query: ResolvedQuery): Promise<NotarizationLogsResult["byEnp"]> {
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

	private async selectRows(query: ResolvedQuery): Promise<LogRow[]> {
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
			appointmentId: row.appointmentId,
		}))
	}
}
