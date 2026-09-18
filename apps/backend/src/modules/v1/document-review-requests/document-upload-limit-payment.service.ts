import { Injectable, Logger } from "@nestjs/common"
import { ORPCError } from "@orpc/server"
import { and, desc, eq, inArray, isNull } from "drizzle-orm"

import {
	DOCUMENT_UPLOAD_LIMIT_BASE_MB,
	normalizeDocumentUploadLimitMb,
	resolveUploadLimitUpgradePricePhp,
	uploadLimitUpgradeOptions,
	type CreateUploadLimitPaymentInput,
	type CreateUploadLimitPaymentResult,
	type DocumentUploadLimitMb,
	type DocumentUploadLimitTargetMb,
	type MeetingPaymentBrands,
	type UploadLimitPaymentStatus,
} from "@repo/contracts"
import { paymentIntents, users } from "@repo/db/schema"

import {
	isTlpeBrandUnavailableOnTestApi,
	tlpeBrandUnavailableMessage,
} from "@/services/tlpe/tlpe-brand-availability"
import { tlpeDocumentUploadLimitCallbackUrl } from "@/services/tlpe/tlpe-callback-url"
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
import {
	buildPaymentCaptureUpdate,
	settlementFieldsForApi,
} from "@/modules/v1/payments/lib/payment-settlement"
import { assertPaymentsModuleEnabled } from "@/modules/v1/platform-modules/lib/payments-module"

const PURPOSE = "document_upload_limit" as const

function readTargetLimitMb(meta: Record<string, unknown> | null | undefined): number | null {
	const raw = meta?.targetLimitMb
	return typeof raw === "number" && Number.isFinite(raw) ? Math.floor(raw) : null
}

@Injectable()
export class DocumentUploadLimitPaymentService {
	private readonly log = new Logger(DocumentUploadLimitPaymentService.name)

	constructor(
		private readonly tlpe: TlpeService,
		private readonly events: EventsService
	) {}

	private paymentMetadata(row: typeof paymentIntents.$inferSelect): {
		qrCode: string | null
		checkoutUrl: string | null
		paymentBrandLabel: string | null
		targetLimitMb: number | null
		fromLimitMb: number | null
	} {
		const meta =
			typeof row.metadata === "object" && row.metadata
				? (row.metadata as Record<string, unknown>)
				: {}
		const checkoutUrl =
			typeof meta.checkoutUrl === "string" ? meta.checkoutUrl.trim() || null : null
		const qrCode = typeof meta.qrCode === "string" ? meta.qrCode.trim() || null : null
		const paymentBrandLabel =
			typeof meta.paymentBrandLabel === "string" ? meta.paymentBrandLabel.trim() || null : null
		const fromRaw = meta.fromLimitMb
		return {
			qrCode: qrCode ?? checkoutUrl,
			checkoutUrl,
			paymentBrandLabel,
			targetLimitMb: readTargetLimitMb(meta),
			fromLimitMb:
				typeof fromRaw === "number" && Number.isFinite(fromRaw) ? Math.floor(fromRaw) : null,
		}
	}

	/** Highest unconsumed succeeded upgrade for this user (or free base). */
	async resolveCurrentLimitMb(userId: string): Promise<DocumentUploadLimitMb> {
		const rows = await db
			.select()
			.from(paymentIntents)
			.where(
				and(
					eq(paymentIntents.userId, userId),
					eq(paymentIntents.purpose, PURPOSE),
					eq(paymentIntents.status, "succeeded"),
					isNull(paymentIntents.consumedAt)
				)
			)
			.orderBy(desc(paymentIntents.paidAt), desc(paymentIntents.createdAt))

		let maxMb: DocumentUploadLimitMb = DOCUMENT_UPLOAD_LIMIT_BASE_MB
		for (const row of rows) {
			const target = readTargetLimitMb(
				typeof row.metadata === "object" && row.metadata
					? (row.metadata as Record<string, unknown>)
					: null
			)
			if (target == null) continue
			const normalized = normalizeDocumentUploadLimitMb(target)
			if (normalized > maxMb) maxMb = normalized
		}
		return maxMb
	}

