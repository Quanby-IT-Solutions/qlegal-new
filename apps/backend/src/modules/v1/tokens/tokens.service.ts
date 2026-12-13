import { Injectable, Logger } from "@nestjs/common"
import { ORPCError } from "@orpc/server"
import { and, asc, count, desc, eq, gt, inArray, isNotNull, isNull, lt, ne, sql } from "drizzle-orm"

import {
	CLIENT_RESCHEDULE_ENP_CANNOT_COVER,
	ENP_FULL_CANCELLATION_INSUFFICIENT_QREDITS,
	ENP_FULL_CANCELLATION_POSTPAID_LIMIT,
	ENP_RESCHEDULE_INSUFFICIENT_QREDITS,
	ENP_RESCHEDULE_POSTPAID_LIMIT,
	NOTARIAL_PROCESSING_INSUFFICIENT_QREDITS,
	NOTARIAL_PROCESSING_POSTPAID_LIMIT,
	preferredQuotedSessionSignerRoles,
	resolveQreditTimeMultiplier,
	type CreateTokenPurchaseResult,
	type MeetingPaymentBrands,
	type SessionTokenChargePreview,
	type TokenApplyToQuoteResult,
	type TokenBalance,
	type TokenLedgerEntry,
	type TokenPurchaseChannel,
	type TokenPurchaseStatus,
	type TokenRemoveFromQuoteResult,
} from "@repo/contracts"
import {
	appointmentDocuments,
	appointments,
	clientTokenLedger,
	clientTokenWallets,
	documentReviewRequestFiles,
	documentReviewRequests,
	enpProfiles,
	meetingExtensionEvents,
	meetingExtensionRequests,
	meetingSignatureRequests,
	paymentIntents,
	sessionRoomGuests,
	sessionRooms,
	subOrgs,
	users,
	type ClientTokenLedgerEntryType,
} from "@repo/db/schema"

import { env } from "@/config/env.config"
import { intentUsesBillerooGenerateCredit } from "@/services/billeroo/billeroo-mapping"
import {
	BILLEROO_REDEEM_OK_STATUS,
	billerooInquireRedeem,
	billerooRedeemReference,
	billerooRedeemVouchers,
	billerooVoucherCount,
	type BillerooRedeemResult,
} from "@/services/billeroo/billeroo-vouchers"
import { isTransientBillerooError } from "@/services/billeroo/billeroo.client"
import { BillerooService } from "@/services/billeroo/billeroo.service"
import {
	isTlpeBrandUnavailableOnTestApi,
	tlpeBrandUnavailableMessage,
} from "@/services/tlpe/tlpe-brand-availability"
import { tlpeTokenPurchaseCallbackUrl } from "@/services/tlpe/tlpe-callback-url"
import { trySyncPaymentIntentFromTlpe } from "@/services/tlpe/tlpe-intent-sync"
import { resolveTlpePaymentOption } from "@/services/tlpe/tlpe-options"
import {
	extractTlpeTransactionIdFromCheckoutUrl,
	resolveTlpeCheckoutExternalId,
} from "@/services/tlpe/tlpe-sync-transaction-ids"
import { tlpeConfigured } from "@/services/tlpe/tlpe.client"
import { TlpeService } from "@/services/tlpe/tlpe.service"
import { db } from "@/common/database/database.client"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import {
	computeTokensMeetingPaymentBreakdown,
	estimateQuoteAppointmentQreditsConsumed,
} from "@/modules/v1/appointments/lib/meeting-payment-breakdown"
import { meetingPaymentDevSkipConfigured } from "@/modules/v1/appointments/lib/meeting-payment-provider"
import {
	formatExtensionBlockDurationPhrase,
	resolveMeetingTimeExtensionPolicy,
	type MeetingTimeExtensionPolicy,
} from "@/modules/v1/appointments/lib/meeting-time-extension"
import { resolveClientIsInPhilippinesFromUploadAudit } from "@/modules/v1/sessions/lib/upload-location-guard"
import {
	evaluateEnpFaultExtension,
	hasOpenUnpaidClientPaysExtensionWait,
	normalizeExtensionIdempotencyKey,
	offerUnfinishedDocumentExtendOrEnd,
	planClientExtensionRequest,
	planRejectClientExtension,
	planTimerZeroExtend,
	renSessionNotarizationComplete,
	unansweredRequestHoldsAutomaticEnd,
	type EnpFaultEvaluation,
	type RenNotarizationDocument,
} from "@/modules/v1/appointments/lib/ren-extension-request"
import {
	isRenMeetingExtensionPayment,
	renExtensionClockAlreadyApplied,
	renMeetingExtensionOfferOpen,
} from "@/modules/v1/appointments/lib/ren-meeting-extension"
import { resolveMeetingSessionFeeTotal } from "@/modules/v1/appointments/lib/resolve-meeting-session-fee-total"
import { resolveUploadLimitMbForAppointment } from "@/modules/v1/appointments/lib/resolve-upload-limit-mb"
import { findCtcReviewForQuoteAppointment } from "@/modules/v1/document-review-requests/lib/ctc-quote-appointment"
import { EventsService } from "@/modules/v1/events/events.service"
import {
	atomicApplyPostpaidDebit,
	atomicApplySessionTokenDebit,
	atomicCreditPurchasedTokensPending,
	atomicCreditTokenWalletAgainstDebt,
	atomicDebitTokenWallet,
	loadSharedBonusTokens,
	recomputeAvailableWithSharedBonus,
	resolvePersonalWorkspaceSubOrgIdTx,
	splitBonusFirst,
} from "@/modules/v1/payments/lib/atomic-balance"
import { buildPaymentCaptureUpdate } from "@/modules/v1/payments/lib/payment-settlement"
import { verifyGatewayOwnsIntentOrReject } from "@/modules/v1/payments/lib/verify-gateway-owns-intent"
import { assertPaymentsModuleEnabled } from "@/modules/v1/platform-modules/lib/payments-module"
import { isPostpaidBillingModuleEnabled } from "@/modules/v1/platform-modules/lib/postpaid-billing-module"
import { assertTokenPurchaseModuleEnabled } from "@/modules/v1/platform-modules/lib/token-purchase-module"
import {
	isPostpaidActive,
	loadPostpaidWalletStatus,
	loadPostpaidWalletStatusOn,
	postpaidLimitReachedMessage,
	type PostpaidWalletStatus,
} from "@/modules/v1/postpaid/lib/postpaid-status"
import { isEnpOnboardingComplete } from "@/modules/v1/onboarding/derive-onboarding-step"
import { secretaryCanViewForEnp } from "@/modules/v1/secretary/lib/secretary-can-act-for-enp"
import { assertFirmEnpCannotSelfPurchase } from "@/modules/v1/sub-org-tokens/lib/firm-enp-token-scope"
import { firmSubOrgIdForEnpUser } from "@/modules/v1/sub-orgs/lib/firm-scope"
import { WalletService } from "@/modules/v1/wallet/wallet.service"

import {
	EXTERNAL_TOKEN_PURCHASE_BRAND_LABEL,
	externalTokenPurchaseSummary,
} from "./lib/external-token-purchase-state"
import {
	APPOINTMENT_QREDIT_CHARGE_TYPES,
	summarizeAppointmentQreditCharges,
} from "./lib/qredit-charge-summary"
import { resolveEnpSessionWalletWorkspace } from "./lib/resolve-enp-session-wallet-workspace"
import {
	defaultSessionSignerRoles,
	quotedSessionSignerCountForFile,
} from "./lib/session-signer-roles"
import {
	applySessionTokenDebit,
	buildCtcRequestTokenDebits,
	buildSessionTokenDebits,
	buildSessionTokenDebitsFromParticipantCount,
	ctcRequestTokenChargeEstimate,
	estimateSessionTokenCharge,
	isValidTokenPurchaseAmountPhp,
	resolveConsultationChargeDurationMinutes,
	resolveOutstandingTokenDebts,
	shouldCreditTokenPurchase,
	summarizeSessionTokenDebits,
	TOKEN_PHP_PER_TOKEN,
	TOKEN_PURCHASE_MAX_PHP,
	TOKEN_PURCHASE_MIN_PHP,
	TOKEN_SIGNUP_BONUS,
	tokensToCreditFromPurchaseAmount,
	type SessionTokenDebit,
} from "./lib/token-purchase"
import { assertAndRecordTokenPurchaseSupplementAcknowledgement } from "./lib/token-purchase-supplement"

type DbTx = Parameters<Parameters<typeof db.transaction>[0]>[0]
type PaymentIntentRow = typeof paymentIntents.$inferSelect
type TokenLedgerRow = typeof clientTokenLedger.$inferSelect

export const SESSION_QREDIT_REDEEM_FAILED_MESSAGE =
	"Not enough Qredits on your Billeroo account to complete this session. Increase Qredits, then end the session again."

export const SPEND_QREDIT_REDEEM_FAILED_MESSAGE =
	"Not enough approved Qredits on your Billeroo account. Purchases still pending approval can't be used yet."

type WalletBuckets = {
	availableTokens: number
	tokenDebt: number
	bonusTokens: number
	purchasedTokens: number
}

export type BillerooWalletSync = {
	availableTokens: number
	tokenDebt: number
	bonusTokens: number
	/** Paid Billeroo Qredits AltPayNet hasn't approved yet (not spendable). */
	pendingApprovalTokens: number
	/** Null when Billeroo isn't configured, the wallet isn't synced, or the count failed. */
	billerooAvailableVouchers: number | null
}

/** Purchased Qredits not yet backed by approved vouchers, derived from the stored buckets. */
function storedPendingApprovalTokens(w: WalletBuckets): number {
	return Math.max(0, w.purchasedTokens - Math.max(0, w.availableTokens - w.bonusTokens))
}

export function billerooRedeemLedgerMetadata(
	redeem: SessionQreditRedeem | null
): Record<string, unknown> {
	if (!redeem) return {}
	return {
		billerooRedeemReference: redeem.transactionReference,
		billerooCompanyCode: redeem.companyCode,
		billerooVoucherCount: redeem.voucherCount,
		billerooVoucherReferences: redeem.voucherReferences,
		billerooVoucherAmount: redeem.voucherAmount,
		billerooRedeemConfirmed: false,
	}
}

type SessionChargeComputation = {
	alreadyCharged: boolean
	legacyCharged: boolean
	documentCount: number
	chargeDurationMinutes: number | null
	uploadLimitMb: number | null
	/** Consultation only: false → overseas per-block rate. Null when unknown. */
	isInPhilippines: boolean | null
	debits: SessionTokenDebit[]
	summary: ReturnType<typeof summarizeSessionTokenDebits>
	/** RON-238: the appointment is a Certified True Copy quote shell (1 Qredit, ENP only). */
	certifiedTrueCopy?: boolean
}

export type SessionQreditRedeem = {
	transactionReference: string
	companyCode: string
	voucherCount: number
	voucherReferences: string[]
	voucherAmount: number | null
}

export type PreparedSessionCharge = {
	appointmentId: string
	row: {
		id: string
		enpUserId: string
		clientUserId: string
		sessionMode: "remote" | "in_person" | "hybrid"
		appointmentPurpose: "notarization" | "consultation" | null
		clientRecordingRequested: boolean | null
		enpRecordingRequested: boolean | null
		durationMinutes: number | null
	}
	workspaceSubOrgId: string
	computed: SessionChargeComputation
	/** Null when Billeroo is not configured, nothing is owed, or the session was already charged. */
	redeem: SessionQreditRedeem | null
	/** ENP bonus Qredits covering part of the charge (not redeemed on Billeroo). */
	bonusTokensUsed?: number
	/**
	 * Set when the wallet is postpaid: the balance may cover at most `maxFromBalance` (null =
	 * no cap) and the rest of the charge becomes unbilled usage.
	 */
	postpaid?: { maxFromBalance: number | null }
	/** Merged into each ledger debit row metadata (e.g. `chargePhase: "quote_paid"`). */
	ledgerMetadata?: Record<string, unknown>
}

export type EnpSpendPlan = {
	postpaid: boolean
	redeem: SessionQreditRedeem | null
	fromBonus: number
	/** Postpaid only: most the balance may cover (bonus + redeemed purchased). Null = no cap. */
	maxFromBalance: number | null
}

export type EnpSpendResult = {
	availableTokens: number
	tokenDebt: number
	debitedFromBalance: number
	postpaidTokens: number
}

function shapeLedger(row: TokenLedgerRow): TokenLedgerEntry {
	const knownTypes = new Set([
		"purchase",
		"signup_bonus",
		"kyc",
		"session_fee",
		"session_liveness",
		"session_documents",
		"session_livekit",
		"session_kyc",
		"session_time",
		"debt_repay",
		"wallet_migration",
		"cancel_credit",
		"cancel_credit_migration",
		"quote_apply",
		"quote_apply_reversal",
		"hearing_apply",
		"sub_org_grant",
		"storage_upgrade",
		"ren_reschedule",
		"enp_full_cancellation",
		"enp_reschedule",
		"voucher_redeem",
		"billeroo_sync",
		"postpaid_settlement",
		"signup_bonus_forfeit",
		"admin_grant",
	])
	const entryType = knownTypes.has(row.entryType)
		? (row.entryType as TokenLedgerEntry["entryType"])
		: ("purchase" as TokenLedgerEntry["entryType"])

	return {
		id: row.id,
		amountTokens: row.amountTokens,
		balanceAfterTokens: row.balanceAfterTokens,
		entryType,
		paymentIntentId: row.paymentIntentId,
		appointmentId: row.appointmentId,
		hypervergeTransactionId: row.hypervergeTransactionId,
		metadata: {
			...(row.metadata ?? {}),
			...(typeof row.creditValuePhp === "number" ? { creditValuePhp: row.creditValuePhp } : {}),
			...(typeof row.remainingValuePhp === "number"
				? { remainingValuePhp: row.remainingValuePhp }
				: {}),
			...(row.sourceLedgerId ? { sourceLedgerId: row.sourceLedgerId } : {}),
			...(!knownTypes.has(row.entryType) ? { originalEntryType: row.entryType } : {}),
		},
		createdAt: row.createdAt.toISOString(),
	}
}

function outstandingDebtLabel(entryType: string): string {
	switch (entryType) {
		case "session_liveness":
			return "Liveness + KYC & ID Verification"
		case "session_livekit":
			return "Recorded Live Session"
		case "session_documents":
			return "Blockchain doc storage & security"
		case "session_kyc":
			return "Session KYC"
		case "session_time":
			return "Meeting time (30 min)"
		case "session_fee":
			return "Session (1 Qredit per signer)"
		case "kyc":
			return "Identity verification (KYC)"
		case "unspecified":
			return "Earlier token charges"
		default:
			return entryType.replaceAll("_", " ")
	}
}

function creditPhpToTokens(amountPhp: number): number {
	return tokensToCreditFromPurchaseAmount(amountPhp)
}

function tokensToPhp(tokens: number): number {
	return Math.max(0, Math.floor(tokens)) * TOKEN_PHP_PER_TOKEN
}

function paymentMetadata(row: PaymentIntentRow): {
	checkoutUrl: string | null
	qrCode: string | null
	paymentBrandLabel: string | null
	billerooInvoiceReference: string | null
	billerooPaymentEmail: string | null
} {
	const meta =
		typeof row.metadata === "object" && row.metadata
			? (row.metadata as Record<string, unknown>)
			: {}
	const checkoutUrl = typeof meta.checkoutUrl === "string" ? meta.checkoutUrl.trim() || null : null
	const qrCode = typeof meta.qrCode === "string" ? meta.qrCode.trim() || null : null
	const paymentBrandLabel =
		typeof meta.paymentBrandLabel === "string" ? meta.paymentBrandLabel.trim() || null : null
	const fromCol =
		typeof row.billerooInvoiceReference === "string"
			? row.billerooInvoiceReference.trim() || null
			: null
	const fromMeta =
		typeof meta.billerooInvoiceReference === "string"
			? meta.billerooInvoiceReference.trim() || null
			: null
	const billerooPaymentEmail =
		typeof meta.billerooPaymentEmail === "string" ? meta.billerooPaymentEmail.trim() || null : null
	return {
		checkoutUrl,
		qrCode: qrCode ?? checkoutUrl,
		paymentBrandLabel,
		billerooInvoiceReference: fromCol ?? fromMeta,
		billerooPaymentEmail,
	}
}

/** Skip background TLPE sync storms when the tokens page/refetch hammers getBalance. */
const PENDING_PURCHASE_SYNC_COOLDOWN_MS = 45_000
/** Abandoned checkouts older than this are cancelled instead of synced. */
const TOKEN_PURCHASE_STALE_MS = 45 * 60_000
const lastPendingPurchaseSyncAt = new Map<string, number>()
const BILLEROO_VOUCHER_COUNT_TTL_MS = 60_000
const billerooVoucherCountCache = new Map<string, { available: number; expiresAt: number }>()
/** Waits between session-redeem attempts; length + 1 = max attempts. */
const BILLEROO_REDEEM_RETRY_DELAYS_MS = [400, 1200] as const

/** Settles paid postpaid statements; implemented by PostpaidService (avoids a module cycle). */
export interface PostpaidSettler {
	settlePaidStatementsForWallet(userId: string, workspaceSubOrgId: string): Promise<void>
	settleExternalBankPayment(
		paymentIntentId: string,
		actorUserId: string,
		amountReceivedPhp: number
	): Promise<void>
	/** Send the one-time 80% limit warning, or re-arm it once usage drops back below 80%. */
	syncPostpaidLimitWarning(
		userId: string,
		workspaceSubOrgId: string,
		status: PostpaidWalletStatus
	): Promise<void>
}

function shapePostpaidBalanceState(
	status: PostpaidWalletStatus
): NonNullable<TokenBalance["postpaid"]> {
	return {
		active: status.active,
		enabled: status.moduleEnabled && status.isEnp,
		suspended: status.suspended,
		unbilledTokens: status.unbilledTokens,
		unbilledPhp: tokensToPhp(status.unbilledTokens),
		creditLimitTokens: status.creditLimitTokens,
		remainingTokens: status.remainingTokens,
		nearLimit: status.nearLimit,
	}
}

function throwEnpFaultBlock(decision: Extract<EnpFaultEvaluation, { ok: false }>): never {
	const status =
		decision.code === "notarization_complete" ||
		decision.code === "not_ren" ||
		decision.code === "in_person"
			? "PRECONDITION_FAILED"
			: decision.code === "extension_already_open"
				? "CONFLICT"
				: "BAD_REQUEST"
	throw new ORPCError(status, { message: decision.message })
}

function isUniqueViolation(error: unknown): boolean {
	const current = error as { code?: string; cause?: { code?: string } } | null
	return current?.code === "23505" || current?.cause?.code === "23505"
}

@Injectable()
export class TokensService {
	private readonly log = new Logger(TokensService.name)
	private postpaidSettler: PostpaidSettler | null = null

	constructor(
		private readonly tlpe: TlpeService,
		private readonly billeroo: BillerooService,
		private readonly events: EventsService,
		private readonly wallet: WalletService
	) {}

	registerPostpaidSettler(settler: PostpaidSettler): void {
		this.postpaidSettler = settler
	}

	/** Superadmin confirmed pesos from a bank transfer toward a monthly postpaid statement. */
	async settlePostpaidExternalPayment(
		paymentIntentId: string,
		actorUserId: string,
		amountReceivedPhp: number
	): Promise<void> {
		await this.postpaidSettler?.settleExternalBankPayment(
			paymentIntentId,
			actorUserId,
			amountReceivedPhp
		)
	}

