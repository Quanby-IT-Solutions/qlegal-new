import { Injectable, Logger } from "@nestjs/common"
import { ORPCError } from "@orpc/server"
import { and, desc, eq, inArray, isNull, sql } from "drizzle-orm"

import type { EsnappedInvoiceSummary, MeetingFeeBreakdown } from "@repo/contracts"
import {
	appointmentDocuments,
	appointments,
	clientCancellationFeeDebts,
	clientProfiles,
	enbAccessRequests,
	enpProfiles,
	fileObjects,
	paymentIntents,
	users,
} from "@repo/db/schema"

import {
	BillerooService,
	type EnsuredQuoteBillerooCompany,
} from "@/services/billeroo/billeroo.service"
import { EsnappedApiError } from "@/services/esnapped/esnapped-errors"
import {
	safeEsnappedPaymentUrl,
	type EsnappedCreateInvoiceRequest,
	type EsnappedInvoice,
	type EsnappedInvoiceStatus,
} from "@/services/esnapped/esnapped-invoices"
import {
	applyEsnappedCreditToItems,
	buildEsnappedBilling,
	buildEsnappedCustomer,
	buildEsnappedInvoiceRequest,
	buildEsnappedNotes,
	buildEsnappedQuoteItems,
	esnappedDueDate,
	esnappedMerchantReference,
	sumEsnappedItems,
	type EsnappedQuoteDocumentLine,
} from "@/services/esnapped/esnapped-mapping"
import type { EsnappedCredentials } from "@/services/esnapped/esnapped.client"
import { EsnappedService } from "@/services/esnapped/esnapped.service"
import { db } from "@/common/database/database.client"
import { env } from "@/config/env.config"
import {
	computeMeetingPaymentBreakdown,
	estimateAppointmentQreditsConsumed,
} from "@/modules/v1/appointments/lib/meeting-payment-breakdown"
import { resolveMeetingSessionFeeTotal } from "@/modules/v1/appointments/lib/resolve-meeting-session-fee-total"
import { resolveUploadLimitMbForAppointment } from "@/modules/v1/appointments/lib/resolve-upload-limit-mb"
import {
	ESNAPPED_NOT_CONNECTED_MESSAGE,
	EsnappedAccountsService,
} from "@/modules/v1/esnapped-accounts/esnapped-accounts.service"

type PaymentIntentRow = typeof paymentIntents.$inferSelect

/** Metadata stored on `payment_intents` rows with `provider = "esnapped"`. */
export type EsnappedIntentMetadata = {
	feeBreakdown?: MeetingFeeBreakdown
	outstandingCancellationFeesPhp?: number
	/** Client wallet credit deducted from this invoice (intent amount is net of it). */
	walletAppliedPhp?: number
	merchantReference?: string
	esnappedInvoiceId?: string
	esnappedReferenceNo?: string
	esnappedStatus?: EsnappedInvoiceStatus
	esnappedDueDate?: string
	esnappedPaymentDate?: string | null
	/** Hosted pay page from the send response (the status endpoint does not return it). */
	esnappedPaymentUrl?: string | null
	billerooCompanyCode?: string
	billerooCompanyName?: string
	billerooCompanyOwner?: "enp" | "firm"
	firmSubOrgId?: string | null
	sentAt?: string | null
	lastPolledAt?: string
	/**
	 * GET /invoices/{id}/status returned 404. That id will not be polled again
	 * (another merchant's invoice, or one that does not exist).
	 */
	statusPollBlocked?: boolean
	/** Consecutive transient status failures. Reset after a successful poll. */
	statusPollFailures?: number
	/** Earliest time to call status again after a transient failure. `force` does not skip this. */
	nextStatusPollAt?: string | null
	issueAttempts?: number
	lastError?: string | null
	supersededAt?: string
	supersededReason?: string
	supersededBy?: string | null
	needsManualVoid?: boolean
	/** Set once a paid superseded invoice has been refunded to the client wallet. */
	supersededPaidHandledAt?: string
	/** `esnapped_accounts.id` of the quoting ENP; create/send/poll always use this account. */
	esnappedAccountId?: string
	/** Set when the issuing account was disconnected or rejected — needs manual follow-up. */
	accountUnavailable?: boolean
}

/**
 * Client wallet credit applied to booking/review quotes. Implemented by WalletService, which
 * registers itself at startup so this module stays free of domain-module imports.
 */
export interface QuoteWalletCredit {
	reserveForQuote(input: {
		appointmentId: string
		clientUserId: string
		workspaceSubOrgId?: string | null
		quoteTotalPhp: number
	}): Promise<number>
	releaseQuoteCredit(appointmentId: string): Promise<number>
	confirmQuoteCoveredByCredit(appointmentId: string): Promise<void>
}

export type EsnappedPollResult = {
	status: EsnappedInvoiceStatus | null
	paid: boolean
	intent: PaymentIntentRow
}

const POLL_MIN_INTERVAL_MS = 20_000
const STATUS_POLL_BACKOFF_START_MS = 2 * 60_000
const STATUS_POLL_BACKOFF_CAP_MS = 30 * 60_000
const OPEN_STATUSES = ["pending", "processing"] as const
/** POST /send is allowed for GENERATED and EMAIL_SENT. A 409 on these is not success. */
const ESNAPPED_NOT_SENDABLE_STATUSES = new Set<string>(["PAID", "CANCELLED"])
const ESNAPPED_CLOSED_STATUSES = new Set<string>(["PAID", "CANCELLED"])

