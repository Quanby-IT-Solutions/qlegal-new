import { Injectable, Logger } from "@nestjs/common"
import { and, desc, eq, ne } from "drizzle-orm"
import { ORPCError } from "@orpc/server"

import { tlpeSavedCards, users } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { env } from "@/config/env.config"
import { TlpeService } from "@/services/tlpe/tlpe.service"
import { tlpeConfigured } from "@/services/tlpe/tlpe.client"

@Injectable()
export class TlpeSavedCardsService {
	private readonly log = new Logger(TlpeSavedCardsService.name)

	constructor(private readonly tlpe: TlpeService) {}

	private shape(row: typeof tlpeSavedCards.$inferSelect) {
		return {
			id: row.id,
			maskedPan: row.maskedPan,
			brandLabel: row.brandLabel,
			status: row.status,
			isDefault: row.isDefault,
			createdAt: row.createdAt.toISOString(),
			updatedAt: row.updatedAt.toISOString(),
		}
	}

	async list(ctx: QlegalSessionContext | null) {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		const rows = await db
			.select()
			.from(tlpeSavedCards)
			.where(
				and(
					eq(tlpeSavedCards.userId, ctx.userId),
					ne(tlpeSavedCards.status, "deleted")
				)
			)
			.orderBy(desc(tlpeSavedCards.isDefault), desc(tlpeSavedCards.createdAt))

		return { cards: rows.map(r => this.shape(r)) }
	}

	async startRegistration(ctx: QlegalSessionContext | null) {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		if (!tlpeConfigured()) {
			throw new ORPCError("SERVICE_UNAVAILABLE", {
				message: "AltPayNet TLPE is not configured on this server",
			})
		}

		const [clientUser] = await db
			.select({ email: users.email, name: users.name })
			.from(users)
			.where(eq(users.id, ctx.userId))
			.limit(1)

		const now = new Date()
		const [pending] = await db
			.insert(tlpeSavedCards)
			.values({
				userId: ctx.userId,
				status: "pending",
				isDefault: false,
				createdAt: now,
				updatedAt: now,
			})
			.returning()

		if (!pending) {
			throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Could not create saved card row" })
		}

		const appUrl = (env.PUBLIC_APP_URL ?? "http://localhost:3001").replace(/\/$/, "")
		const callbackUrl = `${appUrl}/profile?focus=cards&savedCardId=${encodeURIComponent(pending.id)}`

		try {
			const page = await this.tlpe.createCardRegistrationPage({
				pendingCardId: pending.id,
				callbackUrl,
				customer: {
					email: clientUser?.email,
					name: clientUser?.name,
				},
			})

			await db
				.update(tlpeSavedCards)
				.set({
					updatedAt: new Date(),
					...(page.registrationPageId
						? { tlpeReference: page.registrationPageId }
						: {}),
				})
				.where(eq(tlpeSavedCards.id, pending.id))

			return {
				savedCardId: pending.id,
				redirectUrl: page.redirectUrl,
				status: "pending" as const,
			}
		} catch (e) {
			await db
				.update(tlpeSavedCards)
				.set({ status: "failed", updatedAt: new Date() })
				.where(eq(tlpeSavedCards.id, pending.id))
			if (e instanceof ORPCError) throw e
			const msg = e instanceof Error ? e.message : String(e)
			this.log.warn(`Card registration page failed: ${msg}`)
			throw new ORPCError("BAD_GATEWAY", {
				message: `AltPayNet card registration failed: ${msg}`,
			})
		}
	}

	async delete(ctx: QlegalSessionContext | null, id: string) {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		const [card] = await db
			.select()
			.from(tlpeSavedCards)
			.where(and(eq(tlpeSavedCards.id, id), eq(tlpeSavedCards.userId, ctx.userId)))
			.limit(1)

		if (!card || card.status === "deleted") {
			throw new ORPCError("NOT_FOUND", { message: "Saved card not found" })
		}

		if (card.tlpeReference?.trim() && card.status === "active") {
			try {
				await this.tlpe.deleteCardRegistration(card.tlpeReference.trim())
			} catch (e) {
				const msg = e instanceof Error ? e.message : String(e)
				this.log.warn(`TLPE delete card registration failed for ${card.id}: ${msg}`)
				throw new ORPCError("BAD_GATEWAY", {
					message: `Could not delete card at AltPayNet: ${msg}`,
				})
			}
		}

		await db
			.update(tlpeSavedCards)
			.set({ status: "deleted", isDefault: false, updatedAt: new Date() })
			.where(eq(tlpeSavedCards.id, card.id))

		return { id: card.id, deleted: true as const }
	}

	async setDefault(ctx: QlegalSessionContext | null, id: string) {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		const [card] = await db
			.select()
			.from(tlpeSavedCards)
			.where(and(eq(tlpeSavedCards.id, id), eq(tlpeSavedCards.userId, ctx.userId)))
			.limit(1)

		if (!card || card.status !== "active") {
			throw new ORPCError("NOT_FOUND", { message: "Active saved card not found" })
		}

		const now = new Date()
		await db
			.update(tlpeSavedCards)
			.set({ isDefault: false, updatedAt: now })
			.where(and(eq(tlpeSavedCards.userId, ctx.userId), eq(tlpeSavedCards.isDefault, true)))

		const [updated] = await db
			.update(tlpeSavedCards)
			.set({ isDefault: true, updatedAt: now })
			.where(eq(tlpeSavedCards.id, card.id))
			.returning()

		return this.shape(updated ?? { ...card, isDefault: true, updatedAt: now })
	}

	/**
	 * Activate/fail a pending card from TLPE Card Registration notify (OK.11.*).
	 */
	async applyRegistrationNotify(input: {
		pendingCardId: string | null
		tlpeReference: string | null
		maskedPan: string | null
		statusCode: string
		success: boolean
	}): Promise<void> {
		const pendingId = input.pendingCardId?.trim()
		if (!pendingId) {
			this.log.debug("Registration notify missing qlegal_saved_card_id")
			return
		}

		const [card] = await db
			.select()
			.from(tlpeSavedCards)
			.where(eq(tlpeSavedCards.id, pendingId))
			.limit(1)
		if (!card || card.status === "deleted") return

		const now = new Date()
		if (!input.success) {
			await db
				.update(tlpeSavedCards)
				.set({ status: "failed", updatedAt: now })
				.where(eq(tlpeSavedCards.id, card.id))
			return
		}

		const ref = input.tlpeReference?.trim() || card.tlpeReference
		const isFirstActive = await db
			.select({ id: tlpeSavedCards.id })
			.from(tlpeSavedCards)
			.where(
				and(
					eq(tlpeSavedCards.userId, card.userId),
					eq(tlpeSavedCards.status, "active"),
					ne(tlpeSavedCards.id, card.id)
				)
			)
			.limit(1)
			.then(rows => rows.length === 0)

		await db
			.update(tlpeSavedCards)
			.set({
				status: "active",
				tlpeReference: ref ?? card.tlpeReference,
				maskedPan: input.maskedPan?.trim() || card.maskedPan,
				isDefault: isFirstActive ? true : card.isDefault,
				updatedAt: now,
			})
			.where(eq(tlpeSavedCards.id, card.id))
	}
}
