import { Injectable, Logger } from "@nestjs/common"
import { ORPCError } from "@orpc/server"
import { and, desc, eq, inArray, isNotNull, isNull, sql } from "drizzle-orm"

import type { FirmCreditsMine, FirmWallet, FirmWalletLedgerEntry } from "@repo/contracts"
import {
	appointments,
	auditEvents,
	enpProfiles,
	firmWalletLedger,
	firmWallets,
	subOrgs,
	users,
	type FirmWalletLedgerEntryType,
} from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { env } from "@/config/env.config"

type DbTx = Parameters<Parameters<typeof db.transaction>[0]>[0]
type FirmWalletRow = typeof firmWallets.$inferSelect
type LedgerRow = typeof firmWalletLedger.$inferSelect

function shapeWallet(row: FirmWalletRow): FirmWallet {
	return {
		subOrgId: row.subOrgId,
		availableCredits: row.availableCredits,
		creditsPerAppointment: row.creditsPerAppointment,
		coversClientPlatformFee: row.coversClientPlatformFee,
		updatedAt: row.updatedAt.toISOString(),
	}
}

function shapeLedger(row: LedgerRow): FirmWalletLedgerEntry {
	return {
		id: row.id,
		subOrgId: row.subOrgId,
		amountCredits: row.amountCredits,
		balanceAfterCredits: row.balanceAfterCredits,
		entryType: row.entryType,
		appointmentId: row.appointmentId,
		actorUserId: row.actorUserId,
		createdAt: row.createdAt.toISOString(),
	}
}

@Injectable()
export class FirmCreditsService {
	private readonly log = new Logger(FirmCreditsService.name)

	async ensureWallet(subOrgId: string): Promise<FirmWallet> {
		const existing = await this.getWallet(subOrgId)
		if (existing) return existing

		const [inserted] = await db
			.insert(firmWallets)
			.values({
				subOrgId,
				availableCredits: 0,
				creditsPerAppointment: 1,
				coversClientPlatformFee: true,
			})
			.onConflictDoNothing()
			.returning()

		if (inserted) return shapeWallet(inserted)
		const after = await this.getWallet(subOrgId)
		if (!after) {
			throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Failed to create firm wallet" })
		}
		return after
	}

	async getWallet(subOrgId: string): Promise<FirmWallet | null> {
		const [row] = await db
			.select()
			.from(firmWallets)
			.where(eq(firmWallets.subOrgId, subOrgId))
			.limit(1)
		return row ? shapeWallet(row) : null
	}

	async listLedger(subOrgId: string, limit = 50): Promise<{ items: FirmWalletLedgerEntry[] }> {
		const rows = await db
			.select()
			.from(firmWalletLedger)
			.where(eq(firmWalletLedger.subOrgId, subOrgId))
			.orderBy(desc(firmWalletLedger.createdAt))
			.limit(limit)
		return { items: rows.map(shapeLedger) }
	}

	/**
	 * Resolve which firm sub-org the caller may view for enterprise credits.
	 * Prefer a scoped sub-org that already has a wallet; else env fallback if allowed.
	 */
	async resolveCallerBillingSubOrgId(ctx: QlegalSessionContext): Promise<string | null> {
		const scoped = ctx.subOrgIds.filter(Boolean)
		const fallbackId = env.ENTERPRISE_FIRM_BILLING_SUB_ORG_ID

		if (ctx.role === "admin" || ctx.role === "super_admin") {
			if (fallbackId) {
				const wallet = await this.getWallet(fallbackId)
				if (wallet) return fallbackId
			}
			if (scoped[0]) return scoped[0]
			return fallbackId ?? null
		}

		if (ctx.role !== "sub_org_admin") return null

		for (const id of scoped) {
			const wallet = await this.getWallet(id)
			if (wallet) return id
		}

		if (fallbackId && scoped.includes(fallbackId)) return fallbackId
		return scoped[0] ?? null
	}

