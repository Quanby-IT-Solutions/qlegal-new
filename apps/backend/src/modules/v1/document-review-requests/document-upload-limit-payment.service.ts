import { Injectable, Logger } from "@nestjs/common"
import { ORPCError } from "@orpc/server"
import { and, desc, eq, gt, inArray, isNotNull, isNull } from "drizzle-orm"

import type {
	CreateUploadLimitPaymentInput,
	CreateUploadLimitPaymentResult,
	DocumentUploadLimitMb,
	DocumentUploadLimitTargetMb,
	MeetingPaymentBrands,
	UploadLimitPaymentStatus,
} from "@repo/contracts"
import {
	DOCUMENT_UPLOAD_LIMIT_BASE_MB,
	normalizeDocumentUploadLimitMb,
	resolveUploadLimitUpgradePricePhp,
	uploadLimitUpgradeOptions,
} from "@repo/contracts"
import { paymentIntents, users } from "@repo/db/schema"

import {
	isTlpeBrandUnavailableOnTestApi,
	tlpeBrandUnavailableMessage,
} from "@/services/tlpe/tlpe-brand-availability"
import { tlpeDocumentUploadLimitCallbackUrl } from "@/services/tlpe/tlpe-callback-url"
import { trySyncPaymentIntentFromTlpe } from "@/services/tlpe/tlpe-intent-sync"
import { resolveTlpePaymentOption } from "@/services/tlpe/tlpe-options"
import { resolveTlpeCheckoutExternalId, extractTlpeTransactionIdFromCheckoutUrl } from "@/services/tlpe/tlpe-sync-transaction-ids"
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
import { verifyGatewayOwnsIntentOrReject } from "@/modules/v1/payments/lib/verify-gateway-owns-intent"
import { assertPaymentsModuleEnabled } from "@/modules/v1/platform-modules/lib/payments-module"

const PURPOSE = "document_upload_limit" as const

