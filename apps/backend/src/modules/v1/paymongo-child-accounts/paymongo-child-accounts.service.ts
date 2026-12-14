import { Injectable, Logger } from "@nestjs/common"
import { ORPCError } from "@orpc/server"
import { and, eq, isNull, ne } from "drizzle-orm"

import type {
	AdminPaymongoChildLinks,
	PaymongoChildAccountLinkStatus,
	PaymongoChildAccountsList,
} from "@repo/contracts"
import { enpProfiles, paymongoChildAccounts, users } from "@repo/db/schema"

import {
	createPaymongoWebhook,
	findPaymongoChildAccount,
	isPaymongoChildAccountId,
	listAllActivatedPaymongoChildAccounts,
	listPaymongoWebhooks,
	PaymongoApiError,
	type PaymongoChildAccount,
} from "@/services/paymongo/paymongo-accounts"
import { paymongoConfigured, paymongoSecretKeyMode } from "@/services/paymongo/paymongo.client"
import { db } from "@/common/database/database.client"
import { decryptEnvelopeString, encryptEnvelopeString } from "@/common/security/envelope-encryption"
import { env } from "@/config/env.config"

type LinkRow = typeof paymongoChildAccounts.$inferSelect

const LINK_WINDOW_MS = 10 * 60 * 1000
const LINK_MAX_ATTEMPTS = 10
const LAST_ERROR_MAX = 500

export const PAYMONGO_CHILD_TABLE_MISSING_MESSAGE =
	"Database table paymongo_child_accounts is missing — the PayMongo child accounts migration has not been applied on this server."

export const PAYMONGO_TEST_KEY_MESSAGE =
	"The PayMongo key on this server is a test key (sk_test). Listing child accounts needs the live secret key (sk_live)."

/** Walk an error and its causes looking for a Postgres "undefined_table" (42P01) on our table. */
export function isMissingPaymongoChildTableError(e: unknown): boolean {
	let cur: unknown = e
	for (let depth = 0; cur && typeof cur === "object" && depth < 6; depth++) {
		const o = cur as { code?: unknown; message?: unknown; cause?: unknown }
		const msg = typeof o.message === "string" ? o.message : ""
		if (o.code === "42P01" && /paymongo_child_accounts/.test(msg)) return true
		if (/relation "?paymongo_child_accounts"? does not exist/i.test(msg)) return true
		cur = o.cause
	}
	return false
}

/** Remove anything that looks like a PayMongo key or token from text shown to admins or logged. */
export function redactPaymongoSecrets(text: string): string {
	return text
		.replace(/\b(sk|pk|whsk)_(live|test)_[A-Za-z0-9]+/gi, "$1_$2_***")
		.replace(/\bBasic\s+[A-Za-z0-9+/=]+/gi, "Basic ***")
		.replace(/\bBearer\s+[A-Za-z0-9._~+/=-]+/gi, "Bearer ***")
}

/** Safe, specific reason why the admin child-account list failed. */
export function describePaymongoChildListError(e: unknown): string {
	if (isMissingPaymongoChildTableError(e)) return PAYMONGO_CHILD_TABLE_MISSING_MESSAGE
	const mode = paymongoSecretKeyMode()
	if (e instanceof PaymongoApiError) {
		const detail = redactPaymongoSecrets(e.detail || "").slice(0, 200)
		const base = `PayMongo returned HTTP ${e.status}${detail ? `: ${detail}` : ""}.`
		if (mode === "test" && (e.status === 401 || e.status === 403)) {
			return `${base} ${PAYMONGO_TEST_KEY_MESSAGE}`
		}
		return base
	}
	const msg = redactPaymongoSecrets(e instanceof Error ? e.message : String(e)).slice(0, 200)
	if (/timed out/i.test(msg)) return `PayMongo did not respond in time (${msg}).`
	if (mode === "missing") return "PayMongo is not configured on this server (PAYMONGO_SECRET_KEY is not set)."
	return `Could not load child accounts from PayMongo${msg ? `: ${msg}` : ""}.`
}

export const PAYMONGO_CHILD_WEBHOOK_EVENTS = ["checkout_session.payment.paid", "payment.paid"]

export const PAYMONGO_CHILD_REJECTED_MESSAGE =
	"PayMongo rejected this notary's linked PayMongo account. Make sure the account is activated and Quanby's authorization for it is turned on, then try again. The payment was not moved to another account."