	async getMine(ctx: QlegalSessionContext): Promise<FirmCreditsMine> {
		if (ctx.role !== "sub_org_admin" && ctx.role !== "admin" && ctx.role !== "super_admin") {
			throw new ORPCError("FORBIDDEN", {
				message: "Only firm or platform admins can view firm credits",
			})
		}

		const subOrgId = await this.resolveCallerBillingSubOrgId(ctx)
		if (!subOrgId) {
			return {
				subOrgId: null,
				subOrgName: null,
				wallet: null,
				appointmentsRemaining: 0,
				lowBalance: false,
			}
		}

		const [org] = await db
			.select({ name: subOrgs.name })
			.from(subOrgs)
			.where(eq(subOrgs.id, subOrgId))
			.limit(1)
		const wallet = await this.getWallet(subOrgId)
		const per = Math.max(1, wallet?.creditsPerAppointment ?? 1)
		const available = wallet?.availableCredits ?? 0
		const appointmentsRemaining = wallet ? Math.max(0, Math.floor(available / per)) : 0
		const lowBalance = Boolean(wallet && available < per)

		return {
			subOrgId,
			subOrgName: org?.name ?? null,
			wallet,
			appointmentsRemaining,
			lowBalance,
		}
	}

	async listMyLedger(
		ctx: QlegalSessionContext,
		input: { limit?: number }
	): Promise<{ items: FirmWalletLedgerEntry[] }> {
		const mine = await this.getMine(ctx)
		if (!mine.subOrgId || !mine.wallet) {
			return { items: [] }
		}
		return this.listLedger(mine.subOrgId, input.limit ?? 50)
	}

	async requestTopUp(
		ctx: QlegalSessionContext,
		input: { credits: number; note?: string }
	): Promise<{ ok: true; subOrgId: string; requestedCredits: number }> {
		if (ctx.role !== "sub_org_admin" && ctx.role !== "admin" && ctx.role !== "super_admin") {
			throw new ORPCError("FORBIDDEN", {
				message: "Only firm or platform admins can request credit top-ups",
			})
		}

		const credits = Math.floor(input.credits)
		if (credits <= 0) {
			throw new ORPCError("BAD_REQUEST", { message: "Requested credits must be positive" })
		}

		const subOrgId = await this.resolveCallerBillingSubOrgId(ctx)
		if (!subOrgId) {
			throw new ORPCError("BAD_REQUEST", {
				message: "No firm billing organization is linked to your account yet",
			})
		}

		if (ctx.role === "sub_org_admin" && !ctx.subOrgIds.includes(subOrgId)) {
			throw new ORPCError("FORBIDDEN", { message: "Not allowed for this organization" })
		}

		await this.ensureWallet(subOrgId)

		await db.insert(auditEvents).values({
			actorUserId: ctx.userId,
			subOrgId,
			eventType: "firm_credit_top_up_requested",
			targetTable: "firm_wallets",
			targetId: subOrgId,
			payload: {
				requestedCredits: credits,
				note: input.note?.trim() || null,
			},
		})

		this.log.log(
			`Firm credit top-up requested: subOrg=${subOrgId} credits=${credits} by=${ctx.userId}`
		)

		return { ok: true, subOrgId, requestedCredits: credits }
	}