/** 2 minutes, then 4, 8, … capped at 30 minutes. */
export function statusPollBackoffMs(failures: number): number {
	const steps = Math.max(0, failures - 1)
	const delay = STATUS_POLL_BACKOFF_START_MS * 2 ** steps
	return Math.min(STATUS_POLL_BACKOFF_CAP_MS, delay)
}

function statusPollNotBefore(iso: string | null | undefined, now = Date.now()): boolean {
	if (!iso) return false
	const at = Date.parse(iso)
	return Number.isFinite(at) && at > now
}

function cachedPoll(
	meta: EsnappedIntentMetadata,
	intent: PaymentIntentRow
): EsnappedPollResult {
	return { status: meta.esnappedStatus ?? null, paid: meta.esnappedStatus === "PAID", intent }
}

export function esnappedIntentMetadata(
	intent: Pick<PaymentIntentRow, "metadata">
): EsnappedIntentMetadata {
	const meta = intent.metadata
	return meta && typeof meta === "object" ? (meta as EsnappedIntentMetadata) : {}
}

/** Client-facing invoice summary for payment-status responses. */
export function esnappedInvoiceSummary(
	intent: PaymentIntentRow | null
): EsnappedInvoiceSummary | null {
	if (!intent || intent.provider !== "esnapped") return null
	const meta = esnappedIntentMetadata(intent)
	const payable =
		OPEN_STATUSES.includes(intent.status as (typeof OPEN_STATUSES)[number]) &&
		!ESNAPPED_CLOSED_STATUSES.has((meta.esnappedStatus ?? "").toUpperCase())
	return {
		paymentIntentId: intent.id,
		referenceNo: meta.esnappedReferenceNo ?? null,
		status: meta.esnappedStatus ?? null,
		amountPhp: Math.floor(intent.amount),
		dueDate: meta.esnappedDueDate ?? null,
		issuerName: meta.billerooCompanyName ?? null,
		companyCode: meta.billerooCompanyCode ?? null,
		sentAt: meta.sentAt ?? null,
		paidAt: intent.paidAt ? intent.paidAt.toISOString() : null,
		issuing: !meta.sentAt && intent.status !== "succeeded",
		lastError: intent.status === "succeeded" ? null : (meta.lastError ?? null),
		paymentUrl: payable ? safeEsnappedPaymentUrl(meta.esnappedPaymentUrl) : null,
	}
}

/**
 * Issues e-Snapped e-invoices for ENP quotes (AltPayNet "Case 2"). Owns intent creation,
 * superseding, retrying, and status polling. Payment side effects (confirm appointment,
 * grant CTC payment, wallet refunds) live in the domain services that call {@link pollIntent}.
 */
@Injectable()
export class QuoteEinvoiceService {
	private readonly log = new Logger(QuoteEinvoiceService.name)
	private readonly inflightPolls = new Map<string, Promise<EsnappedPollResult | null>>()
	private walletCredit: QuoteWalletCredit | null = null

	constructor(
		private readonly esnapped: EsnappedService,
		private readonly billeroo: BillerooService,
		private readonly accounts: EsnappedAccountsService
	) {}

	isEnabled(): boolean {
		return this.esnapped.isEnabled()
	}

	registerWalletCredit(credit: QuoteWalletCredit): void {
		this.walletCredit = credit
	}

	/**
	 * Quote-send gate: the ENP must have a connected e-Snapped account, and the ENP (or firm)
	 * a Billeroo company (email + phone on file), before a paid quote can be invoiced.
	 * No-op when e-Snapped is disabled.
	 */
	async assertCanInvoiceQuote(enpUserId: string, workspaceSubOrgId: string | null | undefined) {
		if (!this.isEnabled()) return
		if (!(await this.accounts.isReadyForQuote(enpUserId))) {
			throw new ORPCError("BAD_REQUEST", {
				message: ESNAPPED_NOT_CONNECTED_MESSAGE,
				data: { reason: "esnapped_not_connected" },
			})
		}
		try {
			await this.billeroo.ensureCompanyForQuote(enpUserId, workspaceSubOrgId)
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			throw new ORPCError("PRECONDITION_FAILED", {
				message: /phone/i.test(msg)
					? "Add a phone number on your Profile page before sending a paid quote (needed for the client's e-invoice)."
					: `Cannot prepare the client's e-invoice: ${msg}`,
			})
		}
	}

	/** CTC quotes bill under the workspace of the linked appointment (solo ENP when none). */
	async assertCanInvoiceCtcQuote(enpUserId: string, appointmentId: string | null | undefined) {
		if (!this.isEnabled()) return
		let workspaceSubOrgId: string | null = null
		if (appointmentId) {
			const [apt] = await db
				.select({ workspaceSubOrgId: appointments.workspaceSubOrgId })
				.from(appointments)
				.where(eq(appointments.id, appointmentId))
				.limit(1)
			workspaceSubOrgId = apt?.workspaceSubOrgId ?? null
		}
		await this.assertCanInvoiceQuote(enpUserId, workspaceSubOrgId)
	}

	// ---------------------------------------------------------------------------
	// Issue
	// ---------------------------------------------------------------------------