export type PaymongoQuoteRouting =
	| { kind: "platform" }
	| { kind: "child"; childAccountId: string; tradeName: string | null }

/** Public HTTPS URL PayMongo should call for this server's PayMongo webhook. */
export function paymongoWebhookCallbackUrl(): string | null {
	const explicit = env.PAYMONGO_WEBHOOK_URL?.trim()
	const base = explicit || env.BACKEND_PUBLIC_URL?.trim()
	if (!base) return null
	const url = explicit ? base : `${base.replace(/\/$/, "")}/api/v1/payments/paymongo/webhook`
	return /^https:\/\//i.test(url) ? url : null
}

@Injectable()
export class PaymongoChildAccountsService {
	private readonly log = new Logger(PaymongoChildAccountsService.name)
	private readonly linkAttempts = new Map<string, number[]>()

	async activeLinkForEnp(enpUserId: string): Promise<LinkRow | null> {
		const [row] = await db
			.select()
			.from(paymongoChildAccounts)
			.where(
				and(
					eq(paymongoChildAccounts.enpUserId, enpUserId),
					isNull(paymongoChildAccounts.deletedAt)
				)
			)
			.limit(1)
		return row ?? null
	}

	/**
	 * Where this ENP's PayMongo quote payments settle. Unlinked ENPs use the Quanby parent
	 * account (today's behavior). A linked ENP always uses its child account — never a silent fallback.
	 */
	async routingForEnp(enpUserId: string): Promise<PaymongoQuoteRouting> {
		const link = await this.activeLinkForEnp(enpUserId)
		if (!link) return { kind: "platform" }
		if (link.status !== "linked") {
			throw new Error(link.lastError || PAYMONGO_CHILD_REJECTED_MESSAGE)
		}
		return { kind: "child", childAccountId: link.childAccountId, tradeName: link.tradeName }
	}

	/** Record that PayMongo refused Account-ID for this child, so the ENP sees it in settings. */
	async noteChildRejected(childAccountId: string, reason: string): Promise<void> {
		const now = new Date()
		await db
			.update(paymongoChildAccounts)
			.set({
				status: "invalid",
				lastError: `${PAYMONGO_CHILD_REJECTED_MESSAGE} (${reason})`.slice(0, LAST_ERROR_MAX),
				updatedAt: now,
			})
			.where(
				and(
					eq(paymongoChildAccounts.childAccountId, childAccountId),
					isNull(paymongoChildAccounts.deletedAt)
				)
			)
		this.log.warn(`PayMongo child account rejected child=${childAccountId}: ${reason}`)
	}

	/** Decrypted per-child webhook secrets (for verifying webhooks sent by child accounts). */
	async childWebhookSecrets(): Promise<string[]> {
		const rows = await db
			.select({ secret: paymongoChildAccounts.webhookSecretEncrypted })
			.from(paymongoChildAccounts)
			.where(isNull(paymongoChildAccounts.deletedAt))
		const out = new Set<string>()
		for (const row of rows) {
			if (!row.secret) continue
			try {
				out.add(decryptEnvelopeString(row.secret, env.DATA_ENCRYPTION_KEY))
			} catch {
				/* unreadable secret: skip */
			}
		}
		return [...out]
	}

	async status(enpUserId: string): Promise<PaymongoChildAccountLinkStatus> {
		return this.toStatus(await this.activeLinkForEnp(enpUserId))
	}

	/** ENP links their own PayMongo child account by org id. */
	async link(enpUserId: string, childAccountId: string): Promise<PaymongoChildAccountLinkStatus> {
		await this.assertEnp(enpUserId)
		this.consumeAttempt(enpUserId)
		await this.linkVerified(enpUserId, childAccountId, enpUserId, "enp")
		return this.status(enpUserId)
	}