type PaymentIntentRow = typeof paymentIntents.$inferSelect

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
			fromLimitMb: typeof fromRaw === "number" && Number.isFinite(fromRaw) ? Math.floor(fromRaw) : null,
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
				/**
				 * Client often retries submit with a stale paymentIntentId after a prior
				 * successful create already consumed the upgrade. Ignore and continue with
				 * any remaining unconsumed upgrade (or base 15MB).
				 */
				this.log.warn(
					`Ignoring already-consumed upload-limit intent ${intent.id} for user ${input.userId}`
				)
			} else {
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
			targetLimitMb: paid || intent?.status === "processing" || intent?.status === "pending"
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

	/**
	 * Poll AltPayNet and mark the intent succeeded when paid.
	 * Also resurrects intents cancelled after the user already paid (create-new-checkout race).
	 */
	private async trySyncAndMarkPaid(
		intent: PaymentIntentRow,
		opts?: { force?: boolean; transactionIdHint?: string | null }
	): Promise<PaymentIntentRow | null> {
		if (!tlpeConfigured()) return null
		const syncable =
			intent.status === "pending" ||
			intent.status === "processing" ||
			intent.status === "cancelled"
		if (!syncable) return null

		const remote = await trySyncPaymentIntentFromTlpe({
			intentId: intent.id,
			externalId: intent.externalId,
			metadata: intent.metadata,
			transactionIdHint: opts?.transactionIdHint?.trim() || null,
			log: this.log,
			logLabel: "TLPE upload-limit sync failed",
			force: opts?.force ?? false,
		})
		if (!remote) return null

		if (!remote.paid) {
			if ("terminal" in remote && remote.terminal && intent.status !== "cancelled") {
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
			return null
		}

		const owned = await verifyGatewayOwnsIntentOrReject({
			intent,
			remote: {
				transactionId: remote.transactionId,
				merchantReferenceId: remote.merchantReferenceId,
				amountPhp: remote.amountPhp,
			},
			actorUserId: intent.userId,
			source: "document-upload-limit.trySyncAndMarkPaid",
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
					inArray(paymentIntents.status, ["pending", "processing", "cancelled"])
				)
			)
			.returning()

		const finalRow = updated ?? { ...intent, status: "succeeded" as const, paidAt: capture.paidAt }
		if (finalRow.status === "succeeded") {
			this.emitPaid(intent.userId, finalRow.id)
		}
		return finalRow
	}

	/** Cancelled checkouts from the last 48h that may still be paid on AltPayNet. */
	private async findRecentCancelledWithCheckout(userId: string): Promise<PaymentIntentRow[]> {
		const since = new Date(Date.now() - 48 * 60 * 60_000)
		return db
			.select()
			.from(paymentIntents)
			.where(
				and(
					eq(paymentIntents.userId, userId),
					eq(paymentIntents.purpose, PURPOSE),
					eq(paymentIntents.status, "cancelled"),
					isNotNull(paymentIntents.externalId),
					gt(paymentIntents.createdAt, since)
				)
			)
			.orderBy(desc(paymentIntents.createdAt))
			.limit(5)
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

		const force = Boolean(input?.syncFromRemote)
		const hint = input?.tlpeTransactionId
		let active = await this.findActiveIntent(ctx.userId)
		if (active) {
			const synced = await this.trySyncAndMarkPaid(active, {
				force,
				transactionIdHint: hint,
			})
			if (synced) {
				active = synced
			}
		}

		/** Recover payments that were cancelled after the user already paid on AltPayNet. */
		if (!active || active.status !== "succeeded") {
			const cancelled = await this.findRecentCancelledWithCheckout(ctx.userId)
			for (const row of cancelled) {
				const revived = await this.trySyncAndMarkPaid(row, {
					force: force || Boolean(hint),
					transactionIdHint: hint,
				})
				if (revived?.status === "succeeded") {
					active = revived
					break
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
			if (existingTarget != null && normalizeDocumentUploadLimitMb(existingTarget) >= targetLimitMb) {
				const current = await this.resolveCurrentLimitMb(ctx.userId)
				return {
					...this.shapeStatus(current, existingPaid),
					paymentIntentId: existingPaid.id,
					status: existingPaid.status,
				}
			}
		}

		/**
		 * Sync open (and recently cancelled) checkouts before cancelling — otherwise a paid
		 * AltPayNet transaction is orphaned when we create a replacement checkout.
		 */
		const brandPreference = input.paymentOptionCode?.trim() || undefined
		const openIntent = await this.findActiveIntent(ctx.userId)
		if (openIntent) {
			const syncedOpen = await this.trySyncAndMarkPaid(openIntent, { force: true })
			if (syncedOpen?.status === "succeeded") {
				const current = await this.resolveCurrentLimitMb(ctx.userId)
				return {
					...this.shapeStatus(current, syncedOpen),
					paymentIntentId: syncedOpen.id,
					status: syncedOpen.status,
				}
			}
			const openMeta =
				typeof openIntent.metadata === "object" && openIntent.metadata
					? (openIntent.metadata as Record<string, unknown>)
					: {}
			const openTarget = readTargetLimitMb(openMeta)
			const openBrand =
				(typeof openMeta.paymentBrandLabel === "string" && openMeta.paymentBrandLabel.trim()) ||
				(typeof openMeta.paymentOptionCode === "string" && openMeta.paymentOptionCode.trim()) ||
				null
			const openCheckout =
				(typeof openMeta.checkoutUrl === "string" && openMeta.checkoutUrl.trim()) ||
				(typeof openMeta.qrCode === "string" && openMeta.qrCode.trim()) ||
				null
			const sameTier = openTarget === targetLimitMb
			const sameBrand = !brandPreference || openBrand === brandPreference
			if (sameTier && sameBrand && openCheckout) {
				const current = await this.resolveCurrentLimitMb(ctx.userId)
				return {
					...this.shapeStatus(current, openIntent),
					paymentIntentId: openIntent.id,
					status: openIntent.status,
				}
			}
		}

		for (const cancelled of await this.findRecentCancelledWithCheckout(ctx.userId)) {
			const revived = await this.trySyncAndMarkPaid(cancelled, { force: true })
			if (revived?.status === "succeeded") {
				const current = await this.resolveCurrentLimitMb(ctx.userId)
				return {
					...this.shapeStatus(current, revived),
					paymentIntentId: revived.id,
					status: revived.status,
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
