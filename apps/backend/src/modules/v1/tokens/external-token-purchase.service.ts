import { Injectable } from "@nestjs/common"
import { ORPCError } from "@orpc/server"
import { and, count, desc, eq, inArray, isNull, sql, type SQL } from "drizzle-orm"

import type {
	AdminExternalTokenPurchase,
	AdminListExternalTokenPurchasesInput,
	AdminListExternalTokenPurchasesResult,
	ExternalTokenPurchaseProofUrl,
	OpenExternalTokenPurchase,
	TokenPurchaseStatus,
} from "@repo/contracts"
import { fileObjects, paymentIntents, postpaidStatements, users } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { FilesService } from "@/modules/v1/files/files.service"
import { buildPaymentCaptureUpdate } from "@/modules/v1/payments/lib/payment-settlement"

import {
	applyTokenPurchaseProofRejection,
	applyTokenPurchaseProofSubmission,
	assertCanCancelTokenPurchase,
	assertCanConfirmTokenPurchase,
	externalTokenPurchaseMetadata,
	externalTokenPurchaseSummary,
} from "./lib/external-token-purchase-state"
import { tokensToCreditFromPurchaseAmount } from "./lib/token-purchase"
import { TokensService } from "./tokens.service"

type PaymentIntentRow = typeof paymentIntents.$inferSelect

const PROOF_URL_TTL_SECONDS = 300

function requireUser(ctx: QlegalSessionContext | null): QlegalSessionContext {
	if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
	return ctx
}

const externalTokenPurchaseWhere = and(
	eq(paymentIntents.purpose, "token_purchase"),
	eq(paymentIntents.provider, "external")
)

/** Qredit purchases and postpaid statements paid to Quanby's bank. */
const quanbyBankTransferWhere = and(
	eq(paymentIntents.provider, "external"),
	inArray(paymentIntents.purpose, ["token_purchase", "postpaid_statement"])
)

/** Proof filter for the admin list; rejected transfers are back in pending with a reason. */
function adminStatusWhere(status: AdminListExternalTokenPurchasesInput["status"]): SQL | undefined {
	switch (status) {
		case "submitted":
			return eq(paymentIntents.status, "processing")
		case "confirmed":
			return eq(paymentIntents.status, "succeeded")
		case "rejected":
			return and(
				eq(paymentIntents.status, "pending"),
				sql`coalesce(${paymentIntents.metadata}->>'rejectionReason', '') <> ''`
			)
		case "awaiting_proof":
			return and(
				eq(paymentIntents.status, "pending"),
				sql`coalesce(${paymentIntents.metadata}->>'rejectionReason', '') = ''`
			)
		default:
			return inArray(paymentIntents.status, ["pending", "processing", "succeeded"])
	}
}

export function toAdminExternalTokenPurchase(
	row: PaymentIntentRow,
	enp: { name: string | null; email: string | null },
	statement?: { amountPhp: number; amountPaidPhp: number } | null
): AdminExternalTokenPurchase {
	const summary = externalTokenPurchaseSummary(row)
	const meta = externalTokenPurchaseMetadata(row)
	const amountPhp = Math.max(0, Math.floor(Number(row.amount) || 0))
	const isStatement = row.purpose === "postpaid_statement"
	const statementAmountPhp = statement
		? Math.max(0, Math.floor(Number(statement.amountPhp) || 0))
		: isStatement && typeof meta.statementAmountPhp === "number"
			? Math.max(0, Math.floor(meta.statementAmountPhp))
			: undefined
	const amountPaidPhp = statement
		? Math.max(0, Math.floor(Number(statement.amountPaidPhp) || 0))
		: isStatement && typeof meta.amountPaidPhp === "number"
			? Math.max(0, Math.floor(meta.amountPaidPhp))
			: undefined
	return {
		paymentIntentId: row.id,
		enpUserId: row.userId,
		enpName: enp.name,
		enpEmail: enp.email,
		amountPhp,
		...(statementAmountPhp !== undefined ? { statementAmountPhp } : {}),
		...(amountPaidPhp !== undefined ? { amountPaidPhp } : {}),
		kind: isStatement ? "postpaid_statement" : "qredit_purchase",
		tokensToCredit: isStatement
			? Math.max(0, Math.floor(Number(meta.tokensToCredit) || 0))
			: tokensToCreditFromPurchaseAmount(amountPhp),
		status: row.status,
		proofStatus: summary?.proofStatus ?? "awaiting_proof",
		referenceNo: summary?.referenceNo ?? null,
		proofSubmittedAt: summary?.proofSubmittedAt ?? null,
		rejectionReason: summary?.rejectionReason ?? null,
		hasProof: summary?.hasProof ?? false,
		createdAt: row.createdAt.toISOString(),
		confirmedAt: meta.confirmedAt ?? row.paidAt?.toISOString() ?? null,
	}
}

