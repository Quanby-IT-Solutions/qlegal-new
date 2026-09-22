import { Injectable, InternalServerErrorException, NotFoundException } from "@nestjs/common"
import { and, count, desc, eq, inArray, isNull, or, sql, type SQL } from "drizzle-orm"

import {
	formatTicketCode,
	type TicketAnalyticsMineResult,
	type TicketTimelineItem,
} from "@repo/contracts"
import { auditEvents, dmConversations, dmMessages, tickets, users } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import { type V1Inputs } from "@/config/contract-types"

type CreateTicketInput = V1Inputs["ticket"]["submit"]
type TicketIdInput = V1Inputs["ticket"]["get"]
type TicketRow = typeof tickets.$inferSelect
type TicketAuditEventRow = typeof auditEvents.$inferSelect
type TicketStatus = TicketRow["status"]

type TicketAnalyticsQueryRow = {
	summary: unknown
	categoryBreakdown: unknown
	statusBreakdown: unknown
	submissionTrend: unknown
}

function analyticsJson<T>(value: unknown, fallback: T): T {
	if (typeof value === "string") {
		try {
			return JSON.parse(value) as T
		} catch {
			return fallback
		}
	}
	return (value as T | null | undefined) ?? fallback
}

function ticketAnalyticsBounds(input: { from?: string; to?: string }) {
	const today = new Date()
	const to = input.to ?? today.toISOString().slice(0, 10)
	const from = input.from ?? new Date(today.getTime() - 29 * 86_400_000).toISOString().slice(0, 10)

	return {
		from,
		to,
	}
}

function ticketAnalyticsCategoryFilter(
	category: NonNullable<V1Inputs["ticket"]["analyticsMine"]["category"]>
): SQL {
	if (category === "other") {
		return sql`(t.category = ${category} OR t.category IS NULL)`
	}
	return sql`t.category = ${category}`
}

function prettyLabel(value: string): string {
	return value.replace(/_/g, " ").replace(/^\w/, char => char.toUpperCase())
}

function isTicketStatus(value: unknown): value is TicketStatus {
	return (
		value === "received" || value === "in_progress" || value === "resolved" || value === "closed"
	)
}

function readStatusPayload(
	payload: unknown
): { from: TicketStatus | null; to: TicketStatus } | null {
	if (!payload || typeof payload !== "object") return null
	const record = payload as Record<string, unknown>
	if (!isTicketStatus(record.to)) return null
	return {
		from: isTicketStatus(record.from) ? record.from : null,
		to: record.to,
	}
}

@Injectable()
export class TicketsService {
	private buildTimeline(
		row: TicketRow,
		auditRows: TicketAuditEventRow[] = []
	): TicketTimelineItem[] {
		const timeline: TicketTimelineItem[] = [
			{
				type: "submitted",
				label: "Ticket submitted",
				occurredAt: row.createdAt.toISOString(),
			},
			{
				type: "status",
				label: "Status: Received",
				occurredAt: row.createdAt.toISOString(),
				from: null,
				to: "received",
			},
		]
		let hasCurrentStatus = row.status === "received"
		let hasViewedEvent = false

		for (const audit of auditRows) {
			if (audit.eventType === "admin_ticket_viewed") {
				hasViewedEvent = true
				timeline.push({
					type: "viewed",
					label: "Viewed by support",
					occurredAt: audit.occurredAt.toISOString(),
					actorUserId: audit.actorUserId,
				})
				continue
			}

			if (audit.eventType !== "admin_ticket_status_updated") continue
			const statusPayload = readStatusPayload(audit.payload)
			if (!statusPayload) continue
			hasCurrentStatus ||= statusPayload.to === row.status
			timeline.push({
				type: "status",
				label: `Status: ${prettyLabel(statusPayload.to)}`,
				occurredAt: audit.occurredAt.toISOString(),
				from: statusPayload.from,
				to: statusPayload.to,
			})
		}

		if (row.firstViewedAt && !hasViewedEvent) {
			timeline.push({
				type: "viewed",
				label: "Viewed by support",
				occurredAt: row.firstViewedAt.toISOString(),
				actorUserId: row.firstViewedByUserId,
			})
		}

		if (!hasCurrentStatus) {
			timeline.push({
				type: "status",
				label: `Status: ${prettyLabel(row.status)}`,
				occurredAt: row.updatedAt.toISOString(),
				from: null,
				to: row.status,
			})
		}

		return timeline.sort(
			(a, b) => new Date(a.occurredAt).getTime() - new Date(b.occurredAt).getTime()
		)
	}