	async topUp(input: {
		subOrgId: string
		credits: number
		actorUserId: string
		note?: string
	}): Promise<FirmWallet> {
		const credits = Math.floor(input.credits)
		if (credits <= 0) {
			throw new ORPCError("BAD_REQUEST", { message: "Top-up credits must be a positive integer" })
		}

		await this.ensureWallet(input.subOrgId)

		return db.transaction(async tx => {
			const [wallet] = await tx
				.select()
				.from(firmWallets)
				.where(eq(firmWallets.subOrgId, input.subOrgId))
				.limit(1)
			if (!wallet) {
				throw new ORPCError("NOT_FOUND", { message: "Firm wallet not found" })
			}

			const next = wallet.availableCredits + credits
			const now = new Date()
			await tx
				.update(firmWallets)
				.set({ availableCredits: next, updatedAt: now })
				.where(eq(firmWallets.subOrgId, input.subOrgId))

			await tx.insert(firmWalletLedger).values({
				subOrgId: input.subOrgId,
				amountCredits: credits,
				balanceAfterCredits: next,
				entryType: "top_up",
				actorUserId: input.actorUserId,
				metadata: input.note?.trim() ? { note: input.note.trim() } : null,
			})

			return {
				...shapeWallet(wallet),
				availableCredits: next,
				updatedAt: now.toISOString(),
			}
		})
	}

	/**
	 * Resolve the firm credit wallet that covers platform fees for this appointment, if any.
	 * ENPs usually live on a personal workspace; firm billing is the Admin-created law firm
	 * (membership audit / ENTERPRISE_FIRM_BILLING_SUB_ORG_ID), not that personal row.
	 */
	async resolveBillingWalletForAppointment(appointmentId: string): Promise<{
		subOrgId: string
		wallet: FirmWalletRow
	} | null> {
		const [apt] = await db
			.select({ enpUserId: appointments.enpUserId })
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (!apt) return null

		const [enp] = await db
			.select({
				subOrgId: enpProfiles.subOrgId,
				email: users.email,
			})
			.from(enpProfiles)
			.innerJoin(users, eq(users.id, enpProfiles.userId))
			.where(eq(enpProfiles.userId, apt.enpUserId))
			.limit(1)

		const candidateIds: string[] = []

		if (enp?.subOrgId) candidateIds.push(enp.subOrgId)

		const firmFromMembership = enp?.email
			? await this.findLatestFirmSubOrgIdForEnpEmail(enp.email)
			: null
		if (firmFromMembership) candidateIds.push(firmFromMembership)

		const fallbackId = env.ENTERPRISE_FIRM_BILLING_SUB_ORG_ID?.trim()
		if (fallbackId) candidateIds.push(fallbackId)

		const seen = new Set<string>()
		for (const id of candidateIds) {
			if (!id || seen.has(id)) continue
			seen.add(id)
			const [wallet] = await db
				.select()
				.from(firmWallets)
				.where(
					and(eq(firmWallets.subOrgId, id), eq(firmWallets.coversClientPlatformFee, true))
				)
				.limit(1)
			if (!wallet) continue

			const [org] = await db
				.select({ kind: subOrgs.kind, deletedAt: subOrgs.deletedAt })
				.from(subOrgs)
				.where(eq(subOrgs.id, id))
				.limit(1)
			if (!org || org.deletedAt) continue
			// Prefer firm wallets; allow personal only if it somehow has a covering wallet.
			if (org.kind === "firm" || id === enp?.subOrgId) {
				return { subOrgId: wallet.subOrgId, wallet }
			}
		}

		return null
	}

	/** Latest Admin firm membership for this ENP (DocOnChain invite/move/join audit). */
	private async findLatestFirmSubOrgIdForEnpEmail(enpEmail: string): Promise<string | null> {
		const email = enpEmail.trim().toLowerCase()
		if (!email) return null

		const [hit] = await db
			.select({
				firmSubOrgId: auditEvents.targetId,
				kind: subOrgs.kind,
				deletedAt: subOrgs.deletedAt,
			})
			.from(auditEvents)
			.innerJoin(subOrgs, eq(subOrgs.id, auditEvents.targetId))
			.where(
				and(
					inArray(auditEvents.eventType, [
						"admin_doconchain_member_moved",
						"admin_doconchain_member_joined",
						"admin_doconchain_member_invited",
					]),
					eq(auditEvents.targetTable, "sub_orgs"),
					isNotNull(auditEvents.targetId),
					eq(subOrgs.kind, "firm"),
					isNull(subOrgs.deletedAt),
					sql`lower(coalesce(${auditEvents.payload}->>'email', '')) = ${email}`
				)
			)
			.orderBy(desc(auditEvents.occurredAt))
			.limit(1)

		return hit?.firmSubOrgId?.trim() || null
	}

