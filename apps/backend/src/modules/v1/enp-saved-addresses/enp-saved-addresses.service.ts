import { Injectable } from "@nestjs/common"
import { ORPCError } from "@orpc/server"
import { and, desc, eq } from "drizzle-orm"

import type { EnpSavedAddress } from "@repo/contracts"
import { enpSavedAddresses } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"

export function normalizeMeetingAddress(raw: string): string {
	return raw.trim().replace(/\s+/g, " ")
}

function shape(row: typeof enpSavedAddresses.$inferSelect): EnpSavedAddress {
	return {
		id: row.id,
		address: row.address,
		lastUsedAt: row.lastUsedAt,
		createdAt: row.createdAt,
	}
}

/** Remember an address the ENP just quoted with, or bump it to the top if already saved. */
export async function rememberEnpMeetingAddress(enpUserId: string, address: string): Promise<void> {
	const now = new Date()
	await db
		.insert(enpSavedAddresses)
		.values({ enpUserId, address, lastUsedAt: now, createdAt: now })
		.onConflictDoUpdate({
			target: [enpSavedAddresses.enpUserId, enpSavedAddresses.address],
			set: { lastUsedAt: now },
		})
}

@Injectable()
export class EnpSavedAddressesService {
	async listMine(ctx: QlegalSessionContext | null): Promise<EnpSavedAddress[]> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		const rows = await db
			.select()
			.from(enpSavedAddresses)
			.where(eq(enpSavedAddresses.enpUserId, ctx.userId))
			.orderBy(desc(enpSavedAddresses.lastUsedAt))
		return rows.map(shape)
	}

	async delete(ctx: QlegalSessionContext | null, id: string): Promise<{ ok: true; id: string }> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		const [deleted] = await db
			.delete(enpSavedAddresses)
			.where(and(eq(enpSavedAddresses.id, id), eq(enpSavedAddresses.enpUserId, ctx.userId)))
			.returning({ id: enpSavedAddresses.id })
		if (!deleted) throw new ORPCError("NOT_FOUND", { message: "Saved address not found" })
		return { ok: true as const, id: deleted.id }
	}
}