/** Qredit purchases paid by bank transfer to Quanby: ENP proof upload → super admin review. */
@Injectable()
export class ExternalTokenPurchaseService {
	constructor(
		private readonly tokens: TokensService,
		private readonly files: FilesService
	) {}

	async getOpen(ctx: QlegalSessionContext | null): Promise<OpenExternalTokenPurchase> {
		const user = requireUser(ctx)
		const [row] = await db
			.select()
			.from(paymentIntents)
			.where(
				and(
					externalTokenPurchaseWhere,
					eq(paymentIntents.userId, user.userId),
					inArray(paymentIntents.status, ["pending", "processing"])
				)
			)
			.orderBy(desc(paymentIntents.createdAt))
			.limit(1)
		return { purchase: row ? await this.tokens.purchaseStatusForRow(user, row) : null }
	}

	async submitProof(
		ctx: QlegalSessionContext | null,
		input: { paymentIntentId: string; proofFileObjectId: string; referenceNo: string }
	): Promise<TokenPurchaseStatus> {
		const user = requireUser(ctx)
		const [file] = await db
			.select({ id: fileObjects.id })
			.from(fileObjects)
			.where(
				and(
					eq(fileObjects.id, input.proofFileObjectId),
					eq(fileObjects.ownerUserId, user.userId),
					eq(fileObjects.purpose, "qredit_purchase_proof"),
					isNull(fileObjects.deletedAt)
				)
			)
			.limit(1)
		if (!file) {
			throw new ORPCError("BAD_REQUEST", { message: "Upload your proof of payment first" })
		}

		const updated = await db.transaction(async tx => {
			const current = await this.lockOwnIntent(tx, input.paymentIntentId, user.userId)
			const next = applyTokenPurchaseProofSubmission(current, input, new Date())
			const [row] = await tx
				.update(paymentIntents)
				.set({ status: next.status, metadata: next.metadata, updatedAt: new Date() })
				.where(eq(paymentIntents.id, input.paymentIntentId))
				.returning()
			return row ?? current
		})
		return this.tokens.purchaseStatusForRow(user, updated)
	}

	async cancel(
		ctx: QlegalSessionContext | null,
		paymentIntentId: string
	): Promise<TokenPurchaseStatus> {
		const user = requireUser(ctx)
		const updated = await db.transaction(async tx => {
			const current = await this.lockOwnIntent(tx, paymentIntentId, user.userId)
			assertCanCancelTokenPurchase(current)
			const [row] = await tx
				.update(paymentIntents)
				.set({ status: "cancelled", updatedAt: new Date() })
				.where(eq(paymentIntents.id, paymentIntentId))
				.returning()
			return row ?? current
		})
		if (updated.purpose === "postpaid_statement") {
			await db
				.update(postpaidStatements)
				.set({ paymentIntentId: null, updatedAt: new Date() })
				.where(eq(postpaidStatements.paymentIntentId, updated.id))
		}
		return this.tokens.purchaseStatusForRow(user, updated)
	}

	/** The ENP who made the purchase, or super admin / accounting reviewing proofs. */
	async getProofUrl(
		ctx: QlegalSessionContext | null,
		paymentIntentId: string
	): Promise<ExternalTokenPurchaseProofUrl> {
		const user = requireUser(ctx)
		const [row] = await db
			.select()
			.from(paymentIntents)
			.where(and(eq(paymentIntents.id, paymentIntentId), quanbyBankTransferWhere))
			.limit(1)
		const canReviewProofs = user.role === "super_admin" || user.role === "accounting"
		if (!row || (row.userId !== user.userId && !canReviewProofs)) {
			throw new ORPCError("NOT_FOUND", { message: "Qredit purchase not found" })
		}
		const proofFileObjectId = externalTokenPurchaseMetadata(row).proofFileObjectId
		if (!proofFileObjectId) {
			throw new ORPCError("NOT_FOUND", { message: "No proof of payment has been submitted" })
		}
		const [file] = await db
			.select({ mime: fileObjects.mime })
			.from(fileObjects)
			.where(eq(fileObjects.id, proofFileObjectId))
			.limit(1)
		const { url } = await this.files.getSignedDownloadUrlById(
			proofFileObjectId,
			PROOF_URL_TTL_SECONDS,
			{ viewerUserId: user.userId }
		)
		return { url, mimeType: file?.mime ?? null }
	}