	/**
	 * Create + email the e-invoice for a `quote_sent` appointment (booking quote or document
	 * review payment shell). Reuses an open invoice with the same amount; supersedes others.
	 * Never throws for provider failures — the intent stays `pending` for the cron to retry.
	 */
	async issueForAppointment(appointmentId: string): Promise<PaymentIntentRow | null> {
		if (!this.isEnabled()) return null
		const [apt] = await db
			.select()
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (!apt || apt.status !== "quote_sent") return null
		if (apt.bookingPaymentMethod === "cash") return null
		if (
			apt.quotePaymentChannel === "external" ||
			apt.quotePaymentChannel === "billing_arrangement" ||
			apt.quotePaymentChannel === "waived" ||
			apt.quotePaymentChannel === "cash"
		) {
			return null
		}

		const pricing = await this.appointmentPricing(apt)
		if (pricing.totalPhp <= 0) {
			await this.supersedeOpen({ appointmentId }, "Quote total is now ₱0")
			return null
		}

		const walletAppliedPhp =
			(await this.walletCredit?.reserveForQuote({
				appointmentId,
				clientUserId: apt.clientUserId,
				workspaceSubOrgId: apt.workspaceSubOrgId,
				quoteTotalPhp: pricing.totalPhp,
			})) ?? 0
		const amountDuePhp = Math.max(0, pricing.totalPhp - walletAppliedPhp)
		if (amountDuePhp <= 0) {
			await this.supersedeOpen({ appointmentId }, "Quote is fully covered by wallet credit", null, {
				keepWalletCredit: true,
			})
			await this.walletCredit?.confirmQuoteCoveredByCredit(appointmentId)
			return null
		}

		const reusable = await this.findReusableOpenIntent({ appointmentId }, amountDuePhp)
		if (reusable) {
			return this.attemptIssue(reusable.id)
		}
		await this.supersedeOpen({ appointmentId }, "Quote was revised", null, {
			keepWalletCredit: true,
		})

		const now = new Date()
		const [intent] = await db
			.insert(paymentIntents)
			.values({
				userId: apt.clientUserId,
				appointmentId,
				amount: amountDuePhp,
				currency: "PHP",
				status: "pending",
				description: `Notarial quote e-invoice · ${apt.title}`.slice(0, 500),
				purpose: "meeting_session",
				provider: "esnapped",
				metadata: {
					feeBreakdown: pricing.breakdown,
					outstandingCancellationFeesPhp: pricing.outstandingCancellationFeesPhp,
					walletAppliedPhp,
					issueAttempts: 0,
				} satisfies EsnappedIntentMetadata,
				createdAt: now,
				updatedAt: now,
			})
			.returning()
		if (!intent) return null
		return this.attemptIssue(intent.id)
	}

	/** Create + email the e-invoice for a CTC request quote. */
	async issueForCtc(enbAccessRequestId: string): Promise<PaymentIntentRow | null> {
		if (!this.isEnabled()) return null
		const [req] = await db
			.select()
			.from(enbAccessRequests)
			.where(eq(enbAccessRequests.id, enbAccessRequestId))
			.limit(1)
		if (!req || !req.certifiedTrueCopy || req.outcome !== "pending" || !req.requesterUserId)
			return null
		const fee = typeof req.quotedFeePhp === "number" ? Math.floor(req.quotedFeePhp) : 0
		if (fee <= 0) return null

		const [paid] = await db
			.select({ id: paymentIntents.id })
			.from(paymentIntents)
			.where(
				and(
					eq(paymentIntents.enbAccessRequestId, enbAccessRequestId),
					eq(paymentIntents.purpose, "ctc_request"),
					eq(paymentIntents.status, "succeeded")
				)
			)
			.limit(1)
		if (paid) return null

		const breakdown = computeMeetingPaymentBreakdown(fee, {
			vatApplicable: req.quoteVatApplied,
			includeProcessingFee: false,
		})
		const reusable = await this.findReusableOpenIntent({ enbAccessRequestId }, breakdown.totalPhp)
		if (reusable) return this.attemptIssue(reusable.id)
		await this.supersedeOpen({ enbAccessRequestId }, "CTC quote was revised")

		const now = new Date()
		const [intent] = await db
			.insert(paymentIntents)
			.values({
				userId: req.requesterUserId,
				appointmentId: req.appointmentId,
				enbAccessRequestId,
				amount: breakdown.totalPhp,
				currency: "PHP",
				status: "pending",
				description: `Certified true copy e-invoice · ${req.requesterName}`.slice(0, 500),
				purpose: "ctc_request",
				provider: "esnapped",
				metadata: { feeBreakdown: breakdown, issueAttempts: 0 } satisfies EsnappedIntentMetadata,
				createdAt: now,
				updatedAt: now,
			})
			.returning()
		if (!intent) return null
		await db
			.update(enbAccessRequests)
			.set({ paymentIntentId: intent.id, updatedAt: now })
			.where(eq(enbAccessRequests.id, enbAccessRequestId))
		return this.attemptIssue(intent.id)
	}

