import { Inject, Injectable, Logger } from "@nestjs/common"
import { ORPCError } from "@orpc/server"
import { and, count, desc, eq, inArray, or } from "drizzle-orm"

import type {
	CreateSubOrgRestockPurchaseResult,
	CreditSubOrgTokensResult,
	EnpTokenGrantRequest,
	ListEnpTokenGrantRequestsResult,
	ListSubOrgTokenAllocationsResult,
	ListSubOrgTokenMembersResult,
	SubOrgRestockPaymentBrands,
	SubOrgRestockPurchaseStatus,
	SubOrgTokenAllocationRequest,
	SubOrgTokenGrantResult,
	SubOrgTokenPool,
} from "@repo/contracts"
import {
	clientTokenLedger,
	clientTokenWallets,
	enpProfiles,
	enpTokenGrantRequests,
	paymentIntents,
	platformTokenLedger,
	subOrgs,
	subOrgTokenAllocationRequests,
	subOrgTokenLedger,
	subOrgTokenWallets,
	users,
	type ClientTokenLedgerEntryType,
} from "@repo/db/schema"

import { BillerooService } from "@/services/billeroo/billeroo.service"
import { EMAIL_ADAPTER, type EmailAdapter } from "@/services/email/email-adapter"
import {
	isTlpeBrandUnavailableOnTestApi,
	tlpeBrandUnavailableMessage,
} from "@/services/tlpe/tlpe-brand-availability"
import { tlpeSubOrgTokenAllocationCallbackUrl } from "@/services/tlpe/tlpe-callback-url"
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
import { publicAppUrl, quanbyTokenBankTransferInstructions } from "@/config/env.config"
import { tenantSubOrgIds } from "@/modules/v1/admin/lib/tenant-admin-scope"
import { meetingPaymentDevSkipConfigured } from "@/modules/v1/appointments/lib/meeting-payment-provider"
import { atomicCreditTokenWalletAgainstDebt } from "@/modules/v1/payments/lib/atomic-balance"
import { buildPaymentCaptureUpdate } from "@/modules/v1/payments/lib/payment-settlement"
import { verifyGatewayOwnsIntentOrReject } from "@/modules/v1/payments/lib/verify-gateway-owns-intent"
import {
	isValidTokenPurchaseAmountPhp,
	TOKEN_PHP_PER_TOKEN,
	TOKEN_PURCHASE_MAX_PHP,
	TOKEN_PURCHASE_MIN_PHP,
	tokensToCreditFromPurchaseAmount,
} from "@/modules/v1/tokens/lib/token-purchase"

import { EventsService } from "../events/events.service"
import { atomicDebitPlatformTokenWallet } from "../warehouse-tokens/lib/token-supply-wallets"
import { shouldCreditSubOrgTokenAllocation } from "./lib/allocation-credit"
import { managedFirmSubOrgIdForEnp } from "./lib/firm-enp-token-scope"
import {
	atomicCreditSubOrgTokenWallet,
	atomicDebitSubOrgTokenWallet,
	ensureSubOrgTokenWalletTx,
} from "./lib/sub-org-token-wallet"

type DbTx = Parameters<Parameters<typeof db.transaction>[0]>[0]
type PaymentIntentRow = typeof paymentIntents.$inferSelect
type AllocationRow = typeof subOrgTokenAllocationRequests.$inferSelect
type GrantRow = typeof enpTokenGrantRequests.$inferSelect

const RESTOCK_PURPOSE = "sub_org_token_allocation" as const

function paymentMetadata(row: PaymentIntentRow): {
	checkoutUrl: string | null
	qrCode: string | null
	paymentBrandLabel: string | null
	subOrgId: string | null
	tokensToCredit: number | null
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
	const subOrgId = typeof meta.subOrgId === "string" ? meta.subOrgId.trim() || null : null
	const tokensRaw = meta.tokensToCredit
	const tokensToCredit =
		typeof tokensRaw === "number" && Number.isFinite(tokensRaw)
			? Math.floor(tokensRaw)
			: typeof tokensRaw === "string" && /^\d+$/.test(tokensRaw.trim())
				? Number.parseInt(tokensRaw.trim(), 10)
				: null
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
		subOrgId,
		tokensToCredit,
		billerooInvoiceReference: fromCol ?? fromMeta,
		billerooPaymentEmail,
	}
}

function shapeAllocation(
	row: AllocationRow,
	orgName: string,
	requestedByName: string,
	requestedByEmail: string
): SubOrgTokenAllocationRequest {
	return {
		id: row.id,
		subOrgId: row.subOrgId,
		subOrgName: orgName,
		requestedByUserId: row.requestedByUserId,
		requestedByName,
		requestedByEmail,
		requestedTokens: row.requestedTokens,
		quotedAmountPhp: row.quotedAmountPhp,
		status: row.status,
		createdAt: row.createdAt.toISOString(),
		quotedAt: row.quotedAt?.toISOString() ?? null,
		updatedAt: row.updatedAt.toISOString(),
	}
}

function shapeGrant(row: GrantRow, enpName: string, enpEmail: string): EnpTokenGrantRequest {
	return {
		id: row.id,
		subOrgId: row.subOrgId,
		enpUserId: row.enpUserId,
		enpName,
		enpEmail,
		requestedTokens: row.requestedTokens,
		status: row.status,
		createdAt: row.createdAt.toISOString(),
		decidedAt: row.decidedAt?.toISOString() ?? null,
	}
}

@Injectable()
export class SubOrgTokensService {
	private readonly log = new Logger(SubOrgTokensService.name)

	constructor(
		private readonly events: EventsService,
		@Inject(EMAIL_ADAPTER) private readonly email: EmailAdapter,
		private readonly tlpe: TlpeService,
		private readonly billeroo: BillerooService
	) {}