	private async listTicketTimelineAudits(id: number) {
		return db
			.select()
			.from(auditEvents)
			.where(
				and(
					inArray(auditEvents.eventType, ["admin_ticket_status_updated", "admin_ticket_viewed"]),
					eq(auditEvents.targetTable, "tickets"),
					eq(auditEvents.targetId, String(id))
				)
			)
			.orderBy(desc(auditEvents.occurredAt))
	}

	private async findLinkedSupportReply({
		ticketId,
		authorId,
	}: {
		ticketId: number
		authorId: string
	}) {
		const [message] = await db
			.select({
				conversationId: dmMessages.conversationId,
				createdAt: dmMessages.createdAt,
			})
			.from(dmMessages)
			.innerJoin(dmConversations, eq(dmConversations.id, dmMessages.conversationId))
			.innerJoin(users, eq(users.id, dmMessages.senderUserId))
			.where(
				and(
					eq(dmMessages.ticketId, ticketId),
					inArray(users.platformRole, ["super_admin"]),
					isNull(users.deletedAt),
					or(eq(dmConversations.lowUserId, authorId), eq(dmConversations.highUserId, authorId))
				)
			)
			.orderBy(desc(dmMessages.createdAt))
			.limit(1)

		return {
			supportConversationId: message?.conversationId ?? null,
			hasSupportMessage: Boolean(message),
			lastSupportMessageAt: message?.createdAt.toISOString() ?? null,
		}
	}

	private toTicket(row: TicketRow, auditRows: TicketAuditEventRow[] = []) {
		const category = row.category ?? "other"

		return {
			id: row.id,
			ticketCode: formatTicketCode(category, row.id),
			category,
			name: row.name,
			email: row.email,
			subject: row.subject,
			priority: row.priority,
			concern: row.concern,
			status: row.status,
			authorId: row.authorId,
			firstViewedAt: row.firstViewedAt?.toISOString() ?? null,
			firstViewedByUserId: row.firstViewedByUserId,
			isUnread: row.firstViewedAt === null,
			timeline: this.buildTimeline(row, auditRows),
			createdAt: row.createdAt.toISOString(),
			updatedAt: row.updatedAt.toISOString(),
		}
	}

	async findAll() {
		const result = await db.select().from(tickets).orderBy(desc(tickets.createdAt))
		return result.map(row => this.toTicket(row))
	}

	async findOne({ id }: { id: TicketIdInput["id"] }) {
		const idNum = id as number
		const [ticket] = await db.select().from(tickets).where(eq(tickets.id, idNum))
		if (!ticket) throw new NotFoundException(`Ticket with ID ${idNum} not found`)
		return this.toTicket(ticket)
	}

	async submit({ payload }: { payload: CreateTicketInput }) {
		const [ticket] = await db
			.insert(tickets)
			.values({
				name: payload.name,
				email: payload.email,
				subject: payload.subject,
				priority: payload.priority ?? "medium",
				concern: payload.concern,
				category: payload.category,
			})
			.returning()
		if (!ticket) throw new InternalServerErrorException("Ticket not created")
		return this.toTicket(ticket)
	}

	async listMine({ authorId, input }: { authorId: string; input: V1Inputs["ticket"]["listMine"] }) {
		const filters = [eq(tickets.authorId, authorId)]
		if (input.status) {
			filters.push(eq(tickets.status, input.status))
		} else if (input.statusGroup === "active") {
			filters.push(inArray(tickets.status, ["received", "in_progress"]))
		} else if (input.statusGroup === "history") {
			filters.push(inArray(tickets.status, ["resolved", "closed"]))
		}
		const where = and(...filters)
		const limit = typeof input.limit === "number" ? input.limit : 20
		const offset = typeof input.offset === "number" ? input.offset : 0
		const [countRow] = await db.select({ n: count() }).from(tickets).where(where)
		const rows = await db
			.select()
			.from(tickets)
			.where(where)
			.orderBy(desc(tickets.createdAt))
			.limit(limit)
			.offset(offset)

		return {
			items: rows.map(row => this.toTicket(row)),
			total: Number(countRow?.n ?? 0),
		}
	}