	/**
	 * Create (if needed) and send the invoice for a pending esnapped intent. Idempotent:
	 * create uses the intent id as Idempotency-Key; send is skipped once `sentAt` is set.
	 */
	async attemptIssue(intentId: string): Promise<PaymentIntentRow | null> {
		const [intent] = await db
			.select()
			.from(paymentIntents)
			.where(eq(paymentIntents.id, intentId))
			.limit(1)
		if (!intent || intent.provider !== "esnapped") return intent ?? null
		if (intent.status !== "pending" && intent.status !== "processing") return intent
		const meta = esnappedIntentMetadata(intent)
		if (meta.sentAt && intent.status === "processing") return intent

		const attempts = (meta.issueAttempts ?? 0) + 1
		let accountId: string | null = meta.esnappedAccountId ?? null
		try {
			const ctx = await this.loadIssueContext(intent)
			const creds = await this.issuingCredentials(meta, ctx.enpUserId)
			if (!creds) {
				this.log.warn(`e-Snapped issue blocked intent=${intent.id}: ENP has no connected account`)
				return this.patchIntent(intent.id, {
					metadata: {
						accountUnavailable: true,
						lastError: "The notary has no connected e-Snapped account",
					},
				})
			}
			accountId = creds.accountId
			let invoiceId = meta.esnappedInvoiceId ?? null
			let patch: EsnappedIntentMetadata = {
				billerooCompanyCode: ctx.company.companyCode,
				billerooCompanyName: ctx.company.companyName,
				billerooCompanyOwner: ctx.company.owner,
				firmSubOrgId: ctx.company.firmSubOrgId,
				esnappedAccountId: creds.accountId,
				accountUnavailable: false,
				issueAttempts: attempts,
			}

			if (!invoiceId) {
				const merchantReference = esnappedMerchantReference(ctx.company.companyCode, intent.id)
				const request = buildEsnappedInvoiceRequest({
					merchantReference,
					customer: ctx.customer,
					billing: ctx.billing,
					items: ctx.items,
					dueDate: esnappedDueDate(env.ESNAPPED_INVOICE_DUE_DAYS ?? 3),
					notes: ctx.notes,
				})
				const invoice = await this.createOrAdoptInvoice(creds, request, intent.id)
				invoiceId = invoice.id
				patch = {
					...patch,
					merchantReference,
					esnappedInvoiceId: invoice.id,
					esnappedReferenceNo: invoice.referenceNo,
					esnappedStatus: invoice.status,
					esnappedDueDate: invoice.dueDate,
				}
				if (Math.round(invoice.totalAmountDue) !== Math.floor(intent.amount)) {
					this.log.warn(
						`e-Snapped invoice ${invoice.referenceNo} total ${invoice.totalAmountDue} != intent ${intent.id} amount ${intent.amount}`
					)
				}
				await this.patchIntent(intent.id, { externalId: invoice.id, metadata: patch })
			}

			const sent = await this.sendOrConfirmSent(creds, invoiceId)
			const sentAt = new Date().toISOString()
			const updated = await this.patchIntent(intent.id, {
				status: "processing",
				externalId: invoiceId,
				metadata: {
					...patch,
					sentAt,
					esnappedStatus: sent.status,
					...(sent.paymentUrl ? { esnappedPaymentUrl: sent.paymentUrl } : {}),
					lastError: null,
				},
			})
			this.log.log(
				`e-Snapped invoice sent intent=${intent.id} invoice=${invoiceId} company=${ctx.company.companyCode}`
			)
			return updated
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			const transient = e instanceof EsnappedApiError ? e.transient : true
			if (accountId) await this.accounts.noteRequestFailure(accountId, e)
			this.log.warn(
				`e-Snapped issue failed intent=${intent.id} attempt=${attempts} transient=${transient}: ${msg}`
			)
			return this.patchIntent(intent.id, {
				metadata: { issueAttempts: attempts, lastError: msg.slice(0, 500) },
			})
		}
	}

	/**
	 * Idempotency-Key replays only last 24h and only for an identical body (dueDate/notes may
	 * differ on retry), so a duplicate-reference error can mean our invoice already exists:
	 * adopt it by merchantReference.
	 */
	private async createOrAdoptInvoice(
		creds: EsnappedCredentials,
		request: EsnappedCreateInvoiceRequest,
		idempotencyKey: string
	): Promise<EsnappedInvoice> {
		try {
			return await this.esnapped.createInvoice(creds, request, idempotencyKey)
		} catch (e) {
			if (!(e instanceof EsnappedApiError) || !e.duplicateMerchantReference) throw e
			const existing = await this.esnapped.findInvoiceByMerchantReference(
				creds,
				request.merchantReference
			)
			if (!existing) throw e
			this.log.warn(
				`e-Snapped create rejected a duplicate reference (${e.status}); adopting existing invoice ${existing.referenceNo} for ${request.merchantReference}`
			)
			return existing
		}
	}

	/**
	 * An intent sticks to the account that issued it; new intents use the quoting ENP's
	 * connected account. Null when that account is gone, invalid, or unreadable.
	 */
	private async issuingCredentials(
		meta: EsnappedIntentMetadata,
		enpUserId: string
	): Promise<EsnappedCredentials | null> {
		if (meta.esnappedAccountId) {
			const account = await this.accounts.forEnp(enpUserId)
			if (account?.id !== meta.esnappedAccountId || account.status !== "connected") return null
			return this.accounts.credentialsFor(meta.esnappedAccountId)
		}
		return (await this.accounts.connectedCredentialsForEnp(enpUserId))?.creds ?? null
	}