	/** Re-check the saved child account against PayMongo and retry webhook registration. */
	async reverify(enpUserId: string): Promise<PaymongoChildAccountLinkStatus> {
		const link = await this.activeLinkForEnp(enpUserId)
		if (!link) throw new ORPCError("NOT_FOUND", { message: "No PayMongo account is linked." })
		this.consumeAttempt(enpUserId)
		const lookup = await this.lookupOrThrow(link.childAccountId)
		const now = new Date()
		if (!lookup.ok) {
			await db
				.update(paymongoChildAccounts)
				.set({
					status: "invalid",
					activationStatus: lookup.account?.activationStatus ?? link.activationStatus,
					lastError:
						lookup.reason === "not_found"
							? "This PayMongo account is no longer linked under Quanby's PayMongo account."
							: `This PayMongo account is ${lookup.account?.activationStatus ?? "not activated"}, not activated.`,
					updatedAt: now,
				})
				.where(eq(paymongoChildAccounts.id, link.id))
			return this.status(enpUserId)
		}
		await db
			.update(paymongoChildAccounts)
			.set({
				status: "linked",
				tradeName: lookup.account.tradeName ?? link.tradeName,
				activationStatus: lookup.account.activationStatus,
				verifiedAt: now,
				lastError: null,
				updatedAt: now,
			})
			.where(eq(paymongoChildAccounts.id, link.id))
		if (!link.webhookRegisteredAt) await this.ensureChildWebhook(link.id, link.childAccountId)
		return this.status(enpUserId)
	}

	async unlink(enpUserId: string): Promise<PaymongoChildAccountLinkStatus> {
		const link = await this.activeLinkForEnp(enpUserId)
		if (link) {
			const now = new Date()
			await db
				.update(paymongoChildAccounts)
				.set({ deletedAt: now, updatedAt: now })
				.where(eq(paymongoChildAccounts.id, link.id))
			this.log.log(`PayMongo child account unlinked enp=${enpUserId} child=${link.childAccountId}`)
		}
		return this.status(enpUserId)
	}

	// ---- admin ----

	async adminListChildren(searchTerm?: string): Promise<PaymongoChildAccountsList> {
		if (!paymongoConfigured()) return { enabled: false, accounts: [] }
		let children: PaymongoChildAccount[]
		try {
			children = await listAllActivatedPaymongoChildAccounts(searchTerm?.trim() || undefined)
		} catch (e) {
			throw this.toAdminListError(e, "PayMongo list")
		}
		let links: Awaited<ReturnType<PaymongoChildAccountsService["activeLinksWithUsers"]>>
		try {
			links = await this.activeLinksWithUsers()
		} catch (e) {
			throw this.toAdminListError(e, "links lookup")
		}
		const byChild = new Map(links.map(l => [l.link.childAccountId, l]))
		return {
			enabled: true,
			accounts: children.map(c => {
				const l = byChild.get(c.id)
				return {
					id: c.id,
					tradeName: c.tradeName,
					activationStatus: c.activationStatus,
					linkedEnpUserId: l?.link.enpUserId ?? null,
					linkedEnpName: l?.name ?? null,
				}
			}),
		}
	}

	async adminListLinks(): Promise<AdminPaymongoChildLinks> {
		try {
			return await this.adminListLinksInner()
		} catch (e) {
			if (e instanceof ORPCError) throw e
			throw this.toAdminListError(e, "ENP links list")
		}
	}

	private async adminListLinksInner(): Promise<AdminPaymongoChildLinks> {
		const [links, enps] = await Promise.all([
			this.activeLinksWithUsers(),
			db
				.select({ userId: enpProfiles.userId, name: users.name, email: users.email })
				.from(enpProfiles)
				.innerJoin(users, eq(users.id, enpProfiles.userId)),
		])
		const byEnp = new Map(links.map(l => [l.link.enpUserId, l.link]))
		return {
			enabled: paymongoConfigured(),
			enps: enps
				.map(e => ({
					enpUserId: e.userId,
					name: e.name ?? null,
					email: e.email ?? null,
					link: this.toStatus(byEnp.get(e.userId) ?? null),
				}))
				.sort((a, b) => (a.name ?? "").localeCompare(b.name ?? "")),
		}
	}

	async adminSetLink(
		adminUserId: string,
		enpUserId: string,
		childAccountId: string
	): Promise<PaymongoChildAccountLinkStatus> {
		await this.assertEnp(enpUserId)
		await this.linkVerified(enpUserId, childAccountId, adminUserId, "admin")
		return this.status(enpUserId)
	}

	async adminClearLink(enpUserId: string): Promise<PaymongoChildAccountLinkStatus> {
		return this.unlink(enpUserId)
	}

	async adminReverify(enpUserId: string): Promise<PaymongoChildAccountLinkStatus> {
		return this.reverify(enpUserId)
	}

	// ---- internals ----