	private requireUser(ctx: QlegalSessionContext | null): string {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		return ctx.userId
	}

	private requireTenantSubOrgId(ctx: QlegalSessionContext | null): string {
		this.requireUser(ctx)
		const ids = tenantSubOrgIds(ctx)
		if (!ids || ids.length === 0) {
			throw new ORPCError("FORBIDDEN", { message: "No sub-organization is assigned to this admin" })
		}
		return ids[0]!
	}

	async listAllocations(input: {
		status?: SubOrgTokenAllocationRequest["status"]
		limit?: number
		offset?: number
	}): Promise<ListSubOrgTokenAllocationsResult> {
		const limit = input.limit ?? 50
		const offset = input.offset ?? 0
		const statusFilter = input.status
			? eq(subOrgTokenAllocationRequests.status, input.status)
			: undefined

		const [totalRow] = await db
			.select({ n: count() })
			.from(subOrgTokenAllocationRequests)
			.where(statusFilter)

		const rows = await db
			.select({
				request: subOrgTokenAllocationRequests,
				orgName: subOrgs.name,
				requestedByName: users.name,
				requestedByEmail: users.email,
			})
			.from(subOrgTokenAllocationRequests)
			.innerJoin(subOrgs, eq(subOrgTokenAllocationRequests.subOrgId, subOrgs.id))
			.innerJoin(users, eq(subOrgTokenAllocationRequests.requestedByUserId, users.id))
			.where(statusFilter)
			.orderBy(desc(subOrgTokenAllocationRequests.createdAt))
			.limit(limit)
			.offset(offset)

		return {
			total: Number(totalRow?.n ?? 0),
			items: rows.map(r =>
				shapeAllocation(r.request, r.orgName, r.requestedByName, r.requestedByEmail)
			),
		}
	}

	async approveAllocation(
		input: { requestId: string },
		actorUserId: string
	): Promise<SubOrgTokenAllocationRequest> {
		const now = new Date()
		const result = await db.transaction(async tx => {
			const [updated] = await tx
				.update(subOrgTokenAllocationRequests)
				.set({
					quotedByUserId: actorUserId,
					quotedAt: now,
					status: "approved",
					updatedAt: now,
				})
				.where(
					and(
						eq(subOrgTokenAllocationRequests.id, input.requestId),
						eq(subOrgTokenAllocationRequests.status, "pending")
					)
				)
				.returning()
			if (!updated) {
				throw new ORPCError("BAD_REQUEST", {
					message: "Only a pending request can be approved",
				})
			}
			const tokensToCredit = updated.requestedTokens
			const platform = await atomicDebitPlatformTokenWallet(tx, {
				tokens: tokensToCredit,
				now,
			})
			if (!platform) {
				throw new ORPCError("BAD_REQUEST", {
					message:
						"QLegal does not have enough Qredits in the warehouse to fulfill this request. Ask Quanby ops to restock the Qredit Warehouse first.",
				})
			}
			const credited = await atomicCreditSubOrgTokenWallet(tx, {
				subOrgId: updated.subOrgId,
				tokens: tokensToCredit,
				now,
			})
			await tx.insert(subOrgTokenLedger).values({
				subOrgId: updated.subOrgId,
				amountTokens: tokensToCredit,
				balanceAfterTokens: credited.availableTokens,
				entryType: "allocation_purchase",
				allocationRequestId: updated.id,
				actorUserId,
				metadata: { tokensToCredit, source: "warehouse_grant" },
				createdAt: now,
			})
			await tx.insert(platformTokenLedger).values({
				amountTokens: -tokensToCredit,
				balanceAfterTokens: platform.availableTokens,
				entryType: "sub_org_allocation",
				allocationRequestId: updated.id,
				actorUserId,
				metadata: { subOrgId: updated.subOrgId, tokensToCredit },
				createdAt: now,
			})
			return updated
		})
		const shaped = await this.loadAllocation(result.id)
		void this.sendApprovedEmail(shaped).catch(err => {
			this.log.warn(
				`Failed to email allocation approval ${result.id}: ${err instanceof Error ? err.message : String(err)}`
			)
		})
		return shaped
	}