	/**
	 * Send. GENERATED and EMAIL_SENT are sendable (a later send resends and returns 200).
	 * A 409 is success only when the invoice is not sendable (PAID or CANCELLED).
	 * `paymentUrl` is only known from a successful send.
	 */
	private async sendOrConfirmSent(
		creds: EsnappedCredentials,
		invoiceId: string
	): Promise<{ status: EsnappedInvoiceStatus; paymentUrl: string | null }> {
		try {
			const sent = await this.esnapped.sendInvoice(creds, invoiceId)
			return {
				status: sent.status || "EMAIL_SENT",
				paymentUrl: safeEsnappedPaymentUrl(sent.paymentUrl),
			}
		} catch (e) {
			if (!(e instanceof EsnappedApiError) || e.status !== 409) throw e
			const remote = await this.esnapped.getInvoiceStatus(creds, invoiceId)
			if (!ESNAPPED_NOT_SENDABLE_STATUSES.has(remote.status)) throw e
			return { status: remote.status, paymentUrl: null }
		}
	}

	// ---------------------------------------------------------------------------
	// Supersede
	// ---------------------------------------------------------------------------

	/**
	 * Cancel open esnapped intents for a target. The portal has PATCH /invoices/{id}/cancel,
	 * but this path does not call it: sent invoices are flagged `needsManualVoid` and keep
	 * being polled in case the client pays them anyway.
	 * For appointment quotes, wallet credit held by the quote is returned to the client unless
	 * `keepWalletCredit` is set (the caller re-reserves it for a replacement invoice).
	 */
	async supersedeOpen(
		target: { appointmentId?: string; enbAccessRequestId?: string },
		reason: string,
		supersededBy: string | null = null,
		opts?: { keepWalletCredit?: boolean }
	): Promise<number> {
		if (target.appointmentId && !opts?.keepWalletCredit) {
			await this.walletCredit?.releaseQuoteCredit(target.appointmentId)
		}
		const targetCond = target.appointmentId
			? and(
					eq(paymentIntents.appointmentId, target.appointmentId),
					eq(paymentIntents.purpose, "meeting_session")
				)
			: target.enbAccessRequestId
				? and(
						eq(paymentIntents.enbAccessRequestId, target.enbAccessRequestId),
						eq(paymentIntents.purpose, "ctc_request")
					)
				: null
		if (!targetCond) return 0

		const open = await db
			.select()
			.from(paymentIntents)
			.where(
				and(
					targetCond,
					eq(paymentIntents.provider, "esnapped"),
					inArray(paymentIntents.status, [...OPEN_STATUSES])
				)
			)
		const now = new Date()
		for (const row of open) {
			const meta = esnappedIntentMetadata(row)
			const needsManualVoid = Boolean(meta.esnappedInvoiceId)
			await db
				.update(paymentIntents)
				.set({
					status: "cancelled",
					updatedAt: now,
					metadata: {
						...meta,
						supersededAt: now.toISOString(),
						supersededReason: reason,
						supersededBy,
						needsManualVoid,
					} satisfies EsnappedIntentMetadata,
				})
				.where(eq(paymentIntents.id, row.id))
			if (needsManualVoid) {
				this.log.warn(
					`e-Snapped invoice needs manual void: intent=${row.id} ref=${meta.esnappedReferenceNo ?? "?"} company=${meta.billerooCompanyCode ?? "?"} reason="${reason}"`
				)
			}
		}
		return open.length
	}

	// ---------------------------------------------------------------------------
	// Poll
	// ---------------------------------------------------------------------------

	/**
	 * Fetch the remote invoice status and record it on the intent. Does NOT mark the intent
	 * succeeded — callers run the domain success path when `paid` is true.
	 */
	async pollIntent(
		intent: PaymentIntentRow,
		opts?: { force?: boolean }
	): Promise<EsnappedPollResult | null> {
		if (intent.provider !== "esnapped" || !this.esnapped.isConfigured()) return null
		const meta = esnappedIntentMetadata(intent)
		const invoiceId =
			meta.esnappedInvoiceId ?? (intent.externalId !== intent.id ? intent.externalId : null)
		if (!invoiceId) return null
		// A 404 is terminal for this invoice id. Transient failures wait out nextStatusPollAt.
		// `force` skips only the short success throttle below.
		if (meta.statusPollBlocked || statusPollNotBefore(meta.nextStatusPollAt)) {
			return cachedPoll(meta, intent)
		}
		if (!opts?.force && meta.lastPolledAt) {
			const age = Date.now() - Date.parse(meta.lastPolledAt)
			if (Number.isFinite(age) && age < POLL_MIN_INTERVAL_MS) {
				return cachedPoll(meta, intent)
			}
		}

		const existing = this.inflightPolls.get(intent.id)
		if (existing) return existing
		const run = (async (): Promise<EsnappedPollResult | null> => {
			try {
				const creds = meta.esnappedAccountId
					? await this.accounts.connectedCredentialsFor(meta.esnappedAccountId)
					: null
				if (!creds) {
					if (!meta.accountUnavailable) {
						this.log.warn(
							`e-Snapped poll skipped intent=${intent.id}: issuing account ${meta.esnappedAccountId ?? "(none)"} is unavailable — needs manual follow-up`
						)
						await this.patchIntent(intent.id, {
							metadata: { accountUnavailable: true, lastPolledAt: new Date().toISOString() },
						})
					}
					return null
				}
				try {
					const remote = await this.esnapped.getInvoiceStatus(creds, invoiceId)
					const voidedAfterSupersede =
						remote.status === "CANCELLED" && intent.status === "cancelled"
					const updated = await this.patchIntent(intent.id, {
						metadata: {
							...(voidedAfterSupersede ? { needsManualVoid: false } : {}),
							esnappedStatus: remote.status,
							esnappedPaymentDate: remote.paymentDate ?? null,
							lastPolledAt: new Date().toISOString(),
							...(remote.dueDate ? { esnappedDueDate: remote.dueDate } : {}),
							statusPollFailures: 0,
							nextStatusPollAt: null,
							lastError: null,
							accountUnavailable: false,
						},
					})
					return {
						status: remote.status,
						paid: remote.status === "PAID",
						intent: updated ?? intent,
					}
				} catch (e) {
					const msg = e instanceof Error ? e.message : String(e)
					await this.accounts.noteRequestFailure(creds.accountId, e)
					this.log.warn(`e-Snapped status poll failed intent=${intent.id}: ${msg}`)
					const now = new Date().toISOString()
					const lastError = msg.slice(0, 500)
					if (e instanceof EsnappedApiError && e.status === 404) {
						await this.patchIntent(intent.id, {
							metadata: {
								statusPollBlocked: true,
								lastError,
								lastPolledAt: now,
								nextStatusPollAt: null,
							},
						})
					} else if (e instanceof EsnappedApiError && e.credentialsRejected) {
						await this.patchIntent(intent.id, {
							metadata: { accountUnavailable: true, lastError, lastPolledAt: now },
						})
					} else {
						const failures = (meta.statusPollFailures ?? 0) + 1
						await this.patchIntent(intent.id, {
							metadata: {
								statusPollFailures: failures,
								nextStatusPollAt: new Date(
									Date.now() + statusPollBackoffMs(failures)
								).toISOString(),
								lastError,
								lastPolledAt: now,
							},
						})
					}
					return null
				}
			} finally {
				this.inflightPolls.delete(intent.id)
			}
		})()
		this.inflightPolls.set(intent.id, run)
		return run
	}

