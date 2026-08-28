import { Injectable } from "@nestjs/common"
import { and, eq, isNull } from "drizzle-orm"

import { appointments, consentRecords, dataSubjectRequests } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import type { V1Inputs, V1Outputs } from "@/config/contract-types"

type ConsentDto = V1Outputs["privacy"]["listConsents"][number]
type ReceiptDto = V1Outputs["privacy"]["requestCopy"]
type WithdrawInput = V1Inputs["privacy"]["withdrawConsent"]
type RequestInput = V1Inputs["privacy"]["requestCopy"]

/**
 * What is kept whatever the user asks for.
 *
 * Stated on every deletion receipt, because a request that implies everything disappears is
 * a promise the platform cannot keep: a notarized instrument already issued stays valid in
 * the hands of whoever holds it, and the notarial register is retained because the law
 * requires it. A user who learns this afterwards learns it from a lawyer.
 */
const DELETION_RETENTION_NOTICE =
	"Notarized documents already issued stay valid, and the notarial record is kept because the law requires it. Everything else is removed."

/**
 * Why a consent cannot be withdrawn right now.
 *
 * The server decides this and says which and why. The client does not know whether a
 * notarization is in progress and must not guess — a control that offers withdrawal and
 * then fails is worse than one that explains itself.
 */
const IN_PROGRESS_REASON =
	"A notarization is in progress. This consent can be withdrawn once it has finished."

@Injectable()
export class PrivacyService {
	/**
	 * The consents on file, per purpose.
	 *
	 * Withdrawn rows are **returned, not hidden**: a consent given and later withdrawn is a
	 * different fact from one never given, and the screen that lists them is the one place
	 * a user can see that difference.
	 */
	async listConsents(userId: string): Promise<Array<ConsentDto>> {
		const rows = await db
			.select()
			.from(consentRecords)
			.where(eq(consentRecords.userId, userId))

		const blocked = await this.hasNotarizationInProgress(userId)
		return rows.map(row => ({
			purpose: row.purpose,
			noticeVersion: row.noticeVersion,
			lawfulBasis: row.lawfulBasis,
			agreedAt: row.agreedAt.toISOString(),
			withdrawnAt: row.withdrawnAt ? row.withdrawnAt.toISOString() : null,
			// Only consent can be withdrawn. Where processing rests on a legal obligation,
			// withdrawing changes nothing — offering it would be a control that lies.
			isWithdrawable: row.lawfulBasis === "consent" && !row.withdrawnAt && !blocked,
			blockedReason: blocked && row.lawfulBasis === "consent" ? IN_PROGRESS_REASON : null,
		}))
	}

	async withdrawConsent(userId: string, input: WithdrawInput): Promise<ReceiptDto> {
		const now = new Date()
		await db
			.update(consentRecords)
			.set({ withdrawnAt: now, updatedAt: now })
			.where(
				and(
					eq(consentRecords.userId, userId),
					eq(consentRecords.purpose, input.purpose),
					isNull(consentRecords.withdrawnAt)
				)
			)
		// A reference even here, so a user can quote the withdrawal as readily as a copy
		// request. Consistency matters more than the row count.
		return {
			reference: this.referenceFor("WDR", userId, input.purpose),
			submittedAt: now.toISOString(),
			retentionNotice: null,
		}
	}

	requestCopy(userId: string, input: RequestInput): Promise<ReceiptDto> {
		return this.record(userId, "copy", input.idempotencyKey, null)
	}

	requestDeletion(userId: string, input: RequestInput): Promise<ReceiptDto> {
		return this.record(userId, "deletion", input.idempotencyKey, DELETION_RETENTION_NOTICE)
	}

	/**
	 * Files a request, once.
	 *
	 * The idempotency key is unique per user, so a resubmission returns the **original**
	 * receipt rather than filing a second request. A user who taps twice on a slow
	 * connection should not leave somebody working out whether they meant it twice.
	 */
	private async record(
		userId: string,
		kind: "copy" | "deletion",
		idempotencyKey: string | undefined,
		retentionNotice: string | null
	): Promise<ReceiptDto> {
		if (idempotencyKey) {
			const [existing] = await db
				.select()
				.from(dataSubjectRequests)
				.where(
					and(
						eq(dataSubjectRequests.userId, userId),
						eq(dataSubjectRequests.idempotencyKey, idempotencyKey)
					)
				)
				.limit(1)
			if (existing) {
				return {
					reference: existing.reference,
					submittedAt: existing.createdAt.toISOString(),
					retentionNotice,
				}
			}
		}

		const now = new Date()
		const reference = this.referenceFor(kind === "copy" ? "CPY" : "DEL", userId, idempotencyKey)
		await db.insert(dataSubjectRequests).values({
			userId,
			kind,
			reference,
			status: "received",
			idempotencyKey: idempotencyKey ?? null,
			createdAt: now,
			updatedAt: now,
		})
		return { reference, submittedAt: now.toISOString(), retentionNotice }
	}

	/**
	 * A short, quotable reference.
	 *
	 * Derived rather than random so the same request produces the same reference on a
	 * retry, and **opaque** — it carries no name, no email and nothing a support agent
	 * could read a user's identity out of.
	 */
	private referenceFor(prefix: string, userId: string, salt?: string): string {
		let hash = 0
		for (const char of `${userId}:${salt ?? Date.now().toString(36)}`) {
			hash = (hash * 31 + char.charCodeAt(0)) >>> 0
		}
		return `${prefix}-${hash.toString(36).toUpperCase().padStart(7, "0")}`
	}

	/** Whether anything is mid-notarization for this user. */
	private async hasNotarizationInProgress(userId: string): Promise<boolean> {
		const [row] = await db
			.select({ id: appointments.id })
			.from(appointments)
			.where(and(eq(appointments.clientUserId, userId), eq(appointments.status, "in_session")))
			.limit(1)
		return Boolean(row)
	}
}