	async rejectAllocation(
		input: { requestId: string; reason?: string },
		_actorUserId: string
	): Promise<SubOrgTokenAllocationRequest> {
		const now = new Date()
		const [updated] = await db
			.update(subOrgTokenAllocationRequests)
			.set({
				status: "rejected",
				rejectedReason: input.reason?.trim() || null,
				updatedAt: now,
			})
			.where(
				and(
					eq(subOrgTokenAllocationRequests.id, input.requestId),
					inArray(subOrgTokenAllocationRequests.status, ["pending"])
				)
			)
			.returning()
		if (!updated) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Only a pending request can be rejected",
			})
		}
		return this.loadAllocation(updated.id)
	}

	async getPool(ctx: QlegalSessionContext | null): Promise<SubOrgTokenPool> {
		const subOrgId = this.requireTenantSubOrgId(ctx)
		await db.transaction(async tx => {
			await ensureSubOrgTokenWalletTx(tx, subOrgId)
		})
		const [org] = await db
			.select({ name: subOrgs.name })
			.from(subOrgs)
			.where(eq(subOrgs.id, subOrgId))
			.limit(1)
		const [wallet] = await db
			.select()
			.from(subOrgTokenWallets)
			.where(eq(subOrgTokenWallets.subOrgId, subOrgId))
			.limit(1)
		const [open] = await db
			.select()
			.from(subOrgTokenAllocationRequests)
			.where(
				and(
					eq(subOrgTokenAllocationRequests.subOrgId, subOrgId),
					eq(subOrgTokenAllocationRequests.status, "pending")
				)
			)
			.orderBy(desc(subOrgTokenAllocationRequests.createdAt))
			.limit(1)
		const ledger = await db
			.select()
			.from(subOrgTokenLedger)
			.where(eq(subOrgTokenLedger.subOrgId, subOrgId))
			.orderBy(desc(subOrgTokenLedger.createdAt))
			.limit(20)
		const bank = quanbyTokenBankTransferInstructions()
		return {
			subOrgId,
			subOrgName: org?.name ?? "Sub-organization",
			availableTokens: wallet?.availableTokens ?? 0,
			openAllocation: open
				? {
						id: open.id,
						requestedTokens: open.requestedTokens,
						quotedAmountPhp: open.quotedAmountPhp,
						status: open.status,
						createdAt: open.createdAt.toISOString(),
					}
				: null,
			bankTransfer: {
				bankName: bank.bankName,
				accountName: bank.accountName,
				accountNumber: bank.accountNumber,
				notes: bank.notes,
				phpPerToken: TOKEN_PHP_PER_TOKEN,
			},
			recentLedger: ledger.map(row => ({
				id: row.id,
				amountTokens: row.amountTokens,
				balanceAfterTokens: row.balanceAfterTokens,
				entryType: row.entryType,
				paymentIntentId: row.paymentIntentId,
				allocationRequestId: row.allocationRequestId,
				grantRequestId: row.grantRequestId,
				enpUserId: row.enpUserId,
				createdAt: row.createdAt.toISOString(),
			})),
			updatedAt: (wallet?.updatedAt ?? new Date()).toISOString(),
		}
	}

	async createAllocation(
		_ctx: QlegalSessionContext | null,
		_input: { requestedTokens: number }
	): Promise<SubOrgTokenAllocationRequest> {
		throw new ORPCError("BAD_REQUEST", {
			message:
				"Sub-organization token restock no longer uses in-app requests. Transfer payment to Quanby's bank account, then wait for a superadmin to credit your inventory.",
		})
	}

	/**
	 * Superadmin credits a firm/sub-org inventory after confirming an offline bank transfer.
	 * Debits the NotarioPH pool; does not create an allocation request row.
	 */
	async creditSubOrgTokens(
		input: { subOrgId: string; tokens: number },
		actorUserId: string
	): Promise<CreditSubOrgTokensResult> {
		const tokensToCredit = Math.floor(input.tokens)
		if (tokensToCredit <= 0) {
			throw new ORPCError("BAD_REQUEST", { message: "Tokens must be a positive integer" })
		}
		const subOrgId = input.subOrgId.trim()
		if (!subOrgId) {
			throw new ORPCError("BAD_REQUEST", { message: "Sub-organization is required" })
		}

		const [org] = await db
			.select({ id: subOrgs.id, name: subOrgs.name, ownerId: subOrgs.ownerId })
			.from(subOrgs)
			.where(eq(subOrgs.id, subOrgId))
			.limit(1)
		if (!org) {
			throw new ORPCError("NOT_FOUND", { message: "Sub-organization not found" })
		}

		const now = new Date()
		const credited = await db.transaction(async tx => {
			const platform = await atomicDebitPlatformTokenWallet(tx, {
				tokens: tokensToCredit,
				now,
			})
			if (!platform) {
				throw new ORPCError("BAD_REQUEST", {
					message:
						"QLegal does not have enough Qredits in the warehouse to fulfill this credit. Ask Quanby ops to restock the Qredit Warehouse first.",
				})
			}
			const wallet = await atomicCreditSubOrgTokenWallet(tx, {
				subOrgId,
				tokens: tokensToCredit,
				now,
			})
			await tx.insert(subOrgTokenLedger).values({
				subOrgId,
				amountTokens: tokensToCredit,
				balanceAfterTokens: wallet.availableTokens,
				entryType: "allocation_purchase",
				actorUserId,
				metadata: {
					tokensToCredit,
					source: "manual_bank_transfer",
					expectedAmountPhp: tokensToCredit * TOKEN_PHP_PER_TOKEN,
				},
				createdAt: now,
			})
			await tx.insert(platformTokenLedger).values({
				amountTokens: -tokensToCredit,
				balanceAfterTokens: platform.availableTokens,
				entryType: "sub_org_allocation",
				actorUserId,
				metadata: {
					subOrgId,
					tokensToCredit,
					source: "manual_bank_transfer",
				},
				createdAt: now,
			})
			return wallet
		})

		void this.sendCreditedEmail({
			subOrgId,
			subOrgName: org.name,
			ownerId: org.ownerId,
			tokensCredited: tokensToCredit,
		}).catch(err => {
			this.log.warn(
				`Failed to email firm token credit for ${subOrgId}: ${err instanceof Error ? err.message : String(err)}`
			)
		})

		return {
			ok: true,
			subOrgId,
			subOrgName: org.name,
			tokensCredited: tokensToCredit,
			availableTokens: credited.availableTokens,
			expectedAmountPhp: tokensToCredit * TOKEN_PHP_PER_TOKEN,
		}
	}

	async listRestockPaymentBrands(
		ctx: QlegalSessionContext | null
	): Promise<SubOrgRestockPaymentBrands> {
		this.requireTenantSubOrgId(ctx)

		if (this.billeroo.isConfigured()) {
			return {
				integrationProcess: "easy_payment_link",
				brands: [],
				checkoutMode: "billeroo",
			}
		}

		if (meetingPaymentDevSkipConfigured()) {
			return {
				integrationProcess: "easy_payment_link",
				brands: [
					{
						code: "DEV_SKIP",
						label: "Dev simulate (no charge)",
						checkoutProcess: "easy_payment_link_selector",
						processSummary:
							"Development payment skip — firm Qredits are credited immediately without AltPayNet.",
						clientSteps: [
							"Confirm the restock amount",
							"Qredits are credited to firm inventory instantly (MEETING_PAYMENT_DEV_SKIP)",
						],
					},
				],
				checkoutMode: "tlpe",
			}
		}

		if (!tlpeConfigured()) {
			throw new ORPCError("SERVICE_UNAVAILABLE", {
				message: "AltPayNet TLPE is not configured on this server",
			})
		}
		try {
			const brands = await this.tlpe.listPaymentBrands()
			return { ...brands, checkoutMode: "tlpe" }
		} catch (e) {
			const message = e instanceof Error ? e.message : "Could not load TLPE payment brands"
			throw new ORPCError("BAD_GATEWAY", { message })
		}
	}

	async createRestockPurchase(
		ctx: QlegalSessionContext | null,
		input: { amountPhp: number; paymentOptionCode?: string }
	): Promise<CreateSubOrgRestockPurchaseResult> {
		const userId = this.requireUser(ctx)
		const subOrgId = this.requireTenantSubOrgId(ctx)

		const amountPhp = Math.floor(input.amountPhp)
		if (!isValidTokenPurchaseAmountPhp(amountPhp)) {
			throw new ORPCError("BAD_REQUEST", {
				message: `Amount must be a multiple of ₱${TOKEN_PHP_PER_TOKEN} between ₱${TOKEN_PURCHASE_MIN_PHP} and ₱${TOKEN_PURCHASE_MAX_PHP.toLocaleString("en-PH")}`,
			})
		}
		const tokensToCredit = tokensToCreditFromPurchaseAmount(amountPhp)
		const devSkip = meetingPaymentDevSkipConfigured()
		const useBilleroo = this.billeroo.isConfigured()

		if (!devSkip && !useBilleroo && !tlpeConfigured()) {
			throw new ORPCError("SERVICE_UNAVAILABLE", {
				message: "Firm restock is not configured on this server (Billeroo or AltPayNet TLPE)",
			})
		}

		if (devSkip) {
			const now = new Date()
			await db
				.update(paymentIntents)
				.set({ status: "cancelled", updatedAt: now })
				.where(
					and(
						eq(paymentIntents.userId, userId),
						eq(paymentIntents.purpose, RESTOCK_PURPOSE),
						inArray(paymentIntents.status, ["pending", "processing"])
					)
				)

			const [intent] = await db
				.insert(paymentIntents)
				.values({
					userId,
					amount: amountPhp,
					currency: "PHP",
					status: "succeeded",
					description: `Firm inventory restock · ${tokensToCredit} Qredits (dev simulated)`,
					purpose: RESTOCK_PURPOSE,
					provider: "tlpe",
					metadata: {
						subOrgId,
						tokensToCredit,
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

			await this.creditFromSucceededAllocation(intent)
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

		/** Billeroo path: invoice via purchase-request; firm admin pays from the email Billeroo sends. */
		if (useBilleroo) {
			const now = new Date()
			let billerooCompany: Awaited<ReturnType<BillerooService["ensureCompanyForFirmRestock"]>>
			try {
				billerooCompany = await this.billeroo.ensureCompanyForFirmRestock(userId, subOrgId)
			} catch (e) {
				const msg = e instanceof Error ? e.message : String(e)
				if (/phone|email|not found|required/i.test(msg)) {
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
					billerooInvoiceReference: null,
					updatedAt: now,
				})
				.where(
					and(
						eq(paymentIntents.userId, userId),
						eq(paymentIntents.purpose, RESTOCK_PURPOSE),
						inArray(paymentIntents.status, ["pending", "processing"])
					)
				)

			const [intent] = await db
				.insert(paymentIntents)
				.values({
					userId,
					amount: amountPhp,
					currency: "PHP",
					status: "pending",
					description: `Firm inventory restock · ${tokensToCredit} Qredits`,
					purpose: RESTOCK_PURPOSE,
					provider: "billeroo",
					metadata: {
						subOrgId,
						tokensToCredit,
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
							subOrgId,
							tokensToCredit,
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

		const now = new Date()
		const [clientUser] = await db
			.select({ email: users.email, name: users.name })
			.from(users)
			.where(eq(users.id, userId))
			.limit(1)

		/** Cancel abandoned checkouts so status polls / balance sync cannot stampede TLPE. */
		await db
			.update(paymentIntents)
			.set({ status: "cancelled", updatedAt: now })
			.where(
				and(
					eq(paymentIntents.userId, userId),
					eq(paymentIntents.purpose, RESTOCK_PURPOSE),
					inArray(paymentIntents.status, ["pending", "processing"])
				)
			)

		const [intent] = await db
			.insert(paymentIntents)
			.values({
				userId,
				amount: amountPhp,
				currency: "PHP",
				status: "pending",
				description: `Firm inventory restock · ${tokensToCredit} Qredits`,
				purpose: RESTOCK_PURPOSE,
				provider: "tlpe",
				metadata: {
					subOrgId,
					tokensToCredit,
				},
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
				description: `QLegal firm inventory · ${tokensToCredit} Qredits`,
				callbackUrl: tlpeSubOrgTokenAllocationCallbackUrl(intent.id),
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
						subOrgId,
						tokensToCredit,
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

	async getRestockPurchaseStatus(
		ctx: QlegalSessionContext | null,
		paymentIntentId: string,
		opts?: { syncFromRemote?: boolean; tlpeTransactionId?: string | null }
	): Promise<SubOrgRestockPurchaseStatus> {
		const userId = this.requireUser(ctx)
		const subOrgId = this.requireTenantSubOrgId(ctx)

		const [intent] = await db
			.select()
			.from(paymentIntents)
			.where(
				and(
					eq(paymentIntents.id, paymentIntentId),
					eq(paymentIntents.userId, userId),
					eq(paymentIntents.purpose, RESTOCK_PURPOSE)
				)
			)
			.limit(1)

		if (!intent) {
			throw new ORPCError("NOT_FOUND", { message: "Firm restock purchase not found" })
		}

		const intentMeta = paymentMetadata(intent)
		if (intentMeta.subOrgId && intentMeta.subOrgId !== subOrgId) {
			throw new ORPCError("NOT_FOUND", { message: "Firm restock purchase not found" })
		}

		let row = intent
		if (row.status === "succeeded") {
			await this.creditFromSucceededAllocation(row)
		} else if (
			(row.status === "pending" || row.status === "processing") &&
			opts?.syncFromRemote &&
			row.provider !== "billeroo"
		) {
			const synced = await this.trySyncAndCreditRestock(row, {
				force: true,
				transactionIdHint: opts?.tlpeTransactionId,
			})
			if (synced) row = synced
		}

		const meta = paymentMetadata(row)
		const amountPhp = Math.max(0, Math.floor(Number(row.amount) || 0))
		const tokensToCredit =
			meta.tokensToCredit && meta.tokensToCredit > 0
				? meta.tokensToCredit
				: tokensToCreditFromPurchaseAmount(amountPhp)

		let availableTokens: number | undefined
		if (row.status === "succeeded") {
			const [wallet] = await db
				.select({ availableTokens: subOrgTokenWallets.availableTokens })
				.from(subOrgTokenWallets)
				.where(eq(subOrgTokenWallets.subOrgId, subOrgId))
				.limit(1)
			availableTokens = wallet?.availableTokens ?? 0
		}

		return {
			paymentIntentId: row.id,
			status: row.status,
			paid: row.status === "succeeded",
			amountPhp,
			tokensToCredit,
			checkoutUrl: meta.checkoutUrl,
			qrCode: meta.qrCode,
			selectedPaymentBrand: meta.paymentBrandLabel,
			availableTokens,
			billerooInvoiceReference: meta.billerooInvoiceReference,
			billerooPaymentEmail: meta.billerooPaymentEmail,
		}
	}

	/**
	 * Billeroo generate webhook: match restock invoice → mark succeeded → credit firm pool.
	 * Idempotent via ledger uniqueness on paymentIntentId.
	 */
	async settleRestockFromBillerooGenerate(payload: {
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
					eq(paymentIntents.purpose, RESTOCK_PURPOSE)
				)
			)
			.limit(1)

		if (!intent) {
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
				`Billeroo generate webhook company mismatch (restock) invoice=${invoiceReference} expected=${expectedCompany} got=${payload.companyCode}`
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
				`Billeroo generate webhook amount/count mismatch (restock) invoice=${invoiceReference} intentAmount=${amountPhp} invoiceAmount=${payload.invoiceAmount} expectedTokens=${expectedTokens} voucherCount=${payload.voucherCount}`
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
		const credited = await this.creditFromSucceededAllocation(finalRow)
		return { matched: true, credited: credited.credited }
	}

	/**
	 * Credits firm inventory from a succeeded restock payment (TLPE or Billeroo).
	 * Debits NotarioPH pool; idempotent via sub_org_token_ledger.paymentIntentId.
	 */
	async creditFromSucceededAllocation(
		intent: PaymentIntentRow
	): Promise<{ credited: boolean; availableTokens: number }> {
		const meta = paymentMetadata(intent)
		const subOrgId = meta.subOrgId
		const tokensToCredit =
			meta.tokensToCredit && meta.tokensToCredit > 0
				? meta.tokensToCredit
				: tokensToCreditFromPurchaseAmount(Number(intent.amount))

		const precheck = shouldCreditSubOrgTokenAllocation({
			purpose: intent.purpose,
			status: intent.status,
			tokensToCredit,
			existingLedgerForIntent: false,
		})
		if (!precheck.credit && precheck.reason !== "already_credited") {
			if (!subOrgId) return { credited: false, availableTokens: 0 }
			const [wallet] = await db
				.select({ availableTokens: subOrgTokenWallets.availableTokens })
				.from(subOrgTokenWallets)
				.where(eq(subOrgTokenWallets.subOrgId, subOrgId))
				.limit(1)
			return { credited: false, availableTokens: wallet?.availableTokens ?? 0 }
		}

		if (!subOrgId) {
			this.log.warn(
				`Cannot credit sub_org_token_allocation ${intent.id}: missing subOrgId in metadata`
			)
			return { credited: false, availableTokens: 0 }
		}

		const [org] = await db
			.select({ id: subOrgs.id, name: subOrgs.name, ownerId: subOrgs.ownerId })
			.from(subOrgs)
			.where(eq(subOrgs.id, subOrgId))
			.limit(1)
		if (!org) {
			this.log.warn(
				`Cannot credit sub_org_token_allocation ${intent.id}: sub-org ${subOrgId} not found`
			)
			return { credited: false, availableTokens: 0 }
		}

		const result = await db
			.transaction(async tx => {
				const [existing] = await tx
					.select({ id: subOrgTokenLedger.id })
					.from(subOrgTokenLedger)
					.where(eq(subOrgTokenLedger.paymentIntentId, intent.id))
					.limit(1)
				const gate = shouldCreditSubOrgTokenAllocation({
					purpose: intent.purpose,
					status: intent.status,
					tokensToCredit,
					existingLedgerForIntent: Boolean(existing),
				})
				if (!gate.credit) {
					const [wallet] = await tx
						.select({ availableTokens: subOrgTokenWallets.availableTokens })
						.from(subOrgTokenWallets)
						.where(eq(subOrgTokenWallets.subOrgId, subOrgId))
						.limit(1)
					return { credited: false, availableTokens: wallet?.availableTokens ?? 0 }
				}

				const now = new Date()
				const platform = await atomicDebitPlatformTokenWallet(tx, {
					tokens: tokensToCredit,
					now,
				})
				if (!platform) {
					throw new ORPCError("BAD_REQUEST", {
						message:
							"QLegal does not have enough Qredits in the warehouse to fulfill this restock. Ask Quanby ops to restock the Qredit Warehouse first.",
					})
				}
				const credited = await atomicCreditSubOrgTokenWallet(tx, {
					subOrgId,
					tokens: tokensToCredit,
					now,
				})

				try {
					await tx.insert(subOrgTokenLedger).values({
						subOrgId,
						amountTokens: tokensToCredit,
						balanceAfterTokens: credited.availableTokens,
						entryType: "allocation_purchase",
						paymentIntentId: intent.id,
						actorUserId: intent.userId,
						metadata: {
							tokensToCredit,
							amountPhp: Number(intent.amount),
							phpPerToken: TOKEN_PHP_PER_TOKEN,
							source: "tlpe",
							provider: intent.provider,
						},
						createdAt: now,
					})
					await tx.insert(platformTokenLedger).values({
						amountTokens: -tokensToCredit,
						balanceAfterTokens: platform.availableTokens,
						entryType: "sub_org_allocation",
						actorUserId: intent.userId,
						metadata: {
							subOrgId,
							tokensToCredit,
							paymentIntentId: intent.id,
							source: "tlpe",
						},
						createdAt: now,
					})
				} catch (e) {
					const msg = e instanceof Error ? e.message : String(e)
					if (msg.includes("sub_org_token_ledger_payment_intent_uidx") || msg.includes("unique")) {
						throw new Error("SUB_ORG_ALLOCATION_ALREADY_CREDITED")
					}
					throw e
				}

				return { credited: true, availableTokens: credited.availableTokens }
			})
			.catch(async e => {
				const msg = e instanceof Error ? e.message : String(e)
				if (msg.includes("SUB_ORG_ALLOCATION_ALREADY_CREDITED") || msg.includes("unique")) {
					const [wallet] = await db
						.select({ availableTokens: subOrgTokenWallets.availableTokens })
						.from(subOrgTokenWallets)
						.where(eq(subOrgTokenWallets.subOrgId, subOrgId))
						.limit(1)
					return { credited: false, availableTokens: wallet?.availableTokens ?? 0 }
				}
				throw e
			})

		if (result.credited) {
			void this.sendCreditedEmail({
				subOrgId,
				subOrgName: org.name,
				ownerId: org.ownerId,
				tokensCredited: tokensToCredit,
			}).catch(err => {
				this.log.warn(
					`Failed to email firm restock credit for ${subOrgId}: ${err instanceof Error ? err.message : String(err)}`
				)
			})
			this.events.emitToUser(intent.userId, "sub-org-tokens:pool-updated", {
				subOrgId,
				availableTokens: result.availableTokens,
				paymentIntentId: intent.id,
			})
		}

		return result
	}

	private async trySyncAndCreditRestock(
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
			logLabel: "TLPE firm restock sync failed",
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
			source: "subOrgTokens.trySyncAndCreditRestock",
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
			await this.creditFromSucceededAllocation(finalRow)
		}
		return finalRow
	}

	async listGrantQueue(ctx: QlegalSessionContext | null): Promise<ListEnpTokenGrantRequestsResult> {
		const subOrgId = this.requireTenantSubOrgId(ctx)
		const rows = await db
			.select({
				request: enpTokenGrantRequests,
				enpName: users.name,
				enpEmail: users.email,
			})
			.from(enpTokenGrantRequests)
			.innerJoin(users, eq(enpTokenGrantRequests.enpUserId, users.id))
			.where(
				and(
					eq(enpTokenGrantRequests.subOrgId, subOrgId),
					eq(enpTokenGrantRequests.status, "pending")
				)
			)
			.orderBy(desc(enpTokenGrantRequests.createdAt))
		return {
			items: rows.map(r => shapeGrant(r.request, r.enpName, r.enpEmail)),
		}
	}

	async listMembers(ctx: QlegalSessionContext | null): Promise<ListSubOrgTokenMembersResult> {
		const subOrgId = this.requireTenantSubOrgId(ctx)
		const rows = await db
			.select({
				userId: users.id,
				name: users.name,
				email: users.email,
				availableTokens: clientTokenWallets.availableTokens,
			})
			.from(enpProfiles)
			.innerJoin(users, eq(enpProfiles.userId, users.id))
			.leftJoin(
				clientTokenWallets,
				and(
					eq(clientTokenWallets.userId, users.id),
					eq(clientTokenWallets.workspaceSubOrgId, subOrgId)
				)
			)
			.where(or(eq(enpProfiles.firmSubOrgId, subOrgId), eq(enpProfiles.subOrgId, subOrgId)))
			.orderBy(users.name)
		return {
			items: rows.map(r => ({
				userId: r.userId,
				name: r.name,
				email: r.email,
				availableTokens: r.availableTokens ?? 0,
			})),
		}
	}

	async approveGrant(
		ctx: QlegalSessionContext | null,
		input: { requestId: string }
	): Promise<SubOrgTokenGrantResult> {
		const actorId = this.requireUser(ctx)
		const subOrgId = this.requireTenantSubOrgId(ctx)
		const [request] = await db
			.select()
			.from(enpTokenGrantRequests)
			.where(eq(enpTokenGrantRequests.id, input.requestId))
			.limit(1)
		if (!request || request.subOrgId !== subOrgId) {
			throw new ORPCError("NOT_FOUND", { message: "Grant request not found" })
		}
		if (request.status !== "pending") {
			throw new ORPCError("BAD_REQUEST", { message: "Only a pending request can be approved" })
		}
		const result = await this.transferToEnp({
			subOrgId,
			enpUserId: request.enpUserId,
			tokens: request.requestedTokens,
			actorUserId: actorId,
			grantRequestId: request.id,
		})
		const now = new Date()
		await db
			.update(enpTokenGrantRequests)
			.set({
				status: "approved",
				decidedByUserId: actorId,
				decidedAt: now,
				updatedAt: now,
			})
			.where(eq(enpTokenGrantRequests.id, request.id))
		void this.sendGrantDecisionEmail(request.enpUserId, {
			approved: true,
			tokens: request.requestedTokens,
		})
		return result
	}

	async rejectGrant(
		ctx: QlegalSessionContext | null,
		input: { requestId: string; reason?: string }
	): Promise<EnpTokenGrantRequest> {
		const actorId = this.requireUser(ctx)
		const subOrgId = this.requireTenantSubOrgId(ctx)
		const now = new Date()
		const [updated] = await db
			.update(enpTokenGrantRequests)
			.set({
				status: "rejected",
				decidedByUserId: actorId,
				decidedAt: now,
				rejectedReason: input.reason?.trim() || null,
				updatedAt: now,
			})
			.where(
				and(
					eq(enpTokenGrantRequests.id, input.requestId),
					eq(enpTokenGrantRequests.subOrgId, subOrgId),
					eq(enpTokenGrantRequests.status, "pending")
				)
			)
			.returning()
		if (!updated) {
			throw new ORPCError("BAD_REQUEST", { message: "Only a pending request can be rejected" })
		}
		void this.sendGrantDecisionEmail(updated.enpUserId, {
			approved: false,
			tokens: updated.requestedTokens,
		})
		const [enp] = await db
			.select({ name: users.name, email: users.email })
			.from(users)
			.where(eq(users.id, updated.enpUserId))
			.limit(1)
		return shapeGrant(updated, enp?.name ?? "ENP", enp?.email ?? "unknown@example.com")
	}

	async directGrant(
		ctx: QlegalSessionContext | null,
		input: { enpUserId: string; tokens: number }
	): Promise<SubOrgTokenGrantResult> {
		const actorId = this.requireUser(ctx)
		const subOrgId = this.requireTenantSubOrgId(ctx)
		const [member] = await db
			.select({ userId: enpProfiles.userId })
			.from(enpProfiles)
			.where(
				and(
					eq(enpProfiles.userId, input.enpUserId),
					or(eq(enpProfiles.firmSubOrgId, subOrgId), eq(enpProfiles.subOrgId, subOrgId))
				)
			)
			.limit(1)
		if (!member) {
			throw new ORPCError("FORBIDDEN", {
				message: "That user is not an ENP in your sub-organization",
			})
		}
		const tokens = Math.floor(input.tokens)
		const now = new Date()
		const [created] = await db
			.insert(enpTokenGrantRequests)
			.values({
				subOrgId,
				enpUserId: input.enpUserId,
				requestedTokens: tokens,
				status: "approved",
				decidedByUserId: actorId,
				decidedAt: now,
				createdAt: now,
				updatedAt: now,
			})
			.returning()
		const result = await this.transferToEnp({
			subOrgId,
			enpUserId: input.enpUserId,
			tokens,
			actorUserId: actorId,
			grantRequestId: created?.id ?? null,
		})
		void this.sendGrantDecisionEmail(input.enpUserId, { approved: true, tokens })
		return result
	}

	async createEnpGrantRequest(
		ctx: QlegalSessionContext | null,
		input: { requestedTokens: number }
	): Promise<EnpTokenGrantRequest> {
		const userId = this.requireUser(ctx)
		if (ctx?.activeContext !== "firm") {
			throw new ORPCError("FORBIDDEN", {
				message: "Switch to your firm workspace to request Qredits from an admin",
			})
		}
		const firmSubOrgId = await managedFirmSubOrgIdForEnp(userId)
		if (!firmSubOrgId) {
			throw new ORPCError("FORBIDDEN", {
				message: "Only ENPs in a firm sub-organization can request tokens from an admin",
			})
		}
		const requestedTokens = Math.floor(input.requestedTokens)
		try {
			const [row] = await db
				.insert(enpTokenGrantRequests)
				.values({
					subOrgId: firmSubOrgId,
					enpUserId: userId,
					requestedTokens,
					status: "pending",
				})
				.returning()
			if (!row)
				throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Could not create request" })
			const [self] = await db
				.select({ name: users.name, email: users.email })
				.from(users)
				.where(eq(users.id, userId))
				.limit(1)
			return shapeGrant(row, self?.name ?? "ENP", self?.email ?? "unknown@example.com")
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			if (msg.includes("enp_token_grant_requests_open_uidx") || msg.includes("unique")) {
				throw new ORPCError("BAD_REQUEST", {
					message: "You already have a pending token request",
				})
			}
			throw e
		}
	}

	async listMyEnpGrantRequests(
		ctx: QlegalSessionContext | null
	): Promise<ListEnpTokenGrantRequestsResult> {
		const userId = this.requireUser(ctx)
		const [self] = await db
			.select({ name: users.name, email: users.email })
			.from(users)
			.where(eq(users.id, userId))
			.limit(1)
		const rows = await db
			.select()
			.from(enpTokenGrantRequests)
			.where(eq(enpTokenGrantRequests.enpUserId, userId))
			.orderBy(desc(enpTokenGrantRequests.createdAt))
			.limit(50)
		return {
			items: rows.map(row =>
				shapeGrant(row, self?.name ?? "ENP", self?.email ?? "unknown@example.com")
			),
		}
	}

	private async transferToEnp(input: {
		subOrgId: string
		enpUserId: string
		tokens: number
		actorUserId: string
		grantRequestId: string | null
	}): Promise<SubOrgTokenGrantResult> {
		const tokens = Math.floor(input.tokens)
		if (tokens <= 0) {
			throw new ORPCError("BAD_REQUEST", { message: "Token amount must be a positive integer" })
		}
		/** Inventory grants credit the ENP's shared free pool (personal), usable in firm + personal. */
		const firmWorkspaceSubOrgId = input.subOrgId
		const { ensureClientPersonalSubOrgId } = await import(
			"@/common/session/resolve-user-workspace"
		)
		const personalWorkspaceSubOrgId = await ensureClientPersonalSubOrgId(input.enpUserId)
		const result = await db.transaction(async tx => {
			const now = new Date()
			const pool = await atomicDebitSubOrgTokenWallet(tx, {
				subOrgId: input.subOrgId,
				tokens,
				now,
			})
			if (!pool) {
				throw new ORPCError("BAD_REQUEST", {
					message: "Not enough tokens in the sub-organization inventory",
				})
			}
			await this.ensureEnpWalletTx(tx, input.enpUserId, personalWorkspaceSubOrgId)
			await this.ensureEnpWalletTx(tx, input.enpUserId, firmWorkspaceSubOrgId)
			const applied = await atomicCreditTokenWalletAgainstDebt(tx, {
				userId: input.enpUserId,
				workspaceSubOrgId: personalWorkspaceSubOrgId,
				creditTokens: tokens,
				now,
			})
			await tx.insert(subOrgTokenLedger).values({
				subOrgId: input.subOrgId,
				amountTokens: -tokens,
				balanceAfterTokens: pool.availableTokens,
				entryType: "enp_grant",
				grantRequestId: input.grantRequestId,
				actorUserId: input.actorUserId,
				enpUserId: input.enpUserId,
				createdAt: now,
			})
			await tx.insert(clientTokenLedger).values({
				userId: input.enpUserId,
				workspaceSubOrgId: personalWorkspaceSubOrgId,
				amountTokens: tokens,
				balanceAfterTokens: applied.availableTokens,
				entryType: "sub_org_grant" satisfies ClientTokenLedgerEntryType,
				metadata: {
					subOrgId: input.subOrgId,
					firmWorkspaceSubOrgId,
					sharedPool: true,
					grantRequestId: input.grantRequestId,
					actorUserId: input.actorUserId,
					debtRepaid: applied.debtRepaid,
				},
				createdAt: now,
			})
			return {
				ok: true as const,
				availableTokens: pool.availableTokens,
				enpAvailableTokens: applied.availableTokens,
			}
		})
		this.events.emitToUser(input.enpUserId, "tokens:balance-updated", {
			availableTokens: result.enpAvailableTokens,
		})
		return result
	}

	private async ensureEnpWalletTx(
		tx: DbTx,
		userId: string,
		workspaceSubOrgId: string
	): Promise<void> {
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

	private async loadAllocation(id: string): Promise<SubOrgTokenAllocationRequest> {
		const [row] = await db
			.select({
				request: subOrgTokenAllocationRequests,
				orgName: subOrgs.name,
				requestedByName: users.name,
				requestedByEmail: users.email,
			})
			.from(subOrgTokenAllocationRequests)
			.innerJoin(subOrgs, eq(subOrgTokenAllocationRequests.subOrgId, subOrgs.id))
			.innerJoin(users, eq(subOrgTokenAllocationRequests.requestedByUserId, users.id))
			.where(eq(subOrgTokenAllocationRequests.id, id))
			.limit(1)
		if (!row) throw new ORPCError("NOT_FOUND", { message: "Allocation request not found" })
		return shapeAllocation(row.request, row.orgName, row.requestedByName, row.requestedByEmail)
	}

	private async sendApprovedEmail(row: SubOrgTokenAllocationRequest): Promise<void> {
		const inventoryUrl = `${publicAppUrl()}/admin/tokens`
		await this.email.sendTransactional(row.requestedByEmail, "sub_org_token_allocation_approved", {
			name: row.requestedByName,
			orgName: row.subOrgName,
			requestedTokens: String(row.requestedTokens),
			inventoryUrl,
		})
	}

	private async sendCreditedEmail(input: {
		subOrgId: string
		subOrgName: string
		ownerId: string
		tokensCredited: number
	}): Promise<void> {
		const [owner] = await db
			.select({ email: users.email, name: users.name })
			.from(users)
			.where(eq(users.id, input.ownerId))
			.limit(1)
		if (!owner?.email) return
		const inventoryUrl = `${publicAppUrl()}/admin/tokens`
		await this.email.sendTransactional(owner.email, "sub_org_token_allocation_approved", {
			name: owner.name,
			orgName: input.subOrgName,
			requestedTokens: String(input.tokensCredited),
			inventoryUrl,
		})
	}

	private async sendGrantDecisionEmail(
		enpUserId: string,
		input: { approved: boolean; tokens: number }
	): Promise<void> {
		const [enp] = await db
			.select({ email: users.email, name: users.name })
			.from(users)
			.where(eq(users.id, enpUserId))
			.limit(1)
		if (!enp?.email) return
		const template = input.approved ? "enp_token_grant_approved" : "enp_token_grant_rejected"
		try {
			await this.email.sendTransactional(enp.email, template, {
				name: enp.name,
				tokens: String(input.tokens),
			})
		} catch (err) {
			this.log.warn(
				`Failed to send grant email to ${enp.email}: ${err instanceof Error ? err.message : String(err)}`
			)
		}
	}
}