	/** Latest open or succeeded esnapped intent for an appointment (for status responses). */
	async latestIntentForAppointment(appointmentId: string): Promise<PaymentIntentRow | null> {
		const [row] = await db
			.select()
			.from(paymentIntents)
			.where(
				and(
					eq(paymentIntents.appointmentId, appointmentId),
					eq(paymentIntents.purpose, "meeting_session"),
					eq(paymentIntents.provider, "esnapped"),
					inArray(paymentIntents.status, ["pending", "processing", "succeeded"])
				)
			)
			.orderBy(desc(paymentIntents.createdAt))
			.limit(1)
		return row ?? null
	}

	async latestIntentForCtc(enbAccessRequestId: string): Promise<PaymentIntentRow | null> {
		const [row] = await db
			.select()
			.from(paymentIntents)
			.where(
				and(
					eq(paymentIntents.enbAccessRequestId, enbAccessRequestId),
					eq(paymentIntents.purpose, "ctc_request"),
					eq(paymentIntents.provider, "esnapped"),
					inArray(paymentIntents.status, ["pending", "processing", "succeeded"])
				)
			)
			.orderBy(desc(paymentIntents.createdAt))
			.limit(1)
		return row ?? null
	}

	/**
	 * Intents the sync cron should look at: unsent pending, sent processing, unresolved superseded.
	 * Skips invoices whose status call 404'd, and ones still inside a transient backoff.
	 */
	async listIntentsForSync(limit = 200): Promise<PaymentIntentRow[]> {
		return db
			.select()
			.from(paymentIntents)
			.where(
				and(
					eq(paymentIntents.provider, "esnapped"),
					sql`(
						(
							(
								${paymentIntents.status} in ('pending', 'processing')
								and coalesce(${paymentIntents.metadata} ->> 'esnappedStatus', '') <> 'CANCELLED'
							)
							or (
								${paymentIntents.status} = 'cancelled'
								and coalesce((${paymentIntents.metadata} ->> 'needsManualVoid')::boolean, false)
								and ${paymentIntents.metadata} ->> 'supersededPaidHandledAt' is null
								and ${paymentIntents.updatedAt} > now() - interval '60 days'
							)
						)
						and coalesce((${paymentIntents.metadata} ->> 'statusPollBlocked')::boolean, false) = false
						and (
							${paymentIntents.metadata} ->> 'nextStatusPollAt' is null
							or (${paymentIntents.metadata} ->> 'nextStatusPollAt')::timestamptz <= now()
						)
					)`
				)
			)
			.orderBy(paymentIntents.updatedAt)
			.limit(limit)
	}

	async markSupersededPaidHandled(intentId: string): Promise<void> {
		await this.patchIntent(intentId, {
			metadata: { supersededPaidHandledAt: new Date().toISOString() },
		})
	}

	// ---------------------------------------------------------------------------
	// Internals
	// ---------------------------------------------------------------------------

	private async patchIntent(
		intentId: string,
		patch: {
			status?: PaymentIntentRow["status"]
			externalId?: string
			metadata?: EsnappedIntentMetadata
		}
	): Promise<PaymentIntentRow | null> {
		const [current] = await db
			.select()
			.from(paymentIntents)
			.where(eq(paymentIntents.id, intentId))
			.limit(1)
		if (!current) return null
		const [updated] = await db
			.update(paymentIntents)
			.set({
				...(patch.status ? { status: patch.status } : {}),
				...(patch.externalId ? { externalId: patch.externalId } : {}),
				...(patch.metadata
					? { metadata: { ...esnappedIntentMetadata(current), ...patch.metadata } }
					: {}),
				updatedAt: new Date(),
			})
			.where(eq(paymentIntents.id, intentId))
			.returning()
		return updated ?? current
	}

