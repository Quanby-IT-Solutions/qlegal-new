import { Injectable, Logger } from "@nestjs/common"
import { ORPCError } from "@orpc/server"
import { and, eq, inArray } from "drizzle-orm"

import {
	WALLET_TOPUP_MAX_PHP,
	WALLET_TOPUP_MIN_PHP,
	WALLET_TOPUP_STEP_PHP,
	type CreateWalletTopUpInput,
	type CreateWalletTopUpResult,
	type MeetingPaymentBrands,
	type WalletTopUpStatus,
} from "@repo/contracts"
import { paymentIntents, users } from "@repo/db/schema"

import {
	isTlpeBrandUnavailableOnTestApi,
	tlpeBrandUnavailableMessage,
} from "@/services/tlpe/tlpe-brand-availability"
import { tlpeWalletTopUpCallbackUrl } from "@/services/tlpe/tlpe-callback-url"
import { trySyncPaymentIntentFromTlpe } from "@/services/tlpe/tlpe-intent-sync"
import { resolveTlpePaymentOption } from "@/services/tlpe/tlpe-options"
import {
	extractTlpeTransactionIdFromCheckoutUrl,
	resolveTlpeCheckoutExternalId,
} from "@/services/tlpe/tlpe-sync-transaction-ids"
import { tlpeConfigured, tlpeDevTestSimulateEnabled } from "@/services/tlpe/tlpe.client"
import { TlpeService } from "@/services/tlpe/tlpe.service"
import { db } from "@/common/database/database.client"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { meetingPaymentDevSkipConfigured } from "@/modules/v1/appointments/lib/meeting-payment-provider"
import { EventsService } from "@/modules/v1/events/events.service"
import { buildPaymentCaptureUpdate } from "@/modules/v1/payments/lib/payment-settlement"
import { verifyGatewayOwnsIntentOrReject } from "@/modules/v1/payments/lib/verify-gateway-owns-intent"
import { assertPaymentsModuleEnabled } from "@/modules/v1/platform-modules/lib/payments-module"

import { WalletService } from "./wallet.service"

const PURPOSE = "wallet_topup" as const

type PaymentIntentRow = typeof paymentIntents.$inferSelect

function requireActiveWorkspaceSubOrgId(ctx: QlegalSessionContext): string {
	const id = ctx.activeSubOrgId?.trim()
	if (!id) {
		throw new ORPCError("BAD_REQUEST", { message: "No active workspace" })
	}
	return id
}

function isValidTopUpAmountPhp(amountPhp: number): boolean {
	const n = Math.floor(Number(amountPhp) || 0)
	if (n < WALLET_TOPUP_MIN_PHP || n > WALLET_TOPUP_MAX_PHP) return false
	return n % WALLET_TOPUP_STEP_PHP === 0
}

function paymentMetadata(row: typeof paymentIntents.$inferSelect): {
	qrCode: string | null
	checkoutUrl: string | null
	paymentBrandLabel: string | null
} {
	const meta =
		typeof row.metadata === "object" && row.metadata
			? (row.metadata as Record<string, unknown>)
			: {}
	const checkoutUrl = typeof meta.checkoutUrl === "string" ? meta.checkoutUrl.trim() || null : null
	const qrCode = typeof meta.qrCode === "string" ? meta.qrCode.trim() || null : null
	const paymentBrandLabel =
		typeof meta.paymentBrandLabel === "string" ? meta.paymentBrandLabel.trim() || null : null
	return {
		qrCode: qrCode ?? checkoutUrl,
		checkoutUrl,
		paymentBrandLabel,
	}
}

@Injectable()
export class WalletTopUpService {
	private readonly log = new Logger(WalletTopUpService.name)

	constructor(
		private readonly tlpe: TlpeService,
		private readonly events: EventsService,
		private readonly wallet: WalletService
	) {}

	async listTopUpBrands(_ctx: QlegalSessionContext | null): Promise<MeetingPaymentBrands> {
		await assertPaymentsModuleEnabled()
		try {
			return await this.tlpe.listPaymentBrands()
		} catch (e) {
			const message = e instanceof Error ? e.message : "Could not load TLPE payment brands"
			throw new ORPCError("BAD_GATEWAY", { message })
		}
	}

	async createTopUp(
		ctx: QlegalSessionContext | null,
		input: CreateWalletTopUpInput
	): Promise<CreateWalletTopUpResult> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		await assertPaymentsModuleEnabled()

		const amountPhp = Math.floor(input.amountPhp)
		if (!isValidTopUpAmountPhp(amountPhp)) {
			throw new ORPCError("BAD_REQUEST", {
				message: `Amount must be a multiple of ₱${WALLET_TOPUP_STEP_PHP} between ₱${WALLET_TOPUP_MIN_PHP} and ₱${WALLET_TOPUP_MAX_PHP.toLocaleString("en-PH")}`,
			})
		}