	async adminList(
		input: AdminListExternalTokenPurchasesInput
	): Promise<AdminListExternalTokenPurchasesResult> {
		const page = input.page ?? 1
		const pageSize = input.pageSize ?? 20
		const where = and(quanbyBankTransferWhere, adminStatusWhere(input.status ?? "submitted"))
		const [rows, [totalRow]] = await Promise.all([
			db
				.select({
					intent: paymentIntents,
					name: users.name,
					email: users.email,
					statementAmountPhp: postpaidStatements.amountPhp,
					statementAmountPaidPhp: postpaidStatements.amountPaidPhp,
				})
				.from(paymentIntents)
				.leftJoin(users, eq(users.id, paymentIntents.userId))
				.leftJoin(postpaidStatements, eq(postpaidStatements.paymentIntentId, paymentIntents.id))
				.where(where)
				.orderBy(desc(paymentIntents.updatedAt))
				.limit(pageSize)
				.offset((page - 1) * pageSize),
			db.select({ total: count() }).from(paymentIntents).where(where),
		])
		return {
			items: rows.map(r =>
				toAdminExternalTokenPurchase(
					r.intent,
					r,
					r.statementAmountPhp !== null && r.statementAmountPhp !== undefined
						? {
								amountPhp: r.statementAmountPhp,
								amountPaidPhp: r.statementAmountPaidPhp ?? 0,
							}
						: null
				)
			),
			total: Number(totalRow?.total ?? 0),
			page,
			pageSize,
		}
	}

	async adminConfirm(
		paymentIntentId: string,
		actorUserId: string,
		amountReceivedPhp?: number
	): Promise<AdminExternalTokenPurchase> {
		const current = await db.transaction(async tx =>
			assertCanConfirmTokenPurchase(await this.lockIntent(tx, paymentIntentId))
		)

		if (current.purpose === "postpaid_statement") {
			const received = Math.floor(Number(amountReceivedPhp) || 0)
			if (received < 1) {
				throw new ORPCError("BAD_REQUEST", {
					message: "Enter the amount received from the bank transfer",
				})
			}
			await this.tokens.settlePostpaidExternalPayment(current.id, actorUserId, received)
			const now = new Date()
			const [confirmed] = await db
				.update(paymentIntents)
				.set({
					...buildPaymentCaptureUpdate({ provider: current.provider, now }),
					amount: received,
					metadata: {
						...externalTokenPurchaseMetadata(current),
						confirmedByUserId: actorUserId,
						confirmedAt: now.toISOString(),
						amountReceivedPhp: received,
					},
				})
				.where(eq(paymentIntents.id, paymentIntentId))
				.returning()
			const row = confirmed ?? current
			await this.tokens.emitPurchaseUpdate(row)
			return this.toAdminRow(row)
		}

		const now = new Date()
		const [confirmed] = await db
			.update(paymentIntents)
			.set({
				...buildPaymentCaptureUpdate({ provider: current.provider, now }),
				metadata: {
					...externalTokenPurchaseMetadata(current),
					confirmedByUserId: actorUserId,
					confirmedAt: now.toISOString(),
				},
			})
			.where(eq(paymentIntents.id, paymentIntentId))
			.returning()
		const row = confirmed ?? current
		await this.tokens.creditFromSucceededPurchase(row)
		return this.toAdminRow(row)
	}

	async adminReject(
		paymentIntentId: string,
		reason: string,
		actorUserId: string
	): Promise<AdminExternalTokenPurchase> {
		const rejected = await db.transaction(async tx => {
			const current = await this.lockIntent(tx, paymentIntentId)
			const next = applyTokenPurchaseProofRejection(
				current,
				{ reason, rejectedByUserId: actorUserId },
				new Date()
			)
			const [row] = await tx
				.update(paymentIntents)
				.set({ status: next.status, metadata: next.metadata, updatedAt: new Date() })
				.where(eq(paymentIntents.id, paymentIntentId))
				.returning()
			return row ?? (current as PaymentIntentRow)
		})
		await this.tokens.emitPurchaseUpdate(rejected)
		return this.toAdminRow(rejected)
	}

	private async lockIntent(
		tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
		paymentIntentId: string
	): Promise<PaymentIntentRow | null> {
		const [row] = await tx
			.select()
			.from(paymentIntents)
			.where(and(eq(paymentIntents.id, paymentIntentId), quanbyBankTransferWhere))
			.for("update")
			.limit(1)
		return row ?? null
	}

	private async lockOwnIntent(
		tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
		paymentIntentId: string,
		userId: string
	): Promise<PaymentIntentRow> {
		const row = await this.lockIntent(tx, paymentIntentId)
		if (!row || row.userId !== userId) {
			throw new ORPCError("NOT_FOUND", { message: "Qredit purchase not found" })
		}
		return row
	}

	private async toAdminRow(row: PaymentIntentRow): Promise<AdminExternalTokenPurchase> {
		const [enp] = await db
			.select({ name: users.name, email: users.email })
			.from(users)
			.where(eq(users.id, row.userId))
			.limit(1)
		return toAdminExternalTokenPurchase(row, { name: enp?.name ?? null, email: enp?.email ?? null })
	}
}