	private async findReusableOpenIntent(
		target: { appointmentId?: string; enbAccessRequestId?: string },
		amountPhp: number
	): Promise<PaymentIntentRow | null> {
		const targetCond = target.appointmentId
			? and(
					eq(paymentIntents.appointmentId, target.appointmentId),
					eq(paymentIntents.purpose, "meeting_session")
				)
			: and(
					eq(paymentIntents.enbAccessRequestId, target.enbAccessRequestId!),
					eq(paymentIntents.purpose, "ctc_request")
				)
		const [row] = await db
			.select()
			.from(paymentIntents)
			.where(
				and(
					targetCond,
					eq(paymentIntents.provider, "esnapped"),
					inArray(paymentIntents.status, [...OPEN_STATUSES])
				)
			)
			.orderBy(desc(paymentIntents.createdAt))
			.limit(1)
		if (!row || Math.floor(row.amount) !== Math.floor(amountPhp)) return null
		return row
	}

	/** Client total for a quote appointment (notarial fees + platform fees + pending cancellation fees). */
	async appointmentPricing(apt: typeof appointments.$inferSelect): Promise<{
		notarialFeePhp: number
		breakdown: MeetingFeeBreakdown
		outstandingCancellationFeesPhp: number
		totalPhp: number
	}> {
		const [notarialFeePhp, uploadLimitMb] = await Promise.all([
			resolveMeetingSessionFeeTotal(apt.id),
			resolveUploadLimitMbForAppointment(apt.id),
		])
		const qreditsConsumed = estimateAppointmentQreditsConsumed({
			expectedSessionSignerCount: apt.expectedSessionSignerCount,
			sessionSignerRoles: apt.sessionSignerRoles,
			sessionMode: apt.sessionMode,
			appointmentPurpose: apt.appointmentPurpose,
			durationMinutes: apt.durationMinutes,
			clientRecordingRequested: apt.clientRecordingRequested,
			enpRecordingRequested: apt.enpRecordingRequested,
			enpUserId: apt.enpUserId,
			uploadLimitMb,
		})
		const breakdown = computeMeetingPaymentBreakdown(notarialFeePhp, {
			qreditsConsumed,
			vatApplicable: apt.quoteVatApplied,
			includeProcessingFee: false,
		})
		const outstandingCancellationFeesPhp =
			notarialFeePhp > 0 ? await this.sumPendingCancellationFeePhp(apt.clientUserId) : 0
		return {
			notarialFeePhp,
			breakdown,
			outstandingCancellationFeesPhp,
			totalPhp: notarialFeePhp > 0 ? breakdown.totalPhp + outstandingCancellationFeesPhp : 0,
		}
	}

	private async sumPendingCancellationFeePhp(clientUserId: string): Promise<number> {
		const [row] = await db
			.select({
				total: sql<number>`coalesce(sum(${clientCancellationFeeDebts.amountPhp}), 0)`.mapWith(
					Number
				),
			})
			.from(clientCancellationFeeDebts)
			.where(
				and(
					eq(clientCancellationFeeDebts.clientUserId, clientUserId),
					eq(clientCancellationFeeDebts.status, "pending")
				)
			)
		return Math.max(0, Math.floor(row?.total ?? 0))
	}