	async getBalance(ctx: QlegalSessionContext | null): Promise<TokenBalance> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		/** Don't block the balance UI on slow/failing TLPE sync of stale checkouts. */
		void this.syncPendingPurchasesForUser(ctx.userId).catch(err => {
			const message = err instanceof Error ? err.message : String(err)
			this.log.warn(`Background token purchase sync failed: ${message}`)
		})
		const workspaceSubOrgId = await this.workspaceFromCtx(ctx)
		/** Clients / incomplete ENP applicants do not hold Qredits — never create a wallet on read. */
		if (!(await this.isEnpPortalEligible(ctx.userId))) {
			return this.emptyBalanceForNonEnp()
		}
		/** Welcome Qredits live on the personal wallet only — never credit a firm inventory wallet. */
		await this.ensurePersonalSignupBonus(ctx.userId)
		await db.transaction(async tx => {
			await this.ensureWalletTx(tx, ctx.userId, workspaceSubOrgId)
		})
		const sync = await this.syncWalletWithBilleroo(ctx.userId, workspaceSubOrgId)
		return this.loadBalance(ctx.userId, workspaceSubOrgId, sync)
	}

	/**
	 * Grant TOKEN_SIGNUP_BONUS once per ENP-portal user on their personal workspace wallet.
	 * Incomplete ENP applicants (still role=client) and pure clients are skipped.
	 * Idempotent via unique signup_bonus ledger index. Credits repay debt first, then available balance.
	 */
	async ensurePersonalSignupBonus(
		userId: string
	): Promise<{ credited: boolean; availableTokens: number; tokenDebt: number }> {
		if (!(await this.isEnpPortalEligible(userId))) {
			return { credited: false, availableTokens: 0, tokenDebt: 0 }
		}
		const resolvedWorkspaceSubOrgId = await this.resolvePersonalWorkspaceSubOrgId(userId)
		if (await this.isPostpaidEnp(userId)) {
			return this.forfeitSignupBonusForPostpaid(userId, resolvedWorkspaceSubOrgId)
		}

		try {
			const result = await db.transaction(async tx => {
				const [existingBonus] = await tx
					.select({ id: clientTokenLedger.id })
					.from(clientTokenLedger)
					.where(
						and(
							eq(clientTokenLedger.userId, userId),
							eq(clientTokenLedger.entryType, "signup_bonus")
						)
					)
					.limit(1)
				if (existingBonus) {
					await this.ensureWalletTx(tx, userId, resolvedWorkspaceSubOrgId)
					const current = await this.loadWalletStateTx(tx, userId, resolvedWorkspaceSubOrgId)
					return { credited: false, ...current }
				}

				await this.ensureWalletTx(tx, userId, resolvedWorkspaceSubOrgId)
				const now = new Date()
				const applied = await atomicCreditTokenWalletAgainstDebt(tx, {
					userId,
					workspaceSubOrgId: resolvedWorkspaceSubOrgId,
					creditTokens: TOKEN_SIGNUP_BONUS,
					now,
				})

				await tx.insert(clientTokenLedger).values({
					userId,
					workspaceSubOrgId: resolvedWorkspaceSubOrgId,
					amountTokens: TOKEN_SIGNUP_BONUS,
					balanceAfterTokens: applied.availableTokens,
					entryType: "signup_bonus" satisfies ClientTokenLedgerEntryType,
					metadata: {
						reason: "new_user_welcome",
						tokens: TOKEN_SIGNUP_BONUS,
						debtRepaid: applied.debtRepaid,
						creditedToBalance: applied.creditedToBalance,
					},
					createdAt: now,
				})
				if (applied.debtRepaid > 0) {
					await tx.insert(clientTokenLedger).values({
						userId,
						workspaceSubOrgId: resolvedWorkspaceSubOrgId,
						amountTokens: 0,
						balanceAfterTokens: applied.availableTokens,
						entryType: "debt_repay" satisfies ClientTokenLedgerEntryType,
						metadata: {
							debtRepaid: applied.debtRepaid,
							fromSignupBonus: true,
							tokenDebtAfter: applied.tokenDebt,
						},
						createdAt: now,
					})
				}

				return {
					credited: true,
					availableTokens: applied.availableTokens,
					tokenDebt: applied.tokenDebt,
				}
			})

			if (result.credited) {
				this.emitBalance(userId, result.availableTokens, result.tokenDebt, {
					reason: "signup_bonus",
				})
			}
			return result
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			if (msg.includes("client_token_ledger_signup_bonus_uidx") || msg.includes("unique")) {
				return {
					credited: false,
					...(await this.loadWalletState(userId, resolvedWorkspaceSubOrgId)),
				}
			}
			throw e
		}
	}

	/**
	 * Same eligibility as effectiveAppRole → `enp`: approved commission or QLearn course done.
	 * Incomplete applicants (enp_profiles exists, still role=client) are not eligible.
	 */
	private async isEnpPortalEligible(userId: string): Promise<boolean> {
		const [enp] = await db.select().from(enpProfiles).where(eq(enpProfiles.userId, userId)).limit(1)
		if (!enp) return false
		if (isEnpOnboardingComplete(enp)) return true
		return Boolean(enp.courseCompletedAt)
	}

	private emptyBalanceForNonEnp(): TokenBalance {
		return {
			availableTokens: 0,
			tokenDebt: 0,
			fromCancellationTokens: 0,
			bonusTokens: 0,
			pendingApprovalTokens: 0,
			billerooAvailableVouchers: null,
			outstandingDebts: [],
			recentLedger: [],
		}
	}

	private async isPostpaidEnp(userId: string): Promise<boolean> {
		if (!(await isPostpaidBillingModuleEnabled())) return false
		return this.isEnpPortalEligible(userId)
	}

	/**
	 * Remove leftover welcome Qredits when the user leaves the ENP path (cancel onboarding).
	 * Safe if no wallet / no signup bonus exists. Does not create a personal workspace.
	 */
	async forfeitSignupBonusOnLeaveEnpPortal(userId: string): Promise<void> {
		const [wallet] = await db
			.select({ workspaceSubOrgId: clientTokenWallets.workspaceSubOrgId })
			.from(clientTokenWallets)
			.where(eq(clientTokenWallets.userId, userId))
			.orderBy(asc(clientTokenWallets.createdAt))
			.limit(1)
		if (!wallet) return
		await this.forfeitSignupBonus(userId, wallet.workspaceSubOrgId, "cancel_enp_onboarding")
	}

	/**
	 * Postpaid ENPs don't keep welcome Qredits: remove what's left of the signup bonus once.
	 * Bonus Qredits are spent first, so at most `TOKEN_SIGNUP_BONUS` of the remaining bonus is
	 * the signup grant; later vouchers, grants and cancel credits stay.
	 */
	private async forfeitSignupBonusForPostpaid(
		userId: string,
		workspaceSubOrgId: string
	): Promise<{ credited: boolean; availableTokens: number; tokenDebt: number }> {
		return this.forfeitSignupBonus(userId, workspaceSubOrgId, "postpaid_billing")
	}

	private async forfeitSignupBonus(
		userId: string,
		workspaceSubOrgId: string,
		reason: "postpaid_billing" | "cancel_enp_onboarding"
	): Promise<{ credited: boolean; availableTokens: number; tokenDebt: number }> {
		try {
			const result = await db.transaction(async tx => {
				const [existingWallet] = await tx
					.select({ userId: clientTokenWallets.userId })
					.from(clientTokenWallets)
					.where(
						and(
							eq(clientTokenWallets.userId, userId),
							eq(clientTokenWallets.workspaceSubOrgId, workspaceSubOrgId)
						)
					)
					.limit(1)
				if (!existingWallet) {
					return { forfeited: 0, availableTokens: 0, tokenDebt: 0 }
				}
				await this.ensureWalletTx(tx, userId, workspaceSubOrgId)
				const [[bonus], [alreadyForfeited]] = await Promise.all([
					tx
						.select({ id: clientTokenLedger.id })
						.from(clientTokenLedger)
						.where(
							and(
								eq(clientTokenLedger.userId, userId),
								eq(clientTokenLedger.entryType, "signup_bonus")
							)
						)
						.limit(1),
					tx
						.select({ id: clientTokenLedger.id })
						.from(clientTokenLedger)
						.where(
							and(
								eq(clientTokenLedger.userId, userId),
								eq(clientTokenLedger.entryType, "signup_bonus_forfeit")
							)
						)
						.limit(1),
				])
				if (!bonus || alreadyForfeited) {
					return {
						forfeited: 0,
						...(await this.loadWalletStateTx(tx, userId, workspaceSubOrgId)),
					}
				}

				const { lockSharedBonusPool, recomputeAvailableWithSharedBonus: recompute } =
					await import("@/modules/v1/payments/lib/atomic-balance")
				const pool = await lockSharedBonusPool(tx, userId)
				const [wallet] = await tx
					.select({
						availableTokens: clientTokenWallets.availableTokens,
						tokenDebt: clientTokenWallets.tokenDebt,
					})
					.from(clientTokenWallets)
					.where(
						and(
							eq(clientTokenWallets.userId, userId),
							eq(clientTokenWallets.workspaceSubOrgId, workspaceSubOrgId)
						)
					)
					.limit(1)
				const available = wallet?.availableTokens ?? 0
				const forfeited = Math.max(0, Math.min(TOKEN_SIGNUP_BONUS, pool.bonusTokens, available))
				const now = new Date()
				if (forfeited > 0) {
					await recompute(
						tx,
						userId,
						pool.bonusTokens - forfeited,
						pool.personalWorkspaceSubOrgId,
						now
					)
				}
				const [after] = await tx
					.select({ availableTokens: clientTokenWallets.availableTokens })
					.from(clientTokenWallets)
					.where(
						and(
							eq(clientTokenWallets.userId, userId),
							eq(clientTokenWallets.workspaceSubOrgId, workspaceSubOrgId)
						)
					)
					.limit(1)
				await tx.insert(clientTokenLedger).values({
					userId,
					workspaceSubOrgId,
					amountTokens: -forfeited,
					balanceAfterTokens: after?.availableTokens ?? available - forfeited,
					entryType: "signup_bonus_forfeit" satisfies ClientTokenLedgerEntryType,
					metadata: {
						reason,
						tokens: forfeited,
						bonusTokensUsed: forfeited,
					},
					createdAt: now,
				})
				return {
					forfeited,
					availableTokens: after?.availableTokens ?? available - forfeited,
					tokenDebt: wallet?.tokenDebt ?? 0,
				}
			})
			if (result.forfeited > 0) {
				this.log.log(
					`Removed ${result.forfeited} signup bonus Qredits from user ${userId} (${reason})`
				)
				this.emitBalance(userId, result.availableTokens, result.tokenDebt, {
					reason: "signup_bonus_forfeit",
				})
			}
			return {
				credited: false,
				availableTokens: result.availableTokens,
				tokenDebt: result.tokenDebt,
			}
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			if (msg.includes("client_token_ledger_signup_bonus_forfeit_uidx") || msg.includes("unique")) {
				return { credited: false, ...(await this.loadWalletState(userId, workspaceSubOrgId)) }
			}
			throw e
		}
	}

	async syncPendingPurchasesForUser(userId: string): Promise<void> {
		if (!this.tlpe.isConfigured()) return
		const nowMs = Date.now()
		const last = lastPendingPurchaseSyncAt.get(userId) ?? 0
		if (nowMs - last < PENDING_PURCHASE_SYNC_COOLDOWN_MS) return
		lastPendingPurchaseSyncAt.set(userId, nowMs)

		const staleBefore = new Date(nowMs - TOKEN_PURCHASE_STALE_MS)
		await db
			.update(paymentIntents)
			.set({ status: "cancelled", updatedAt: new Date() })
			.where(
				and(
					eq(paymentIntents.userId, userId),
					eq(paymentIntents.purpose, "token_purchase"),
					inArray(paymentIntents.status, ["pending", "processing"]),
					lt(paymentIntents.createdAt, staleBefore)
				)
			)

		const [newest] = await db
			.select()
			.from(paymentIntents)
			.where(
				and(
					eq(paymentIntents.userId, userId),
					eq(paymentIntents.purpose, "token_purchase"),
					inArray(paymentIntents.status, ["pending", "processing"])
				)
			)
			.orderBy(desc(paymentIntents.createdAt))
			.limit(1)
		if (newest) {
			if (newest.provider === "tlpe") await this.trySyncAndCredit(newest)
		}
	}

	async listLedger(
		ctx: QlegalSessionContext | null,
		input: { limit?: number }
	): Promise<{ items: TokenLedgerEntry[] }> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		const workspaceSubOrgId = await this.workspaceFromCtx(ctx)
		const limit = input.limit ?? 50
		const rows = await db
			.select()
			.from(clientTokenLedger)
			.where(
				and(
					eq(clientTokenLedger.userId, ctx.userId),
					eq(clientTokenLedger.workspaceSubOrgId, workspaceSubOrgId)
				)
			)
			.orderBy(desc(clientTokenLedger.createdAt))
			.limit(limit)
		return { items: rows.map(shapeLedger) }
	}

	async getReusableQuoteCredit(
		userId: string,
		workspaceSubOrgId?: string | null
	): Promise<{
		availablePhp: number
		availableTokens: number
		fromCancellationTokens: number
	}> {
		const ws = workspaceSubOrgId?.trim() || (await this.resolvePersonalWorkspaceSubOrgId(userId))
		const wallet = await this.loadWalletState(userId, ws)
		const fromCancellationTokens = await this.loadFromCancellationTokens(
			userId,
			ws,
			wallet.availableTokens
		)
		return {
			availableTokens: wallet.availableTokens,
			availablePhp: tokensToPhp(wallet.availableTokens),
			fromCancellationTokens,
		}
	}

	async listPaymentBrands(ctx: QlegalSessionContext | null): Promise<MeetingPaymentBrands> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		if (meetingPaymentDevSkipConfigured()) {
			return {
				integrationProcess: "easy_payment_link",
				brands: [
					{
						code: "DEV_SKIP",
						label: "Dev simulate (no charge)",
						checkoutProcess: "easy_payment_link_selector",
						processSummary:
							"Development payment skip — tokens are credited immediately without AltPayNet.",
						clientSteps: [
							"Confirm the purchase amount",
							"Tokens are credited instantly (MEETING_PAYMENT_DEV_SKIP)",
						],
					},
				],
			}
		}

		if (!tlpeConfigured()) {
			throw new ORPCError("SERVICE_UNAVAILABLE", {
				message: "AltPayNet TLPE is not configured on this server",
			})
		}
		try {
			return await this.tlpe.listPaymentBrands()
		} catch (e) {
			const message = e instanceof Error ? e.message : "Could not load TLPE payment brands"
			throw new ORPCError("BAD_GATEWAY", { message })
		}
	}

	async createPurchase(
		ctx: QlegalSessionContext | null,
		input: {
			amountPhp: number
			paymentOptionCode?: string
			acknowledgedSupplement?: true
			channel?: TokenPurchaseChannel
		}
	): Promise<CreateTokenPurchaseResult> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		if (!(await this.isEnpPortalEligible(ctx.userId))) {
			throw new ORPCError("FORBIDDEN", {
				message: "Only ENP and Lawyer portal accounts can purchase Qredits",
			})
		}

		await assertFirmEnpCannotSelfPurchase(ctx.userId, ctx.activeContext)

		const purchaseWorkspaceSubOrgId = await this.workspaceFromCtx(ctx)

		await assertTokenPurchaseModuleEnabled()

		await assertAndRecordTokenPurchaseSupplementAcknowledgement(
			ctx.userId,
			input.acknowledgedSupplement
		)

		const amountPhp = Math.floor(input.amountPhp)
		if (!isValidTokenPurchaseAmountPhp(amountPhp)) {
			throw new ORPCError("BAD_REQUEST", {
				message: `Amount must be a multiple of ₱${TOKEN_PHP_PER_TOKEN} between ₱${TOKEN_PURCHASE_MIN_PHP} and ₱${TOKEN_PURCHASE_MAX_PHP.toLocaleString("en-PH")}`,
			})
		}
		const tokensToCredit = tokensToCreditFromPurchaseAmount(amountPhp)

		if (input.channel === "external") {
			return this.createExternalPurchase(ctx.userId, {
				amountPhp,
				tokensToCredit,
				workspaceSubOrgId: purchaseWorkspaceSubOrgId,
			})
		}

		await assertPaymentsModuleEnabled()

		const devSkip = meetingPaymentDevSkipConfigured()
		const useBilleroo = this.billeroo.isConfigured()

		if (!devSkip && !useBilleroo && !tlpeConfigured()) {
			throw new ORPCError("SERVICE_UNAVAILABLE", {
				message: "Qredit purchase is not configured on this server (Billeroo or AltPayNet TLPE)",
			})
		}

		if (devSkip) {
			const now = new Date()
			await db
				.update(paymentIntents)
				.set({ status: "cancelled", updatedAt: now })
				.where(
					and(
						eq(paymentIntents.userId, ctx.userId),
						eq(paymentIntents.purpose, "token_purchase"),
						ne(paymentIntents.provider, "external"),
						inArray(paymentIntents.status, ["pending", "processing"])
					)
				)

			const [intent] = await db
				.insert(paymentIntents)
				.values({
					userId: ctx.userId,
					amount: amountPhp,
					currency: "PHP",
					status: "succeeded",
					description: `Token purchase · ${tokensToCredit} tokens (dev simulated)`,
					purpose: "token_purchase",
					provider: "tlpe",
					metadata: {
						tokensToCredit,
						workspaceSubOrgId: purchaseWorkspaceSubOrgId,
						simulatedDev: true,
						paymentOptionCode: "DEV_SKIP",
						paymentBrandLabel: "Dev simulate (no charge)",
					},
					createdAt: now,
					updatedAt: now,
				})
				.returning()

			if (!intent) {
				throw new ORPCError("INTERNAL_SERVER_ERROR", {
					message: "Could not create payment intent",
				})
			}

			await this.creditFromSucceededPurchase(intent)
			const wallet = await this.loadWalletState(ctx.userId, purchaseWorkspaceSubOrgId)
			this.emitBalance(ctx.userId, wallet.availableTokens, wallet.tokenDebt, {
				paymentIntentId: intent.id,
			})

			return {
				paymentIntentId: intent.id,
				checkoutUrl: null,
				tokensToCredit,
				amountPhp,
				status: "succeeded",
				qrCode: null,
				selectedPaymentBrand: "Dev simulate (no charge)",
				tlpeTestMode: true,
				billerooInvoiceReference: null,
				billerooPaymentEmail: null,
			}
		}

		const now = new Date()
		const [clientUser] = await db
			.select({ email: users.email, name: users.name })
			.from(users)
			.where(eq(users.id, ctx.userId))
			.limit(1)

		/** Billeroo path: invoice via purchase-request; ENP pays from the email Billeroo sends. No TLPE. */
		if (useBilleroo) {
			let billerooCompany: Awaited<ReturnType<BillerooService["ensureCompanyForEnp"]>>
			try {
				billerooCompany = await this.billeroo.ensureCompanyForEnp(ctx.userId, {
					activeContext: ctx.activeContext,
					activeSubOrgId: ctx.activeSubOrgId,
				})
			} catch (e) {
				const msg = e instanceof Error ? e.message : String(e)
				if (/phone|email|ENP profile/i.test(msg)) {
					throw new ORPCError("BAD_REQUEST", { message: msg })
				}
				if (/\(4\d\d\)/.test(msg)) {
					throw new ORPCError("BAD_REQUEST", {
						message: `Billeroo company setup failed: ${msg}`,
					})
				}
				if (/timed out/i.test(msg)) {
					throw new ORPCError("SERVICE_UNAVAILABLE", {
						message:
							"Billeroo is not responding. Check your network or try again in a few minutes.",
					})
				}
				throw new ORPCError("BAD_GATEWAY", {
					message: `Billeroo company upsert failed: ${msg}`,
				})
			}

			await db
				.update(paymentIntents)
				.set({
					status: "cancelled",
					/** Free invoice refs so a later purchase can store a recycled Billeroo INV-*. */
					billerooInvoiceReference: null,
					updatedAt: now,
				})
				.where(
					and(
						eq(paymentIntents.userId, ctx.userId),
						eq(paymentIntents.purpose, "token_purchase"),
						ne(paymentIntents.provider, "external"),
						inArray(paymentIntents.status, ["pending", "processing"])
					)
				)

			const [intent] = await db
				.insert(paymentIntents)
				.values({
					userId: ctx.userId,
					amount: amountPhp,
					currency: "PHP",
					status: "pending",
					description: `Token purchase · ${tokensToCredit} tokens`,
					purpose: "token_purchase",
					provider: "billeroo",
					createdAt: now,
					updatedAt: now,
				})
				.returning()

			if (!intent) {
				throw new ORPCError("INTERNAL_SERVER_ERROR", {
					message: "Could not create payment intent",
				})
			}

			try {
				const purchase = await this.billeroo.createPurchaseRequestForTokenIntent({
					company: billerooCompany,
					paymentIntentId: intent.id,
					amountPhp,
					tokensToCredit,
				})
				const paymentEmail = billerooCompany.email
				const [updated] = await db
					.update(paymentIntents)
					.set({
						billerooInvoiceReference: purchase.invoiceReference,
						status: "processing",
						metadata: {
							tokensToCredit,
							workspaceSubOrgId: purchaseWorkspaceSubOrgId,
							billerooInvoiceReference: purchase.invoiceReference,
							billerooCompanyCode: purchase.companyCode,
							voucherCount: purchase.voucherCount,
							voucherFee: purchase.voucherFee,
							billerooMerchantReference: purchase.merchantReference,
							billerooPaymentEmail: paymentEmail,
							paymentBrandLabel: "Billeroo email invoice",
						},
						updatedAt: new Date(),
					})
					.where(eq(paymentIntents.id, intent.id))
					.returning()

				const finalRow = updated ?? intent
				return {
					paymentIntentId: finalRow.id,
					checkoutUrl: null,
					tokensToCredit,
					amountPhp,
					status: finalRow.status,
					qrCode: null,
					selectedPaymentBrand: "Billeroo email invoice",
					tlpeTestMode: false,
					billerooInvoiceReference: purchase.invoiceReference,
					billerooPaymentEmail: paymentEmail,
				}
			} catch (e) {
				await db
					.update(paymentIntents)
					.set({ status: "failed", updatedAt: new Date() })
					.where(eq(paymentIntents.id, intent.id))
				const msg = e instanceof Error ? e.message : String(e)
				if (/\(4\d\d\)/.test(msg)) {
					throw new ORPCError("BAD_REQUEST", {
						message: `Billeroo purchase request failed: ${msg}`,
					})
				}
				if (/timed out/i.test(msg)) {
					throw new ORPCError("SERVICE_UNAVAILABLE", {
						message:
							"Billeroo is not responding. Check your network or try again in a few minutes.",
					})
				}
				throw new ORPCError("BAD_GATEWAY", {
					message: `Billeroo purchase request failed: ${msg}`,
				})
			}
		}

		const explicitPreference = input.paymentOptionCode?.trim() || undefined
		if (explicitPreference && isTlpeBrandUnavailableOnTestApi(explicitPreference)) {
			throw new ORPCError("BAD_REQUEST", {
				message: tlpeBrandUnavailableMessage(explicitPreference),
			})
		}
		const tlpeResolvedOption = explicitPreference
			? await resolveTlpePaymentOption(explicitPreference)
			: await resolveTlpePaymentOption()
		if (explicitPreference && !tlpeResolvedOption) {
			throw new ORPCError("BAD_REQUEST", {
				message: `Payment brand "${explicitPreference}" is not available from AltPayNet`,
			})
		}

		/** Cancel abandoned checkouts so status polls / balance sync cannot stampede TLPE. */
		await db
			.update(paymentIntents)
			.set({ status: "cancelled", updatedAt: now })
			.where(
				and(
					eq(paymentIntents.userId, ctx.userId),
					eq(paymentIntents.purpose, "token_purchase"),
					ne(paymentIntents.provider, "external"),
					inArray(paymentIntents.status, ["pending", "processing"])
				)
			)

		const [intent] = await db
			.insert(paymentIntents)
			.values({
				userId: ctx.userId,
				amount: amountPhp,
				currency: "PHP",
				status: "pending",
				description: `Token purchase · ${tokensToCredit} tokens`,
				purpose: "token_purchase",
				provider: "tlpe",
				createdAt: now,
				updatedAt: now,
			})
			.returning()

		if (!intent) {
			throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Could not create payment intent" })
		}

		try {
			const tlpeResult = await this.tlpe.createEasyPaymentLink({
				amountPhp,
				transactionId: intent.id,
				description: `QLegal tokens · ${tokensToCredit}`,
				callbackUrl: tlpeTokenPurchaseCallbackUrl(intent.id),
				customer: {
					email: clientUser?.email,
					name: clientUser?.name,
				},
				paymentOptionCode: tlpeResolvedOption?.value ?? explicitPreference,
			})

			const tlpeGatewayId =
				tlpeResult.tlpeTransactionId ?? extractTlpeTransactionIdFromCheckoutUrl(tlpeResult.link)
			const tlpeExternalId = resolveTlpeCheckoutExternalId(tlpeGatewayId, intent.id)
			const [updated] = await db
				.update(paymentIntents)
				.set({
					...(tlpeExternalId ? { externalId: tlpeExternalId } : {}),
					status: "processing",
					metadata: {
						tokensToCredit,
						workspaceSubOrgId: purchaseWorkspaceSubOrgId,
						checkoutUrl: tlpeResult.link,
						merchantReferenceId: intent.id,
						...(tlpeGatewayId ? { tlpeTransactionId: tlpeGatewayId } : {}),
						paymentOptionCode: tlpeResolvedOption?.code ?? null,
						paymentBrandLabel: tlpeResolvedOption?.value ?? null,
					},
					updatedAt: new Date(),
				})
				.where(eq(paymentIntents.id, intent.id))
				.returning()

			const finalRow = updated ?? intent
			const meta = paymentMetadata(finalRow)
			return {
				paymentIntentId: finalRow.id,
				checkoutUrl: meta.checkoutUrl,
				tokensToCredit,
				amountPhp,
				status: finalRow.status,
				qrCode: meta.qrCode,
				selectedPaymentBrand: meta.paymentBrandLabel,
				tlpeTestMode: this.tlpe.isTestMode(),
				billerooInvoiceReference: null,
				billerooPaymentEmail: null,
			}
		} catch (e) {
			await db
				.update(paymentIntents)
				.set({ status: "failed", updatedAt: new Date() })
				.where(eq(paymentIntents.id, intent.id))
			if (e instanceof ORPCError) throw e
			const msg = e instanceof Error ? e.message : String(e)
			throw new ORPCError("BAD_GATEWAY", {
				message: `AltPayNet payment request failed: ${msg}`,
			})
		}
	}

	async getPurchaseStatus(
		ctx: QlegalSessionContext | null,
		paymentIntentId: string,
		opts?: { syncFromRemote?: boolean; tlpeTransactionId?: string | null }
	): Promise<TokenPurchaseStatus> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		const [intent] = await db
			.select()
			.from(paymentIntents)
			.where(
				and(
					eq(paymentIntents.id, paymentIntentId),
					eq(paymentIntents.userId, ctx.userId),
					eq(paymentIntents.purpose, "token_purchase")
				)
			)
			.limit(1)

		if (!intent) {
			throw new ORPCError("NOT_FOUND", { message: "Token purchase not found" })
		}

		let row = intent
		if (row.status === "succeeded") {
			await this.creditFromSucceededPurchase(row)
		} else if (
			(row.status === "pending" || row.status === "processing") &&
			opts?.syncFromRemote &&
			row.provider === "tlpe"
		) {
			/** Status polls are DB-only; TLPE sync only when the client explicitly asks (return flow). */
			const synced = await this.trySyncAndCredit(row, {
				force: true,
				transactionIdHint: opts?.tlpeTransactionId,
			})
			if (synced) row = synced
		}

		return this.purchaseStatusForRow(ctx, row)
	}

	async purchaseStatusForRow(
		ctx: QlegalSessionContext,
		row: PaymentIntentRow
	): Promise<TokenPurchaseStatus> {
		const meta = paymentMetadata(row)
		const amountPhp = Math.max(0, Math.floor(Number(row.amount) || 0))
		const tokensToCredit = tokensToCreditFromPurchaseAmount(amountPhp)
		const balance =
			row.status === "succeeded"
				? await this.loadBalance(ctx.userId, await this.workspaceFromCtx(ctx))
				: null

		return {
			paymentIntentId: row.id,
			status: row.status,
			paid: row.status === "succeeded",
			amountPhp,
			tokensToCredit,
			checkoutUrl: meta.checkoutUrl,
			qrCode: meta.qrCode,
			selectedPaymentBrand: meta.paymentBrandLabel,
			availableTokens: balance?.availableTokens,
			tokenDebt: balance?.tokenDebt,
			billerooInvoiceReference: meta.billerooInvoiceReference,
			billerooPaymentEmail: meta.billerooPaymentEmail,
			externalPayment: externalTokenPurchaseSummary(row),
		}
	}

	/** Pushes `tokens:balance-updated` so the ENP's Buy Qredits dialog refetches the purchase. */
	async emitPurchaseUpdate(intent: PaymentIntentRow): Promise<void> {
		const workspaceSubOrgId = await this.workspaceFromIntentMetadata(intent)
		const wallet = await this.loadWalletState(intent.userId, workspaceSubOrgId)
		this.emitBalance(intent.userId, wallet.availableTokens, wallet.tokenDebt, {
			paymentIntentId: intent.id,
		})
	}

	/** Bank transfer to Quanby: a pending intent the ENP attaches proof to; a super admin confirms. */
	private async createExternalPurchase(
		userId: string,
		input: { amountPhp: number; tokensToCredit: number; workspaceSubOrgId: string }
	): Promise<CreateTokenPurchaseResult> {
		const [underReview] = await db
			.select({ id: paymentIntents.id })
			.from(paymentIntents)
			.where(
				and(
					eq(paymentIntents.userId, userId),
					eq(paymentIntents.purpose, "token_purchase"),
					eq(paymentIntents.provider, "external"),
					eq(paymentIntents.status, "processing")
				)
			)
			.limit(1)
		if (underReview) {
			throw new ORPCError("BAD_REQUEST", {
				message:
					"Your previous bank transfer is still being reviewed by Quanby. You can buy more once it's confirmed.",
			})
		}

		const now = new Date()
		await db
			.update(paymentIntents)
			.set({ status: "cancelled", updatedAt: now })
			.where(
				and(
					eq(paymentIntents.userId, userId),
					eq(paymentIntents.purpose, "token_purchase"),
					eq(paymentIntents.provider, "external"),
					eq(paymentIntents.status, "pending")
				)
			)

		const [intent] = await db
			.insert(paymentIntents)
			.values({
				userId,
				amount: input.amountPhp,
				currency: "PHP",
				status: "pending",
				description: `Token purchase · ${input.tokensToCredit} tokens (bank transfer)`,
				purpose: "token_purchase",
				provider: "external",
				metadata: {
					tokensToCredit: input.tokensToCredit,
					workspaceSubOrgId: input.workspaceSubOrgId,
					paymentBrandLabel: EXTERNAL_TOKEN_PURCHASE_BRAND_LABEL,
				},
				createdAt: now,
				updatedAt: now,
			})
			.returning()
		if (!intent) {
			throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Could not create payment intent" })
		}

		return {
			paymentIntentId: intent.id,
			checkoutUrl: null,
			tokensToCredit: input.tokensToCredit,
			amountPhp: input.amountPhp,
			status: intent.status,
			qrCode: null,
			selectedPaymentBrand: EXTERNAL_TOKEN_PURCHASE_BRAND_LABEL,
			tlpeTestMode: false,
			billerooInvoiceReference: null,
			billerooPaymentEmail: null,
			externalPayment: externalTokenPurchaseSummary(intent),
		}
	}

	async creditFromSucceededPurchase(
		intent: PaymentIntentRow
	): Promise<{ credited: boolean; availableTokens: number; tokenDebt: number }> {
		const workspaceSubOrgId = await this.workspaceFromIntentMetadata(intent)
		const tokensToCredit = tokensToCreditFromPurchaseAmount(Number(intent.amount))
		const precheck = shouldCreditTokenPurchase({
			purpose: intent.purpose,
			status: intent.status,
			tokensToCredit,
			existingLedgerForIntent: false,
		})
		if (!precheck.credit && precheck.reason !== "already_credited") {
			const wallet = await this.loadWalletState(intent.userId, workspaceSubOrgId)
			return { credited: false, ...wallet }
		}

		if (intent.provider === "billeroo" && this.billeroo.isConfigured()) {
			return this.creditBillerooPurchasePending(intent, workspaceSubOrgId, tokensToCredit)
		}

		const result = await db
			.transaction(async tx => {
				const [existing] = await tx
					.select({ id: clientTokenLedger.id })
					.from(clientTokenLedger)
					.where(eq(clientTokenLedger.paymentIntentId, intent.id))
					.limit(1)
				const gate = shouldCreditTokenPurchase({
					purpose: intent.purpose,
					status: intent.status,
					tokensToCredit,
					existingLedgerForIntent: Boolean(existing),
				})
				if (!gate.credit) {
					const wallet = await this.loadWalletStateTx(tx, intent.userId, workspaceSubOrgId)
					return { credited: false, ...wallet }
				}

				await this.ensureWalletTx(tx, intent.userId, workspaceSubOrgId)
				const now = new Date()
				const applied = await atomicCreditTokenWalletAgainstDebt(tx, {
					userId: intent.userId,
					workspaceSubOrgId,
					creditTokens: tokensToCredit,
					now,
				})

				try {
					await tx.insert(clientTokenLedger).values({
						userId: intent.userId,
						workspaceSubOrgId,
						amountTokens: tokensToCredit,
						balanceAfterTokens: applied.availableTokens,
						entryType: "purchase" satisfies ClientTokenLedgerEntryType,
						paymentIntentId: intent.id,
						metadata: {
							amountPhp: Number(intent.amount),
							tokensToCredit,
							phpPerToken: TOKEN_PHP_PER_TOKEN,
							provider: intent.provider,
							debtRepaid: applied.debtRepaid,
							creditedToBalance: applied.creditedToBalance,
						},
						createdAt: now,
					})
					if (applied.debtRepaid > 0) {
						await tx.insert(clientTokenLedger).values({
							userId: intent.userId,
							workspaceSubOrgId,
							amountTokens: 0,
							balanceAfterTokens: applied.availableTokens,
							entryType: "debt_repay" satisfies ClientTokenLedgerEntryType,
							paymentIntentId: null,
							metadata: {
								debtRepaid: applied.debtRepaid,
								fromPurchaseIntentId: intent.id,
								tokenDebtAfter: applied.tokenDebt,
							},
							createdAt: now,
						})
					}
				} catch (e) {
					const msg = e instanceof Error ? e.message : String(e)
					if (msg.includes("client_token_ledger_payment_intent_uidx") || msg.includes("unique")) {
						throw new Error("TOKEN_PURCHASE_ALREADY_CREDITED")
					}
					throw e
				}

				return {
					credited: true,
					availableTokens: applied.availableTokens,
					tokenDebt: applied.tokenDebt,
				}
			})
			.catch(async e => {
				const msg = e instanceof Error ? e.message : String(e)
				if (msg.includes("TOKEN_PURCHASE_ALREADY_CREDITED") || msg.includes("unique")) {
					return {
						credited: false,
						...(await this.loadWalletState(intent.userId, workspaceSubOrgId)),
					}
				}
				throw e
			})

		if (result.credited) {
			this.emitBalance(intent.userId, result.availableTokens, result.tokenDebt, {
				paymentIntentId: intent.id,
			})
		}

		return result
	}

	/**
	 * Billeroo generate webhook: the invoice is paid but AltPayNet approves voucher generation
	 * manually, so the Qredits go to `purchasedTokens` (pending) and only become spendable once
	 * the Billeroo voucher count shows them.
	 */
	private async creditBillerooPurchasePending(
		intent: PaymentIntentRow,
		workspaceSubOrgId: string,
		tokensToCredit: number
	): Promise<{ credited: boolean; availableTokens: number; tokenDebt: number }> {
		const credited = await db
			.transaction(async tx => {
				const [existing] = await tx
					.select({ id: clientTokenLedger.id })
					.from(clientTokenLedger)
					.where(eq(clientTokenLedger.paymentIntentId, intent.id))
					.limit(1)
				if (existing) return false

				const now = new Date()
				const applied = await atomicCreditPurchasedTokensPending(tx, {
					userId: intent.userId,
					workspaceSubOrgId,
					creditTokens: tokensToCredit,
					now,
				})
				await tx.insert(clientTokenLedger).values({
					userId: intent.userId,
					workspaceSubOrgId,
					amountTokens: tokensToCredit,
					balanceAfterTokens: applied.availableTokens,
					entryType: "purchase" satisfies ClientTokenLedgerEntryType,
					paymentIntentId: intent.id,
					metadata: {
						amountPhp: Number(intent.amount),
						tokensToCredit,
						phpPerToken: TOKEN_PHP_PER_TOKEN,
						provider: intent.provider,
						pendingApproval: true,
						purchasedTokensAfter: applied.purchasedTokens,
					},
					createdAt: now,
				})
				return true
			})
			.catch(e => {
				const msg = e instanceof Error ? e.message : String(e)
				if (msg.includes("client_token_ledger_payment_intent_uidx") || msg.includes("unique")) {
					return false
				}
				throw e
			})

		const synced = await this.syncWalletWithBilleroo(intent.userId, workspaceSubOrgId, {
			fresh: true,
		})
		if (credited) {
			this.emitBalance(intent.userId, synced.availableTokens, synced.tokenDebt, {
				paymentIntentId: intent.id,
				pendingApprovalTokens: synced.pendingApprovalTokens,
			})
		}
		return { credited, availableTokens: synced.availableTokens, tokenDebt: synced.tokenDebt }
	}

	/**
	 * Billeroo is the source of truth for purchased Qredits: spendable purchased =
	 * min(purchased, approved vouchers on Billeroo); Billeroo showing more raises `purchasedTokens`.
	 * Bonus Qredits are local and always spendable. Only personal ENP wallets with a Billeroo
	 * company are synced (firm inventories are out of scope). Never throws: on any failure the
	 * stored balance is returned.
	 */
	async syncWalletWithBilleroo(
		userId: string,
		workspaceSubOrgId: string,
		opts?: { fresh?: boolean }
	): Promise<BillerooWalletSync> {
		const stored = await this.loadWalletBuckets(userId, workspaceSubOrgId)
		const storedResult: BillerooWalletSync = {
			availableTokens: stored.availableTokens,
			tokenDebt: stored.tokenDebt,
			bonusTokens: stored.bonusTokens,
			pendingApprovalTokens: storedPendingApprovalTokens(stored),
			billerooAvailableVouchers: null,
		}
		if (!this.billeroo.isConfigured()) return storedResult
		// Legacy Billeroo inventory sync — off by default so free/bonus Qredits are not rewritten.
		if (env.BILLEROO_WALLET_SYNC_ENABLED !== "true") return storedResult

		try {
			const companyCode = await this.personalBillerooCompanyCode(userId, workspaceSubOrgId)
			if (!companyCode) return storedResult
			// Redeem approved postpaid-statement vouchers before counting, so they never show up
			// as spendable purchased Qredits.
			await this.postpaidSettler
				?.settlePaidStatementsForWallet(userId, workspaceSubOrgId)
				.catch(e =>
					this.log.warn(
						`Postpaid settlement before Billeroo sync failed for user ${userId}: ${e instanceof Error ? e.message : String(e)}`
					)
				)
			const billerooAvailable = await this.billerooVoucherCountCached(companyCode, opts?.fresh)

			const synced = await db.transaction(async tx => {
				const sharedBonus = await loadSharedBonusTokens(tx, userId)
				const personalId = await resolvePersonalWorkspaceSubOrgIdTx(tx, userId)
				const [row] = await tx
					.select({
						availableTokens: clientTokenWallets.availableTokens,
						tokenDebt: clientTokenWallets.tokenDebt,
						purchasedTokens: clientTokenWallets.purchasedTokens,
					})
					.from(clientTokenWallets)
					.where(
						and(
							eq(clientTokenWallets.userId, userId),
							eq(clientTokenWallets.workspaceSubOrgId, workspaceSubOrgId)
						)
					)
					.for("update")
					.limit(1)
				if (!row) return null

				const purchasedTokens = Math.max(row.purchasedTokens, billerooAvailable)
				const availableTokens = Math.min(purchasedTokens, billerooAvailable) + sharedBonus
				const pendingApprovalTokens = Math.max(0, purchasedTokens - billerooAvailable)
				const delta = availableTokens - row.availableTokens
				if (delta !== 0 || purchasedTokens !== row.purchasedTokens) {
					const now = new Date()
					await tx
						.update(clientTokenWallets)
						.set({ purchasedTokens, updatedAt: now })
						.where(
							and(
								eq(clientTokenWallets.userId, userId),
								eq(clientTokenWallets.workspaceSubOrgId, workspaceSubOrgId)
							)
						)
					if (personalId) {
						await recomputeAvailableWithSharedBonus(tx, userId, sharedBonus, personalId, now)
						if (workspaceSubOrgId === personalId) {
							await tx
								.update(clientTokenWallets)
								.set({ availableTokens, updatedAt: now })
								.where(
									and(
										eq(clientTokenWallets.userId, userId),
										eq(clientTokenWallets.workspaceSubOrgId, workspaceSubOrgId)
									)
								)
						}
					} else {
						await tx
							.update(clientTokenWallets)
							.set({ availableTokens, updatedAt: now })
							.where(
								and(
									eq(clientTokenWallets.userId, userId),
									eq(clientTokenWallets.workspaceSubOrgId, workspaceSubOrgId)
								)
							)
					}
					if (delta !== 0) {
						await tx.insert(clientTokenLedger).values({
							userId,
							workspaceSubOrgId,
							amountTokens: delta,
							balanceAfterTokens: availableTokens,
							entryType: "billeroo_sync" satisfies ClientTokenLedgerEntryType,
							metadata: {
								companyCode,
								billerooAvailableVouchers: billerooAvailable,
								purchasedTokens,
								bonusTokens: sharedBonus,
								pendingApprovalTokens,
							},
							createdAt: now,
						})
					}
				}
				return {
					changed: delta !== 0,
					result: {
						availableTokens,
						tokenDebt: row.tokenDebt,
						bonusTokens: sharedBonus,
						pendingApprovalTokens,
						billerooAvailableVouchers: billerooAvailable,
					},
				}
			})
			if (!synced) return { ...storedResult, billerooAvailableVouchers: billerooAvailable }
			if (synced.changed) {
				this.emitBalance(userId, synced.result.availableTokens, synced.result.tokenDebt, {
					reason: "billeroo_sync",
					pendingApprovalTokens: synced.result.pendingApprovalTokens,
				})
			}
			return synced.result
		} catch (e) {
			this.log.warn(
				`Billeroo wallet sync failed for user ${userId}: ${e instanceof Error ? e.message : String(e)}`
			)
			return storedResult
		}
	}

	/** Personal ENP Billeroo company code, or null for firm workspaces / users without one. */
	private async personalBillerooCompanyCode(
		userId: string,
		workspaceSubOrgId: string
	): Promise<string | null> {
		const [profile] = await db
			.select({
				companyCode: enpProfiles.billerooCompanyCode,
				firmSubOrgId: enpProfiles.firmSubOrgId,
			})
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, userId))
			.limit(1)
		const companyCode = profile?.companyCode?.trim()
		if (!companyCode) return null
		if (profile?.firmSubOrgId && profile.firmSubOrgId === workspaceSubOrgId) return null
		const [org] = await db
			.select({ kind: subOrgs.kind })
			.from(subOrgs)
			.where(eq(subOrgs.id, workspaceSubOrgId))
			.limit(1)
		if (org?.kind === "firm") return null
		return companyCode
	}

	private async billerooVoucherCountCached(companyCode: string, fresh?: boolean): Promise<number> {
		const cached = billerooVoucherCountCache.get(companyCode)
		if (!fresh && cached && cached.expiresAt > Date.now()) return cached.available
		const { available } = await billerooVoucherCount(companyCode)
		billerooVoucherCountCache.set(companyCode, {
			available,
			expiresAt: Date.now() + BILLEROO_VOUCHER_COUNT_TTL_MS,
		})
		return available
	}

	/**
	 * Before a non-session Qredit spend: redeem the part not covered by local bonus Qredits on
	 * the wallet owner's Billeroo company. Skips the redeem when the local balance can't cover
	 * the spend (the caller's debit then fails with its own message). `referenceId` must be
	 * unique per spend and stable across retries so a retry inquires instead of redeeming twice.
	 */
	async redeemNonBonusQreditsOnBilleroo(input: {
		userId: string
		workspaceSubOrgId: string
		tokens: number
		referenceId: string
		entryType: ClientTokenLedgerEntryType
	}): Promise<{ redeem: SessionQreditRedeem | null; fromBonus: number; voucherCount: number }> {
		const tokens = Math.max(0, Math.floor(input.tokens))
		const wallet = await this.loadWalletBuckets(input.userId, input.workspaceSubOrgId)
		const { fromBonus, fromPurchased } = splitBonusFirst(wallet.bonusTokens, tokens)
		if (wallet.availableTokens < tokens || fromPurchased <= 0) {
			return { redeem: null, fromBonus, voucherCount: 0 }
		}
		const redeem = await this.redeemQreditsOnBilleroo({
			transactionReference: billerooRedeemReference(input.referenceId, input.entryType),
			label: `${input.entryType} ${input.referenceId}`,
			enpUserId: input.userId,
			workspaceSubOrgId: input.workspaceSubOrgId,
			voucherCount: fromPurchased,
			unreachableMessage: "Could not reach Billeroo to redeem your Qredits. Try again.",
			refusedMessage: SPEND_QREDIT_REDEEM_FAILED_MESSAGE,
		})
		return { redeem, fromBonus, voucherCount: redeem ? fromPurchased : 0 }
	}

	/**
	 * Phase 1 of an ENP Qredit spend (outside any transaction). Prepaid: redeem the non-bonus
	 * part on Billeroo as before. Postpaid: free/bonus Qredits may cover the spend; purchased
	 * prepaid does not — the remainder becomes unbilled usage in `applyEnpSpendTx`.
	 */
	async prepareEnpSpend(
		input: {
			userId: string
			workspaceSubOrgId: string
			tokens: number
			referenceId: string
			entryType: ClientTokenLedgerEntryType
		},
		tx?: DbTx
	): Promise<EnpSpendPlan> {
		const tokens = Math.max(0, Math.floor(input.tokens))
		if (tx) return this.prepareEnpSpendOn(tx, input, tokens)
		const postpaidStatus = await loadPostpaidWalletStatus(input.userId, input.workspaceSubOrgId)
		if (!postpaidStatus.active) {
			const { redeem, fromBonus } = await this.redeemNonBonusQreditsOnBilleroo(input)
			return { postpaid: false, redeem, fromBonus, maxFromBalance: null }
		}

		const wallet = await this.loadWalletBuckets(input.userId, input.workspaceSubOrgId)
		const fromBonus = Math.min(Math.max(0, wallet.bonusTokens), tokens)
		if (tokens - fromBonus > postpaidStatus.remainingTokens) {
			throw new ORPCError("FORBIDDEN", { message: postpaidLimitReachedMessage(postpaidStatus) })
		}
		return { postpaid: true, redeem: null, fromBonus, maxFromBalance: fromBonus }
	}

	/**
	 * Same plan as {@link prepareEnpSpend}, using the open transaction's connection so a
	 * locked extension grant does not take a second pool client.
	 */
	private async prepareEnpSpendOn(
		tx: DbTx,
		input: {
			userId: string
			workspaceSubOrgId: string
			tokens: number
			referenceId: string
			entryType: ClientTokenLedgerEntryType
		},
		tokens: number
	): Promise<EnpSpendPlan> {
		const postpaidStatus = await loadPostpaidWalletStatusOn(
			tx,
			input.userId,
			input.workspaceSubOrgId
		)
		const wallet = await this.loadWalletBucketsTx(tx, input.userId, input.workspaceSubOrgId)
		if (!postpaidStatus.active) {
			const { fromBonus, fromPurchased } = splitBonusFirst(wallet.bonusTokens, tokens)
			if (wallet.availableTokens < tokens || fromPurchased <= 0) {
				return { postpaid: false, redeem: null, fromBonus, maxFromBalance: null }
			}
			const redeem = await this.redeemQreditsOnBilleroo({
				transactionReference: billerooRedeemReference(input.referenceId, input.entryType),
				label: `${input.entryType} ${input.referenceId}`,
				enpUserId: input.userId,
				workspaceSubOrgId: input.workspaceSubOrgId,
				voucherCount: fromPurchased,
				unreachableMessage: "Could not reach Billeroo to redeem your Qredits. Try again.",
				refusedMessage: SPEND_QREDIT_REDEEM_FAILED_MESSAGE,
			})
			return { postpaid: false, redeem, fromBonus, maxFromBalance: null }
		}
		const fromBonus = Math.min(Math.max(0, wallet.bonusTokens), tokens)
		if (tokens - fromBonus > postpaidStatus.remainingTokens) {
			throw new ORPCError("FORBIDDEN", { message: postpaidLimitReachedMessage(postpaidStatus) })
		}
		return { postpaid: true, redeem: null, fromBonus, maxFromBalance: fromBonus }
	}

	/**
	 * Phase 2 of an ENP Qredit spend, inside the caller's transaction. Returns null when a
	 * prepaid wallet can't cover the spend or a postpaid spend would pass the credit limit.
	 */
	async applyEnpSpendTx(
		tx: DbTx,
		plan: EnpSpendPlan,
		input: { userId: string; workspaceSubOrgId: string; tokens: number; now: Date }
	): Promise<EnpSpendResult | null> {
		await this.ensureWalletTx(tx, input.userId, input.workspaceSubOrgId)
		if (!plan.postpaid) {
			const debited = await atomicDebitTokenWallet(tx, input)
			if (!debited) return null
			return { ...debited, debitedFromBalance: input.tokens, postpaidTokens: 0 }
		}
		const applied = await atomicApplyPostpaidDebit(tx, {
			...input,
			maxFromBalance: plan.maxFromBalance,
			enforceLimit: true,
		})
		if (!applied) return null
		return {
			availableTokens: applied.availableTokens,
			tokenDebt: applied.tokenDebt,
			debitedFromBalance: applied.debitedFromBalance,
			postpaidTokens: applied.postpaidTokens,
		}
	}

	/**
	 * Redeem a paid postpaid statement's vouchers on the wallet owner's Billeroo company.
	 * Returns null when Billeroo is off; throws PRECONDITION_FAILED until AltPayNet approves.
	 */
	async redeemPostpaidStatementVouchers(input: {
		statementId: string
		enpUserId: string
		workspaceSubOrgId: string
		voucherCount: number
	}): Promise<SessionQreditRedeem | null> {
		return this.redeemQreditsOnBilleroo({
			transactionReference: billerooRedeemReference(input.statementId, "postpaid_settlement"),
			label: `postpaid statement ${input.statementId}`,
			enpUserId: input.enpUserId,
			workspaceSubOrgId: input.workspaceSubOrgId,
			voucherCount: input.voucherCount,
			unreachableMessage: "Could not reach Billeroo to settle the postpaid statement.",
			refusedMessage: "Postpaid statement vouchers are not approved on Billeroo yet.",
		})
	}

	/** Push a balance update (with postpaid state) to the ENP's open tabs. */
	async emitWalletBalance(
		userId: string,
		workspaceSubOrgId: string,
		extra?: Record<string, unknown>
	): Promise<void> {
		const [wallet, status] = await Promise.all([
			this.loadWalletState(userId, workspaceSubOrgId),
			loadPostpaidWalletStatus(userId, workspaceSubOrgId),
		])
		this.emitBalance(userId, wallet.availableTokens, wallet.tokenDebt, {
			...extra,
			postpaid: shapePostpaidBalanceState(status),
		})
		await this.postpaidSettler
			?.syncPostpaidLimitWarning(userId, workspaceSubOrgId, status)
			.catch(e =>
				this.log.warn(
					`Postpaid limit warning failed for user ${userId}: ${e instanceof Error ? e.message : String(e)}`
				)
			)
	}

	private async postpaidBalanceState(
		userId: string,
		workspaceSubOrgId: string
	): Promise<NonNullable<TokenBalance["postpaid"]>> {
		return shapePostpaidBalanceState(await loadPostpaidWalletStatus(userId, workspaceSubOrgId))
	}

	/** Block ENP review actions when wallet balance cannot cover the estimated session Qredits. */
	async assertSufficientSessionQredits(input: {
		enpUserId: string
		/** Consultation overseas rate uses the client's upload-location audit when set. */
		clientUserId?: string | null
		expectedSessionSignerCount: number
		sessionSignerRoles?: ("enp" | "principal" | "witness")[]
		documentCount: number
		sessionMode: "remote" | "in_person" | "hybrid"
		appointmentPurpose?: "notarization" | "consultation"
		durationMinutes?: number | null
		isInPhilippines?: boolean | null
		clientRecordingRequested?: boolean
		enpRecordingRequested?: boolean
		uploadLimitMb?: number | null
		workspaceSubOrgId?: string | null
		/** RON-238: a Certified True Copy needs exactly 1 Qredit (no signer floor or add-ons). */
		certifiedTrueCopy?: boolean
	}): Promise<void> {
		const enpUserId = input.enpUserId.trim()
		if (!enpUserId) return
		const workspaceSubOrgId =
			input.workspaceSubOrgId?.trim() || (await this.resolvePersonalWorkspaceSubOrgId(enpUserId))

		const purpose = input.appointmentPurpose ?? "notarization"
		const isInPhilippines =
			purpose === "consultation"
				? (input.isInPhilippines ??
					(input.clientUserId
						? await resolveClientIsInPhilippinesFromUploadAudit(input.clientUserId)
						: null))
				: null

		const estimate = input.certifiedTrueCopy
			? ctcRequestTokenChargeEstimate(input.documentCount)
			: estimateSessionTokenCharge({
					expectedSessionSignerCount: input.expectedSessionSignerCount,
					sessionSignerRoles: input.sessionSignerRoles,
					documentCount: input.documentCount,
					sessionMode: input.sessionMode,
					appointmentPurpose: purpose,
					durationMinutes: input.durationMinutes,
					isInPhilippines,
					clientRecordingRequested: Boolean(input.clientRecordingRequested),
					enpRecordingRequested: Boolean(input.enpRecordingRequested),
					uploadLimitMb: input.uploadLimitMb,
					enpUserId,
				})
		const wallet = await this.loadWalletState(enpUserId, workspaceSubOrgId)
		if (wallet.availableTokens >= estimate.totalTokens) return
		const postpaid = await loadPostpaidWalletStatus(enpUserId, workspaceSubOrgId)
		if (postpaid.active) {
			const postpaidShortfall = estimate.totalTokens - Math.max(0, wallet.availableTokens)
			if (postpaidShortfall <= postpaid.remainingTokens) return
			throw new ORPCError("FORBIDDEN", { message: postpaidLimitReachedMessage(postpaid) })
		}

		const shortfall = estimate.totalTokens - wallet.availableTokens
		const shortfallLabel = Number.isInteger(shortfall)
			? `${shortfall} Qredit${shortfall === 1 ? "" : "s"}`
			: `${shortfall.toFixed(1)} Qredits`
		const totalLabel = Number.isInteger(estimate.totalTokens)
			? `${estimate.totalTokens} Qredit${estimate.totalTokens === 1 ? "" : "s"}`
			: `${estimate.totalTokens.toFixed(1)} Qredits`

		throw new ORPCError("FORBIDDEN", {
			message: `You need at least ${totalLabel} for this session. Buy ${shortfallLabel} more on Profile before approving this upload.`,
		})
	}

	/**
	 * Debit exactly 1 Qredit when an ENP reschedules a REN meeting that is already in session.
	 * Requires available balance (no debt allowed for this fee).
	 */
	async chargeEnpRenRescheduleToken(input: {
		userId: string
		appointmentId: string
	}): Promise<{ charged: true; availableTokens: number; tokenDebt: number }> {
		const appointmentId = input.appointmentId.trim()
		if (!appointmentId) {
			throw new ORPCError("BAD_REQUEST", { message: "Appointment is required" })
		}
		const workspaceSubOrgId = await this.resolveWorkspaceForAppointment(appointmentId, input.userId)

		const [reschedules] = await db
			.select({ priorReschedules: count() })
			.from(clientTokenLedger)
			.where(
				and(
					eq(clientTokenLedger.userId, input.userId),
					eq(clientTokenLedger.appointmentId, appointmentId),
					eq(clientTokenLedger.entryType, "ren_reschedule")
				)
			)
		const plan = await this.prepareEnpSpend({
			userId: input.userId,
			workspaceSubOrgId,
			tokens: 1,
			referenceId: `${appointmentId}:${reschedules?.priorReschedules ?? 0}`,
			entryType: "ren_reschedule",
		})
		const { redeem } = plan

		try {
			const result = await db.transaction(async tx => {
				const now = new Date()
				const applied = await this.applyEnpSpendTx(tx, plan, {
					userId: input.userId,
					workspaceSubOrgId,
					tokens: 1,
					now,
				})
				if (!applied) {
					throw new ORPCError("BAD_REQUEST", {
						message: plan.postpaid
							? "This reschedule would pass your postpaid Qredit limit. Buy Qredits or pay your open statement, then try again."
							: "You need at least 1 Qredit (PHP 50) to reschedule a live REN meeting. Increase Qredits, then try again.",
					})
				}

				await tx.insert(clientTokenLedger).values({
					userId: input.userId,
					workspaceSubOrgId,
					amountTokens: -1,
					balanceAfterTokens: applied.availableTokens,
					entryType: "ren_reschedule" satisfies ClientTokenLedgerEntryType,
					appointmentId,
					postpaidTokens: applied.postpaidTokens,
					metadata: {
						reason: "ren_in_session_reschedule",
						debitedFromBalance: applied.debitedFromBalance,
						tokenDebtAfter: applied.tokenDebt,
						bonusTokensUsed: plan.fromBonus,
						...(plan.postpaid
							? { billing: "postpaid", postpaidTokens: applied.postpaidTokens }
							: {}),
						...billerooRedeemLedgerMetadata(redeem),
					},
					createdAt: now,
				})

				return {
					charged: true as const,
					availableTokens: applied.availableTokens,
					tokenDebt: applied.tokenDebt,
				}
			})

			if (plan.postpaid) {
				await this.emitWalletBalance(input.userId, workspaceSubOrgId, {
					reason: "ren_in_session_reschedule",
					appointmentId,
				})
			} else {
				this.emitBalance(input.userId, result.availableTokens, result.tokenDebt, {
					reason: "ren_in_session_reschedule",
					appointmentId,
				})
			}
			if (redeem) void this.syncWalletWithBilleroo(input.userId, workspaceSubOrgId, { fresh: true })
			return result
		} catch (e) {
			if (e instanceof ORPCError) throw e
			throw e
		}
	}

	/**
	 * Debit 1 Qredit when the assigned ENP cancels the transaction entirely.
	 * Idempotent per appointment. Does not run for a client cancellation or a reschedule.
	 * A shortfall refuses the debit and leaves the appointment open.
	 */
	async chargeEnpFullCancellationToken(input: {
		userId: string
		appointmentId: string
	}): Promise<{ charged: boolean; availableTokens: number; tokenDebt: number }> {
		const appointmentId = input.appointmentId.trim()
		if (!appointmentId) {
			throw new ORPCError("BAD_REQUEST", { message: "Appointment is required" })
		}
		const workspaceSubOrgId = await this.resolveWorkspaceForAppointment(appointmentId, input.userId)
		const alreadyCharged = await this.findEnpFullCancellationLedger(input.userId, appointmentId)
		if (alreadyCharged) {
			const wallet = await this.loadWalletState(input.userId, workspaceSubOrgId)
			return {
				charged: false,
				availableTokens: wallet.availableTokens,
				tokenDebt: wallet.tokenDebt,
			}
		}

		const plan = await this.prepareEnpSpend({
			userId: input.userId,
			workspaceSubOrgId,
			tokens: 1,
			referenceId: `${appointmentId}:enp_full_cancellation`,
			entryType: "enp_full_cancellation",
		})
		const { redeem } = plan

		const result = await db.transaction(async tx => {
			const duplicate = await this.findEnpFullCancellationLedger(input.userId, appointmentId, tx)
			if (duplicate) {
				const wallet = await this.loadWalletState(input.userId, workspaceSubOrgId)
				return {
					charged: false,
					availableTokens: wallet.availableTokens,
					tokenDebt: wallet.tokenDebt,
				}
			}
			const now = new Date()
			const applied = await this.applyEnpSpendTx(tx, plan, {
				userId: input.userId,
				workspaceSubOrgId,
				tokens: 1,
				now,
			})
			if (!applied) {
				throw new ORPCError("BAD_REQUEST", {
					message: plan.postpaid
						? ENP_FULL_CANCELLATION_POSTPAID_LIMIT
						: ENP_FULL_CANCELLATION_INSUFFICIENT_QREDITS,
				})
			}
			await tx.insert(clientTokenLedger).values({
				userId: input.userId,
				workspaceSubOrgId,
				amountTokens: -1,
				balanceAfterTokens: applied.availableTokens,
				entryType: "enp_full_cancellation" satisfies ClientTokenLedgerEntryType,
				appointmentId,
				postpaidTokens: applied.postpaidTokens,
				metadata: {
					reason: "enp_full_cancellation",
					detail: "ENP cancelled the transaction entirely. 1 Qredit (PHP 50) is non-refundable.",
					debitedFromBalance: applied.debitedFromBalance,
					tokenDebtAfter: applied.tokenDebt,
					bonusTokensUsed: plan.fromBonus,
					...(plan.postpaid ? { billing: "postpaid", postpaidTokens: applied.postpaidTokens } : {}),
					...billerooRedeemLedgerMetadata(redeem),
				},
				createdAt: now,
			})
			return {
				charged: true,
				availableTokens: applied.availableTokens,
				tokenDebt: applied.tokenDebt,
			}
		})

		if (result.charged) {
			if (plan.postpaid) {
				await this.emitWalletBalance(input.userId, workspaceSubOrgId, {
					reason: "enp_full_cancellation",
					appointmentId,
				})
			} else {
				this.emitBalance(input.userId, result.availableTokens, result.tokenDebt, {
					reason: "enp_full_cancellation",
					appointmentId,
				})
			}
			if (redeem) void this.syncWalletWithBilleroo(input.userId, workspaceSubOrgId, { fresh: true })
		}
		return result
	}

	/**
	 * Debit 1 Qredit for one reschedule. Idempotent on `rescheduleKey`.
	 * Throws before any schedule change when the wallet cannot cover it.
	 */
	async chargeEnpRescheduleToken(input: {
		userId: string
		appointmentId: string
		rescheduleKey: string
		audience?: "enp" | "client"
	}): Promise<{ charged: boolean; availableTokens: number; tokenDebt: number }> {
		const appointmentId = input.appointmentId.trim()
		const rescheduleKey = input.rescheduleKey.trim()
		if (!appointmentId || !rescheduleKey) {
			throw new ORPCError("BAD_REQUEST", { message: "Appointment is required" })
		}
		const audience = input.audience ?? "enp"
		const workspaceSubOrgId = await this.resolveWorkspaceForAppointment(appointmentId, input.userId)
		if (await this.findEnpRescheduleLedger(input.userId, appointmentId, rescheduleKey)) {
			const wallet = await this.loadWalletState(input.userId, workspaceSubOrgId)
			return {
				charged: false,
				availableTokens: wallet.availableTokens,
				tokenDebt: wallet.tokenDebt,
			}
		}
		await this.assertEnpRescheduleAffordable({
			userId: input.userId,
			appointmentId,
			audience,
		})

		const plan = await this.prepareEnpSpend({
			userId: input.userId,
			workspaceSubOrgId,
			tokens: 1,
			referenceId: rescheduleKey,
			entryType: "enp_reschedule",
		})
		const { redeem } = plan
		const result = await db.transaction(async tx => {
			if (await this.findEnpRescheduleLedger(input.userId, appointmentId, rescheduleKey, tx)) {
				const wallet = await this.loadWalletState(input.userId, workspaceSubOrgId)
				return {
					charged: false,
					availableTokens: wallet.availableTokens,
					tokenDebt: wallet.tokenDebt,
				}
			}
			const now = new Date()
			const applied = await this.applyEnpSpendTx(tx, plan, {
				userId: input.userId,
				workspaceSubOrgId,
				tokens: 1,
				now,
			})
			if (!applied) {
				throw new ORPCError("BAD_REQUEST", {
					message: plan.postpaid
						? audience === "client"
							? CLIENT_RESCHEDULE_ENP_CANNOT_COVER
							: ENP_RESCHEDULE_POSTPAID_LIMIT
						: audience === "client"
							? CLIENT_RESCHEDULE_ENP_CANNOT_COVER
							: ENP_RESCHEDULE_INSUFFICIENT_QREDITS,
				})
			}
			await tx.insert(clientTokenLedger).values({
				userId: input.userId,
				workspaceSubOrgId,
				amountTokens: -1,
				balanceAfterTokens: applied.availableTokens,
				entryType: "enp_reschedule" satisfies ClientTokenLedgerEntryType,
				appointmentId,
				postpaidTokens: applied.postpaidTokens,
				metadata: {
					reason: "enp_reschedule",
					rescheduleKey,
					detail: "Reschedule. 1 Qredit (PHP 50) is non-refundable.",
					debitedFromBalance: applied.debitedFromBalance,
					tokenDebtAfter: applied.tokenDebt,
					bonusTokensUsed: plan.fromBonus,
					audience,
					...(plan.postpaid ? { billing: "postpaid", postpaidTokens: applied.postpaidTokens } : {}),
					...billerooRedeemLedgerMetadata(redeem),
				},
				createdAt: now,
			})
			return {
				charged: true,
				availableTokens: applied.availableTokens,
				tokenDebt: applied.tokenDebt,
			}
		})
		if (result.charged) {
			if (plan.postpaid) {
				await this.emitWalletBalance(input.userId, workspaceSubOrgId, {
					reason: "enp_reschedule",
					appointmentId,
				})
			} else {
				this.emitBalance(input.userId, result.availableTokens, result.tokenDebt, {
					reason: "enp_reschedule",
					appointmentId,
				})
			}
			if (redeem) void this.syncWalletWithBilleroo(input.userId, workspaceSubOrgId, { fresh: true })
		}
		return result
	}

	/**
	 * RON-146: 1 Qredit platform processing charge when the originating ENP accepts a
	 * reproduction request. Idempotent per request; nonrefundable. Throws BAD_REQUEST with a
	 * top-up message when the ENP cannot cover it.
	 */
	async chargeEnpNotarialRequestProcessing(input: {
		userId: string
		requestId: string
		appointmentId: string | null
		referenceNo: string
		/** Ledger detail line; defaults to the reproduction wording. */
		detail?: string
		/** Extra ledger metadata (for example `source`) so other flows stay distinguishable. */
		metadata?: Record<string, unknown>
		/** Refusal messages worded for the calling flow. */
		messages?: { insufficient: string; postpaidLimit: string }
	}): Promise<{ charged: boolean; availableTokens: number; tokenDebt: number }> {
		const requestId = input.requestId.trim()
		if (!requestId) throw new ORPCError("BAD_REQUEST", { message: "Request is required" })
		const workspaceSubOrgId = await this.resolveWorkspaceForAppointment(
			input.appointmentId,
			input.userId
		)
		const walletResult = async () => {
			const wallet = await this.loadWalletState(input.userId, workspaceSubOrgId)
			return { charged: false, availableTokens: wallet.availableTokens, tokenDebt: wallet.tokenDebt }
		}
		if (await this.findNotarialProcessingLedger(input.userId, requestId)) return walletResult()

		await this.assertNotarialProcessingAffordable(input.userId, workspaceSubOrgId, input.messages)

		const plan = await this.prepareEnpSpend({
			userId: input.userId,
			workspaceSubOrgId,
			tokens: 1,
			referenceId: requestId,
			entryType: "notarial_request_processing",
		})
		const { redeem } = plan
		const result = await db.transaction(async tx => {
			if (await this.findNotarialProcessingLedger(input.userId, requestId, tx)) {
				return walletResult()
			}
			const now = new Date()
			const applied = await this.applyEnpSpendTx(tx, plan, {
				userId: input.userId,
				workspaceSubOrgId,
				tokens: 1,
				now,
			})
			if (!applied) {
				throw new ORPCError("BAD_REQUEST", {
					message: plan.postpaid
						? (input.messages?.postpaidLimit ?? NOTARIAL_PROCESSING_POSTPAID_LIMIT)
						: (input.messages?.insufficient ?? NOTARIAL_PROCESSING_INSUFFICIENT_QREDITS),
				})
			}
			await tx.insert(clientTokenLedger).values({
				userId: input.userId,
				workspaceSubOrgId,
				amountTokens: -1,
				balanceAfterTokens: applied.availableTokens,
				entryType: "notarial_request_processing" satisfies ClientTokenLedgerEntryType,
				appointmentId: input.appointmentId,
				postpaidTokens: applied.postpaidTokens,
				metadata: {
					reason: "notarial_request_processing",
					notarialRequestId: requestId,
					referenceNo: input.referenceNo,
					detail:
						input.detail ?? "Reproduction request processing. 1 Qredit (PHP 50) is non-refundable.",
					...(input.metadata ?? {}),
					debitedFromBalance: applied.debitedFromBalance,
					tokenDebtAfter: applied.tokenDebt,
					bonusTokensUsed: plan.fromBonus,
					...(plan.postpaid ? { billing: "postpaid", postpaidTokens: applied.postpaidTokens } : {}),
					...billerooRedeemLedgerMetadata(redeem),
				},
				createdAt: now,
			})
			return {
				charged: true,
				availableTokens: applied.availableTokens,
				tokenDebt: applied.tokenDebt,
			}
		})
		if (result.charged) {
			if (plan.postpaid) {
				await this.emitWalletBalance(input.userId, workspaceSubOrgId, {
					reason: "notarial_request_processing",
				})
			} else {
				this.emitBalance(input.userId, result.availableTokens, result.tokenDebt, {
					reason: "notarial_request_processing",
				})
			}
			if (redeem) void this.syncWalletWithBilleroo(input.userId, workspaceSubOrgId, { fresh: true })
		}
		return result
	}

	/**
	 * Notarial Request (CTC): refuse before the ENP agrees or disagrees when the 1 Qredit that
	 * is debited at the super admin's final decision could not be covered. Reads only; a request
	 * whose Qredit was already debited always passes.
	 */
	async assertEnpNotarialRequestProcessingAffordable(input: {
		userId: string
		requestId: string
		messages?: { insufficient: string; postpaidLimit: string }
	}): Promise<void> {
		const requestId = input.requestId.trim()
		if (!requestId) throw new ORPCError("BAD_REQUEST", { message: "Request is required" })
		if (await this.findNotarialProcessingLedger(input.userId, requestId)) return
		const workspaceSubOrgId = await this.resolveWorkspaceForAppointment(null, input.userId)
		await this.assertNotarialProcessingAffordable(input.userId, workspaceSubOrgId, input.messages)
	}

	private async assertNotarialProcessingAffordable(
		userId: string,
		workspaceSubOrgId: string,
		messages?: { insufficient: string; postpaidLimit: string }
	): Promise<void> {
		const postpaid = await loadPostpaidWalletStatus(userId, workspaceSubOrgId)
		const buckets = await this.loadWalletBuckets(userId, workspaceSubOrgId)
		if (!postpaid.active && buckets.availableTokens < 1) {
			throw new ORPCError("BAD_REQUEST", {
				message: messages?.insufficient ?? NOTARIAL_PROCESSING_INSUFFICIENT_QREDITS,
			})
		}
		if (postpaid.active) {
			const fromBonus = Math.min(Math.max(0, buckets.bonusTokens), 1)
			if (1 - fromBonus > postpaid.remainingTokens) {
				throw new ORPCError("BAD_REQUEST", {
					message: messages?.postpaidLimit ?? NOTARIAL_PROCESSING_POSTPAID_LIMIT,
				})
			}
		}
	}

	private async findNotarialProcessingLedger(
		userId: string,
		requestId: string,
		tx: DbTx | typeof db = db
	): Promise<boolean> {
		const [row] = await tx
			.select({ id: clientTokenLedger.id })
			.from(clientTokenLedger)
			.where(
				and(
					eq(clientTokenLedger.userId, userId),
					eq(clientTokenLedger.entryType, "notarial_request_processing"),
					sql`${clientTokenLedger.metadata}->>'notarialRequestId' = ${requestId}`
				)
			)
			.limit(1)
		return Boolean(row)
	}

	/** Refuse a reschedule before checkout or a schedule write when 1 Qredit is unavailable. */
	async assertEnpRescheduleAffordable(input: {
		userId: string
		appointmentId: string
		audience?: "enp" | "client"
	}): Promise<void> {
		const workspaceSubOrgId = await this.resolveWorkspaceForAppointment(
			input.appointmentId,
			input.userId
		)
		const audience = input.audience ?? "enp"
		const postpaid = await loadPostpaidWalletStatus(input.userId, workspaceSubOrgId)
		const wallet = await this.loadWalletBuckets(input.userId, workspaceSubOrgId)
		const clientMessage = CLIENT_RESCHEDULE_ENP_CANNOT_COVER
		if (!postpaid.active) {
			if (wallet.availableTokens < 1) {
				throw new ORPCError("BAD_REQUEST", {
					message: audience === "client" ? clientMessage : ENP_RESCHEDULE_INSUFFICIENT_QREDITS,
				})
			}
			return
		}
		const fromBonus = Math.min(Math.max(0, wallet.bonusTokens), 1)
		if (1 - fromBonus > postpaid.remainingTokens) {
			throw new ORPCError("BAD_REQUEST", {
				message: audience === "client" ? clientMessage : ENP_RESCHEDULE_POSTPAID_LIMIT,
			})
		}
	}

	private async findEnpRescheduleLedger(
		userId: string,
		appointmentId: string,
		rescheduleKey: string,
		tx: DbTx | typeof db = db
	): Promise<boolean> {
		const [row] = await tx
			.select({ id: clientTokenLedger.id })
			.from(clientTokenLedger)
			.where(
				and(
					eq(clientTokenLedger.userId, userId),
					eq(clientTokenLedger.appointmentId, appointmentId),
					eq(clientTokenLedger.entryType, "enp_reschedule"),
					sql`${clientTokenLedger.metadata}->>'rescheduleKey' = ${rescheduleKey}`
				)
			)
			.limit(1)
		return Boolean(row)
	}

	private async findEnpFullCancellationLedger(
		userId: string,
		appointmentId: string,
		tx: DbTx | typeof db = db
	): Promise<boolean> {
		const [row] = await tx
			.select({ id: clientTokenLedger.id })
			.from(clientTokenLedger)
			.where(
				and(
					eq(clientTokenLedger.userId, userId),
					eq(clientTokenLedger.appointmentId, appointmentId),
					eq(clientTokenLedger.entryType, "enp_full_cancellation")
				)
			)
			.limit(1)
		return Boolean(row)
	}

	async assertNoTokenDebt(enpUserId: string, workspaceSubOrgId?: string | null): Promise<void> {
		const ws = workspaceSubOrgId?.trim() || (await this.resolvePersonalWorkspaceSubOrgId(enpUserId))
		const wallet = await this.loadWalletState(enpUserId, ws)
		if (wallet.tokenDebt > 0 && !(await isPostpaidActive(enpUserId, ws))) {
			throw new ORPCError("FORBIDDEN", {
				message: `Clear your token debt (${wallet.tokenDebt} token${wallet.tokenDebt === 1 ? "" : "s"}) by purchasing tokens before starting another session.`,
			})
		}
	}

	/**
	 * Live estimate of multi-payer session token charges (same formula as end charge).
	 */
	async getSessionChargePreview(
		ctx: QlegalSessionContext | null,
		appointmentId: string
	): Promise<SessionTokenChargePreview> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		const [row] = await db
			.select({
				id: appointments.id,
				enpUserId: appointments.enpUserId,
				clientUserId: appointments.clientUserId,
				sessionMode: appointments.sessionMode,
				appointmentPurpose: appointments.appointmentPurpose,
				expectedSessionSignerCount: appointments.expectedSessionSignerCount,
				sessionSignerRoles: appointments.sessionSignerRoles,
				clientRecordingRequested: appointments.clientRecordingRequested,
				enpRecordingRequested: appointments.enpRecordingRequested,
				durationMinutes: appointments.durationMinutes,
				clientIsInPhilippines: appointments.clientIsInPhilippines,
				qreditTimeMultiplier: appointments.qreditTimeMultiplier,
			})
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (!row) {
			throw new ORPCError("NOT_FOUND", { message: "Appointment not found" })
		}
		if (row.enpUserId !== ctx.userId && row.clientUserId !== ctx.userId) {
			const canAct = row.enpUserId && (await secretaryCanViewForEnp(ctx.userId, row.enpUserId))
			if (!canAct) {
				throw new ORPCError("FORBIDDEN", {
					message: "Only the assigned ENP or client can view session token charges",
				})
			}
		}

		const computed = await this.computeSessionChargeInputs(appointmentId, row)
		const declaredCount = Math.max(2, row.expectedSessionSignerCount ?? 2)
		const declaredRoles = row.sessionSignerRoles ?? defaultSessionSignerRoles(declaredCount)
		const timeMultiplier = resolveQreditTimeMultiplier(row.qreditTimeMultiplier)
		const estimate = computed.certifiedTrueCopy
			? ctcRequestTokenChargeEstimate(computed.documentCount)
			: estimateSessionTokenCharge({
					expectedSessionSignerCount: declaredCount,
					sessionSignerRoles: declaredRoles,
					documentCount: computed.documentCount,
					sessionMode: row.sessionMode,
					appointmentPurpose: row.appointmentPurpose ?? "notarization",
					durationMinutes: computed.chargeDurationMinutes ?? row.durationMinutes,
					isInPhilippines: computed.isInPhilippines,
					timeMultiplier,
					clientRecordingRequested: Boolean(row.clientRecordingRequested),
					enpRecordingRequested: Boolean(row.enpRecordingRequested),
					uploadLimitMb: computed.uploadLimitMb,
					enpUserId: row.enpUserId,
				})
		const walletUserId = row.enpUserId === ctx.userId ? ctx.userId : row.enpUserId
		const workspaceSubOrgId = await this.resolveWorkspaceForAppointment(appointmentId, walletUserId)
		const wallet =
			row.clientUserId === ctx.userId || computed.alreadyCharged
				? await this.storedWalletSync(walletUserId, workspaceSubOrgId)
				: await this.syncWalletWithBilleroo(walletUserId, workspaceSubOrgId)
		const isClientViewer = row.clientUserId === ctx.userId
		const postpaid = isClientViewer
			? null
			: await loadPostpaidWalletStatus(walletUserId, workspaceSubOrgId)
		const charged =
			isClientViewer || !walletUserId
				? null
				: summarizeAppointmentQreditCharges(
						await db
							.select({
								entryType: clientTokenLedger.entryType,
								amountTokens: clientTokenLedger.amountTokens,
								postpaidTokens: clientTokenLedger.postpaidTokens,
								createdAt: clientTokenLedger.createdAt,
							})
							.from(clientTokenLedger)
							.where(
								and(
									eq(clientTokenLedger.appointmentId, appointmentId),
									eq(clientTokenLedger.userId, walletUserId),
									inArray(clientTokenLedger.entryType, [...APPOINTMENT_QREDIT_CHARGE_TYPES])
								)
							),
						estimate.breakdown
					)

		return {
			appointmentId,
			expectedSessionSignerCount: declaredCount,
			livenessTokens: estimate.livenessTokens,
			documentTokens: estimate.documentTokens,
			livekitTokens: estimate.livekitTokens,
			kycTokens: estimate.kycTokens,
			totalTokens: estimate.totalTokens,
			participantCount: estimate.participantCount,
			documentCount: estimate.documentCount,
			alreadyCharged: computed.alreadyCharged,
			isEstimate: false,
			breakdown: estimate.breakdown,
			meetingTimeNote: estimate.meetingTimeNote,
			isInPhilippines: computed.isInPhilippines,
			timeMultiplier,
			availableTokens: wallet.availableTokens,
			tokenDebt: wallet.tokenDebt,
			bonusTokens: wallet.bonusTokens,
			pendingApprovalTokens: wallet.pendingApprovalTokens,
			billerooAvailableVouchers: wallet.billerooAvailableVouchers,
			...(postpaid
				? { postpaidActive: postpaid.active, postpaidSuspended: postpaid.suspended }
				: {}),
			charged,
		}
	}

	async getDocumentReviewTokenEstimate(
		ctx: QlegalSessionContext | null,
		reviewRequestId: string
	): Promise<SessionTokenChargePreview> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		const [row] = await db
			.select({
				id: documentReviewRequests.id,
				clientUserId: documentReviewRequests.clientUserId,
				enpUserId: documentReviewRequests.enpUserId,
				sessionMode: documentReviewRequests.sessionMode,
				appointmentPurpose: documentReviewRequests.appointmentPurpose,
				expectedSessionSignerCount: documentReviewRequests.expectedSessionSignerCount,
				status: documentReviewRequests.status,
				sessionSignerRoles: documentReviewRequests.sessionSignerRoles,
				clientRecordingRequested: documentReviewRequests.clientRecordingRequested,
				enpRecordingRequested: documentReviewRequests.enpRecordingRequested,
				quoteDurationMinutes: documentReviewRequests.quoteDurationMinutes,
				uploadLimitMb: documentReviewRequests.uploadLimitMb,
				ctcStage: documentReviewRequests.ctcStage,
			})
			.from(documentReviewRequests)
			.where(eq(documentReviewRequests.id, reviewRequestId))
			.limit(1)
		if (!row) {
			throw new ORPCError("NOT_FOUND", { message: "Document review request not found" })
		}

		const enpUserId = row.enpUserId ?? ctx.userId
		const canView =
			ctx.userId === enpUserId ||
			(row.enpUserId && (await secretaryCanViewForEnp(ctx.userId, row.enpUserId))) ||
			(row.status === "open" && !row.enpUserId && (await this.userIsCertifiedEnp(ctx.userId)))
		if (!canView) {
			throw new ORPCError("FORBIDDEN", {
				message: "Only the assigned ENP can view session Qredit estimates",
			})
		}

		const fileRows = await db
			.select({
				expectedSessionSignerCount: documentReviewRequestFiles.expectedSessionSignerCount,
				sessionSignerRoles: documentReviewRequestFiles.sessionSignerRoles,
				signingMode: documentReviewRequestFiles.signingMode,
				feePhp: documentReviewRequestFiles.feePhp,
			})
			.from(documentReviewRequestFiles)
			.where(
				and(
					eq(documentReviewRequestFiles.reviewRequestId, reviewRequestId),
					isNull(documentReviewRequestFiles.removedAt)
				)
			)
		const documentCount = fileRows.length
		const quotedFiles = fileRows.filter(f => typeof f.feePhp === "number" && f.feePhp > 0)
		const quotedSignerCounts = quotedFiles.map(f => quotedSessionSignerCountForFile(f))
		const fallbackSignerCount = quotedSessionSignerCountForFile({
			expectedSessionSignerCount: row.expectedSessionSignerCount,
			signingMode: fileRows[0]?.signingMode,
		})
		const declaredRoles =
			quotedFiles.length > 0
				? preferredQuotedSessionSignerRoles({
						lines: quotedFiles.map(file => ({
							expectedSessionSignerCount: file.expectedSessionSignerCount ?? undefined,
							sessionSignerRoles: file.sessionSignerRoles ?? undefined,
							signingMode: file.signingMode === "pre_signed" ? "pre_signed" : "live",
						})),
						requestExpectedSessionSignerCount: row.expectedSessionSignerCount,
						requestSessionSignerRoles: row.sessionSignerRoles,
					})
				: (row.sessionSignerRoles ?? defaultSessionSignerRoles(fallbackSignerCount))
		const declaredCount = quotedFiles.length > 0 ? declaredRoles.length : fallbackSignerCount
		const quoteFinalized = quotedSignerCounts.length > 0
		const purpose = row.appointmentPurpose ?? "notarization"
		const isInPhilippines =
			purpose === "consultation"
				? await resolveClientIsInPhilippinesFromUploadAudit(row.clientUserId)
				: null
		// RON-238: a Certified True Copy request costs the ENP exactly 1 Qredit.
		const estimate = row.ctcStage
			? ctcRequestTokenChargeEstimate(documentCount)
			: estimateSessionTokenCharge({
					expectedSessionSignerCount: declaredCount,
					sessionSignerRoles: declaredRoles,
					documentCount,
					sessionMode: row.sessionMode,
					appointmentPurpose: purpose,
					durationMinutes: row.quoteDurationMinutes,
					isInPhilippines,
					clientRecordingRequested: Boolean(row.clientRecordingRequested),
					enpRecordingRequested: Boolean(row.enpRecordingRequested),
					uploadLimitMb: row.uploadLimitMb,
					enpUserId,
				})
		const workspaceSubOrgId = await this.resolveEnpWalletWorkspaceForActor(ctx, enpUserId)
		const [wallet, postpaid] = await Promise.all([
			this.syncWalletWithBilleroo(enpUserId, workspaceSubOrgId),
			loadPostpaidWalletStatus(enpUserId, workspaceSubOrgId),
		])

		return {
			reviewRequestId,
			expectedSessionSignerCount: declaredCount,
			livenessTokens: estimate.livenessTokens,
			documentTokens: estimate.documentTokens,
			livekitTokens: estimate.livekitTokens,
			kycTokens: estimate.kycTokens,
			totalTokens: estimate.totalTokens,
			participantCount: estimate.participantCount,
			documentCount: estimate.documentCount,
			alreadyCharged: false,
			isEstimate: !quoteFinalized,
			breakdown: estimate.breakdown,
			meetingTimeNote: estimate.meetingTimeNote,
			availableTokens: wallet.availableTokens,
			tokenDebt: wallet.tokenDebt,
			bonusTokens: wallet.bonusTokens,
			pendingApprovalTokens: wallet.pendingApprovalTokens,
			billerooAvailableVouchers: wallet.billerooAvailableVouchers,
			postpaidActive: postpaid.active,
			postpaidSuspended: postpaid.suspended,
		}
	}

	private async userIsCertifiedEnp(userId: string): Promise<boolean> {
		const [row] = await db
			.select({ userId: enpProfiles.userId })
			.from(enpProfiles)
			.where(and(eq(enpProfiles.userId, userId), eq(enpProfiles.certificateStatus, "certified")))
			.limit(1)
		return Boolean(row)
	}

	/**
	 * Debit the ENP for completed sessions. Notarization: 1 Qredit per registered
	 * participant (including ENP). Consultation: 1 Qredit per 30 minutes of actual
	 * (or scheduled) meeting length. Shortfall increases ENP token_debt; idempotent
	 * per (appointment, user, entryType). No-ops when the quote-paid charge already
	 * wrote core `session_*` ledger rows.
	 */
	async chargeEnpTokensForCompletedSession(
		appointmentId: string,
		prepared?: PreparedSessionCharge | null
	): Promise<{
		charged: boolean
		totalTokens: number
		availableTokens: number
		tokenDebt: number
	}> {
		return this.chargeSessionTokensForCompletedSession(appointmentId, prepared)
	}

	/**
	 * Debit ENP session Qredits when the client pays / locks in the quote, using quoted
	 * signer count and scheduled duration (not live participants). Idempotent with
	 * end-session charging via the same `session_*` ledger uniqueness / alreadyCharged gate.
	 * Callers should catch failures so payment confirmation is never rolled back.
	 * Pass `chargePhase: "quote_paid_backfill"` from the one-off backfill script.
	 */
	async chargeEnpQreditsForPaidQuote(
		appointmentId: string,
		opts?: { chargePhase?: string }
	): Promise<{
		charged: boolean
		totalTokens: number
		availableTokens: number
		tokenDebt: number
	}> {
		const chargePhase = opts?.chargePhase?.trim() || "quote_paid"
		let prepared: PreparedSessionCharge | null = null
		try {
			prepared = await this.prepareQuotePaidSessionCharge(appointmentId, { chargePhase })
		} catch (e) {
			this.log.error(
				`Billeroo redeem on quote pay failed for appointment ${appointmentId}: ${e instanceof Error ? e.message : String(e)}`
			)
			const unredeemed = await this.prepareQuotePaidSessionChargeWithoutRedeem(appointmentId, {
				chargePhase,
			})
			prepared = unredeemed ? await this.postpaidFallbackForUnredeemedCharge(unredeemed) : null
		}
		if (!prepared) {
			this.log.warn(`Quote-paid Qredit charge skipped: appointment ${appointmentId} not found`)
			return { charged: false, totalTokens: 0, availableTokens: 0, tokenDebt: 0 }
		}
		return this.chargeSessionTokensForCompletedSession(appointmentId, prepared)
	}

	/**
	 * Compute the session Qredits and redeem the same number of vouchers on the wallet
	 * owner's Billeroo company. Call BEFORE marking the appointment ended, then pass the
	 * result to `chargeEnpTokensForCompletedSession` so the local debit matches the redeem.
	 * Throws PRECONDITION_FAILED when Billeroo refuses (not enough vouchers / unknown company).
	 */
	async prepareSessionCharge(appointmentId: string): Promise<PreparedSessionCharge | null> {
		const loaded = await this.prepareSessionChargeWithoutRedeem(appointmentId)
		if (!loaded) return null
		return this.attachSessionChargeRedeem(appointmentId, loaded)
	}

	/** Postpaid cap for a charge that skipped Billeroo redeem: free/bonus Qredits only. */
	private async postpaidFallbackForUnredeemedCharge(
		prepared: PreparedSessionCharge
	): Promise<PreparedSessionCharge> {
		const enpUserId = prepared.row.enpUserId
		if (!(await isPostpaidActive(enpUserId, prepared.workspaceSubOrgId))) return prepared
		const { bonusTokens } = await this.loadWalletBuckets(enpUserId, prepared.workspaceSubOrgId)
		return { ...prepared, postpaid: { maxFromBalance: Math.max(0, bonusTokens) } }
	}

	private async prepareSessionChargeWithoutRedeem(
		appointmentId: string
	): Promise<PreparedSessionCharge | null> {
		const [row] = await db
			.select({
				id: appointments.id,
				enpUserId: appointments.enpUserId,
				clientUserId: appointments.clientUserId,
				sessionMode: appointments.sessionMode,
				appointmentPurpose: appointments.appointmentPurpose,
				clientRecordingRequested: appointments.clientRecordingRequested,
				enpRecordingRequested: appointments.enpRecordingRequested,
				durationMinutes: appointments.durationMinutes,
				clientIsInPhilippines: appointments.clientIsInPhilippines,
				qreditTimeMultiplier: appointments.qreditTimeMultiplier,
			})
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (!row) return null

		const workspaceSubOrgId = await this.resolveWorkspaceForAppointment(
			appointmentId,
			row.enpUserId
		)
		const computed = await this.computeSessionChargeInputs(appointmentId, row)
		return { appointmentId, row, workspaceSubOrgId, computed, redeem: null }
	}

	/**
	 * Quote-basis prepare + Billeroo redeem. Same redeem path as end-session; amount uses
	 * declared signers / scheduled duration instead of live participants.
	 */
	async prepareQuotePaidSessionCharge(
		appointmentId: string,
		opts?: { chargePhase?: string }
	): Promise<PreparedSessionCharge | null> {
		const loaded = await this.prepareQuotePaidSessionChargeWithoutRedeem(appointmentId, opts)
		if (!loaded) return null
		return this.attachSessionChargeRedeem(appointmentId, loaded)
	}

	/** Redeem Billeroo vouchers (when configured) for a prepared session/quote charge. */
	private async attachSessionChargeRedeem(
		appointmentId: string,
		loaded: PreparedSessionCharge
	): Promise<PreparedSessionCharge> {
		const { computed } = loaded
		if (computed.alreadyCharged) return loaded
		const enpUserId = loaded.row.enpUserId
		let totalTokens = 0
		let enpTokens = 0
		for (const d of computed.debits) {
			const amount = Math.max(0, d.amountTokens)
			totalTokens += amount
			if (d.userId === enpUserId) enpTokens += amount
		}
		const wallet = await this.loadWalletBuckets(enpUserId, loaded.workspaceSubOrgId)
		const { fromBonus } = splitBonusFirst(wallet.bonusTokens, enpTokens)

		if (await isPostpaidActive(enpUserId, loaded.workspaceSubOrgId)) {
			// Free/bonus Qredits may cover; purchased prepaid does not offset monthly postpaid.
			return {
				...loaded,
				redeem: null,
				bonusTokensUsed: fromBonus,
				postpaid: { maxFromBalance: fromBonus },
			}
		}

		// Billeroo vouchers are whole numbers; fractional remainder stays local (bonus/purchased).
		const voucherCount = Math.floor(Math.max(0, totalTokens - fromBonus))
		const redeem = await this.redeemSessionQreditsOnBilleroo({
			appointmentId,
			enpUserId,
			workspaceSubOrgId: loaded.workspaceSubOrgId,
			voucherCount,
		})
		return { ...loaded, redeem, bonusTokensUsed: fromBonus }
	}

	private async prepareQuotePaidSessionChargeWithoutRedeem(
		appointmentId: string,
		opts?: { chargePhase?: string }
	): Promise<PreparedSessionCharge | null> {
		const [row] = await db
			.select({
				id: appointments.id,
				enpUserId: appointments.enpUserId,
				clientUserId: appointments.clientUserId,
				sessionMode: appointments.sessionMode,
				appointmentPurpose: appointments.appointmentPurpose,
				clientRecordingRequested: appointments.clientRecordingRequested,
				enpRecordingRequested: appointments.enpRecordingRequested,
				durationMinutes: appointments.durationMinutes,
				expectedSessionSignerCount: appointments.expectedSessionSignerCount,
				sessionSignerRoles: appointments.sessionSignerRoles,
				clientIsInPhilippines: appointments.clientIsInPhilippines,
				qreditTimeMultiplier: appointments.qreditTimeMultiplier,
			})
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (!row) return null

		const workspaceSubOrgId = await this.resolveWorkspaceForAppointment(
			appointmentId,
			row.enpUserId
		)
		const computed = await this.computeQuotePaidSessionChargeInputs(appointmentId, row)
		const chargePhase = opts?.chargePhase?.trim() || "quote_paid"
		return {
			appointmentId,
			row: {
				id: row.id,
				enpUserId: row.enpUserId,
				clientUserId: row.clientUserId,
				sessionMode: row.sessionMode,
				appointmentPurpose: row.appointmentPurpose,
				clientRecordingRequested: row.clientRecordingRequested,
				enpRecordingRequested: row.enpRecordingRequested,
				durationMinutes: row.durationMinutes,
			},
			workspaceSubOrgId,
			computed,
			redeem: null,
			ledgerMetadata: { chargePhase },
		}
	}

	private redeemSessionQreditsOnBilleroo(input: {
		appointmentId: string
		enpUserId: string
		workspaceSubOrgId: string
		voucherCount: number
	}): Promise<SessionQreditRedeem | null> {
		return this.redeemQreditsOnBilleroo({
			transactionReference: billerooRedeemReference(input.appointmentId, "session_qredits"),
			label: `appointment ${input.appointmentId}`,
			enpUserId: input.enpUserId,
			workspaceSubOrgId: input.workspaceSubOrgId,
			voucherCount: input.voucherCount,
			unreachableMessage:
				"Could not reach Billeroo to redeem this session's Qredits. End the session again.",
			refusedMessage: SESSION_QREDIT_REDEEM_FAILED_MESSAGE,
		})
	}

	/**
	 * Redeem `voucherCount` vouchers on the wallet owner's Billeroo company. Inquires first so a
	 * retry with the same reference never redeems twice; retries transient failures.
	 */
	private async redeemQreditsOnBilleroo(input: {
		transactionReference: string
		label: string
		enpUserId: string
		workspaceSubOrgId: string
		voucherCount: number
		unreachableMessage: string
		refusedMessage: string
	}): Promise<SessionQreditRedeem | null> {
		if (input.voucherCount <= 0 || !this.billeroo.isConfigured()) return null

		const company = await this.billeroo.ensureCompanyForQuote(
			input.enpUserId,
			input.workspaceSubOrgId
		)
		const { transactionReference } = input

		const maxAttempts = BILLEROO_REDEEM_RETRY_DELAYS_MS.length + 1
		let result: BillerooRedeemResult | null = null
		for (let attempt = 1; ; attempt++) {
			try {
				result = await billerooInquireRedeem(transactionReference).catch(e => {
					this.log.warn(
						`Billeroo inquire ${transactionReference} failed; redeeming: ${e instanceof Error ? e.message : String(e)}`
					)
					return null
				})
				if (!result?.ok) {
					result = await billerooRedeemVouchers({
						transactionReference,
						companyCode: company.companyCode,
						voucherCount: input.voucherCount,
					})
				}
				break
			} catch (e) {
				const message = e instanceof Error ? e.message : String(e)
				if (attempt < maxAttempts && isTransientBillerooError(e)) {
					this.log.warn(
						`Billeroo redeem ${transactionReference} attempt ${attempt}/${maxAttempts} failed; retrying: ${message}`
					)
					await this.waitBeforeBillerooRetry(BILLEROO_REDEEM_RETRY_DELAYS_MS[attempt - 1]!)
					continue
				}
				this.log.error(
					`Billeroo redeem ${transactionReference} for ${input.label} failed after ${attempt} attempt(s): ${message}`
				)
				throw new ORPCError("BAD_GATEWAY", { message: input.unreachableMessage })
			}
		}
		billerooVoucherCountCache.delete(company.companyCode)

		if (!result.ok) {
			this.log.warn(
				`Billeroo refused redeem ${transactionReference} (${input.voucherCount} vouchers, company ${company.companyCode}): ${result.statusCode} ${result.statusDescription ?? ""}`
			)
			throw new ORPCError("PRECONDITION_FAILED", {
				message: input.refusedMessage,
				data: {
					reason: "billeroo_redeem_failed",
					statusCode: result.statusCode,
					qredits: input.voucherCount,
				},
			})
		}

		return {
			transactionReference,
			companyCode: company.companyCode,
			voucherCount: input.voucherCount,
			voucherReferences: result.voucherReferences,
			voucherAmount: result.voucherAmount,
		}
	}

	private waitBeforeBillerooRetry(ms: number): Promise<void> {
		return new Promise(resolve => setTimeout(resolve, ms))
	}

	async chargeSessionTokensForCompletedSession(
		appointmentId: string,
		preparedInput?: PreparedSessionCharge | null
	): Promise<{
		charged: boolean
		totalTokens: number
		availableTokens: number
		tokenDebt: number
	}> {
		let prepared = preparedInput ?? null
		if (!prepared) {
			try {
				prepared = await this.prepareSessionCharge(appointmentId)
			} catch (e) {
				// Session already ended on a path that didn't redeem first; charge locally anyway.
				this.log.error(
					`Billeroo redeem after end failed for appointment ${appointmentId}: ${e instanceof Error ? e.message : String(e)}`
				)
				const unredeemed = await this.prepareSessionChargeWithoutRedeem(appointmentId)
				prepared = unredeemed ? await this.postpaidFallbackForUnredeemedCharge(unredeemed) : null
			}
		}
		if (!prepared) {
			this.log.warn(`Token session charge skipped: appointment ${appointmentId} not found`)
			return { charged: false, totalTokens: 0, availableTokens: 0, tokenDebt: 0 }
		}

		const { row, workspaceSubOrgId, computed, redeem } = prepared
		const redeemMetadata = {
			...billerooRedeemLedgerMetadata(redeem),
			...(prepared.bonusTokensUsed ? { sessionBonusTokensUsed: prepared.bonusTokensUsed } : {}),
			...(prepared.ledgerMetadata ?? {}),
		}

		if (computed.alreadyCharged) {
			const wallet = await this.loadWalletState(row.enpUserId, workspaceSubOrgId)
			return { charged: false, totalTokens: 0, ...wallet }
		}
		if (computed.debits.length === 0) {
			return {
				charged: false,
				totalTokens: 0,
				...(await this.loadWalletState(row.enpUserId, workspaceSubOrgId)),
			}
		}

		const balanceUpdates = new Map<string, { availableTokens: number; tokenDebt: number }>()
		let chargedAny = false
		let chargedTokens = 0

		const postpaid = prepared.postpaid ?? null
		let postpaidBalanceCap = postpaid?.maxFromBalance ?? null
		/** Remaining free Qredits to attribute across session debit rows (bonus spent first). */
		let remainingBonusForAttribution: number | null =
			prepared.bonusTokensUsed !== null && prepared.bonusTokensUsed !== undefined
				? Math.max(0, Math.floor(prepared.bonusTokensUsed))
				: null

		try {
			await db.transaction(async tx => {
				const now = new Date()
				if (remainingBonusForAttribution === null) {
					const [bonusWallet] = await tx
						.select({ bonusTokens: clientTokenWallets.bonusTokens })
						.from(clientTokenWallets)
						.where(
							and(
								eq(clientTokenWallets.userId, row.enpUserId),
								eq(clientTokenWallets.workspaceSubOrgId, workspaceSubOrgId)
							)
						)
						.limit(1)
					remainingBonusForAttribution = Math.max(0, bonusWallet?.bonusTokens ?? 0)
				}
				for (const debit of computed.debits) {
					if (debit.amountTokens <= 0) continue

					const [dup] = await tx
						.select({ id: clientTokenLedger.id })
						.from(clientTokenLedger)
						.where(
							and(
								eq(clientTokenLedger.appointmentId, appointmentId),
								eq(clientTokenLedger.userId, debit.userId),
								eq(clientTokenLedger.entryType, debit.entryType)
							)
						)
						.limit(1)
					if (dup) continue

					await this.ensureWalletTx(tx, debit.userId, workspaceSubOrgId)

					if (postpaid && debit.userId === row.enpUserId) {
						const charged = await atomicApplyPostpaidDebit(tx, {
							userId: debit.userId,
							workspaceSubOrgId,
							tokens: debit.amountTokens,
							maxFromBalance: postpaidBalanceCap,
							now,
						})
						if (postpaidBalanceCap !== null) {
							postpaidBalanceCap = Math.max(0, postpaidBalanceCap - charged.debitedFromBalance)
						}
						const bonusTokensUsed = Math.min(
							remainingBonusForAttribution ?? 0,
							Math.max(0, charged.debitedFromBalance)
						)
						remainingBonusForAttribution = (remainingBonusForAttribution ?? 0) - bonusTokensUsed
						await tx.insert(clientTokenLedger).values({
							userId: debit.userId,
							workspaceSubOrgId,
							amountTokens: -debit.amountTokens,
							balanceAfterTokens: charged.availableTokens,
							entryType: debit.entryType satisfies ClientTokenLedgerEntryType,
							appointmentId,
							postpaidTokens: charged.postpaidTokens,
							metadata: {
								billing: "postpaid",
								debitedFromBalance: charged.debitedFromBalance,
								postpaidTokens: charged.postpaidTokens,
								postpaidUnbilledAfter: charged.postpaidUnbilledTokens,
								bonusTokensUsed,
								documentCount:
									debit.entryType === "session_documents" ? computed.documentCount : undefined,
								...redeemMetadata,
							},
							createdAt: now,
						})
						chargedAny = true
						chargedTokens += debit.amountTokens
						balanceUpdates.set(debit.userId, {
							availableTokens: charged.availableTokens,
							tokenDebt: charged.tokenDebt,
						})
						continue
					}

					const applied = await atomicApplySessionTokenDebit(tx, {
						userId: debit.userId,
						workspaceSubOrgId,
						chargeTokens: debit.amountTokens,
						now,
						apply: before =>
							applySessionTokenDebit({
								availableTokens: before.availableTokens,
								tokenDebt: before.tokenDebt,
								chargeTokens: debit.amountTokens,
							}),
					})

					const bonusTokensUsed = Math.min(
						remainingBonusForAttribution ?? 0,
						Math.max(0, applied.debitedFromBalance)
					)
					remainingBonusForAttribution = (remainingBonusForAttribution ?? 0) - bonusTokensUsed

					await tx.insert(clientTokenLedger).values({
						userId: debit.userId,
						workspaceSubOrgId,
						amountTokens: -debit.amountTokens,
						balanceAfterTokens: applied.availableTokens,
						entryType: debit.entryType satisfies ClientTokenLedgerEntryType,
						appointmentId,
						metadata: {
							debitedFromBalance: applied.debitedFromBalance,
							addedToDebt: applied.addedToDebt,
							tokenDebtAfter: applied.tokenDebt,
							bonusTokensUsed,
							documentCount:
								debit.entryType === "session_documents" ? computed.documentCount : undefined,
							...redeemMetadata,
						},
						createdAt: now,
					})

					chargedAny = true
					chargedTokens += debit.amountTokens
					balanceUpdates.set(debit.userId, {
						availableTokens: applied.availableTokens,
						tokenDebt: applied.tokenDebt,
					})
				}
			})
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			if (msg.includes("client_token_ledger_appt_user_type_uidx") || msg.includes("unique")) {
				return {
					charged: false,
					totalTokens: computed.summary.totalTokens,
					...(await this.loadWalletState(
						row.enpUserId,
						await this.resolveWorkspaceForAppointment(appointmentId, row.enpUserId)
					)),
				}
			}
			throw e
		}

		for (const [userId, bal] of balanceUpdates) {
			if (postpaid && userId === row.enpUserId) {
				await this.emitWalletBalance(userId, workspaceSubOrgId, { appointmentId })
				continue
			}
			this.emitBalance(userId, bal.availableTokens, bal.tokenDebt, { appointmentId })
		}
		if (redeem) void this.syncWalletWithBilleroo(row.enpUserId, workspaceSubOrgId, { fresh: true })

		const enpWallet =
			balanceUpdates.get(row.enpUserId) ??
			(await this.loadWalletState(
				row.enpUserId,
				await this.resolveWorkspaceForAppointment(appointmentId, row.enpUserId)
			))
		return {
			charged: chargedAny,
			totalTokens: chargedTokens,
			availableTokens: enpWallet.availableTokens,
			tokenDebt: enpWallet.tokenDebt,
		}
	}

	/**
	 * Read the current remote/hybrid meeting timer. When `confirmExtension` is set, the
	 * ENP adds another time block. REN: +30 min / ₱50 / 1 Qredit. Consultation: quoted
	 * duration / full quote fee / proportional Qredits. A positive fee waits for Payment
	 * tab confirmation; a ₱0 quote grants immediately. Not in-person.
	 */
	async syncMeetingTimeBlocks(
		appointmentId: string,
		opts?: { confirmExtension?: boolean }
	): Promise<{
		charged: boolean
		blocksChargedTotal: number
		blocksJustCharged: number
		tokensCharged: number
		meetingEndsAt: string | null
		nextBlockWillChargeTokens: number
		message: string | null
		availableTokens: number
		tokenDebt: number
		sessionRoomId: string | null
		payer?: "client" | "enp"
		addedMinutes?: number
		clientFeePhp?: number
	}> {
		const [row] = await db
			.select({
				enpUserId: appointments.enpUserId,
				clientUserId: appointments.clientUserId,
				status: appointments.status,
				sessionMode: appointments.sessionMode,
				appointmentPurpose: appointments.appointmentPurpose,
				durationMinutes: appointments.durationMinutes,
				clientIsInPhilippines: appointments.clientIsInPhilippines,
				qreditTimeMultiplier: appointments.qreditTimeMultiplier,
				roomId: sessionRooms.id,
				endedAt: sessionRooms.endedAt,
				meetingEndsAt: sessionRooms.meetingEndsAt,
				timeBlocksCharged: sessionRooms.timeBlocksCharged,
				extensionRequestedAt: sessionRooms.extensionRequestedAt,
			})
			.from(appointments)
			.leftJoin(sessionRooms, eq(sessionRooms.appointmentId, appointments.id))
			.where(eq(appointments.id, appointmentId))
			.limit(1)

		const wallet = row?.enpUserId
			? await this.loadWalletState(
					row.enpUserId,
					await this.resolveWorkspaceForAppointment(appointmentId, row.enpUserId)
				)
			: { availableTokens: 0, tokenDebt: 0 }

		if (!opts?.confirmExtension) {
			return {
				charged: false,
				blocksChargedTotal: row?.timeBlocksCharged ?? 0,
				blocksJustCharged: 0,
				tokensCharged: 0,
				meetingEndsAt: row?.meetingEndsAt?.toISOString() ?? null,
				nextBlockWillChargeTokens: 0,
				message: null,
				...wallet,
				sessionRoomId: row?.roomId ?? null,
			}
		}

		if (!row?.roomId || !row.enpUserId) {
			throw new ORPCError("NOT_FOUND", { message: "This meeting has no live room" })
		}
		if (row.status !== "in_session" || row.endedAt) {
			throw new ORPCError("BAD_REQUEST", { message: "This meeting is no longer in session" })
		}
		if (row.sessionMode === "in_person") {
			throw new ORPCError("PRECONDITION_FAILED", {
				message: "Extra meeting time applies to remote and hybrid sessions only",
			})
		}
		if (!row.meetingEndsAt) {
			throw new ORPCError("BAD_REQUEST", { message: "This meeting has no end time yet" })
		}

		const sessionFeePhp = await resolveMeetingSessionFeeTotal(appointmentId)
		const isConsultation = (row.appointmentPurpose ?? "notarization") === "consultation"
		const isInPhilippines =
			isConsultation
				? typeof row.clientIsInPhilippines === "boolean"
					? row.clientIsInPhilippines
					: row.clientUserId
						? await resolveClientIsInPhilippinesFromUploadAudit(row.clientUserId)
						: null
				: null
		const timeMultiplier = resolveQreditTimeMultiplier(row.qreditTimeMultiplier)
		const policy = resolveMeetingTimeExtensionPolicy({
			appointmentPurpose: row.appointmentPurpose,
			durationMinutes: row.durationMinutes,
			sessionFeePhp,
			isInPhilippines,
			timeMultiplier,
		})
		return this.startRenMeetingExtension({
			appointmentId,
			roomId: row.roomId,
			meetingEndsAt: row.meetingEndsAt,
			timeBlocksCharged: row.timeBlocksCharged ?? 0,
			extensionAlreadyRequested: Boolean(row.extensionRequestedAt),
			policy,
			wallet,
		})
	}

	/**
	 * Ask for another time block. A ₱0 quote grants immediately (Qredits only).
	 * A positive fee only sets `extensionRequestedAt` — the clock moves after
	 * payment is confirmed (cash/external intent or cash/billed Record).
	 */
	private async startRenMeetingExtension(input: {
		appointmentId: string
		roomId: string
		meetingEndsAt: Date
		timeBlocksCharged: number
		extensionAlreadyRequested: boolean
		policy: MeetingTimeExtensionPolicy
		wallet: { availableTokens: number; tokenDebt: number }
	}): Promise<{
		charged: boolean
		blocksChargedTotal: number
		blocksJustCharged: number
		tokensCharged: number
		meetingEndsAt: string | null
		nextBlockWillChargeTokens: number
		message: string | null
		availableTokens: number
		tokenDebt: number
		sessionRoomId: string | null
		payer?: "client" | "enp"
		addedMinutes?: number
		clientFeePhp?: number
	}> {
		const { policy } = input
		const waitForClientPayment = policy.extensionPhp > 0
		const durationPhrase = formatExtensionBlockDurationPhrase(policy.blockMinutes)
		const qreditPhrase = policy.tokens === 1 ? "1 Qredit" : `${policy.tokens} Qredits`

		if (!input.extensionAlreadyRequested) {
			const nowMs = Date.now()
			const endsMs = input.meetingEndsAt.getTime()
			if (!renMeetingExtensionOfferOpen({ nowMs, meetingEndsAtMs: endsMs })) {
				throw new ORPCError("BAD_REQUEST", {
					message: "This block has already ended and can no longer be extended",
				})
			}

			const now = new Date()
			await db
				.update(sessionRooms)
				.set({ extensionRequestedAt: now, updatedAt: now })
				.where(
					and(
						eq(sessionRooms.id, input.roomId),
						isNull(sessionRooms.extensionRequestedAt),
						isNull(sessionRooms.endedAt)
					)
				)
		}

		if (waitForClientPayment) {
			return {
				charged: false,
				blocksChargedTotal: input.timeBlocksCharged,
				blocksJustCharged: 0,
				tokensCharged: 0,
				meetingEndsAt: input.meetingEndsAt.toISOString(),
				nextBlockWillChargeTokens: policy.tokens,
				message: `Extra ${durationPhrase} ${durationPhrase.endsWith("s") ? "are" : "is"} ready. ${durationPhrase.endsWith("s") ? "They start" : "It starts"} after ₱${policy.extensionPhp} is confirmed on the Payment tab.`,
				...input.wallet,
				sessionRoomId: input.roomId,
			}
		}

		try {
			const granted = await this.grantPendingRenMeetingExtension(input.appointmentId, {
				policy,
			})
			if (granted) {
				return {
					charged: true,
					blocksChargedTotal: granted.blocksChargedTotal,
					blocksJustCharged: 1,
					tokensCharged: granted.tokensCharged,
					meetingEndsAt: granted.meetingEndsAt,
					nextBlockWillChargeTokens: policy.tokens,
					message: granted.message,
					availableTokens: granted.availableTokens,
					tokenDebt: granted.tokenDebt,
					sessionRoomId: granted.sessionRoomId,
					payer: granted.payer,
					addedMinutes: granted.addedMinutes,
					clientFeePhp: granted.clientFeePhp,
				}
			}

			const [fresh] = await db
				.select({
					meetingEndsAt: sessionRooms.meetingEndsAt,
					timeBlocksCharged: sessionRooms.timeBlocksCharged,
				})
				.from(sessionRooms)
				.where(eq(sessionRooms.id, input.roomId))
				.limit(1)
			const blocksChargedTotal = fresh?.timeBlocksCharged ?? input.timeBlocksCharged
			const blocksJustCharged = Math.max(0, blocksChargedTotal - input.timeBlocksCharged)
			if (blocksJustCharged === 0) {
				await this.cancelPendingRenMeetingExtension(input.appointmentId)
			}
			return {
				charged: blocksJustCharged > 0,
				blocksChargedTotal,
				blocksJustCharged,
				tokensCharged: blocksJustCharged > 0 ? policy.tokens : 0,
				meetingEndsAt: fresh?.meetingEndsAt?.toISOString() ?? input.meetingEndsAt.toISOString(),
				nextBlockWillChargeTokens: policy.tokens,
				message:
					blocksJustCharged > 0
						? `Added ${durationPhrase}. ${qreditPhrase} ${policy.tokens === 1 ? "was" : "were"} charged.`
						: null,
				...input.wallet,
				sessionRoomId: input.roomId,
			}
		} catch (error) {
			await this.cancelPendingRenMeetingExtension(input.appointmentId)
			throw error
		}
	}

	/**
	 * Start a requested time block and charge Qredits. A positive quote records
	 * `extensionPhp` for audit; that amount is not collected in the meeting.
	 * A ₱0 quote passes `extensionPhp: 0`. Returns null when nothing is waiting.
	 */
	async grantPendingRenMeetingExtension(
		appointmentId: string,
		opts?: { extensionPhp?: number; policy?: MeetingTimeExtensionPolicy }
	): Promise<{
		meetingEndsAt: string
		blocksChargedTotal: number
		tokensCharged: number
		availableTokens: number
		tokenDebt: number
		sessionRoomId: string
		message: string
		payer: "client" | "enp"
		addedMinutes: number
		clientFeePhp: number
		blocksJustCharged: number
	} | null> {
		const [row] = await db
			.select({
				enpUserId: appointments.enpUserId,
				appointmentPurpose: appointments.appointmentPurpose,
				durationMinutes: appointments.durationMinutes,
				roomId: sessionRooms.id,
				endedAt: sessionRooms.endedAt,
				meetingEndsAt: sessionRooms.meetingEndsAt,
				timeBlocksCharged: sessionRooms.timeBlocksCharged,
				extensionRequestedAt: sessionRooms.extensionRequestedAt,
			})
			.from(appointments)
			.innerJoin(sessionRooms, eq(sessionRooms.appointmentId, appointments.id))
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (!row?.extensionRequestedAt || row.endedAt || !row.enpUserId) return null

		const sessionFeePhp = await resolveMeetingSessionFeeTotal(appointmentId)
		const policy =
			opts?.policy ??
			resolveMeetingTimeExtensionPolicy({
				appointmentPurpose: row.appointmentPurpose,
				durationMinutes: row.durationMinutes,
				sessionFeePhp,
			})
		const extensionPhp = Math.max(0, Math.floor(opts?.extensionPhp ?? policy.extensionPhp))
		const tokens = Math.max(1, Math.floor(policy.tokens))
		const durationPhrase = formatExtensionBlockDurationPhrase(policy.blockMinutes)
		const qreditPhrase = tokens === 1 ? "1 Qredit" : `${tokens} Qredits`
		const qreditVerb = tokens === 1 ? "was" : "were"

		const workspaceSubOrgId = await this.resolveWorkspaceForAppointment(
			appointmentId,
			row.enpUserId
		)
		const blocksCharged = row.timeBlocksCharged ?? 0
		const nextBlocks = blocksCharged + 1
		const clockAlreadyApplied = renExtensionClockAlreadyApplied({
			extensionRequestedAtMs: row.extensionRequestedAt.getTime(),
			meetingEndsAtMs: row.meetingEndsAt?.getTime() ?? Date.now(),
			blockMs: policy.blockMs,
		})
		const plan = await this.prepareEnpSpend({
			userId: row.enpUserId,
			workspaceSubOrgId,
			tokens,
			referenceId: `${appointmentId}:time:${nextBlocks}`,
			entryType: "session_time",
		})

		const extended = await db.transaction(async tx => {
			const now = new Date()
			const [locked] = await tx
				.select({
					extensionRequestedAt: sessionRooms.extensionRequestedAt,
					endedAt: sessionRooms.endedAt,
					timeBlocksCharged: sessionRooms.timeBlocksCharged,
					meetingEndsAt: sessionRooms.meetingEndsAt,
				})
				.from(sessionRooms)
				.where(eq(sessionRooms.id, row.roomId))
				.for("update")
				.limit(1)
			if (!locked?.extensionRequestedAt || locked.endedAt) return null
			const lockedBlocks = locked.timeBlocksCharged ?? 0
			if (lockedBlocks + 1 !== nextBlocks) {
				throw new ORPCError("CONFLICT", {
					message: "Meeting time changed while the payment was confirming. Try again.",
				})
			}
			const [openRequest] = await tx
				.select({
					id: meetingExtensionRequests.id,
					openedAtBlock: meetingExtensionRequests.openedAtBlock,
				})
				.from(meetingExtensionRequests)
				.where(
					and(
						eq(meetingExtensionRequests.appointmentId, appointmentId),
						eq(meetingExtensionRequests.kind, "client_request"),
						eq(meetingExtensionRequests.status, "approved"),
						isNull(meetingExtensionRequests.blockNumber)
					)
				)
				.for("update")
				.limit(1)
			if (
				openRequest?.openedAtBlock !== null &&
				openRequest?.openedAtBlock !== undefined &&
				openRequest.openedAtBlock !== lockedBlocks
			) {
				throw new ORPCError("CONFLICT", {
					message: "This payment does not match the open extension block.",
				})
			}
			const applied = await this.applyEnpSpendTx(tx, plan, {
				userId: row.enpUserId,
				workspaceSubOrgId,
				tokens,
				now,
			})
			if (!applied) {
				throw new ORPCError("BAD_REQUEST", {
					message: plan.postpaid
						? `Adding ${durationPhrase} would pass your postpaid Qredit limit. Buy Qredits or pay your open statement, then try again.`
						: `You need at least ${tokens} Qredit${tokens === 1 ? "" : "s"} to add ${durationPhrase}. Increase Qredits, then try again.`,
				})
			}

			const endsMs = locked.meetingEndsAt?.getTime() ?? now.getTime()
			const nextEnds = clockAlreadyApplied
				? new Date(endsMs)
				: new Date(Math.max(now.getTime(), endsMs) + policy.blockMs)
			const [updated] = await tx
				.update(sessionRooms)
				.set({
					timeBlocksCharged: nextBlocks,
					meetingEndsAt: nextEnds,
					extensionRequestedAt: null,
					updatedAt: now,
				})
				.where(
					and(
						eq(sessionRooms.id, row.roomId),
						eq(sessionRooms.timeBlocksCharged, blocksCharged),
						isNotNull(sessionRooms.extensionRequestedAt),
						isNull(sessionRooms.endedAt)
					)
				)
				.returning({ id: sessionRooms.id, meetingEndsAt: sessionRooms.meetingEndsAt })
			if (!updated?.meetingEndsAt) {
				throw new ORPCError("CONFLICT", {
					message: "Meeting time changed while the payment was confirming. Try again.",
				})
			}
			if (openRequest) {
				const [linked] = await tx
					.update(meetingExtensionRequests)
					.set({
						status: "granted",
						terminalOutcome: "granted",
						qredits: tokens,
						blockNumber: nextBlocks,
						updatedAt: now,
					})
					.where(
						and(
							eq(meetingExtensionRequests.id, openRequest.id),
							eq(meetingExtensionRequests.status, "approved"),
							isNull(meetingExtensionRequests.blockNumber)
						)
					)
					.returning({ id: meetingExtensionRequests.id })
				if (!linked) {
					throw new ORPCError("CONFLICT", {
						message: "This extension was already granted.",
					})
				}
				await tx.insert(meetingExtensionEvents).values({
					requestId: linked.id,
					appointmentId,
					eventType: "granted",
					actorUserId: row.enpUserId,
					clientPhp: extensionPhp,
					qredits: tokens,
					blockNumber: nextBlocks,
					createdAt: now,
				})
			}

			await tx.insert(clientTokenLedger).values({
				userId: row.enpUserId,
				workspaceSubOrgId,
				amountTokens: -tokens,
				balanceAfterTokens: applied.availableTokens,
				entryType: "session_time" satisfies ClientTokenLedgerEntryType,
				appointmentId,
				postpaidTokens: applied.postpaidTokens,
				metadata: {
					reason: "ren_meeting_time_extension",
					block: nextBlocks,
					extensionPhp,
					blockMinutes: policy.blockMinutes,
					appointmentPurpose: policy.isConsultation ? "consultation" : "notarization",
					grantedAt: now.toISOString(),
					debitedFromBalance: applied.debitedFromBalance,
					tokenDebtAfter: applied.tokenDebt,
					bonusTokensUsed: plan.fromBonus,
					...(plan.postpaid ? { billing: "postpaid", postpaidTokens: applied.postpaidTokens } : {}),
					...billerooRedeemLedgerMetadata(plan.redeem),
				},
				createdAt: row.extensionRequestedAt ?? now,
			})

			return {
				meetingEndsAt: updated.meetingEndsAt,
				availableTokens: applied.availableTokens,
				tokenDebt: applied.tokenDebt,
			}
		})
		if (!extended) return null

		if (plan.postpaid) {
			await this.emitWalletBalance(row.enpUserId, workspaceSubOrgId, {
				reason: "ren_meeting_time_extension",
				appointmentId,
			})
		} else {
			this.emitBalance(row.enpUserId, extended.availableTokens, extended.tokenDebt, {
				reason: "ren_meeting_time_extension",
				appointmentId,
			})
		}
		if (plan.redeem) {
			void this.syncWalletWithBilleroo(row.enpUserId, workspaceSubOrgId, { fresh: true })
		}

		const payer = "client" as const
		return {
			meetingEndsAt: extended.meetingEndsAt.toISOString(),
			blocksChargedTotal: nextBlocks,
			tokensCharged: tokens,
			availableTokens: extended.availableTokens,
			tokenDebt: extended.tokenDebt,
			sessionRoomId: row.roomId,
			payer,
			addedMinutes: policy.blockMinutes,
			clientFeePhp: extensionPhp,
			blocksJustCharged: 1,
			message: clockAlreadyApplied
				? extensionPhp > 0
					? `₱${extensionPhp} confirmed for the extra ${durationPhrase}, and ${qreditPhrase} ${qreditVerb} charged.`
					: `${qreditPhrase} ${qreditVerb} charged for the extra ${durationPhrase}.`
				: extensionPhp > 0
					? `Added ${durationPhrase}. ₱${extensionPhp} confirmed, and ${qreditPhrase} ${qreditVerb} charged.`
					: `Added ${durationPhrase}. ${qreditPhrase} ${qreditVerb} charged.`,
		}
	}

	/**
	 * ENP-fault grant. The client is charged ₱0. One ENP Qredit is debited when the
	 * clock moves. Does not set `extension_requested_at` and does not open a payment.
	 * The same idempotency key returns the original grant and does not debit again.
	 */
	async grantEnpFaultMeetingExtension(input: {
		appointmentId: string
		actorUserId: string
		reason: string
		idempotencyKey: string
		/** Used when switching from an unpaid Client-pays wait after seal. */
		allowWhenNotarizationComplete?: boolean
	}): Promise<{
		replayed: boolean
		charged: boolean
		blocksChargedTotal: number
		blocksJustCharged: number
		tokensCharged: number
		meetingEndsAt: string | null
		nextBlockWillChargeTokens: number
		message: string | null
		availableTokens: number
		tokenDebt: number
		sessionRoomId: string | null
	}> {
		const loaded = await this.loadEnpFaultMeeting(input.appointmentId)
		const decision = evaluateEnpFaultExtension({
			...loaded.evaluation,
			reason: input.reason,
			idempotencyKey: input.idempotencyKey,
			nowMs: Date.now(),
			allowWhenNotarizationComplete: input.allowWhenNotarizationComplete === true,
		})
		if (!decision.ok) throwEnpFaultBlock(decision)

		const existing = await this.findExtensionRequestByKey(
			input.appointmentId,
			decision.idempotencyKey
		)
		if (existing) {
			return this.replayEnpFaultGrant(existing, input.actorUserId, loaded.wallet)
		}

		const workspaceSubOrgId = await this.resolveWorkspaceForAppointment(
			input.appointmentId,
			loaded.enpUserId
		)
		const durationPhrase = formatExtensionBlockDurationPhrase(loaded.policy.blockMinutes)

		try {
			const granted = await db.transaction(async tx => {
				const [room] = await tx
					.select({
						id: sessionRooms.id,
						endedAt: sessionRooms.endedAt,
						meetingEndsAt: sessionRooms.meetingEndsAt,
						timeBlocksCharged: sessionRooms.timeBlocksCharged,
						extensionRequestedAt: sessionRooms.extensionRequestedAt,
					})
					.from(sessionRooms)
					.where(eq(sessionRooms.id, loaded.roomId))
					.for("update")
					.limit(1)
				if (!room) {
					throw new ORPCError("NOT_FOUND", { message: "This meeting has no live room" })
				}
				const documents = await this.loadRenNotarizationDocuments(input.appointmentId, tx)
				const [appointment] = await tx
					.select({ status: appointments.status })
					.from(appointments)
					.where(eq(appointments.id, input.appointmentId))
					.limit(1)
				const [pendingRequest] = await tx
					.select({ id: meetingExtensionRequests.id })
					.from(meetingExtensionRequests)
					.where(
						and(
							eq(meetingExtensionRequests.appointmentId, input.appointmentId),
							eq(meetingExtensionRequests.kind, "client_request"),
							eq(meetingExtensionRequests.status, "pending")
						)
					)
					.limit(1)
				const fresh = evaluateEnpFaultExtension({
					reason: decision.reason,
					idempotencyKey: decision.idempotencyKey,
					appointmentPurpose: loaded.appointmentPurpose,
					sessionMode: loaded.sessionMode,
					inSession: appointment?.status === "in_session" && !room.endedAt,
					meetingEndsAtMs: room.meetingEndsAt?.getTime() ?? null,
					nowMs: Date.now(),
					notarizationComplete: renSessionNotarizationComplete(documents),
					extensionAlreadyOpen: Boolean(room.extensionRequestedAt) || Boolean(pendingRequest),
					allowWhenNotarizationComplete: input.allowWhenNotarizationComplete === true,
				})
				if (!fresh.ok) throwEnpFaultBlock(fresh)

				const [keyed] = await tx
					.select({ id: meetingExtensionRequests.id })
					.from(meetingExtensionRequests)
					.where(
						and(
							eq(meetingExtensionRequests.appointmentId, input.appointmentId),
							eq(meetingExtensionRequests.idempotencyKey, fresh.idempotencyKey)
						)
					)
					.limit(1)
				if (keyed) return { replay: true as const }

				const now = new Date()
				const blocksCharged = room.timeBlocksCharged ?? 0
				const nextBlocks = blocksCharged + 1
				const plan = await this.prepareEnpSpend(
					{
						userId: loaded.enpUserId,
						workspaceSubOrgId,
						tokens: fresh.qredits,
						referenceId: `${input.appointmentId}:time:${nextBlocks}`,
						entryType: "session_time",
					},
					tx
				)
				const endsMs = room.meetingEndsAt?.getTime() ?? now.getTime()
				const nextEnds = new Date(Math.max(now.getTime(), endsMs) + loaded.policy.blockMs)
				const [faultRequest] = await tx
					.insert(meetingExtensionRequests)
					.values({
						appointmentId: input.appointmentId,
						sessionRoomId: room.id,
						kind: "enp_fault",
						status: "granted",
						requestedByUserId: input.actorUserId,
						requestedAt: now,
						approvedByUserId: input.actorUserId,
						approvedAt: now,
						terminalOutcome: "granted",
						openedAtBlock: blocksCharged,
						reason: fresh.reason,
						clientPhp: fresh.clientPhp,
						qredits: fresh.qredits,
						idempotencyKey: fresh.idempotencyKey,
						blockNumber: nextBlocks,
						createdAt: now,
						updatedAt: now,
					})
					.returning({ id: meetingExtensionRequests.id })
				if (!faultRequest) {
					throw new ORPCError("CONFLICT", {
						message: "Could not record the ENP-covered extension.",
					})
				}
				await tx.insert(meetingExtensionEvents).values({
					requestId: faultRequest.id,
					appointmentId: input.appointmentId,
					eventType: "granted",
					actorUserId: input.actorUserId,
					clientPhp: 0,
					qredits: fresh.qredits,
					blockNumber: nextBlocks,
					reason: fresh.reason,
					createdAt: now,
				})
				const applied = await this.applyEnpSpendTx(tx, plan, {
					userId: loaded.enpUserId,
					workspaceSubOrgId,
					tokens: fresh.qredits,
					now,
				})
				if (!applied) {
					throw new ORPCError("BAD_REQUEST", {
						message: plan.postpaid
							? `Adding ${durationPhrase} would pass your postpaid Qredit limit. Buy Qredits or pay your open statement, then try again.`
							: `You need at least ${fresh.qredits} Qredit to add ${durationPhrase}. Increase Qredits, then try again.`,
					})
				}
				const [updated] = await tx
					.update(sessionRooms)
					.set({
						timeBlocksCharged: nextBlocks,
						meetingEndsAt: nextEnds,
						updatedAt: now,
					})
					.where(
						and(
							eq(sessionRooms.id, room.id),
							eq(sessionRooms.timeBlocksCharged, blocksCharged),
							isNull(sessionRooms.extensionRequestedAt),
							isNull(sessionRooms.endedAt)
						)
					)
					.returning({ id: sessionRooms.id, meetingEndsAt: sessionRooms.meetingEndsAt })
				if (!updated?.meetingEndsAt) {
					throw new ORPCError("CONFLICT", {
						message: "Meeting time changed while the extension was confirming. Try again.",
					})
				}

				await tx.insert(clientTokenLedger).values({
					userId: loaded.enpUserId,
					workspaceSubOrgId,
					amountTokens: -fresh.qredits,
					balanceAfterTokens: applied.availableTokens,
					entryType: "session_time" satisfies ClientTokenLedgerEntryType,
					appointmentId: input.appointmentId,
					postpaidTokens: applied.postpaidTokens,
					metadata: {
						reason: "ren_meeting_time_extension",
						payer: "enp",
						responsibility: "enp_qredit",
						faultReason: fresh.reason,
						block: nextBlocks,
						extensionPhp: fresh.extensionPhpMetadata,
						blockMinutes: loaded.policy.blockMinutes,
						appointmentPurpose: "notarization",
						grantedAt: now.toISOString(),
						debitedFromBalance: applied.debitedFromBalance,
						tokenDebtAfter: applied.tokenDebt,
						bonusTokensUsed: plan.fromBonus,
						...(plan.postpaid
							? { billing: "postpaid", postpaidTokens: applied.postpaidTokens }
							: {}),
						...billerooRedeemLedgerMetadata(plan.redeem),
					},
					createdAt: now,
				})

				return {
					replay: false as const,
					plan,
					meetingEndsAt: updated.meetingEndsAt.toISOString(),
					blocksChargedTotal: nextBlocks,
					availableTokens: applied.availableTokens,
					tokenDebt: applied.tokenDebt,
					sessionRoomId: room.id,
				}
			})
			if (granted.replay) {
				const raced = await this.findExtensionRequestByKey(
					input.appointmentId,
					decision.idempotencyKey
				)
				if (!raced) {
					throw new ORPCError("CONFLICT", { message: "This extension key was already used." })
				}
				return this.replayEnpFaultGrant(raced, input.actorUserId, loaded.wallet)
			}
			const plan = granted.plan

			if (plan.postpaid) {
				await this.emitWalletBalance(loaded.enpUserId, workspaceSubOrgId, {
					reason: "ren_meeting_time_extension",
					appointmentId: input.appointmentId,
				})
			} else {
				this.emitBalance(loaded.enpUserId, granted.availableTokens, granted.tokenDebt, {
					reason: "ren_meeting_time_extension",
					appointmentId: input.appointmentId,
				})
			}
			if (plan.redeem) {
				void this.syncWalletWithBilleroo(loaded.enpUserId, workspaceSubOrgId, { fresh: true })
			}

			return {
				replayed: false,
				charged: true,
				blocksChargedTotal: granted.blocksChargedTotal,
				blocksJustCharged: 1,
				tokensCharged: decision.qredits,
				meetingEndsAt: granted.meetingEndsAt,
				nextBlockWillChargeTokens: decision.qredits,
				message: `Added ${durationPhrase}. 1 Qredit was charged. The client is not charged for this block.`,
				availableTokens: granted.availableTokens,
				tokenDebt: granted.tokenDebt,
				sessionRoomId: granted.sessionRoomId,
			}
		} catch (error) {
			if (!isUniqueViolation(error)) throw error
			const raced = await this.findExtensionRequestByKey(
				input.appointmentId,
				decision.idempotencyKey
			)
			if (!raced) throw error
			return this.replayEnpFaultGrant(raced, input.actorUserId, loaded.wallet)
		}
	}

	private async loadEnpFaultMeeting(appointmentId: string): Promise<{
		enpUserId: string
		roomId: string
		status: string
		appointmentPurpose: string | null
		sessionMode: string | null
		timeBlocksCharged: number
		policy: MeetingTimeExtensionPolicy
		wallet: { availableTokens: number; tokenDebt: number }
		evaluation: {
			appointmentPurpose: string | null
			sessionMode: string | null
			inSession: boolean
			meetingEndsAtMs: number | null
			notarizationComplete: boolean
			extensionAlreadyOpen: boolean
		}
	}> {
		const [row] = await db
			.select({
				enpUserId: appointments.enpUserId,
				status: appointments.status,
				sessionMode: appointments.sessionMode,
				appointmentPurpose: appointments.appointmentPurpose,
				durationMinutes: appointments.durationMinutes,
				roomId: sessionRooms.id,
				endedAt: sessionRooms.endedAt,
				meetingEndsAt: sessionRooms.meetingEndsAt,
				timeBlocksCharged: sessionRooms.timeBlocksCharged,
				extensionRequestedAt: sessionRooms.extensionRequestedAt,
			})
			.from(appointments)
			.leftJoin(sessionRooms, eq(sessionRooms.appointmentId, appointments.id))
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (!row?.roomId || !row.enpUserId) {
			throw new ORPCError("NOT_FOUND", { message: "This meeting has no live room" })
		}
		const [documents, pendingRequest, sessionFeePhp] = await Promise.all([
			this.loadRenNotarizationDocuments(appointmentId),
			db
				.select({ id: meetingExtensionRequests.id })
				.from(meetingExtensionRequests)
				.where(
					and(
						eq(meetingExtensionRequests.appointmentId, appointmentId),
						eq(meetingExtensionRequests.kind, "client_request"),
						eq(meetingExtensionRequests.status, "pending")
					)
				)
				.limit(1),
			resolveMeetingSessionFeeTotal(appointmentId),
		])
		const policy = resolveMeetingTimeExtensionPolicy({
			appointmentPurpose: row.appointmentPurpose,
			durationMinutes: row.durationMinutes,
			sessionFeePhp,
		})
		const wallet = await this.loadWalletState(
			row.enpUserId,
			await this.resolveWorkspaceForAppointment(appointmentId, row.enpUserId)
		)
		return {
			enpUserId: row.enpUserId,
			roomId: row.roomId,
			status: row.status,
			appointmentPurpose: row.appointmentPurpose,
			sessionMode: row.sessionMode,
			timeBlocksCharged: row.timeBlocksCharged ?? 0,
			policy,
			wallet,
			evaluation: {
				appointmentPurpose: row.appointmentPurpose,
				sessionMode: row.sessionMode,
				inSession: row.status === "in_session" && !row.endedAt,
				meetingEndsAtMs: row.meetingEndsAt?.getTime() ?? null,
				notarizationComplete: renSessionNotarizationComplete(documents),
				extensionAlreadyOpen: Boolean(row.extensionRequestedAt) || pendingRequest.length > 0,
			},
		}
	}

	private async loadRenNotarizationDocuments(
		appointmentId: string,
		tx: DbTx | typeof db = db
	): Promise<RenNotarizationDocument[]> {
		const documents = await tx
			.select({ fileObjectId: appointmentDocuments.fileObjectId })
			.from(appointmentDocuments)
			.where(eq(appointmentDocuments.appointmentId, appointmentId))
		if (documents.length === 0) return []
		const signatures = await tx
			.select({
				documentFileObjectId: meetingSignatureRequests.documentFileObjectId,
				signerRole: meetingSignatureRequests.signerRole,
				status: meetingSignatureRequests.status,
			})
			.from(meetingSignatureRequests)
			.where(
				and(
					eq(meetingSignatureRequests.appointmentId, appointmentId),
					inArray(
						meetingSignatureRequests.documentFileObjectId,
						documents.map(document => document.fileObjectId)
					)
				)
			)
		return documents.map(document => ({
			fileObjectId: document.fileObjectId,
			signatures: signatures
				.filter(row => row.documentFileObjectId === document.fileObjectId)
				.map(row => ({ signerRole: row.signerRole, status: row.status })),
		}))
	}

	private async findExtensionRequestByKey(appointmentId: string, idempotencyKey: string) {
		const [row] = await db
			.select({
				kind: meetingExtensionRequests.kind,
				requestedByUserId: meetingExtensionRequests.requestedByUserId,
				sessionRoomId: meetingExtensionRequests.sessionRoomId,
			})
			.from(meetingExtensionRequests)
			.where(
				and(
					eq(meetingExtensionRequests.appointmentId, appointmentId),
					eq(meetingExtensionRequests.idempotencyKey, idempotencyKey)
				)
			)
			.limit(1)
		return row ?? null
	}

	private async replayEnpFaultGrant(
		existing: { kind: string; requestedByUserId: string; sessionRoomId: string },
		actorUserId: string,
		wallet: { availableTokens: number; tokenDebt: number }
	) {
		if (existing.requestedByUserId !== actorUserId) {
			throw new ORPCError("FORBIDDEN", {
				message: "This extension key belongs to another participant.",
			})
		}
		if (existing.kind !== "enp_fault") {
			throw new ORPCError("CONFLICT", {
				message: "This extension key was already used.",
			})
		}
		const [room] = await db
			.select({
				meetingEndsAt: sessionRooms.meetingEndsAt,
				timeBlocksCharged: sessionRooms.timeBlocksCharged,
			})
			.from(sessionRooms)
			.where(eq(sessionRooms.id, existing.sessionRoomId))
			.limit(1)
		return {
			replayed: true,
			charged: false,
			blocksChargedTotal: room?.timeBlocksCharged ?? 0,
			blocksJustCharged: 0,
			tokensCharged: 0,
			meetingEndsAt: room?.meetingEndsAt?.toISOString() ?? null,
			nextBlockWillChargeTokens: 1,
			message: null,
			availableTokens: wallet.availableTokens,
			tokenDebt: wallet.tokenDebt,
			sessionRoomId: existing.sessionRoomId,
		}
	}

	async readUnfinishedExtensionChoice(appointmentId: string): Promise<{
		choiceRequired: boolean
		canRequest: boolean
		canDecide: boolean
		holdsAutomaticEnd: boolean
		requestStatus: "none" | "pending" | "approved" | "rejected" | "granted" | "session_ended"
		clientFeePhp: number | null
		blockMinutes: number | null
	}> {
		const state = await this.loadUnfinishedExtensionChoice(appointmentId)
		return {
			choiceRequired: state.choiceRequired,
			canRequest: state.canRequest,
			canDecide: state.canDecide,
			holdsAutomaticEnd: state.holdsAutomaticEnd,
			requestStatus: state.requestStatus,
			clientFeePhp: state.clientFeePhp,
			blockMinutes: state.blockMinutes,
		}
	}

	/**
	 * ENP chooses Extend at timer zero while notarization is unfinished.
	 * A positive quote only opens the existing client-payment wait. The clock and
	 * the Qredit move after that payment is confirmed. A ₱0 quote grants now.
	 */
	async approveUnfinishedClientExtension(input: {
		appointmentId: string
		actorUserId: string
	}): Promise<{
		replayed: boolean
		charged: boolean
		waitingForPayment: boolean
		clientFeePhp: number
		blocksChargedTotal: number
		blocksJustCharged: number
		tokensCharged: number
		meetingEndsAt: string | null
		message: string | null
		sessionRoomId: string | null
	}> {
		const state = await this.loadUnfinishedExtensionChoice(input.appointmentId)
		const pendingRequestId = state.pendingRequestId
		const roomId = state.roomId
		if (state.extensionPaymentWaitOpen && roomId) {
			if (pendingRequestId) {
				await this.linkPendingRequestToOpenPaymentWait({
					appointmentId: input.appointmentId,
					actorUserId: input.actorUserId,
					pendingRequestId,
					clientPhp: state.clientFeePhp,
					timeBlocksCharged: state.timeBlocksCharged,
				})
			}
			return this.replayUnfinishedExtensionApproval(input.appointmentId, state.sessionRoomId)
		}
		if (!state.canDecide || !pendingRequestId || !roomId) {
			throw new ORPCError("PRECONDITION_FAILED", {
				message: state.notarizationComplete
					? "This session's documents are already notarized. End the session instead."
					: "There is no unfinished-document extension choice to make.",
			})
		}
		const plan = planTimerZeroExtend(state.clientFeePhp)
		const durationPhrase = formatExtensionBlockDurationPhrase(state.blockMinutes)
		if (!plan.usesExistingPaymentWait) {
			return this.commitFreeQuoteClientExtension({
				appointmentId: input.appointmentId,
				actorUserId: input.actorUserId,
				pendingRequestId,
				roomId,
				policy: state.policy,
			})
		}
		const now = new Date()
		const approved = await db.transaction(async tx => {
			const [room] = await tx
				.update(sessionRooms)
				.set({ extensionRequestedAt: now, updatedAt: now })
				.where(
					and(
						eq(sessionRooms.id, roomId),
						isNull(sessionRooms.extensionRequestedAt),
						isNull(sessionRooms.endedAt)
					)
				)
				.returning({ id: sessionRooms.id, meetingEndsAt: sessionRooms.meetingEndsAt })
			if (!room) return null
			const [request] = await tx
				.update(meetingExtensionRequests)
				.set({
					status: "approved",
					approvedByUserId: input.actorUserId,
					approvedAt: now,
					openedAtBlock: state.timeBlocksCharged,
					clientPhp: plan.clientPhp,
					qredits: 0,
					updatedAt: now,
				})
				.where(
					and(
						eq(meetingExtensionRequests.id, pendingRequestId),
						eq(meetingExtensionRequests.status, "pending")
					)
				)
				.returning({ id: meetingExtensionRequests.id })
			if (!request) {
				throw new ORPCError("CONFLICT", {
					message: "This extension choice was already made.",
				})
			}
			await tx.insert(meetingExtensionEvents).values({
				requestId: request.id,
				appointmentId: input.appointmentId,
				eventType: "approved",
				actorUserId: input.actorUserId,
				clientPhp: plan.clientPhp,
				qredits: 0,
				blockNumber: null,
				createdAt: now,
			})
			return request
		})
		if (!approved) {
			await this.linkPendingRequestToOpenPaymentWait({
				appointmentId: input.appointmentId,
				actorUserId: input.actorUserId,
				pendingRequestId,
				clientPhp: plan.clientPhp,
				timeBlocksCharged: state.timeBlocksCharged,
			})
			return this.replayUnfinishedExtensionApproval(input.appointmentId, state.sessionRoomId)
		}

		return {
			replayed: false,
			charged: false,
			waitingForPayment: true,
			clientFeePhp: plan.clientPhp,
			blocksChargedTotal: state.timeBlocksCharged,
			blocksJustCharged: 0,
			tokensCharged: 0,
			meetingEndsAt: state.meetingEndsAt,
			message: `The extra ${durationPhrase} start after ₱${plan.clientPhp} is confirmed on the Payment tab.`,
			sessionRoomId: state.sessionRoomId,
		}
	}

	/**
	 * A ₱0 quote grants in the same transaction as the approval. A failed Qredit
	 * debit rolls the approval and the payment-wait flag back with it.
	 */
	private async commitFreeQuoteClientExtension(input: {
		appointmentId: string
		actorUserId: string
		pendingRequestId: string
		roomId: string
		policy: MeetingTimeExtensionPolicy
	}): Promise<{
		replayed: boolean
		charged: boolean
		waitingForPayment: boolean
		clientFeePhp: number
		blocksChargedTotal: number
		blocksJustCharged: number
		tokensCharged: number
		meetingEndsAt: string | null
		message: string | null
		sessionRoomId: string | null
	}> {
		const tokens = Math.max(1, Math.floor(input.policy.tokens))
		const workspaceSubOrgId = await this.resolveWorkspaceForAppointment(
			input.appointmentId,
			input.actorUserId
		)
		const durationPhrase = formatExtensionBlockDurationPhrase(input.policy.blockMinutes)
		const granted = await db.transaction(async tx => {
			const [room] = await tx
				.select({
					id: sessionRooms.id,
					endedAt: sessionRooms.endedAt,
					meetingEndsAt: sessionRooms.meetingEndsAt,
					timeBlocksCharged: sessionRooms.timeBlocksCharged,
					extensionRequestedAt: sessionRooms.extensionRequestedAt,
				})
				.from(sessionRooms)
				.where(eq(sessionRooms.id, input.roomId))
				.for("update")
				.limit(1)
			if (!room || room.endedAt) {
				throw new ORPCError("CONFLICT", {
					message: "Meeting time changed while the extension was confirming. Try again.",
				})
			}
			if (room.extensionRequestedAt) {
				throw new ORPCError("CONFLICT", {
					message: "This extension choice was already made.",
				})
			}
			const [pending] = await tx
				.select({ id: meetingExtensionRequests.id })
				.from(meetingExtensionRequests)
				.where(
					and(
						eq(meetingExtensionRequests.id, input.pendingRequestId),
						eq(meetingExtensionRequests.status, "pending")
					)
				)
				.for("update")
				.limit(1)
			if (!pending) return null

			const now = new Date()
			const blocksCharged = room.timeBlocksCharged ?? 0
			const nextBlocks = blocksCharged + 1
			const plan = await this.prepareEnpSpend(
				{
					userId: input.actorUserId,
					workspaceSubOrgId,
					tokens,
					referenceId: `${input.appointmentId}:time:${nextBlocks}`,
					entryType: "session_time",
				},
				tx
			)
			const applied = await this.applyEnpSpendTx(tx, plan, {
				userId: input.actorUserId,
				workspaceSubOrgId,
				tokens,
				now,
			})
			if (!applied) {
				throw new ORPCError("BAD_REQUEST", {
					message: plan.postpaid
						? `Adding ${durationPhrase} would pass your postpaid Qredit limit. Buy Qredits or pay your open statement, then try again.`
						: `You need at least ${tokens} Qredit${tokens === 1 ? "" : "s"} to add ${durationPhrase}. Increase Qredits, then try again.`,
				})
			}

			const endsMs = room.meetingEndsAt?.getTime() ?? now.getTime()
			const nextEnds = new Date(Math.max(now.getTime(), endsMs) + input.policy.blockMs)
			const [updatedRoom] = await tx
				.update(sessionRooms)
				.set({
					timeBlocksCharged: nextBlocks,
					meetingEndsAt: nextEnds,
					extensionRequestedAt: null,
					updatedAt: now,
				})
				.where(
					and(
						eq(sessionRooms.id, room.id),
						eq(sessionRooms.timeBlocksCharged, blocksCharged),
						isNull(sessionRooms.extensionRequestedAt),
						isNull(sessionRooms.endedAt)
					)
				)
				.returning({ meetingEndsAt: sessionRooms.meetingEndsAt })
			if (!updatedRoom?.meetingEndsAt) {
				throw new ORPCError("CONFLICT", {
					message: "Meeting time changed while the extension was confirming. Try again.",
				})
			}
			const [linked] = await tx
				.update(meetingExtensionRequests)
				.set({
					status: "granted",
					approvedByUserId: input.actorUserId,
					approvedAt: now,
					terminalOutcome: "granted",
					openedAtBlock: blocksCharged,
					clientPhp: 0,
					qredits: tokens,
					blockNumber: nextBlocks,
					updatedAt: now,
				})
				.where(
					and(
						eq(meetingExtensionRequests.id, pending.id),
						eq(meetingExtensionRequests.status, "pending")
					)
				)
				.returning({ id: meetingExtensionRequests.id })
			if (!linked) {
				throw new ORPCError("CONFLICT", {
					message: "This extension choice was already made.",
				})
			}
			await tx.insert(meetingExtensionEvents).values([
				{
					requestId: linked.id,
					appointmentId: input.appointmentId,
					eventType: "approved",
					actorUserId: input.actorUserId,
					clientPhp: 0,
					qredits: 0,
					createdAt: now,
				},
				{
					requestId: linked.id,
					appointmentId: input.appointmentId,
					eventType: "granted",
					actorUserId: input.actorUserId,
					clientPhp: 0,
					qredits: tokens,
					blockNumber: nextBlocks,
					createdAt: new Date(now.getTime() + 1),
				},
			])
			await tx.insert(clientTokenLedger).values({
				userId: input.actorUserId,
				workspaceSubOrgId,
				amountTokens: -tokens,
				balanceAfterTokens: applied.availableTokens,
				entryType: "session_time" satisfies ClientTokenLedgerEntryType,
				appointmentId: input.appointmentId,
				postpaidTokens: applied.postpaidTokens,
				metadata: {
					reason: "ren_meeting_time_extension",
					payer: "client",
					block: nextBlocks,
					extensionPhp: 0,
					blockMinutes: input.policy.blockMinutes,
					appointmentPurpose: input.policy.isConsultation ? "consultation" : "notarization",
					grantedAt: now.toISOString(),
					debitedFromBalance: applied.debitedFromBalance,
					tokenDebtAfter: applied.tokenDebt,
					bonusTokensUsed: plan.fromBonus,
					...(plan.postpaid ? { billing: "postpaid", postpaidTokens: applied.postpaidTokens } : {}),
					...billerooRedeemLedgerMetadata(plan.redeem),
				},
				createdAt: now,
			})
			const qreditPhrase = tokens === 1 ? "1 Qredit" : `${tokens} Qredits`
			const qreditVerb = tokens === 1 ? "was" : "were"
			return {
				meetingEndsAt: updatedRoom.meetingEndsAt.toISOString(),
				blocksChargedTotal: nextBlocks,
				tokensCharged: tokens,
				message: `Added ${durationPhrase}. ${qreditPhrase} ${qreditVerb} charged.`,
				sessionRoomId: room.id,
				postpaid: plan.postpaid,
				redeemed: Boolean(plan.redeem),
			}
		})
		if (!granted) {
			return this.replayUnfinishedExtensionApproval(input.appointmentId, input.roomId)
		}
		if (granted.postpaid) {
			await this.emitWalletBalance(input.actorUserId, workspaceSubOrgId, {
				reason: "ren_meeting_time_extension",
				appointmentId: input.appointmentId,
			})
		}
		if (granted.redeemed) {
			void this.syncWalletWithBilleroo(input.actorUserId, workspaceSubOrgId, { fresh: true })
		}
		return {
			replayed: false,
			charged: true,
			waitingForPayment: false,
			clientFeePhp: 0,
			blocksChargedTotal: granted.blocksChargedTotal,
			blocksJustCharged: 1,
			tokensCharged: granted.tokensCharged,
			meetingEndsAt: granted.meetingEndsAt,
			message: granted.message,
			sessionRoomId: granted.sessionRoomId,
		}
	}

	private async loadUnfinishedExtensionChoice(appointmentId: string): Promise<{
		choiceRequired: boolean
		canRequest: boolean
		canDecide: boolean
		holdsAutomaticEnd: boolean
		requestStatus: "none" | "pending" | "approved" | "rejected" | "granted" | "session_ended"
		notarizationComplete: boolean
		pendingRequestId: string | null
		roomId: string | null
		sessionRoomId: string | null
		meetingEndsAt: string | null
		timeBlocksCharged: number
		clientFeePhp: number
		blockMinutes: number
		extensionPaymentWaitOpen: boolean
		policy: MeetingTimeExtensionPolicy
	}> {
		const [row] = await db
			.select({
				status: appointments.status,
				appointmentPurpose: appointments.appointmentPurpose,
				sessionMode: appointments.sessionMode,
				durationMinutes: appointments.durationMinutes,
				roomId: sessionRooms.id,
				endedAt: sessionRooms.endedAt,
				meetingEndsAt: sessionRooms.meetingEndsAt,
				timeBlocksCharged: sessionRooms.timeBlocksCharged,
				extensionRequestedAt: sessionRooms.extensionRequestedAt,
			})
			.from(appointments)
			.leftJoin(sessionRooms, eq(sessionRooms.appointmentId, appointments.id))
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		const empty = {
			choiceRequired: false,
			canRequest: false,
			canDecide: false,
			holdsAutomaticEnd: false,
			requestStatus: "none" as const,
			notarizationComplete: false,
			pendingRequestId: null,
			roomId: row?.roomId ?? null,
			sessionRoomId: row?.roomId ?? null,
			meetingEndsAt: row?.meetingEndsAt?.toISOString() ?? null,
			timeBlocksCharged: row?.timeBlocksCharged ?? 0,
			clientFeePhp: 0,
			blockMinutes: 30,
			extensionPaymentWaitOpen: Boolean(row?.extensionRequestedAt),
			policy: resolveMeetingTimeExtensionPolicy({
				appointmentPurpose: row?.appointmentPurpose,
				durationMinutes: row?.durationMinutes,
				sessionFeePhp: 0,
			}),
		}
		if (!row?.roomId) return empty
		const [pending, latest, documents, sessionFeePhp] = await Promise.all([
			db
				.select({ id: meetingExtensionRequests.id })
				.from(meetingExtensionRequests)
				.where(
					and(
						eq(meetingExtensionRequests.appointmentId, appointmentId),
						eq(meetingExtensionRequests.kind, "client_request"),
						eq(meetingExtensionRequests.status, "pending")
					)
				)
				.limit(1),
			db
				.select({ status: meetingExtensionRequests.status })
				.from(meetingExtensionRequests)
				.where(
					and(
						eq(meetingExtensionRequests.appointmentId, appointmentId),
						eq(meetingExtensionRequests.kind, "client_request")
					)
				)
				.orderBy(desc(meetingExtensionRequests.createdAt))
				.limit(1),
			this.loadRenNotarizationDocuments(appointmentId),
			resolveMeetingSessionFeeTotal(appointmentId),
		])
		const policy = resolveMeetingTimeExtensionPolicy({
			appointmentPurpose: row.appointmentPurpose,
			durationMinutes: row.durationMinutes,
			sessionFeePhp,
		})
		const inSession = row.status === "in_session" && !row.endedAt
		const isConsultation = (row.appointmentPurpose ?? "notarization") === "consultation"
		const notarizationComplete = renSessionNotarizationComplete(documents)
		const hasPending = pending.length > 0
		const extensionPaymentWaitOpen = Boolean(row.extensionRequestedAt)
		const choiceRequired = offerUnfinishedDocumentExtendOrEnd({
			inSession,
			isConsultation,
			timerReachedZero: Boolean(row.meetingEndsAt && row.meetingEndsAt.getTime() <= Date.now()),
			hasPendingClientRequest: hasPending,
			notarizationComplete,
			extensionPaymentWaitOpen,
		})
		const requestPlan = planClientExtensionRequest({
			isConsultation,
			sessionMode: row.sessionMode,
			inSession,
			notarizationComplete,
			idempotencyKey: "request-key-1",
		})
		const openClientRequest = hasPending || latest[0]?.status === "approved"
		return {
			choiceRequired,
			canRequest: requestPlan.ok && !openClientRequest,
			canDecide:
				inSession &&
				!isConsultation &&
				hasPending &&
				!notarizationComplete &&
				!extensionPaymentWaitOpen,
			holdsAutomaticEnd: unansweredRequestHoldsAutomaticEnd({
				hasPendingClientRequest: hasPending,
				notarizationComplete,
			}),
			requestStatus: latest[0]?.status ?? "none",
			notarizationComplete,
			pendingRequestId: pending[0]?.id ?? null,
			roomId: row.roomId,
			sessionRoomId: row.roomId,
			meetingEndsAt: row.meetingEndsAt?.toISOString() ?? null,
			timeBlocksCharged: row.timeBlocksCharged ?? 0,
			clientFeePhp: policy.extensionPhp,
			blockMinutes: policy.blockMinutes,
			extensionPaymentWaitOpen,
			policy,
		}
	}

	private async linkPendingRequestToOpenPaymentWait(input: {
		appointmentId: string
		actorUserId: string
		pendingRequestId: string
		clientPhp: number
		timeBlocksCharged: number
	}): Promise<void> {
		const now = new Date()
		const clientPhp = Math.max(0, Math.floor(input.clientPhp))
		await db.transaction(async tx => {
			const [request] = await tx
				.update(meetingExtensionRequests)
				.set({
					status: "approved",
					approvedByUserId: input.actorUserId,
					approvedAt: now,
					openedAtBlock: input.timeBlocksCharged,
					clientPhp,
					qredits: 0,
					updatedAt: now,
				})
				.where(
					and(
						eq(meetingExtensionRequests.id, input.pendingRequestId),
						eq(meetingExtensionRequests.status, "pending")
					)
				)
				.returning({ id: meetingExtensionRequests.id })
			if (!request) return
			await tx.insert(meetingExtensionEvents).values({
				requestId: request.id,
				appointmentId: input.appointmentId,
				eventType: "approved",
				actorUserId: input.actorUserId,
				clientPhp,
				qredits: 0,
				blockNumber: null,
				createdAt: now,
			})
		})
	}

	private async replayUnfinishedExtensionApproval(
		appointmentId: string,
		sessionRoomId: string | null
	) {
		const [request] = await db
			.select({
				id: meetingExtensionRequests.id,
				status: meetingExtensionRequests.status,
				clientPhp: meetingExtensionRequests.clientPhp,
				qredits: meetingExtensionRequests.qredits,
			})
			.from(meetingExtensionRequests)
			.where(
				and(
					eq(meetingExtensionRequests.appointmentId, appointmentId),
					eq(meetingExtensionRequests.kind, "client_request")
				)
			)
			.orderBy(desc(meetingExtensionRequests.createdAt))
			.limit(1)
		const [room] = sessionRoomId
			? await db
					.select({
						meetingEndsAt: sessionRooms.meetingEndsAt,
						timeBlocksCharged: sessionRooms.timeBlocksCharged,
						extensionRequestedAt: sessionRooms.extensionRequestedAt,
					})
					.from(sessionRooms)
					.where(eq(sessionRooms.id, sessionRoomId))
					.limit(1)
			: []
		if (request?.status === "granted") {
			return {
				replayed: true,
				charged: false,
				waitingForPayment: false,
				clientFeePhp: 0,
				blocksChargedTotal: room?.timeBlocksCharged ?? 0,
				blocksJustCharged: 0,
				tokensCharged: 0,
				meetingEndsAt: room?.meetingEndsAt?.toISOString() ?? null,
				message: null,
				sessionRoomId,
			}
		}
		if (room?.extensionRequestedAt) {
			const clientFeePhp =
				request?.status === "approved" && request.clientPhp > 0
					? request.clientPhp
					: request?.status === "pending"
						? Math.max(0, Math.floor(request.clientPhp ?? 0))
						: 0
			return {
				replayed: true,
				charged: false,
				waitingForPayment: true,
				clientFeePhp,
				blocksChargedTotal: room.timeBlocksCharged ?? 0,
				blocksJustCharged: 0,
				tokensCharged: 0,
				meetingEndsAt: room.meetingEndsAt?.toISOString() ?? null,
				message: null,
				sessionRoomId,
			}
		}
		if (request?.status === "approved" && request.clientPhp > 0) {
			return {
				replayed: true,
				charged: false,
				waitingForPayment: true,
				clientFeePhp: request.clientPhp,
				blocksChargedTotal: room?.timeBlocksCharged ?? 0,
				blocksJustCharged: 0,
				tokensCharged: 0,
				meetingEndsAt: room?.meetingEndsAt?.toISOString() ?? null,
				message: null,
				sessionRoomId,
			}
		}
		throw new ORPCError("CONFLICT", {
			message: "This extension choice was already made.",
		})
	}

	async createClientExtensionRequest(input: {
		appointmentId: string
		actorUserId: string
		idempotencyKey: string
	}): Promise<{
		replayed: boolean
		status: "pending" | "approved" | "rejected" | "granted" | "session_ended"
	}> {
		const state = await this.loadUnfinishedExtensionChoice(input.appointmentId)
		const roomId = state.roomId
		if (!roomId) {
			throw new ORPCError("NOT_FOUND", { message: "This meeting has no live room" })
		}
		if (!/^[A-Za-z0-9_-]{8,80}$/.test(input.idempotencyKey.trim())) {
			throw new ORPCError("BAD_REQUEST", {
				message: "This extension needs a stable idempotency key.",
			})
		}
		if (state.holdsAutomaticEnd) return { replayed: true, status: "pending" }
		if (!state.canRequest) {
			throw new ORPCError("PRECONDITION_FAILED", {
				message: state.notarizationComplete
					? "Every document in this session is already notarized."
					: "This session cannot take another extension request.",
			})
		}
		const key = input.idempotencyKey.trim()
		const now = new Date()
		let inserted = false
		try {
			inserted = await db.transaction(async tx => {
				await tx
					.select({ id: sessionRooms.id })
					.from(sessionRooms)
					.where(eq(sessionRooms.id, roomId))
					.for("update")
					.limit(1)
				const [pending] = await tx
					.select({ id: meetingExtensionRequests.id })
					.from(meetingExtensionRequests)
					.where(
						and(
							eq(meetingExtensionRequests.appointmentId, input.appointmentId),
							eq(meetingExtensionRequests.kind, "client_request"),
							eq(meetingExtensionRequests.status, "pending")
						)
					)
					.limit(1)
				if (pending) return false
				const [created] = await tx
					.insert(meetingExtensionRequests)
					.values({
						appointmentId: input.appointmentId,
						sessionRoomId: roomId,
						kind: "client_request",
						status: "pending",
						requestedByUserId: input.actorUserId,
						requestedAt: now,
						clientPhp: 0,
						qredits: 0,
						idempotencyKey: key,
						createdAt: now,
						updatedAt: now,
					})
					.returning({ id: meetingExtensionRequests.id })
				if (!created) return false
				await tx.insert(meetingExtensionEvents).values({
					requestId: created.id,
					appointmentId: input.appointmentId,
					eventType: "requested",
					actorUserId: input.actorUserId,
					clientPhp: 0,
					qredits: 0,
					createdAt: now,
				})
				return true
			})
		} catch (error) {
			if (!isUniqueViolation(error)) throw error
			inserted = false
		}
		const [row] = await db
			.select({ status: meetingExtensionRequests.status })
			.from(meetingExtensionRequests)
			.where(
				and(
					eq(meetingExtensionRequests.appointmentId, input.appointmentId),
					eq(meetingExtensionRequests.kind, "client_request"),
					eq(meetingExtensionRequests.idempotencyKey, key)
				)
			)
			.limit(1)
		if (row) return { replayed: !inserted, status: row.status }
		return { replayed: true, status: "pending" }
	}

	async rejectClientExtensionRequest(input: {
		appointmentId: string
		actorUserId: string
	}): Promise<{ replayed: boolean; status: "rejected" }> {
		const rejected = planRejectClientExtension()
		const now = new Date()
		const updated = await db.transaction(async tx => {
			const [row] = await tx
				.update(meetingExtensionRequests)
				.set({
					status: "rejected",
					closedByUserId: input.actorUserId,
					closedAt: now,
					terminalOutcome: "rejected",
					clientPhp: rejected.clientPhp,
					qredits: rejected.qredits,
					updatedAt: now,
				})
				.where(
					and(
						eq(meetingExtensionRequests.appointmentId, input.appointmentId),
						eq(meetingExtensionRequests.kind, "client_request"),
						eq(meetingExtensionRequests.status, "pending")
					)
				)
				.returning({ id: meetingExtensionRequests.id })
			if (!row) return null
			await tx.insert(meetingExtensionEvents).values({
				requestId: row.id,
				appointmentId: input.appointmentId,
				eventType: "rejected",
				actorUserId: input.actorUserId,
				clientPhp: 0,
				qredits: 0,
				createdAt: now,
			})
			return row
		})
		if (updated) {
			return { replayed: false, status: "rejected" as const }
		}
		const [latest] = await db
			.select({ status: meetingExtensionRequests.status })
			.from(meetingExtensionRequests)
			.where(
				and(
					eq(meetingExtensionRequests.appointmentId, input.appointmentId),
					eq(meetingExtensionRequests.kind, "client_request")
				)
			)
			.orderBy(desc(meetingExtensionRequests.createdAt))
			.limit(1)
		if (latest?.status === "rejected") return { replayed: true, status: "rejected" }
		throw new ORPCError("PRECONDITION_FAILED", {
			message: "There is no extension request to reject.",
		})
	}

	/**
	 * Cancel an unpaid Client-pays wait and grant the same block as ENP-covers
	 * (₱0 client / 1 Qredit). Rejects when nothing is pending or a block was already granted.
	 */
	async switchPendingExtensionToEnpFault(input: {
		appointmentId: string
		actorUserId: string
		reason: string
		idempotencyKey: string
	}): Promise<{
		replayed: boolean
		charged: boolean
		blocksChargedTotal: number
		blocksJustCharged: number
		tokensCharged: number
		meetingEndsAt: string | null
		nextBlockWillChargeTokens: number
		message: string | null
		availableTokens: number
		tokenDebt: number
		sessionRoomId: string | null
	}> {
		const key = normalizeExtensionIdempotencyKey(input.idempotencyKey)
		if (key) {
			const existing = await this.findExtensionRequestByKey(input.appointmentId, key)
			if (existing?.kind === "enp_fault") {
				const loaded = await this.loadEnpFaultMeeting(input.appointmentId)
				return this.replayEnpFaultGrant(existing, input.actorUserId, loaded.wallet)
			}
		}

		const open = await this.loadOpenUnpaidClientPaysWait(input.appointmentId)
		if (
			!hasOpenUnpaidClientPaysExtensionWait({
				extensionRequestedAt: open.extensionRequestedAt,
				unpaidApprovedRequest: open.unpaidApprovedRequest,
			})
		) {
			throw new ORPCError("PRECONDITION_FAILED", {
				message: open.alreadyGrantedBlock
					? "This extension block was already granted. It cannot be switched."
					: "There is no unpaid Client-pays extension wait to switch.",
			})
		}

		await this.abandonUnpaidClientPaysExtension({
			appointmentId: input.appointmentId,
			actorUserId: input.actorUserId,
		})

		return this.grantEnpFaultMeetingExtension({
			appointmentId: input.appointmentId,
			actorUserId: input.actorUserId,
			reason: input.reason,
			idempotencyKey: input.idempotencyKey,
			allowWhenNotarizationComplete: true,
		})
	}

	/**
	 * Clear `extension_requested_at`, cancel open extension payment intents, and
	 * terminal-reject any unpaid client_request / enp_client_pays rows not yet granted.
	 */
	async abandonUnpaidClientPaysExtension(input: {
		appointmentId: string
		actorUserId: string
	}): Promise<void> {
		const now = new Date()
		await db.transaction(async tx => {
			await tx
				.update(sessionRooms)
				.set({ extensionRequestedAt: null, updatedAt: now })
				.where(
					and(
						eq(sessionRooms.appointmentId, input.appointmentId),
						isNotNull(sessionRooms.extensionRequestedAt)
					)
				)

			const openIntents = await tx
				.select({ id: paymentIntents.id, metadata: paymentIntents.metadata })
				.from(paymentIntents)
				.where(
					and(
						eq(paymentIntents.appointmentId, input.appointmentId),
						eq(paymentIntents.purpose, "meeting_session"),
						inArray(paymentIntents.status, ["pending", "processing"])
					)
				)
			const intentIds = openIntents
				.filter(row => isRenMeetingExtensionPayment(row.metadata))
				.map(row => row.id)
			if (intentIds.length > 0) {
				await tx
					.update(paymentIntents)
					.set({ status: "cancelled", updatedAt: now })
					.where(inArray(paymentIntents.id, intentIds))
			}

			const closed = await tx
				.update(meetingExtensionRequests)
				.set({
					status: "rejected",
					closedByUserId: input.actorUserId,
					closedAt: now,
					terminalOutcome: "rejected",
					updatedAt: now,
				})
				.where(
					and(
						eq(meetingExtensionRequests.appointmentId, input.appointmentId),
						inArray(meetingExtensionRequests.kind, ["client_request", "enp_client_pays"]),
						inArray(meetingExtensionRequests.status, ["pending", "approved"]),
						isNull(meetingExtensionRequests.blockNumber)
					)
				)
				.returning({ id: meetingExtensionRequests.id })
			if (closed.length === 0) return
			await tx.insert(meetingExtensionEvents).values(
				closed.map(row => ({
					requestId: row.id,
					appointmentId: input.appointmentId,
					eventType: "rejected" as const,
					actorUserId: input.actorUserId,
					clientPhp: 0,
					qredits: 0,
					reason: "Switched unpaid Client-pays wait to ENP-covers",
					createdAt: now,
				}))
			)
		})
	}

	private async loadOpenUnpaidClientPaysWait(appointmentId: string): Promise<{
		extensionRequestedAt: Date | null
		unpaidApprovedRequest: boolean
		alreadyGrantedBlock: boolean
	}> {
		const [room] = await db
			.select({
				extensionRequestedAt: sessionRooms.extensionRequestedAt,
			})
			.from(sessionRooms)
			.where(eq(sessionRooms.appointmentId, appointmentId))
			.limit(1)

		const openRows = await db
			.select({
				status: meetingExtensionRequests.status,
				blockNumber: meetingExtensionRequests.blockNumber,
				kind: meetingExtensionRequests.kind,
			})
			.from(meetingExtensionRequests)
			.where(
				and(
					eq(meetingExtensionRequests.appointmentId, appointmentId),
					inArray(meetingExtensionRequests.kind, ["client_request", "enp_client_pays"]),
					inArray(meetingExtensionRequests.status, ["pending", "approved", "granted"])
				)
			)
			.orderBy(desc(meetingExtensionRequests.createdAt))
			.limit(5)

		const unpaidApprovedRequest = openRows.some(
			row => row.status === "approved" && row.blockNumber === null
		)
		const hasOpenUngranted = openRows.some(
			row =>
				(row.status === "approved" || row.status === "pending") && row.blockNumber === null
		)
		const alreadyGrantedBlock =
			!room?.extensionRequestedAt &&
			!hasOpenUngranted &&
			openRows.some(row => row.status === "granted" && row.blockNumber !== null)

		return {
			extensionRequestedAt: room?.extensionRequestedAt ?? null,
			unpaidApprovedRequest,
			alreadyGrantedBlock,
		}
	}

	/**
	 * Pending client requests end with the session. No time is added and no fee is charged.
	 * The status write and its audit row commit together. A stranger cannot close the request.
	 */
	async closePendingClientExtensionRequests(
		appointmentId: string,
		closedByUserId: string,
		tx?: DbTx
	): Promise<void> {
		const run = async (executor: DbTx) => {
			const [appointment] = await executor
				.select({
					enpUserId: appointments.enpUserId,
					clientUserId: appointments.clientUserId,
				})
				.from(appointments)
				.where(eq(appointments.id, appointmentId))
				.limit(1)
			if (
				!appointment ||
				(closedByUserId !== appointment.enpUserId && closedByUserId !== appointment.clientUserId)
			) {
				throw new ORPCError("FORBIDDEN", {
					message: "Only a participant who can end this session can close the extension request.",
				})
			}
			const now = new Date()
			const closed = await executor
				.update(meetingExtensionRequests)
				.set({
					status: "session_ended",
					closedByUserId,
					closedAt: now,
					terminalOutcome: "session_ended",
					updatedAt: now,
				})
				.where(
					and(
						eq(meetingExtensionRequests.appointmentId, appointmentId),
						eq(meetingExtensionRequests.kind, "client_request"),
						inArray(meetingExtensionRequests.status, ["pending", "approved"]),
						isNull(meetingExtensionRequests.blockNumber)
					)
				)
				.returning({ id: meetingExtensionRequests.id })
			if (closed.length === 0) return
			await executor.insert(meetingExtensionEvents).values(
				closed.map(row => ({
					requestId: row.id,
					appointmentId,
					eventType: "session_ended" as const,
					actorUserId: closedByUserId,
					clientPhp: 0,
					qredits: 0,
					createdAt: now,
				}))
			)
		}
		if (tx) {
			await run(tx)
			return
		}
		await db.transaction(run)
	}

	/** Drop an unpaid extension request and cancel its open ₱50 checkout. Does not charge a Qredit. */
	async cancelPendingRenMeetingExtension(appointmentId: string): Promise<void> {
		const now = new Date()
		await db
			.update(sessionRooms)
			.set({ extensionRequestedAt: null, updatedAt: now })
			.where(
				and(
					eq(sessionRooms.appointmentId, appointmentId),
					isNotNull(sessionRooms.extensionRequestedAt)
				)
			)
		const open = await db
			.select({ id: paymentIntents.id, metadata: paymentIntents.metadata })
			.from(paymentIntents)
			.where(
				and(
					eq(paymentIntents.appointmentId, appointmentId),
					eq(paymentIntents.purpose, "meeting_session"),
					inArray(paymentIntents.status, ["pending", "processing"])
				)
			)
		const ids = open.filter(row => isRenMeetingExtensionPayment(row.metadata)).map(row => row.id)
		if (ids.length === 0) return
		await db
			.update(paymentIntents)
			.set({ status: "cancelled", updatedAt: now })
			.where(inArray(paymentIntents.id, ids))
	}

	async creditFromCancelledMeeting(input: {
		userId: string
		appointmentId: string
		intent: PaymentIntentRow
		reason: string
		cancelledBy: "client" | "enp"
	}): Promise<{
		creditedPhp: number
		creditedTokens: number
		availableTokens: number
		fromCancellationTokens: number
	}> {
		const workspaceSubOrgId = await this.resolveWorkspaceForAppointment(
			input.appointmentId,
			input.userId
		)
		const amountPhp = Math.max(0, Math.floor(Number(input.intent.amount) || 0))
		const creditTokens = creditPhpToTokens(amountPhp)
		if (creditTokens <= 0) {
			const wallet = await this.loadWalletState(input.userId, workspaceSubOrgId)
			const fromCancellationTokens = await this.loadFromCancellationTokens(
				input.userId,
				workspaceSubOrgId,
				wallet.availableTokens
			)
			return {
				creditedPhp: 0,
				creditedTokens: 0,
				availableTokens: wallet.availableTokens,
				fromCancellationTokens,
			}
		}

		const creditValuePhp = tokensToPhp(creditTokens)

		const result = await db.transaction(async tx => {
			const [existing] = await tx
				.select({ id: clientTokenLedger.id })
				.from(clientTokenLedger)
				.where(
					and(
						eq(clientTokenLedger.paymentIntentId, input.intent.id),
						inArray(clientTokenLedger.entryType, ["cancel_credit", "cancel_credit_migration"])
					)
				)
				.limit(1)
			if (existing) {
				const wallet = await this.loadWalletStateTx(tx, input.userId, workspaceSubOrgId)
				const fromCancellationTokens = await this.loadFromCancellationTokensTx(
					tx,
					input.userId,
					workspaceSubOrgId,
					wallet.availableTokens
				)
				return {
					creditedPhp: 0,
					creditedTokens: 0,
					availableTokens: wallet.availableTokens,
					fromCancellationTokens,
				}
			}

			const now = new Date()
			await this.ensureWalletTx(tx, input.userId, workspaceSubOrgId)
			const applied = await atomicCreditTokenWalletAgainstDebt(tx, {
				userId: input.userId,
				workspaceSubOrgId,
				creditTokens,
				now,
			})

			const existingMeta =
				input.intent.metadata && typeof input.intent.metadata === "object"
					? (input.intent.metadata as Record<string, unknown>)
					: {}

			await tx
				.update(paymentIntents)
				.set({
					appointmentId: null,
					metadata: {
						...existingMeta,
						tokenCancelCredit: true,
						releasedFromAppointmentId: input.appointmentId,
						releasedAt: now.toISOString(),
						releaseReason: input.reason.slice(0, 500),
						cancelledBy: input.cancelledBy,
						creditedTokens: creditTokens,
						originalAmountPhp: amountPhp,
					},
					updatedAt: now,
				})
				.where(eq(paymentIntents.id, input.intent.id))

			await tx.insert(clientTokenLedger).values({
				userId: input.userId,
				workspaceSubOrgId,
				amountTokens: creditTokens,
				balanceAfterTokens: applied.availableTokens,
				entryType: "cancel_credit" satisfies ClientTokenLedgerEntryType,
				paymentIntentId: input.intent.id,
				appointmentId: input.appointmentId,
				creditValuePhp: amountPhp,
				remainingValuePhp: creditValuePhp,
				metadata: {
					cancelledBy: input.cancelledBy,
					reason: input.reason.slice(0, 500),
					creditedTokens: creditTokens,
					originalAmountPhp: amountPhp,
					phpPerToken: TOKEN_PHP_PER_TOKEN,
					debtRepaid: applied.debtRepaid,
					creditedToBalance: applied.creditedToBalance,
				},
				createdAt: now,
			})

			if (applied.debtRepaid > 0) {
				await tx.insert(clientTokenLedger).values({
					userId: input.userId,
					workspaceSubOrgId,
					amountTokens: 0,
					balanceAfterTokens: applied.availableTokens,
					entryType: "debt_repay" satisfies ClientTokenLedgerEntryType,
					paymentIntentId: null,
					metadata: {
						debtRepaid: applied.debtRepaid,
						fromCancelCreditIntentId: input.intent.id,
						tokenDebtAfter: applied.tokenDebt,
					},
					createdAt: now,
				})
			}

			const fromCancellationTokens = await this.loadFromCancellationTokensTx(
				tx,
				input.userId,
				workspaceSubOrgId,
				applied.availableTokens
			)
			return {
				creditedPhp: creditValuePhp,
				creditedTokens: creditTokens,
				availableTokens: applied.availableTokens,
				fromCancellationTokens,
			}
		})

		const walletState = await this.loadWalletState(input.userId, workspaceSubOrgId)
		this.emitBalance(input.userId, result.availableTokens, walletState.tokenDebt, {
			fromCancellationTokens: result.fromCancellationTokens,
			appointmentId: input.appointmentId,
		})
		return result
	}

	async quoteCreditAppliedPhpForAppointment(appointmentId: string): Promise<number> {
		const rows = await db
			.select({
				entryType: clientTokenLedger.entryType,
				creditValuePhp: clientTokenLedger.creditValuePhp,
				metadata: clientTokenLedger.metadata,
			})
			.from(clientTokenLedger)
			.where(
				and(
					eq(clientTokenLedger.appointmentId, appointmentId),
					inArray(clientTokenLedger.entryType, ["quote_apply", "quote_apply_reversal"])
				)
			)
		let applied = 0
		for (const row of rows) {
			const amount =
				typeof row.creditValuePhp === "number"
					? Math.abs(row.creditValuePhp)
					: Math.abs(Number((row.metadata as Record<string, unknown> | null)?.appliedPhp ?? 0))
			if (row.entryType === "quote_apply") applied += amount
			else applied -= amount
		}
		return Math.max(0, Math.floor(applied))
	}

	async quoteCreditAppliedTokensForAppointment(appointmentId: string): Promise<number> {
		const rows = await db
			.select({
				entryType: clientTokenLedger.entryType,
				amountTokens: clientTokenLedger.amountTokens,
				metadata: clientTokenLedger.metadata,
			})
			.from(clientTokenLedger)
			.where(
				and(
					eq(clientTokenLedger.appointmentId, appointmentId),
					inArray(clientTokenLedger.entryType, ["quote_apply", "quote_apply_reversal"])
				)
			)
		let applied = 0
		for (const row of rows) {
			const fromAmount = Math.abs(row.amountTokens)
			const fromMeta = Math.abs(
				Number((row.metadata as Record<string, unknown> | null)?.appliedTokens ?? 0)
			)
			const amount = fromAmount > 0 ? fromAmount : fromMeta
			if (row.entryType === "quote_apply") applied += amount
			else applied -= amount
		}
		return Math.max(0, Math.floor(applied))
	}

	async restoreQuoteCreditOnCancel(input: {
		userId: string
		appointmentId: string
		cancelledBy: "client" | "enp"
	}): Promise<{ restoredPhp: number; restoredTokens: number }> {
		const workspaceSubOrgId = await this.resolveWorkspaceForAppointment(
			input.appointmentId,
			input.userId
		)
		return db.transaction(async tx => {
			const applies = await tx
				.select()
				.from(clientTokenLedger)
				.where(
					and(
						eq(clientTokenLedger.userId, input.userId),
						eq(clientTokenLedger.appointmentId, input.appointmentId),
						eq(clientTokenLedger.entryType, "quote_apply")
					)
				)
				.orderBy(asc(clientTokenLedger.createdAt))

			if (applies.length === 0) return { restoredPhp: 0, restoredTokens: 0 }

			const reversals = await tx
				.select({ sourceLedgerId: clientTokenLedger.sourceLedgerId })
				.from(clientTokenLedger)
				.where(
					and(
						eq(clientTokenLedger.userId, input.userId),
						eq(clientTokenLedger.appointmentId, input.appointmentId),
						eq(clientTokenLedger.entryType, "quote_apply_reversal")
					)
				)
			const reversedIds = new Set(
				reversals.map(row => row.sourceLedgerId).filter((id): id is string => Boolean(id))
			)

			let restoredPhp = 0
			let restoredTokens = 0
			for (const apply of applies) {
				if (reversedIds.has(apply.id)) continue
				const restorePhp =
					typeof apply.creditValuePhp === "number"
						? Math.abs(apply.creditValuePhp)
						: Math.abs(Number((apply.metadata as Record<string, unknown> | null)?.appliedPhp ?? 0))
				const restoreTokens =
					Math.abs(apply.amountTokens) > 0
						? Math.abs(apply.amountTokens)
						: Math.abs(
								Number((apply.metadata as Record<string, unknown> | null)?.appliedTokens ?? 0)
							) || creditPhpToTokens(restorePhp)
				if (restorePhp <= 0 && restoreTokens <= 0) continue

				if (apply.sourceLedgerId && restorePhp > 0) {
					const [src] = await tx
						.select({
							id: clientTokenLedger.id,
							remainingValuePhp: clientTokenLedger.remainingValuePhp,
						})
						.from(clientTokenLedger)
						.where(eq(clientTokenLedger.id, apply.sourceLedgerId))
						.limit(1)
					if (src) {
						await tx
							.update(clientTokenLedger)
							.set({ remainingValuePhp: Math.max(0, (src.remainingValuePhp ?? 0) + restorePhp) })
							.where(eq(clientTokenLedger.id, src.id))
					}
				}

				await this.ensureWalletTx(tx, input.userId, workspaceSubOrgId)
				const now = new Date()
				const applied = await atomicCreditTokenWalletAgainstDebt(tx, {
					userId: input.userId,
					workspaceSubOrgId,
					creditTokens: restoreTokens,
					now,
				})

				await tx.insert(clientTokenLedger).values({
					userId: input.userId,
					workspaceSubOrgId,
					amountTokens: restoreTokens,
					balanceAfterTokens: applied.availableTokens,
					entryType: "quote_apply_reversal" satisfies ClientTokenLedgerEntryType,
					appointmentId: input.appointmentId,
					sourceLedgerId: apply.id,
					creditValuePhp: restorePhp,
					metadata: {
						cancelledBy: input.cancelledBy,
						restoredApplyId: apply.id,
						restoredPhp: restorePhp,
						restoredTokens: restoreTokens,
					},
					createdAt: now,
				})
				restoredPhp += restorePhp
				restoredTokens += restoreTokens
			}

			return {
				restoredPhp,
				restoredTokens,
			}
		})
	}

	async applyToQuote(
		ctx: QlegalSessionContext | null,
		_input: { appointmentId: string },
		_opts?: { quoteTotalPhp?: number }
	): Promise<TokenApplyToQuoteResult> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		// Quotes are paid in PHP via TLPE; keep the endpoint for contract stability / rollback.
		throw new ORPCError("BAD_REQUEST", {
			message:
				"Booking quotes are paid in PHP via card or QR. Open the quote payment dialog to checkout.",
		})
	}

	async removeFromQuote(
		ctx: QlegalSessionContext | null,
		input: { appointmentId: string }
	): Promise<TokenRemoveFromQuoteResult> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		const [row] = await db
			.select()
			.from(appointments)
			.where(eq(appointments.id, input.appointmentId))
			.limit(1)
		if (!row) {
			throw new ORPCError("NOT_FOUND", { message: `Appointment ${input.appointmentId} not found` })
		}
		if (ctx.userId !== row.clientUserId) {
			throw new ORPCError("FORBIDDEN", {
				message: "Only the client can remove tokens from this quote",
			})
		}
		if (row.status !== "quote_sent") {
			throw new ORPCError("BAD_REQUEST", {
				message: "Tokens can only be removed while a booking quote is awaiting payment",
			})
		}

		const restored = await this.restoreQuoteCreditOnCancel({
			userId: ctx.userId,
			appointmentId: row.id,
			cancelledBy: "client",
		})
		if (restored.restoredPhp <= 0 && restored.restoredTokens <= 0) {
			throw new ORPCError("BAD_REQUEST", {
				message: "No tokens are applied to this quote",
			})
		}

		await db
			.update(paymentIntents)
			.set({ status: "cancelled", updatedAt: new Date() })
			.where(
				and(
					eq(paymentIntents.appointmentId, row.id),
					eq(paymentIntents.purpose, "meeting_session"),
					inArray(paymentIntents.status, ["pending", "processing"])
				)
			)

		const quoteTotal = await this.resolveQuoteTotalPhp(row.id)
		const workspaceSubOrgId = await this.workspaceFromCtx(ctx)
		const wallet = await this.loadWalletState(ctx.userId, workspaceSubOrgId)
		const fromCancellationTokens = await this.loadFromCancellationTokens(
			ctx.userId,
			workspaceSubOrgId,
			wallet.availableTokens
		)

		const payload = { appointmentId: row.id, status: "refresh" as const }
		this.events.emitToUser(row.clientUserId, "appointments:payment-updated", payload)
		if (row.enpUserId !== row.clientUserId) {
			this.events.emitToUser(row.enpUserId, "appointments:payment-updated", payload)
		}

		this.emitBalance(ctx.userId, wallet.availableTokens, wallet.tokenDebt, {
			fromCancellationTokens,
			appointmentId: row.id,
		})

		return {
			restoredTokens: restored.restoredTokens,
			restoredPhp: restored.restoredPhp,
			availableTokens: wallet.availableTokens,
			fromCancellationTokens,
			amountDuePhp: quoteTotal,
			appointmentId: row.id,
		}
	}

	private async loadExistingSessionChargeFlags(appointmentId: string): Promise<{
		alreadyCharged: boolean
		legacyCharged: boolean
	}> {
		const existingRows = await db
			.select({ id: clientTokenLedger.id, entryType: clientTokenLedger.entryType })
			.from(clientTokenLedger)
			.where(eq(clientTokenLedger.appointmentId, appointmentId))
			.limit(50)

		const alreadyCharged =
			existingRows.length > 0 &&
			existingRows.some(r =>
				[
					"session_fee",
					"session_liveness",
					"session_documents",
					"session_livekit",
					"session_kyc",
				].includes(r.entryType)
			)
		const legacyCharged = existingRows.some(r => r.entryType === "session_fee")
		return { alreadyCharged, legacyCharged }
	}

	private async computeSessionChargeInputs(
		appointmentId: string,
		row: {
			enpUserId: string
			clientUserId: string
			sessionMode: "remote" | "in_person" | "hybrid"
			appointmentPurpose?: "notarization" | "consultation" | null
			clientRecordingRequested?: boolean | null
			enpRecordingRequested?: boolean | null
			durationMinutes?: number | null
			clientIsInPhilippines?: boolean | null
			qreditTimeMultiplier?: number | null
		}
	): Promise<SessionChargeComputation> {
		const { alreadyCharged, legacyCharged } =
			await this.loadExistingSessionChargeFlags(appointmentId)

		const witnessRows = await db
			.select({
				signerUserId: meetingSignatureRequests.signerUserId,
			})
			.from(meetingSignatureRequests)
			.where(
				and(
					eq(meetingSignatureRequests.appointmentId, appointmentId),
					isNotNull(meetingSignatureRequests.signerUserId),
					eq(meetingSignatureRequests.signerRole, "witness")
				)
			)

		/** Registered guests who joined LiveKit (invite witnesses often have no signature row yet). */
		const guestRows = await db
			.select({ userId: sessionRoomGuests.userId })
			.from(sessionRoomGuests)
			.innerJoin(sessionRooms, eq(sessionRooms.id, sessionRoomGuests.sessionRoomId))
			.where(eq(sessionRooms.appointmentId, appointmentId))

		const witnessUserIds = [
			...new Set(
				[...witnessRows.map(s => s.signerUserId), ...guestRows.map(g => g.userId)].filter(
					(id): id is string =>
						typeof id === "string" &&
						id.trim().length > 0 &&
						id !== row.clientUserId &&
						id !== row.enpUserId
				)
			),
		]

		const [[docCountRow], uploadLimitMb] = await Promise.all([
			db
				.select({ n: count() })
				.from(appointmentDocuments)
				.where(eq(appointmentDocuments.appointmentId, appointmentId)),
			resolveUploadLimitMbForAppointment(appointmentId),
		])
		const documentCount = Number(docCountRow?.n ?? 0)

		const isConsultation = (row.appointmentPurpose ?? "notarization") === "consultation"
		let chargeDurationMinutes: number | null = null
		let isInPhilippines: boolean | null = null
		const timeMultiplier = resolveQreditTimeMultiplier(row.qreditTimeMultiplier)
		if (isConsultation) {
			const [room] = await db
				.select({
					startedAt: sessionRooms.startedAt,
					endedAt: sessionRooms.endedAt,
				})
				.from(sessionRooms)
				.where(eq(sessionRooms.appointmentId, appointmentId))
				.limit(1)
			chargeDurationMinutes = resolveConsultationChargeDurationMinutes({
				scheduledDurationMinutes: row.durationMinutes,
				roomStartedAt: room?.startedAt ?? null,
				roomEndedAt: room?.endedAt ?? null,
			})
			// Staff OFW bookings store location explicitly; never fall back to PH default.
			isInPhilippines =
				typeof row.clientIsInPhilippines === "boolean"
					? row.clientIsInPhilippines
					: await resolveClientIsInPhilippinesFromUploadAudit(row.clientUserId)
		}

		// RON-238: a Certified True Copy costs the ENP exactly 1 Qredit per request.
		const certifiedTrueCopy = Boolean(await findCtcReviewForQuoteAppointment(appointmentId))
		const debits = certifiedTrueCopy
			? buildCtcRequestTokenDebits(row.enpUserId)
			: buildSessionTokenDebits({
					enpUserId: row.enpUserId,
					clientUserId: row.clientUserId,
					witnessUserIds,
					documentCount,
					sessionMode: row.sessionMode,
					appointmentPurpose: row.appointmentPurpose ?? "notarization",
					durationMinutes: chargeDurationMinutes ?? row.durationMinutes,
					isInPhilippines,
					timeMultiplier,
					clientRecordingRequested: Boolean(row.clientRecordingRequested),
					enpRecordingRequested: Boolean(row.enpRecordingRequested),
					uploadLimitMb,
				})
		const summary = summarizeSessionTokenDebits(debits)

		return {
			alreadyCharged,
			legacyCharged,
			documentCount,
			chargeDurationMinutes,
			uploadLimitMb,
			isInPhilippines,
			debits,
			summary,
			certifiedTrueCopy,
		}
	}

	/**
	 * Quote-paid charge inputs: declared signer roles/count and scheduled duration.
	 * Does not require live witnesses/guests (those may not exist until the session).
	 */
	private async computeQuotePaidSessionChargeInputs(
		appointmentId: string,
		row: {
			enpUserId: string
			clientUserId: string
			sessionMode: "remote" | "in_person" | "hybrid"
			appointmentPurpose?: "notarization" | "consultation" | null
			clientRecordingRequested?: boolean | null
			enpRecordingRequested?: boolean | null
			durationMinutes?: number | null
			expectedSessionSignerCount?: number | null
			sessionSignerRoles?: ("enp" | "principal" | "witness")[] | null
			clientIsInPhilippines?: boolean | null
			qreditTimeMultiplier?: number | null
		}
	): Promise<SessionChargeComputation> {
		const { alreadyCharged, legacyCharged } =
			await this.loadExistingSessionChargeFlags(appointmentId)

		const [[docCountRow], uploadLimitMb] = await Promise.all([
			db
				.select({ n: count() })
				.from(appointmentDocuments)
				.where(eq(appointmentDocuments.appointmentId, appointmentId)),
			resolveUploadLimitMbForAppointment(appointmentId),
		])
		const documentCount = Number(docCountRow?.n ?? 0)
		const declaredCount = Math.max(2, row.expectedSessionSignerCount ?? 2)
		const declaredRoles = row.sessionSignerRoles ?? defaultSessionSignerRoles(declaredCount)
		const purpose = row.appointmentPurpose ?? "notarization"
		const chargeDurationMinutes = purpose === "consultation" ? (row.durationMinutes ?? null) : null
		const timeMultiplier = resolveQreditTimeMultiplier(row.qreditTimeMultiplier)
		const isInPhilippines =
			purpose === "consultation"
				? typeof row.clientIsInPhilippines === "boolean"
					? row.clientIsInPhilippines
					: await resolveClientIsInPhilippinesFromUploadAudit(row.clientUserId)
				: null
		const estimate = estimateSessionTokenCharge({
			expectedSessionSignerCount: declaredCount,
			sessionSignerRoles: declaredRoles,
			documentCount,
			sessionMode: row.sessionMode,
			appointmentPurpose: purpose,
			durationMinutes: chargeDurationMinutes ?? row.durationMinutes,
			isInPhilippines,
			timeMultiplier,
			clientRecordingRequested: Boolean(row.clientRecordingRequested),
			enpRecordingRequested: Boolean(row.enpRecordingRequested),
			uploadLimitMb,
			enpUserId: row.enpUserId,
		})
		// RON-238: a Certified True Copy costs the ENP exactly 1 Qredit per request.
		const certifiedTrueCopy = Boolean(await findCtcReviewForQuoteAppointment(appointmentId))
		const debits = certifiedTrueCopy
			? buildCtcRequestTokenDebits(row.enpUserId)
			: buildSessionTokenDebitsFromParticipantCount({
					enpUserId: row.enpUserId,
					participantCount: estimate.participantCount,
					documentCount,
					sessionMode: row.sessionMode,
					appointmentPurpose: purpose,
					durationMinutes: chargeDurationMinutes ?? row.durationMinutes,
					isInPhilippines,
					timeMultiplier,
					clientRecordingRequested: Boolean(row.clientRecordingRequested),
					enpRecordingRequested: Boolean(row.enpRecordingRequested),
					uploadLimitMb,
				})
		const summary = summarizeSessionTokenDebits(debits)

		return {
			alreadyCharged,
			legacyCharged,
			documentCount,
			chargeDurationMinutes,
			uploadLimitMb,
			isInPhilippines,
			debits,
			summary,
			certifiedTrueCopy,
		}
	}

	private emitBalance(
		userId: string,
		availableTokens: number,
		tokenDebt: number,
		extra?: Record<string, unknown>
	) {
		this.events.emitToUser(userId, "tokens:balance-updated", {
			availableTokens,
			tokenDebt,
			...extra,
		})
	}

	private async trySyncAndCredit(
		intent: PaymentIntentRow,
		opts?: { force?: boolean; transactionIdHint?: string | null }
	): Promise<PaymentIntentRow | null> {
		if (intent.provider !== "tlpe") return null
		if (!this.tlpe.isConfigured()) return null

		const hint = opts?.transactionIdHint?.trim() || null
		/**
		 * PMT-1: never persist a client-supplied gateway id before ownership verify.
		 * Hint may only confirm a stored id (or seed sync when none is stored yet).
		 */

		const remote = await trySyncPaymentIntentFromTlpe({
			intentId: intent.id,
			externalId: intent.externalId,
			metadata: intent.metadata,
			transactionIdHint: hint,
			log: this.log,
			logLabel: "TLPE token purchase sync failed",
			force: opts?.force ?? false,
		})
		if (!remote) return null

		if (!remote.paid) {
			const [failed] = await db
				.update(paymentIntents)
				.set({ status: "failed", updatedAt: new Date() })
				.where(
					and(
						eq(paymentIntents.id, intent.id),
						inArray(paymentIntents.status, ["pending", "processing"])
					)
				)
				.returning()
			return failed ?? { ...intent, status: "failed" as const }
		}

		const owned = await verifyGatewayOwnsIntentOrReject({
			intent,
			remote: {
				transactionId: remote.transactionId,
				merchantReferenceId: remote.merchantReferenceId,
				amountPhp: remote.amountPhp,
			},
			actorUserId: intent.userId,
			source: "tokens.trySyncAndCredit",
		})
		if (!owned) return null

		const awaitBillerooGenerate = intentUsesBillerooGenerateCredit(intent)
		const prevMeta =
			typeof intent.metadata === "object" && intent.metadata
				? (intent.metadata as Record<string, unknown>)
				: {}

		if (awaitBillerooGenerate) {
			/** Keep processing until Billeroo generate webhook; only store gateway refs. */
			const [updated] = await db
				.update(paymentIntents)
				.set({
					...(remote.transactionId && (!intent.externalId || intent.externalId === intent.id)
						? { externalId: remote.transactionId }
						: {}),
					metadata: {
						...prevMeta,
						...(remote.transactionId ? { tlpeTransactionId: remote.transactionId } : {}),
						tlpePaidAwaitingBillerooGenerate: true,
					},
					updatedAt: new Date(),
				})
				.where(
					and(
						eq(paymentIntents.id, intent.id),
						inArray(paymentIntents.status, ["pending", "processing"])
					)
				)
				.returning()
			return updated ?? intent
		}

		const capture = buildPaymentCaptureUpdate({ provider: intent.provider })
		const [updated] = await db
			.update(paymentIntents)
			.set({
				...capture,
				...(remote.transactionId && (!intent.externalId || intent.externalId === intent.id)
					? { externalId: remote.transactionId }
					: {}),
			})
			.where(
				and(
					eq(paymentIntents.id, intent.id),
					inArray(paymentIntents.status, ["pending", "processing"])
				)
			)
			.returning()

		const finalRow = updated ?? { ...intent, status: "succeeded" as const }
		if (finalRow.status === "succeeded") {
			await this.creditFromSucceededPurchase(finalRow)
		}
		return finalRow
	}

	/**
	 * Billeroo redeem webhook: confirms a session voucher redemption we started in
	 * `prepareSessionCharge`, matched by `transactionReference` on the ledger debit metadata.
	 */
	async confirmSessionRedeemFromWebhook(payload: {
		transactionReference: string
		companyCode: string
		statusCode: string
		voucherReference?: string | string[]
		voucherAmount?: number | string
	}): Promise<{ matched: boolean; confirmed: boolean; companyMismatch?: boolean }> {
		const reference = payload.transactionReference.trim()
		const rows = await db
			.select({ id: clientTokenLedger.id, metadata: clientTokenLedger.metadata })
			.from(clientTokenLedger)
			.where(sql`${clientTokenLedger.metadata} ->> 'billerooRedeemReference' = ${reference}`)
		if (rows.length === 0) return { matched: false, confirmed: false }

		const ok = payload.statusCode.trim().toUpperCase() === BILLEROO_REDEEM_OK_STATUS
		const expectedCode = String(
			(rows[0]!.metadata as Record<string, unknown> | null)?.billerooCompanyCode ?? ""
		)
			.trim()
			.toUpperCase()
		const companyMismatch =
			Boolean(expectedCode) && expectedCode !== payload.companyCode.trim().toUpperCase()
		if (!ok || companyMismatch) {
			this.log.warn(
				`Billeroo redeem webhook for ${reference} not confirmed: status=${payload.statusCode} company=${payload.companyCode} expected=${expectedCode || "?"}`
			)
			return { matched: true, confirmed: false, companyMismatch }
		}

		const voucherReferences = Array.isArray(payload.voucherReference)
			? payload.voucherReference
			: payload.voucherReference
				? [payload.voucherReference]
				: []
		const voucherAmount = payload.voucherAmount === undefined ? null : Number(payload.voucherAmount)
		const confirmedAt = new Date().toISOString()
		for (const row of rows) {
			const meta = (row.metadata ?? {}) as Record<string, unknown>
			await db
				.update(clientTokenLedger)
				.set({
					metadata: {
						...meta,
						billerooRedeemConfirmed: true,
						billerooRedeemConfirmedAt: confirmedAt,
						...(voucherReferences.length ? { billerooVoucherReferences: voucherReferences } : {}),
						...(voucherAmount !== null && Number.isFinite(voucherAmount)
							? { billerooVoucherAmount: voucherAmount }
							: {}),
					},
				})
				.where(eq(clientTokenLedger.id, row.id))
		}
		return { matched: true, confirmed: true }
	}

	/**
	 * Billeroo generate webhook: match invoice → mark succeeded → credit Qredits.
	 * Idempotent via ledger uniqueness on paymentIntentId.
	 */
	async settleTokenPurchaseFromBillerooGenerate(payload: {
		invoiceReference: string
		invoiceAmount: number
		voucherCount: number
		companyCode: string
	}): Promise<{ matched: boolean; credited: boolean }> {
		const invoiceReference = payload.invoiceReference.trim()
		if (!invoiceReference) {
			return { matched: false, credited: false }
		}

		const [intent] = await db
			.select()
			.from(paymentIntents)
			.where(
				and(
					eq(paymentIntents.billerooInvoiceReference, invoiceReference),
					eq(paymentIntents.purpose, "token_purchase")
				)
			)
			.limit(1)

		if (!intent) {
			this.log.warn(`Billeroo generate webhook: unknown invoice ${invoiceReference}`)
			return { matched: false, credited: false }
		}

		const meta =
			typeof intent.metadata === "object" && intent.metadata
				? (intent.metadata as Record<string, unknown>)
				: {}
		const expectedCompany =
			typeof meta.billerooCompanyCode === "string" ? meta.billerooCompanyCode.trim() : ""
		if (expectedCompany && expectedCompany !== payload.companyCode.trim()) {
			this.log.warn(
				`Billeroo generate webhook company mismatch invoice=${invoiceReference} expected=${expectedCompany} got=${payload.companyCode}`
			)
			return { matched: true, credited: false }
		}

		const amountPhp = Math.max(0, Math.floor(Number(intent.amount) || 0))
		const expectedTokens = tokensToCreditFromPurchaseAmount(amountPhp)
		if (
			Math.abs(Number(payload.invoiceAmount) - amountPhp) > 0.01 ||
			Math.floor(Number(payload.voucherCount)) !== expectedTokens
		) {
			this.log.warn(
				`Billeroo generate webhook amount/count mismatch invoice=${invoiceReference} intentAmount=${amountPhp} invoiceAmount=${payload.invoiceAmount} expectedTokens=${expectedTokens} voucherCount=${payload.voucherCount}`
			)
		}

		const capture = buildPaymentCaptureUpdate({ provider: intent.provider })
		const nextMeta = {
			...meta,
			billerooGenerateReceived: true,
			billerooGenerateCompanyCode: payload.companyCode,
			billerooGenerateVoucherCount: payload.voucherCount,
			billerooGenerateInvoiceAmount: payload.invoiceAmount,
		}

		const [updated] = await db
			.update(paymentIntents)
			.set({
				...capture,
				metadata: nextMeta,
			})
			.where(eq(paymentIntents.id, intent.id))
			.returning()

		const finalRow = updated ?? { ...intent, status: "succeeded" as const, metadata: nextMeta }
		const credited = await this.creditFromSucceededPurchase(finalRow)
		return { matched: true, credited: credited.credited }
	}

	private async loadFromCancellationTokens(
		userId: string,
		workspaceSubOrgId: string,
		availableTokens: number
	): Promise<number> {
		const rows = await db
			.select({ remainingValuePhp: clientTokenLedger.remainingValuePhp })
			.from(clientTokenLedger)
			.where(
				and(
					eq(clientTokenLedger.userId, userId),
					eq(clientTokenLedger.workspaceSubOrgId, workspaceSubOrgId),
					inArray(clientTokenLedger.entryType, ["cancel_credit", "cancel_credit_migration"]),
					isNotNull(clientTokenLedger.remainingValuePhp),
					gt(clientTokenLedger.remainingValuePhp, 0)
				)
			)
		const remainingPhp = rows.reduce((sum, row) => sum + Math.max(0, row.remainingValuePhp ?? 0), 0)
		return Math.min(availableTokens, creditPhpToTokens(remainingPhp))
	}

	private async loadFromCancellationTokensTx(
		tx: DbTx,
		userId: string,
		workspaceSubOrgId: string,
		availableTokens: number
	): Promise<number> {
		const rows = await tx
			.select({ remainingValuePhp: clientTokenLedger.remainingValuePhp })
			.from(clientTokenLedger)
			.where(
				and(
					eq(clientTokenLedger.userId, userId),
					eq(clientTokenLedger.workspaceSubOrgId, workspaceSubOrgId),
					inArray(clientTokenLedger.entryType, ["cancel_credit", "cancel_credit_migration"]),
					isNotNull(clientTokenLedger.remainingValuePhp),
					gt(clientTokenLedger.remainingValuePhp, 0)
				)
			)
		const remainingPhp = rows.reduce((sum, row) => sum + Math.max(0, row.remainingValuePhp ?? 0), 0)
		return Math.min(availableTokens, creditPhpToTokens(remainingPhp))
	}

	private async resolveQuoteTotalPhp(appointmentId: string): Promise<number> {
		const [notarialFeePhp, uploadLimitMb, ctc] = await Promise.all([
			resolveMeetingSessionFeeTotal(appointmentId),
			resolveUploadLimitMbForAppointment(appointmentId),
			findCtcReviewForQuoteAppointment(appointmentId),
		])
		const [row] = await db
			.select({
				clientUserId: appointments.clientUserId,
				expectedSessionSignerCount: appointments.expectedSessionSignerCount,
				sessionSignerRoles: appointments.sessionSignerRoles,
				sessionMode: appointments.sessionMode,
				appointmentPurpose: appointments.appointmentPurpose,
				clientRecordingRequested: appointments.clientRecordingRequested,
				enpRecordingRequested: appointments.enpRecordingRequested,
				enpUserId: appointments.enpUserId,
				durationMinutes: appointments.durationMinutes,
				quoteVatApplied: appointments.quoteVatApplied,
			})
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		// RON-238: no platform fee for a Certified True Copy (its Qredit is charged to the ENP).
		const qreditsConsumed = row
			? estimateQuoteAppointmentQreditsConsumed({
					expectedSessionSignerCount: row.expectedSessionSignerCount,
					sessionSignerRoles: row.sessionSignerRoles,
					sessionMode: row.sessionMode,
					appointmentPurpose: row.appointmentPurpose,
					durationMinutes: row.durationMinutes,
					clientRecordingRequested: row.clientRecordingRequested,
					enpRecordingRequested: row.enpRecordingRequested,
					enpUserId: row.enpUserId,
					uploadLimitMb,
					isCtc: Boolean(ctc),
				})
			: 0
		const breakdownTotal = computeTokensMeetingPaymentBreakdown(
			notarialFeePhp,
			qreditsConsumed,
			row?.quoteVatApplied ?? false
		).totalPhp
		return breakdownTotal
	}

	/** Debit wallet tokens for a quote and prefer cancel-origin remaining for segmentation. */
	private async spendTokensOnQuoteTx(
		tx: DbTx,
		input: {
			userId: string
			workspaceSubOrgId: string
			tokens: number
			amountPhp: number
			appointmentId: string
			metadata?: Record<string, unknown>
		}
	): Promise<void> {
		const workspaceSubOrgId = input.workspaceSubOrgId
		const tokens = Math.max(0, Math.floor(input.tokens))
		const amountPhp = Math.max(0, Math.floor(input.amountPhp))
		if (tokens <= 0 || amountPhp <= 0) {
			throw new ORPCError("BAD_REQUEST", { message: "Nothing to apply to this quote" })
		}

		await this.ensureWalletTx(tx, input.userId, workspaceSubOrgId)
		const now = new Date()
		const debited = await atomicDebitTokenWallet(tx, {
			userId: input.userId,
			workspaceSubOrgId,
			tokens,
			now,
		})
		if (!debited) {
			throw new ORPCError("BAD_REQUEST", { message: "Insufficient token balance" })
		}
		const availableTokens = debited.availableTokens

		const credits = await tx
			.select()
			.from(clientTokenLedger)
			.where(
				and(
					eq(clientTokenLedger.userId, input.userId),
					eq(clientTokenLedger.workspaceSubOrgId, workspaceSubOrgId),
					inArray(clientTokenLedger.entryType, ["cancel_credit", "cancel_credit_migration"]),
					isNotNull(clientTokenLedger.remainingValuePhp),
					gt(clientTokenLedger.remainingValuePhp, 0)
				)
			)
			.orderBy(asc(clientTokenLedger.createdAt))

		let remainingPhp = amountPhp
		let remainingTokens = tokens
		for (const credit of credits) {
			if (remainingPhp <= 0 || remainingTokens <= 0) break
			const availablePhp = Math.max(0, credit.remainingValuePhp ?? 0)
			const maxTokensFromCredit = creditPhpToTokens(availablePhp)
			if (maxTokensFromCredit <= 0) continue
			const takeTokens = Math.min(remainingTokens, maxTokensFromCredit)
			const appliedPhp = Math.min(remainingPhp, tokensToPhp(takeTokens))
			if (takeTokens <= 0 || appliedPhp <= 0) continue

			await tx
				.update(clientTokenLedger)
				.set({ remainingValuePhp: availablePhp - tokensToPhp(takeTokens) })
				.where(eq(clientTokenLedger.id, credit.id))

			await tx.insert(clientTokenLedger).values({
				userId: input.userId,
				workspaceSubOrgId,
				amountTokens: -takeTokens,
				balanceAfterTokens: availableTokens,
				entryType: "quote_apply" satisfies ClientTokenLedgerEntryType,
				appointmentId: input.appointmentId,
				sourceLedgerId: credit.id,
				creditValuePhp: appliedPhp,
				metadata: {
					...(input.metadata ?? {}),
					appliedPhp,
					appliedTokens: takeTokens,
					fromCancellation: true,
				},
				createdAt: now,
			})
			remainingPhp -= appliedPhp
			remainingTokens -= takeTokens
		}

		if (remainingTokens > 0) {
			const appliedPhp = Math.min(remainingPhp, tokensToPhp(remainingTokens))
			await tx.insert(clientTokenLedger).values({
				userId: input.userId,
				workspaceSubOrgId,
				amountTokens: -remainingTokens,
				balanceAfterTokens: availableTokens,
				entryType: "quote_apply" satisfies ClientTokenLedgerEntryType,
				appointmentId: input.appointmentId,
				creditValuePhp: appliedPhp,
				metadata: {
					...(input.metadata ?? {}),
					appliedPhp,
					appliedTokens: remainingTokens,
					fromCancellation: false,
				},
				createdAt: now,
			})
		}
	}

	private async loadBalance(
		userId: string,
		workspaceSubOrgId: string,
		sync?: BillerooWalletSync
	): Promise<TokenBalance> {
		const wallet = sync ?? (await this.storedWalletSync(userId, workspaceSubOrgId))
		const fromCancellationTokens = await this.loadFromCancellationTokens(
			userId,
			workspaceSubOrgId,
			wallet.availableTokens
		)
		const ledgerRows = await db
			.select()
			.from(clientTokenLedger)
			.where(
				and(
					eq(clientTokenLedger.userId, userId),
					eq(clientTokenLedger.workspaceSubOrgId, workspaceSubOrgId)
				)
			)
			.orderBy(desc(clientTokenLedger.createdAt))
			.limit(500)
		const recent = ledgerRows.slice(0, 20)

		const resolved = resolveOutstandingTokenDebts(
			ledgerRows.map(row => ({
				id: row.id,
				entryType: row.entryType,
				appointmentId: row.appointmentId,
				createdAt: row.createdAt,
				metadata: row.metadata ?? null,
			})),
			wallet.tokenDebt
		)

		const appointmentIds = [
			...new Set(
				resolved
					.map(d => d.appointmentId)
					.filter((id): id is string => typeof id === "string" && id.length > 0)
			),
		]
		const titleById = new Map<string, string>()
		if (appointmentIds.length > 0) {
			const aptRows = await db
				.select({ id: appointments.id, title: appointments.title })
				.from(appointments)
				.where(inArray(appointments.id, appointmentIds))
			for (const apt of aptRows) {
				titleById.set(apt.id, apt.title)
			}
		}

		const outstandingDebts = resolved.map(d => ({
			ledgerId: d.ledgerId,
			entryType: d.entryType as TokenBalance["outstandingDebts"][number]["entryType"],
			amountTokens: d.amountTokens,
			originalAmountTokens: d.originalAmountTokens,
			appointmentId: d.appointmentId,
			appointmentTitle: d.appointmentId ? (titleById.get(d.appointmentId) ?? null) : null,
			createdAt: d.createdAt,
			label: outstandingDebtLabel(d.entryType),
		}))

		const [walletRow] = await db
			.select({ updatedAt: clientTokenWallets.updatedAt })
			.from(clientTokenWallets)
			.where(
				and(
					eq(clientTokenWallets.userId, userId),
					eq(clientTokenWallets.workspaceSubOrgId, workspaceSubOrgId)
				)
			)
			.limit(1)
		return {
			availableTokens: wallet.availableTokens,
			tokenDebt: wallet.tokenDebt,
			bonusTokens: wallet.bonusTokens,
			pendingApprovalTokens: wallet.pendingApprovalTokens,
			billerooAvailableVouchers: wallet.billerooAvailableVouchers,
			fromCancellationTokens,
			outstandingDebts: wallet.tokenDebt > 0 ? outstandingDebts : [],
			recentLedger: recent.map(shapeLedger),
			updatedAt: walletRow?.updatedAt?.toISOString(),
			postpaid: await this.postpaidBalanceState(userId, workspaceSubOrgId),
		}
	}

	private async storedWalletSync(
		userId: string,
		workspaceSubOrgId: string
	): Promise<BillerooWalletSync> {
		const w = await this.loadWalletBuckets(userId, workspaceSubOrgId)
		return {
			availableTokens: w.availableTokens,
			tokenDebt: w.tokenDebt,
			bonusTokens: w.bonusTokens,
			pendingApprovalTokens: storedPendingApprovalTokens(w),
			billerooAvailableVouchers: null,
		}
	}

	private async loadWalletBuckets(
		userId: string,
		workspaceSubOrgId: string
	): Promise<WalletBuckets> {
		return this.loadWalletBucketsTx(db, userId, workspaceSubOrgId)
	}

	private async loadWalletBucketsTx(
		tx: DbTx | typeof db,
		userId: string,
		workspaceSubOrgId: string
	): Promise<WalletBuckets> {
		const [row] = await tx
			.select({
				availableTokens: clientTokenWallets.availableTokens,
				tokenDebt: clientTokenWallets.tokenDebt,
				purchasedTokens: clientTokenWallets.purchasedTokens,
			})
			.from(clientTokenWallets)
			.where(
				and(
					eq(clientTokenWallets.userId, userId),
					eq(clientTokenWallets.workspaceSubOrgId, workspaceSubOrgId)
				)
			)
			.limit(1)
		const sharedBonus = await loadSharedBonusTokens(tx, userId)
		const purchasedTokens = row?.purchasedTokens ?? 0
		const tokenDebt = row?.tokenDebt ?? 0
		/** Prefer stored available (Billeroo-clamped); fall back to purchased + shared free. */
		const availableTokens = row?.availableTokens ?? purchasedTokens + sharedBonus
		return {
			availableTokens,
			tokenDebt,
			bonusTokens: sharedBonus,
			purchasedTokens,
		}
	}

	private async loadWalletState(
		userId: string,
		workspaceSubOrgId: string
	): Promise<{ availableTokens: number; tokenDebt: number }> {
		const [row] = await db
			.select({
				availableTokens: clientTokenWallets.availableTokens,
				tokenDebt: clientTokenWallets.tokenDebt,
			})
			.from(clientTokenWallets)
			.where(
				and(
					eq(clientTokenWallets.userId, userId),
					eq(clientTokenWallets.workspaceSubOrgId, workspaceSubOrgId)
				)
			)
			.limit(1)
		return {
			availableTokens: row?.availableTokens ?? 0,
			tokenDebt: row?.tokenDebt ?? 0,
		}
	}

	private async loadWalletStateTx(
		tx: DbTx,
		userId: string,
		workspaceSubOrgId: string
	): Promise<{ availableTokens: number; tokenDebt: number }> {
		const [row] = await tx
			.select({
				availableTokens: clientTokenWallets.availableTokens,
				tokenDebt: clientTokenWallets.tokenDebt,
			})
			.from(clientTokenWallets)
			.where(
				and(
					eq(clientTokenWallets.userId, userId),
					eq(clientTokenWallets.workspaceSubOrgId, workspaceSubOrgId)
				)
			)
			.limit(1)
		return {
			availableTokens: row?.availableTokens ?? 0,
			tokenDebt: row?.tokenDebt ?? 0,
		}
	}

	private async ensureWalletTx(tx: DbTx, userId: string, workspaceSubOrgId: string): Promise<void> {
		const now = new Date()
		await tx
			.insert(clientTokenWallets)
			.values({
				userId,
				workspaceSubOrgId,
				availableTokens: 0,
				tokenDebt: 0,
				createdAt: now,
				updatedAt: now,
			})
			.onConflictDoNothing()
	}

	private async resolvePersonalWorkspaceSubOrgId(userId: string): Promise<string> {
		const { ensureClientPersonalSubOrgId } = await import("@/common/session/resolve-user-workspace")
		return ensureClientPersonalSubOrgId(userId)
	}

	private async workspaceFromCtx(ctx: QlegalSessionContext): Promise<string> {
		if (ctx.activeSubOrgId?.trim()) return ctx.activeSubOrgId.trim()
		return this.resolvePersonalWorkspaceSubOrgId(ctx.userId)
	}

	/**
	 * ENP wallet workspace for review-request Qredit checks. When someone else (a firm
	 * secretary) acts for the ENP, their session workspace is not the ENP's — use the
	 * ENP's firm wallet (where firm grants land), else the ENP's personal wallet.
	 */
	async resolveEnpWalletWorkspaceForActor(
		ctx: QlegalSessionContext,
		enpUserId: string
	): Promise<string> {
		if (ctx.userId === enpUserId) return this.workspaceFromCtx(ctx)
		const firmSubOrgId = await firmSubOrgIdForEnpUser(enpUserId)
		return firmSubOrgId ?? this.resolvePersonalWorkspaceSubOrgId(enpUserId)
	}

	/**
	 * ENP session wallet for an appointment: firm stamp → firm wallet; otherwise ENP personal.
	 * Ignores client personal stamps so lobby/charge do not read an empty wallet.
	 */
	private async resolveWorkspaceForAppointment(
		appointmentId: string | null | undefined,
		enpUserId: string
	): Promise<string> {
		let stampedWorkspaceSubOrgId: string | null = null
		let stampedKind: string | null = null
		if (appointmentId) {
			const [row] = await db
				.select({
					workspaceSubOrgId: appointments.workspaceSubOrgId,
					kind: subOrgs.kind,
				})
				.from(appointments)
				.leftJoin(
					subOrgs,
					and(eq(subOrgs.id, appointments.workspaceSubOrgId), isNull(subOrgs.deletedAt))
				)
				.where(eq(appointments.id, appointmentId))
				.limit(1)
			stampedWorkspaceSubOrgId = row?.workspaceSubOrgId?.trim() || null
			stampedKind = row?.kind ?? null
		}
		const enpPersonalWorkspaceSubOrgId = await this.resolvePersonalWorkspaceSubOrgId(enpUserId)
		return resolveEnpSessionWalletWorkspace({
			stampedWorkspaceSubOrgId,
			stampedKind,
			enpPersonalWorkspaceSubOrgId,
		})
	}

	private async workspaceFromIntentMetadata(intent: {
		userId: string
		metadata?: unknown
	}): Promise<string> {
		const meta =
			intent.metadata && typeof intent.metadata === "object"
				? (intent.metadata as Record<string, unknown>)
				: null
		const fromMeta =
			typeof meta?.workspaceSubOrgId === "string" ? meta.workspaceSubOrgId.trim() : ""
		if (fromMeta) return fromMeta
		return this.resolvePersonalWorkspaceSubOrgId(intent.userId)
	}
}
