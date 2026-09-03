import { Injectable, InternalServerErrorException, NotFoundException } from "@nestjs/common"
import { and, count, desc, eq } from "drizzle-orm"

import { tickets } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import { type V1Inputs } from "@/config/contract-types"

type CreateTicketInput = V1Inputs["ticket"]["submit"]
type TicketIdInput = V1Inputs["ticket"]["get"]

@Injectable()
export class TicketsService {
	private toTicket(row: typeof tickets.$inferSelect) {
		return {
			id: row.id,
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
			})
			.returning()
		if (!ticket) throw new InternalServerErrorException("Ticket not created")
		return this.toTicket(ticket)
	}

	async listMine({ authorId, input }: { authorId: string; input: V1Inputs["ticket"]["listMine"] }) {
		const filters = [eq(tickets.authorId, authorId)]
		if (input.status) filters.push(eq(tickets.status, input.status))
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
		return this.toTicket(ticket)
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
				authorId,
			})
			.returning()
		if (!ticket) throw new InternalServerErrorException("Ticket not created")
		return this.toTicket(ticket)
	}
}