	private async loadIssueContext(intent: PaymentIntentRow): Promise<{
		enpUserId: string
		company: EnsuredQuoteBillerooCompany
		customer: ReturnType<typeof buildEsnappedCustomer>
		billing: ReturnType<typeof buildEsnappedBilling>
		items: ReturnType<typeof buildEsnappedQuoteItems>
		notes: string
	}> {
		const meta = esnappedIntentMetadata(intent)
		const breakdown =
			meta.feeBreakdown ??
			computeMeetingPaymentBreakdown(Math.floor(intent.amount), { includeProcessingFee: false })

		let enpUserId: string
		let workspaceSubOrgId: string | null = null
		let documents: EsnappedQuoteDocumentLine[]
		let context: string

		if (intent.purpose === "ctc_request" && intent.enbAccessRequestId) {
			const [req] = await db
				.select({
					enpUserId: enbAccessRequests.enpUserId,
					appointmentId: enbAccessRequests.appointmentId,
					quotedFeePhp: enbAccessRequests.quotedFeePhp,
				})
				.from(enbAccessRequests)
				.where(eq(enbAccessRequests.id, intent.enbAccessRequestId))
				.limit(1)
			if (!req) throw new Error(`CTC request ${intent.enbAccessRequestId} not found`)
			enpUserId = req.enpUserId
			if (req.appointmentId) {
				const [apt] = await db
					.select({ workspaceSubOrgId: appointments.workspaceSubOrgId })
					.from(appointments)
					.where(eq(appointments.id, req.appointmentId))
					.limit(1)
				workspaceSubOrgId = apt?.workspaceSubOrgId ?? null
			}
			documents = [{ name: "Certified true copy", feePhp: breakdown.notarialFeePhp }]
			context = "Certified true copy fee"
		} else if (intent.appointmentId) {
			const [apt] = await db
				.select({
					enpUserId: appointments.enpUserId,
					workspaceSubOrgId: appointments.workspaceSubOrgId,
					title: appointments.title,
				})
				.from(appointments)
				.where(eq(appointments.id, intent.appointmentId))
				.limit(1)
			if (!apt) throw new Error(`Appointment ${intent.appointmentId} not found`)
			enpUserId = apt.enpUserId
			workspaceSubOrgId = apt.workspaceSubOrgId ?? null
			documents = await this.appointmentDocumentLines(
				intent.appointmentId,
				breakdown.notarialFeePhp
			)
			context = `Notarial services quote: ${apt.title}`
		} else {
			throw new Error(`Payment intent ${intent.id} has no quote target`)
		}

		const company = await this.billeroo.ensureCompanyForQuote(enpUserId, workspaceSubOrgId)

		const [client] = await db
			.select({
				email: users.email,
				name: users.name,
				firstName: clientProfiles.firstName,
				lastName: clientProfiles.lastName,
				phoneE164: clientProfiles.phoneE164,
				homeStreet: clientProfiles.homeStreet,
				barangay: clientProfiles.barangay,
				cityProvince: clientProfiles.cityProvince,
			})
			.from(users)
			.leftJoin(clientProfiles, eq(clientProfiles.userId, users.id))
			.where(eq(users.id, intent.userId))
			.limit(1)
		if (!client?.email) throw new Error(`Client ${intent.userId} has no email for the e-invoice`)

		const [enp] = await db
			.select({
				prefix: enpProfiles.prefix,
				firstName: enpProfiles.firstName,
				lastName: enpProfiles.lastName,
				suffix: enpProfiles.suffix,
				rollNo: enpProfiles.rollNo,
				npnCommissionNo: enpProfiles.npnCommissionNo,
				tin: enpProfiles.tin,
				vatRegistrationType: enpProfiles.vatRegistrationType,
			})
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, enpUserId))
			.limit(1)
		const enpName = enp
			? [enp.prefix, enp.firstName, enp.lastName, enp.suffix]
					.map(p => p?.trim())
					.filter(Boolean)
					.join(" ")
			: null

		const walletCreditPhp = Math.max(0, Math.floor(meta.walletAppliedPhp ?? 0))
		const items = applyEsnappedCreditToItems(
			buildEsnappedQuoteItems(documents, {
				qreditsConsumed: breakdown.qreditsConsumed,
				qreditsFeePhp: breakdown.qreditsFeePhp,
				processingFeePhp: breakdown.processingFeePhp,
				vatPhp: breakdown.vatPhp,
				outstandingCancellationFeesPhp: meta.outstandingCancellationFeesPhp ?? 0,
			}),
			walletCreditPhp
		)
		if (sumEsnappedItems(items) !== Math.floor(intent.amount)) {
			throw new Error(
				`e-Snapped line items (${sumEsnappedItems(items)}) do not match intent amount (${intent.amount})`
			)
		}

		return {
			enpUserId,
			company,
			customer: buildEsnappedCustomer({
				email: client.email,
				firstName: client.firstName,
				lastName: client.lastName,
				displayName: client.name,
				phoneE164: client.phoneE164,
			}),
			billing: buildEsnappedBilling({
				street: client.homeStreet,
				barangay: client.barangay,
				cityProvince: client.cityProvince,
			}),
			items,
			notes: buildEsnappedNotes({
				issuerName: company.companyName,
				companyCode: company.companyCode,
				isFirm: company.owner === "firm",
				enpName,
				commissionNo: enp?.npnCommissionNo,
				rollNo: enp?.rollNo,
				tin: enp?.tin,
				vatRegistered: enp ? enp.vatRegistrationType === "vat" : null,
				context,
				walletCreditPhp,
			}),
		}
	}

	/** Per-document lines; falls back to one aggregate line when fees live elsewhere (review files). */
	private async appointmentDocumentLines(
		appointmentId: string,
		notarialFeePhp: number
	): Promise<EsnappedQuoteDocumentLine[]> {
		const rows = await db
			.select({
				displayName: appointmentDocuments.displayName,
				documentType: appointmentDocuments.documentType,
				notarizationType: appointmentDocuments.notarizationType,
				feePhp: appointmentDocuments.feePhp,
			})
			.from(appointmentDocuments)
			.innerJoin(fileObjects, eq(fileObjects.id, appointmentDocuments.fileObjectId))
			.where(
				and(
					eq(appointmentDocuments.appointmentId, appointmentId),
					eq(fileObjects.purpose, "appointment_attachment"),
					isNull(fileObjects.deletedAt)
				)
			)
		const lines = rows
			.filter(r => typeof r.feePhp === "number" && r.feePhp > 0)
			.map(r => ({
				name: r.documentType?.trim() || r.displayName?.trim() || "Document",
				act: r.notarizationType ? humanizeAct(r.notarizationType) : null,
				feePhp: Math.floor(r.feePhp!),
			}))
		const sum = lines.reduce((s, l) => s + l.feePhp, 0)
		if (sum === notarialFeePhp) return lines
		return [{ name: "Notarial services", feePhp: notarialFeePhp }]
	}
}

function humanizeAct(value: string): string {
	return value
		.split("_")
		.filter(Boolean)
		.map(w => w[0]!.toUpperCase() + w.slice(1))
		.join(" ")
}