	/**
	 * Apply paid upgrade(s) to a new review request: set limit from the given intent
	 * (or highest unconsumed), mark all matching unconsumed intents consumed.
	 */
	async consumeUpgradeForRequest(input: {
		userId: string
		paymentIntentId?: string | null
	}): Promise<DocumentUploadLimitMb> {
		const current = await this.resolveCurrentLimitMb(input.userId)
		if (current === DOCUMENT_UPLOAD_LIMIT_BASE_MB && !input.paymentIntentId?.trim()) {
			return DOCUMENT_UPLOAD_LIMIT_BASE_MB
		}

		let targetMb = current
		if (input.paymentIntentId?.trim()) {
			const [intent] = await db
				.select()
				.from(paymentIntents)
				.where(
					and(
						eq(paymentIntents.id, input.paymentIntentId.trim()),
						eq(paymentIntents.userId, input.userId),
						eq(paymentIntents.purpose, PURPOSE)
					)
				)
				.limit(1)
			if (!intent) {
				throw new ORPCError("BAD_REQUEST", {
					message: "Upload limit payment was not found",
				})
			}
			if (intent.status !== "succeeded") {
				throw new ORPCError("BAD_REQUEST", {
					message: "Upload limit payment is not completed yet",
				})
			}
			if (intent.consumedAt) {
				throw new ORPCError("BAD_REQUEST", {
					message: "Upload limit payment was already used on another request",
				})
			}
			const metaTarget = readTargetLimitMb(
				typeof intent.metadata === "object" && intent.metadata
					? (intent.metadata as Record<string, unknown>)
					: null
			)
			if (metaTarget == null) {
				throw new ORPCError("BAD_REQUEST", {
					message: "Upload limit payment is missing tier metadata",
				})
			}
			targetMb = normalizeDocumentUploadLimitMb(metaTarget)
		}

		const now = new Date()
		await db
			.update(paymentIntents)
			.set({ consumedAt: now, updatedAt: now })
			.where(
				and(
					eq(paymentIntents.userId, input.userId),
					eq(paymentIntents.purpose, PURPOSE),
					eq(paymentIntents.status, "succeeded"),
					isNull(paymentIntents.consumedAt)
				)
			)

		return targetMb
	}

	private shapeStatus(
		currentLimitMb: DocumentUploadLimitMb,
		intent: typeof paymentIntents.$inferSelect | null
	): UploadLimitPaymentStatus {
		const meta = intent ? this.paymentMetadata(intent) : null
		const targetLimitMb =
			meta?.targetLimitMb != null
				? (normalizeDocumentUploadLimitMb(meta.targetLimitMb) as DocumentUploadLimitTargetMb)
				: null
		const amountPhp = intent?.amount ?? 0
		const paid = intent?.status === "succeeded" && !intent.consumedAt
		return {
			currentLimitMb,
			targetLimitMb:
				paid || intent?.status === "processing" || intent?.status === "pending"
					? targetLimitMb
					: null,
			amountPhp,
			paid,
			paymentIntentId: intent?.id ?? null,
			status: intent?.status ?? null,
			qrCode: meta?.qrCode ?? null,
			checkoutUrl: meta?.checkoutUrl ?? null,
			paymentProvider: "tlpe",
			tlpeTestMode: tlpeDevTestSimulateEnabled(),
			selectedPaymentBrand: meta?.paymentBrandLabel ?? null,
			upgradeOptions: uploadLimitUpgradeOptions(currentLimitMb),
			...settlementFieldsForApi(intent),
		}
	}