	async isFirmSponsoredPlatformFee(appointmentId: string): Promise<boolean> {
		const resolved = await this.resolveBillingWalletForAppointment(appointmentId)
		return Boolean(resolved)
	}

	async assertCreditsAvailableForStart(appointmentId: string): Promise<void> {
		const resolved = await this.resolveBillingWalletForAppointment(appointmentId)
		if (!resolved) return

		const need = Math.max(1, resolved.wallet.creditsPerAppointment)
		if (resolved.wallet.availableCredits < need) {
			throw new ORPCError("BAD_REQUEST", {
				message: `Firm platform credits are insufficient (${resolved.wallet.availableCredits} available, ${need} required). Top up the firm credit wallet before starting this meeting.`,
			})
		}
	}

	/**
	 * Debit firm credits once when an appointment ends. Idempotent per appointmentId.
	 * Insufficient balance still debits (may go negative) so end-session is not blocked after work is done.
	 */
	async debitForCompletedAppointment(input: {
		appointmentId: string
		kind?: string | null
	}): Promise<{ debited: boolean; skippedReason?: string }> {
		if (input.kind === "commission_hearing") {
			return { debited: false, skippedReason: "commission_hearing" }
		}

		const resolved = await this.resolveBillingWalletForAppointment(input.appointmentId)
		if (!resolved) {
			return { debited: false, skippedReason: "no_firm_wallet" }
		}

		const cost = Math.max(1, resolved.wallet.creditsPerAppointment)

		try {
			return await db.transaction(async tx => {
				const already = await this.findAppointmentDebitTx(tx, input.appointmentId)
				if (already) {
					return { debited: false, skippedReason: "already_debited" }
				}

				const [wallet] = await tx
					.select()
					.from(firmWallets)
					.where(eq(firmWallets.subOrgId, resolved.subOrgId))
					.limit(1)
				if (!wallet) {
					return { debited: false, skippedReason: "wallet_missing" }
				}

				const next = wallet.availableCredits - cost
				if (next < 0) {
					this.log.warn(
						`Firm wallet ${resolved.subOrgId} going negative (${wallet.availableCredits} → ${next}) after appointment ${input.appointmentId}`
					)
				}

				const now = new Date()
				await tx
					.update(firmWallets)
					.set({ availableCredits: next, updatedAt: now })
					.where(eq(firmWallets.subOrgId, resolved.subOrgId))

				await tx.insert(firmWalletLedger).values({
					subOrgId: resolved.subOrgId,
					amountCredits: -cost,
					balanceAfterCredits: next,
					entryType: "appointment_debit" satisfies FirmWalletLedgerEntryType,
					appointmentId: input.appointmentId,
					metadata: { creditsPerAppointment: cost },
				})

				return { debited: true }
			})
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			// Unique index race: another path already debited this appointment.
			if (/firm_wallet_ledger_appointment_debit_uidx|duplicate key|unique constraint/i.test(msg)) {
				return { debited: false, skippedReason: "already_debited" }
			}
			this.log.warn(
				`Firm credit debit failed for appointment ${input.appointmentId}: ${msg.slice(0, 300)}`
			)
			return { debited: false, skippedReason: "error" }
		}
	}

	private async findAppointmentDebitTx(tx: DbTx, appointmentId: string) {
		const [row] = await tx
			.select({ id: firmWalletLedger.id })
			.from(firmWalletLedger)
			.where(
				and(
					eq(firmWalletLedger.appointmentId, appointmentId),
					eq(firmWalletLedger.entryType, "appointment_debit")
				)
			)
			.limit(1)
		return row ?? null
	}
}