	async getMine({ authorId, id }: { authorId: string; id: number }) {
		const [ticket] = await db
			.select()
			.from(tickets)
			.where(and(eq(tickets.id, id), eq(tickets.authorId, authorId)))
			.limit(1)
		if (!ticket) throw new NotFoundException(`Ticket with ID ${id} not found`)
		const [auditRows, supportReply] = await Promise.all([
			this.listTicketTimelineAudits(id),
			this.findLinkedSupportReply({ ticketId: id, authorId }),
		])
		return { ...this.toTicket(ticket, auditRows), ...supportReply }
	}

	async submitMine({
		authorId,
		payload,
	}: {
		authorId: string
		payload: V1Inputs["ticket"]["submitMine"]
	}) {
		const [ticket] = await db
			.insert(tickets)
			.values({
				name: payload.name,
				email: payload.email,
				subject: payload.subject,
				priority: payload.priority ?? "medium",
				concern: payload.concern,
				category: payload.category,
				authorId,
			})
			.returning()
		if (!ticket) throw new InternalServerErrorException("Ticket not created")
		return this.toTicket(ticket)
	}

	async analyticsMine({
		authorId,
		input,
	}: {
		authorId: string
		input: V1Inputs["ticket"]["analyticsMine"]
	}): Promise<TicketAnalyticsMineResult> {
		const { from, to } = ticketAnalyticsBounds(input)
		const filters: SQL[] = [
			sql`t.author_id = ${authorId}`,
			sql`t.created_at >= ${from}::date`,
			sql`t.created_at < (${to}::date + interval '1 day')`,
		]
		if (input.status) filters.push(sql`t.status = ${input.status}`)
		if (input.category) filters.push(ticketAnalyticsCategoryFilter(input.category))

		const result = await db.execute(sql`
			WITH filtered_tickets AS (
				SELECT t.id, t.category, t.status, t.created_at
				FROM tickets AS t
				WHERE ${sql.join(filters, sql` AND `)}
			), days AS (
				SELECT generate_series(${from}::date, ${to}::date, interval '1 day')::date AS day
			)
			SELECT
				(SELECT json_build_object(
					'submitted', count(*)::int,
					'open', count(*) FILTER (WHERE status = 'received')::int,
					'inProgress', count(*) FILTER (WHERE status = 'in_progress')::int,
					'resolved', count(*) FILTER (WHERE status = 'resolved')::int,
					'closed', count(*) FILTER (WHERE status = 'closed')::int
				) FROM filtered_tickets) AS summary,
				(SELECT COALESCE(json_agg(json_build_object('key', category, 'count', count) ORDER BY count DESC, category), '[]'::json)
					FROM (SELECT COALESCE(category, 'other') AS category, count(*)::int AS count FROM filtered_tickets GROUP BY COALESCE(category, 'other')) AS category_counts
				) AS "categoryBreakdown",
				(SELECT COALESCE(json_agg(json_build_object('key', status, 'count', count) ORDER BY count DESC, status), '[]'::json)
					FROM (SELECT status, count(*)::int AS count FROM filtered_tickets GROUP BY status) AS status_counts
				) AS "statusBreakdown",
				(SELECT COALESCE(json_agg(json_build_object(
					'date', to_char(days.day, 'YYYY-MM-DD'),
					'submitted', COALESCE(submissions.count, 0)::int
				) ORDER BY days.day), '[]'::json)
					FROM days
					LEFT JOIN (SELECT created_at::date AS day, count(*)::int AS count FROM filtered_tickets GROUP BY created_at::date) AS submissions ON submissions.day = days.day
				) AS "submissionTrend"
		`)
		const row = (result as unknown as { rows: TicketAnalyticsQueryRow[] }).rows[0]

		return {
			range: { from, to },
			totals: analyticsJson(row?.summary, {
				submitted: 0,
				open: 0,
				inProgress: 0,
				resolved: 0,
				closed: 0,
			}),
			categoryBreakdown: analyticsJson<TicketAnalyticsMineResult["categoryBreakdown"]>(
				row?.categoryBreakdown,
				[]
			),
			statusBreakdown: analyticsJson<TicketAnalyticsMineResult["statusBreakdown"]>(
				row?.statusBreakdown,
				[]
			),
			submissionTrend: analyticsJson<TicketAnalyticsMineResult["submissionTrend"]>(
				row?.submissionTrend,
				[]
			),
		}
	}
}