	private async findActiveIntent(userId: string) {
		const [row] = await db
			.select()
			.from(paymentIntents)
			.where(
				and(
					eq(paymentIntents.userId, userId),
					eq(paymentIntents.purpose, PURPOSE),
					inArray(paymentIntents.status, ["pending", "processing"])
				)
			)
			.orderBy(desc(paymentIntents.createdAt))
			.limit(1)
		return row ?? null
	}

	private async findLatestUnconsumedSucceeded(userId: string) {
		const [row] = await db
			.select()
			.from(paymentIntents)
			.where(
				and(
					eq(paymentIntents.userId, userId),
					eq(paymentIntents.purpose, PURPOSE),
					eq(paymentIntents.status, "succeeded"),
					isNull(paymentIntents.consumedAt)
				)
			)
			.orderBy(desc(paymentIntents.paidAt), desc(paymentIntents.createdAt))
			.limit(1)
		return row ?? null
	}

	private emitPaid(userId: string, paymentIntentId: string) {
		this.events.emitToUser(userId, "document-review:upload-limit-payment-updated", {
			paymentIntentId,
			status: "succeeded" as const,
		})
	}

	async listPaymentBrands(_ctx: QlegalSessionContext | null): Promise<MeetingPaymentBrands> {
		await assertPaymentsModuleEnabled()
		try {
			return await this.tlpe.listPaymentBrands()
		} catch (e) {
			const message = e instanceof Error ? e.message : "Could not load TLPE payment brands"
			throw new ORPCError("BAD_GATEWAY", { message })
		}
	}

	async getPaymentStatus(
		ctx: QlegalSessionContext | null,
		input?: {
			paymentOptionCode?: string
			tlpeTransactionId?: string
			syncFromRemote?: boolean
		}
	): Promise<UploadLimitPaymentStatus> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		await assertPaymentsModuleEnabled()

		let active = await this.findActiveIntent(ctx.userId)
		if (active && (input?.syncFromRemote || input?.tlpeTransactionId)) {
			const synced = await trySyncPaymentIntentFromTlpe(active, {
				force: Boolean(input.syncFromRemote),
				transactionIdHint: input.tlpeTransactionId,
			})
			if (synced) {
				active = synced
				if (synced.status === "succeeded") {
					this.emitPaid(ctx.userId, synced.id)
				}
			}
		}