	private async activeLinksWithUsers(): Promise<Array<{ link: LinkRow; name: string | null }>> {
		const rows = await db
			.select({ link: paymongoChildAccounts, name: users.name })
			.from(paymongoChildAccounts)
			.leftJoin(users, eq(users.id, paymongoChildAccounts.enpUserId))
			.where(isNull(paymongoChildAccounts.deletedAt))
		return rows
	}

	private async linkVerified(
		enpUserId: string,
		rawChildAccountId: string,
		actorUserId: string,
		source: "enp" | "admin"
	): Promise<void> {
		const childAccountId = rawChildAccountId.trim()
		if (!isPaymongoChildAccountId(childAccountId)) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Enter a PayMongo account id that starts with org_.",
			})
		}
		if (!paymongoConfigured()) {
			throw new ORPCError("PRECONDITION_FAILED", {
				message: "PayMongo is not configured on this server.",
			})
		}
		const [taken] = await db
			.select({ enpUserId: paymongoChildAccounts.enpUserId })
			.from(paymongoChildAccounts)
			.where(
				and(
					eq(paymongoChildAccounts.childAccountId, childAccountId),
					ne(paymongoChildAccounts.enpUserId, enpUserId),
					isNull(paymongoChildAccounts.deletedAt)
				)
			)
			.limit(1)
		if (taken) {
			throw new ORPCError("CONFLICT", {
				message: "This PayMongo account is already linked to another notary.",
			})
		}

		const lookup = await this.lookupOrThrow(childAccountId)
		if (!lookup.ok) {
			throw new ORPCError("BAD_REQUEST", {
				message:
					lookup.reason === "not_found"
						? "That PayMongo account id is not a child account of Quanby's PayMongo account. Check the id, or accept Quanby's invite first."
						: `That PayMongo account is ${lookup.account?.activationStatus ?? "not activated"}. Only activated accounts can be linked.`,
			})
		}

		const now = new Date()
		const existing = await this.activeLinkForEnp(enpUserId)
		const sameChild = existing?.childAccountId === childAccountId
		const values = {
			childAccountId,
			tradeName: lookup.account.tradeName,
			activationStatus: lookup.account.activationStatus,
			status: "linked" as const,
			linkedAt: sameChild ? existing!.linkedAt : now,
			linkedByUserId: actorUserId,
			linkSource: source,
			verifiedAt: now,
			lastError: null,
			updatedAt: now,
			...(sameChild
				? {}
				: { webhookId: null, webhookSecretEncrypted: null, webhookRegisteredAt: null }),
		}
		let rowId: string
		if (existing) {
			await db
				.update(paymongoChildAccounts)
				.set(values)
				.where(eq(paymongoChildAccounts.id, existing.id))
			rowId = existing.id
		} else {
			const [inserted] = await db
				.insert(paymongoChildAccounts)
				.values({ enpUserId, ...values, createdAt: now })
				.returning({ id: paymongoChildAccounts.id })
			if (!inserted) throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Could not save link." })
			rowId = inserted.id
		}
		this.log.log(
			`PayMongo child account linked enp=${enpUserId} child=${childAccountId} by=${source}`
		)
		await this.ensureChildWebhook(rowId, childAccountId)
	}

	/**
	 * Idempotently make sure the child account sends its payment webhooks to us.
	 * Never fails the link: problems are stored in webhook_error for admins.
	 */
	async ensureChildWebhook(rowId: string, childAccountId: string): Promise<void> {
		const url = paymongoWebhookCallbackUrl()
		const now = new Date()
		const saveError = async (message: string) => {
			await db
				.update(paymongoChildAccounts)
				.set({ webhookError: message.slice(0, LAST_ERROR_MAX), updatedAt: new Date() })
				.where(eq(paymongoChildAccounts.id, rowId))
		}
		if (!url) {
			await saveError(
				"Webhook not registered automatically: set PAYMONGO_WEBHOOK_URL or an https BACKEND_PUBLIC_URL, or register it on the child account manually."
			)
			return
		}
		try {
			const hooks = await listPaymongoWebhooks(childAccountId)
			const existing = hooks.find(h => (h.url ?? "").replace(/\/$/, "") === url.replace(/\/$/, ""))
			if (existing) {
				await db
					.update(paymongoChildAccounts)
					.set({
						webhookId: existing.id,
						...(existing.secretKey
							? {
									webhookSecretEncrypted: encryptEnvelopeString(
										existing.secretKey,
										env.DATA_ENCRYPTION_KEY
									),
								}
							: {}),
						webhookRegisteredAt: now,
						webhookError: null,
						updatedAt: now,
					})
					.where(eq(paymongoChildAccounts.id, rowId))
				return
			}
			const created = await createPaymongoWebhook(childAccountId, {
				url,
				events: PAYMONGO_CHILD_WEBHOOK_EVENTS,
			})
			await db
				.update(paymongoChildAccounts)
				.set({
					webhookId: created.id,
					webhookSecretEncrypted: created.secretKey
						? encryptEnvelopeString(created.secretKey, env.DATA_ENCRYPTION_KEY)
						: null,
					webhookRegisteredAt: now,
					webhookError: created.secretKey
						? null
						: "Webhook registered but PayMongo returned no secret; signature falls back to PAYMONGO_WEBHOOK_SECRET.",
					updatedAt: now,
				})
				.where(eq(paymongoChildAccounts.id, rowId))
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			this.log.warn(`PayMongo child webhook registration failed child=${childAccountId}: ${msg}`)
			await saveError(`Webhook registration failed: ${msg}`)
		}
	}

	private async lookupOrThrow(childAccountId: string) {
		try {
			return await findPaymongoChildAccount(childAccountId)
		} catch (e) {
			throw this.toGatewayError(e)
		}
	}

	/** Admin list failures: log the upstream status/body, return a specific safe reason. */
	private toAdminListError(e: unknown, step: string): ORPCError<string, unknown> {
		const upstream =
			e instanceof PaymongoApiError
				? ` status=${e.status} body=${redactPaymongoSecrets(e.detail || "").slice(0, 500)}`
				: ""
		const raw = redactPaymongoSecrets(e instanceof Error ? e.message : String(e)).slice(0, 500)
		this.log.warn(
			`Admin PayMongo child accounts failed at ${step}:${upstream} ${raw} keyMode=${paymongoSecretKeyMode()}`
		)
		if (isMissingPaymongoChildTableError(e)) {
			return new ORPCError("PRECONDITION_FAILED", { message: PAYMONGO_CHILD_TABLE_MISSING_MESSAGE })
		}
		return new ORPCError("BAD_GATEWAY", { message: describePaymongoChildListError(e) })
	}

	private toGatewayError(e: unknown): ORPCError<string, unknown> {
		this.log.warn(
			`PayMongo child account lookup failed: ${e instanceof Error ? e.message : String(e)}`
		)
		return new ORPCError("BAD_GATEWAY", {
			message: "Could not reach PayMongo to check child accounts. Try again shortly.",
		})
	}

	private toStatus(link: LinkRow | null): PaymongoChildAccountLinkStatus {
		if (!link) {
			return {
				enabled: paymongoConfigured(),
				status: "none",
				childAccountId: null,
				tradeName: null,
				activationStatus: null,
				linkedAt: null,
				linkSource: null,
				webhookRegistered: false,
				webhookError: null,
				lastError: null,
			}
		}
		return {
			enabled: paymongoConfigured(),
			status: link.status,
			childAccountId: link.childAccountId,
			tradeName: link.tradeName,
			activationStatus: link.activationStatus,
			linkedAt: link.linkedAt?.toISOString() ?? null,
			linkSource: link.linkSource,
			webhookRegistered: Boolean(link.webhookRegisteredAt),
			webhookError: link.webhookError,
			lastError: link.status === "invalid" ? link.lastError : null,
		}
	}

	private async assertEnp(userId: string): Promise<void> {
		const [enp] = await db
			.select({ userId: enpProfiles.userId })
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, userId))
			.limit(1)
		if (!enp) {
			throw new ORPCError("FORBIDDEN", {
				message: "Only notaries can link a PayMongo account.",
			})
		}
	}

	private consumeAttempt(userId: string): void {
		const now = Date.now()
		const recent = (this.linkAttempts.get(userId) ?? []).filter(t => now - t < LINK_WINDOW_MS)
		if (recent.length >= LINK_MAX_ATTEMPTS) {
			throw new ORPCError("TOO_MANY_REQUESTS", {
				message: "Too many attempts. Try again in a few minutes.",
			})
		}
		recent.push(now)
		this.linkAttempts.set(userId, recent)
	}
}