		const devSkip = meetingPaymentDevSkipConfigured()
		if (!devSkip && !tlpeConfigured()) {
			throw new ORPCError("SERVICE_UNAVAILABLE", {
				message: "AltPayNet TLPE is not configured on this server",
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
						eq(paymentIntents.purpose, PURPOSE),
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
					description: `QLegal Wallet top-up · ₱${amountPhp} (dev simulated)`,
					purpose: PURPOSE,
					provider: "tlpe",
					paidAt: now,
					metadata: {
						simulatedDev: true,
						paymentOptionCode: "DEV_SKIP",
						paymentBrandLabel: "Dev simulate (no charge)",
						workspaceSubOrgId: requireActiveWorkspaceSubOrgId(ctx),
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

			await this.wallet.creditFromSucceededTopUp(intent)
			this.emitTopUp(ctx.userId, intent.id)

			return {
				paymentIntentId: intent.id,
				checkoutUrl: null,
				amountPhp,
				status: "succeeded",
				qrCode: null,
				selectedPaymentBrand: "Dev simulate (no charge)",
				tlpeTestMode: true,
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

		const now = new Date()
		const [clientUser] = await db
			.select({ email: users.email, name: users.name })
			.from(users)
			.where(eq(users.id, ctx.userId))
			.limit(1)

		await db
			.update(paymentIntents)
			.set({ status: "cancelled", updatedAt: now })
			.where(
				and(
					eq(paymentIntents.userId, ctx.userId),
					eq(paymentIntents.purpose, PURPOSE),
					inArray(paymentIntents.status, ["pending", "processing"])
				)
			)

		const workspaceSubOrgId = requireActiveWorkspaceSubOrgId(ctx)

		const [intent] = await db
			.insert(paymentIntents)
			.values({
				userId: ctx.userId,
				amount: amountPhp,
				currency: "PHP",
				status: "pending",
				description: `QLegal Wallet top-up · ₱${amountPhp}`,
				purpose: PURPOSE,
				provider: "tlpe",
				metadata: { workspaceSubOrgId },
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
				description: `QLegal Wallet · ₱${amountPhp}`,
				callbackUrl: tlpeWalletTopUpCallbackUrl(intent.id),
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
						workspaceSubOrgId,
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
				amountPhp,
				status: finalRow.status,
				qrCode: meta.qrCode,
				selectedPaymentBrand: meta.paymentBrandLabel,
				tlpeTestMode: this.tlpe.isTestMode() || tlpeDevTestSimulateEnabled(),
			}
		} catch (e) {
			await db
				.update(paymentIntents)
				.set({ status: "failed", updatedAt: new Date() })
				.where(eq(paymentIntents.id, intent.id))
			if (e instanceof ORPCError) throw e
			const msg = e instanceof Error ? e.message : String(e)
			this.log.error(`Wallet top-up checkout failed: ${msg}`)
			throw new ORPCError("BAD_GATEWAY", {
				message: `AltPayNet payment request failed: ${msg}`,
			})
		}
	}

	async getTopUpStatus(
		ctx: QlegalSessionContext | null,
		input: {
			paymentIntentId: string
			syncFromRemote?: boolean
			tlpeTransactionId?: string
		}
	): Promise<WalletTopUpStatus> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		await assertPaymentsModuleEnabled()

		const [row] = await db
			.select()
			.from(paymentIntents)
			.where(and(eq(paymentIntents.id, input.paymentIntentId), eq(paymentIntents.purpose, PURPOSE)))
			.limit(1)
		if (!row || row.userId !== ctx.userId) {
			throw new ORPCError("NOT_FOUND", { message: "Top-up payment not found" })
		}

		let intent = row
		if (intent.status === "succeeded") {
			await this.wallet.creditFromSucceededTopUp(intent)
			this.emitTopUp(ctx.userId, intent.id)
		} else if (
			(intent.status === "pending" || intent.status === "processing") &&
			input.syncFromRemote
		) {
			/** Status polls are DB-only; TLPE sync only on AltPayNet return (force). */
			const synced = await this.trySyncAndCredit(intent, {
				force: true,
				transactionIdHint: input.tlpeTransactionId,
			})
			if (synced) intent = synced
		}

		const meta = paymentMetadata(intent)
		const availableBalancePhp = await this.wallet.loadAvailableBalancePhp(
			ctx.userId,
			ctx.activeSubOrgId
		)
		return {
			paymentIntentId: intent.id,
			status: intent.status,
			paid: intent.status === "succeeded",
			amountPhp: Math.floor(intent.amount),
			checkoutUrl: meta.checkoutUrl,
			qrCode: meta.qrCode,
			selectedPaymentBrand: meta.paymentBrandLabel,
			availableBalancePhp,
		}
	}

	/** Sync TLPE status on AltPayNet return, mark succeeded, and credit the peso wallet. */
	private async trySyncAndCredit(
		intent: PaymentIntentRow,
		opts?: { force?: boolean; transactionIdHint?: string | null }
	): Promise<PaymentIntentRow | null> {
		if (!this.tlpe.isConfigured()) return null

		const hint = opts?.transactionIdHint?.trim() || null
		const remote = await trySyncPaymentIntentFromTlpe({
			intentId: intent.id,
			externalId: intent.externalId,
			metadata: intent.metadata,
			transactionIdHint: hint,
			log: this.log,
			logLabel: "TLPE wallet top-up sync failed",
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
			source: "wallet.trySyncAndCredit",
		})
		if (!owned) return null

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
			await this.wallet.creditFromSucceededTopUp(finalRow)
			this.emitTopUp(intent.userId, finalRow.id)
		}
		return finalRow
	}

	private emitTopUp(userId: string, paymentIntentId: string) {
		this.events.emitToUser(userId, "wallet:topup-updated", {
			paymentIntentId,
			status: "succeeded" as const,
		})
	}
}