		const succeeded = await this.findLatestUnconsumedSucceeded(ctx.userId)
		const currentLimitMb = await this.resolveCurrentLimitMb(ctx.userId)
		const intent = succeeded ?? active
		return this.shapeStatus(currentLimitMb, intent)
	}

	async createPayment(
		ctx: QlegalSessionContext | null,
		input: CreateUploadLimitPaymentInput
	): Promise<CreateUploadLimitPaymentResult> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		await assertPaymentsModuleEnabled()

		const currentLimitMb = await this.resolveCurrentLimitMb(ctx.userId)
		const targetLimitMb = input.targetLimitMb
		const amountPhp = resolveUploadLimitUpgradePricePhp(currentLimitMb, targetLimitMb)
		if (amountPhp == null) {
			throw new ORPCError("BAD_REQUEST", {
				message:
					currentLimitMb >= targetLimitMb
						? `Your upload limit is already ${currentLimitMb}MB for this request`
						: `Cannot upgrade from ${currentLimitMb}MB to ${targetLimitMb}MB`,
			})
		}

		const existingPaid = await this.findLatestUnconsumedSucceeded(ctx.userId)
		if (existingPaid) {
			const existingTarget = readTargetLimitMb(
				typeof existingPaid.metadata === "object" && existingPaid.metadata
					? (existingPaid.metadata as Record<string, unknown>)
					: null
			)
			if (
				existingTarget != null &&
				normalizeDocumentUploadLimitMb(existingTarget) >= targetLimitMb
			) {
				const current = await this.resolveCurrentLimitMb(ctx.userId)
				return {
					...this.shapeStatus(current, existingPaid),
					paymentIntentId: existingPaid.id,
					status: existingPaid.status,
				}
			}
		}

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

		const [clientUser] = await db
			.select({ email: users.email, name: users.name })
			.from(users)
			.where(eq(users.id, ctx.userId))
			.limit(1)

		const description = `Document upload limit · ${currentLimitMb}MB → ${targetLimitMb}MB`

		if (meetingPaymentDevSkipConfigured()) {
			const [intent] = await db
				.insert(paymentIntents)
				.values({
					userId: ctx.userId,
					amount: amountPhp,
					currency: "PHP",
					status: "succeeded",
					description: `${description} (dev simulated)`,
					purpose: PURPOSE,
					provider: "tlpe",
					metadata: {
						targetLimitMb,
						fromLimitMb: currentLimitMb,
						simulatedDev: true,
						paymentOptionCode: "DEV_SKIP",
						paymentBrandLabel: "Dev simulate (no charge)",
					},
					paidAt: now,
					createdAt: now,
					updatedAt: now,
				})
				.returning()
			if (!intent) {
				throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Could not create payment intent" })
			}
			this.emitPaid(ctx.userId, intent.id)
			const current = await this.resolveCurrentLimitMb(ctx.userId)
			return {
				...this.shapeStatus(current, intent),
				paymentIntentId: intent.id,
				status: "succeeded",
			}
		}

		if (!tlpeConfigured()) {
			throw new ORPCError("SERVICE_UNAVAILABLE", {
				message: "AltPayNet TLPE is not configured on this server",
			})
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

		const [intent] = await db
			.insert(paymentIntents)
			.values({
				userId: ctx.userId,
				amount: amountPhp,
				currency: "PHP",
				status: "pending",
				description,
				purpose: PURPOSE,
				provider: "tlpe",
				metadata: {
					targetLimitMb,
					fromLimitMb: currentLimitMb,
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
				description: `QLegal upload limit · ${targetLimitMb}MB`,
				callbackUrl: tlpeDocumentUploadLimitCallbackUrl(intent.id),
				customer: {
					email: clientUser?.email,
					name: clientUser?.name,
				},
				paymentOptionCode: tlpeResolvedOption?.value ?? explicitPreference,
			})

			const tlpeGatewayId =
				tlpeResult.tlpeTransactionId ?? extractTlpeTransactionIdFromCheckoutUrl(tlpeResult.link)
			const tlpeExternalId = resolveTlpeCheckoutExternalId(tlpeGatewayId, intent.id)
			const brandLabel = tlpeResolvedOption?.value ?? explicitPreference ?? null
			const [updated] = await db
				.update(paymentIntents)
				.set({
					...(tlpeExternalId ? { externalId: tlpeExternalId } : {}),
					status: "processing",
					metadata: {
						targetLimitMb,
						fromLimitMb: currentLimitMb,
						checkoutUrl: tlpeResult.link,
						qrCode: tlpeResult.link,
						paymentBrandLabel: brandLabel,
						paymentOptionCode: tlpeResolvedOption?.value ?? explicitPreference ?? null,
					},
					updatedAt: new Date(),
				})
				.where(eq(paymentIntents.id, intent.id))
				.returning()

			const shapedIntent = updated ?? intent
			const current = await this.resolveCurrentLimitMb(ctx.userId)
			return {
				...this.shapeStatus(current, shapedIntent),
				paymentIntentId: shapedIntent.id,
				status: shapedIntent.status,
			}
		} catch (e) {
			await db
				.update(paymentIntents)
				.set({ status: "failed", updatedAt: new Date() })
				.where(eq(paymentIntents.id, intent.id))
			const message = e instanceof Error ? e.message : "Could not create AltPayNet checkout"
			this.log.error(`Upload limit payment create failed: ${message}`)
			throw new ORPCError("BAD_GATEWAY", { message })
		}
	}
}
