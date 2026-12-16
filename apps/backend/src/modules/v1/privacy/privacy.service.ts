import { Injectable, Optional } from "@nestjs/common"
import { randomUUID } from "node:crypto"
import { and, eq } from "drizzle-orm"

import { dataSubjectRequests } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import type { V1Inputs, V1Outputs } from "@/config/contract-types"

import { AppleAccountRevoker } from "./apple-account-revoker.service"

type ReceiptDto = V1Outputs["privacy"]["requestDeletion"]
type RequestInput = V1Inputs["privacy"]["requestDeletion"]

/**
 * What is kept whatever the user asks for. Stated on every deletion receipt, because a
 * notarized instrument already issued stays valid and the notarial register is retained by
 * law.
 */
export const DELETION_RETENTION_NOTICE =
	"Notarized documents already issued stay valid, and the notarial record is kept because the law requires it. Everything else is removed."

@Injectable()
export class PrivacyService {
	constructor(@Optional() private readonly appleRevoker?: AppleAccountRevoker) {}

	/**
	 * Files an account-deletion request, once.
	 *
	 * Recorded as `received` for staff to process; nothing is erased here. The idempotency
	 * key is unique per user, so a resubmission returns the original receipt rather than
	 * filing a second request.
	 */
	async requestDeletion(userId: string, input: RequestInput): Promise<ReceiptDto> {
		const key = input.idempotencyKey ?? null
		const existing = await this.findByKey(userId, key)
		if (existing) return this.receipt(existing)

		const now = new Date()
		const [inserted] = await db
			.insert(dataSubjectRequests)
			.values({
				userId,
				kind: "deletion",
				reference: deletionReference(),
				status: "received",
				idempotencyKey: key,
				createdAt: now,
				updatedAt: now,
			})
			.onConflictDoNothing()
			.returning()
		if (inserted) {
			// Apple requires its grant to be revoked when the user deletes their account.
			// Never throws; a failure is logged and the request is already recorded.
			await this.appleRevoker?.revokeForUser(userId)
			return this.receipt(inserted)
		}

		// A concurrent resubmission under the same key won the insert.
		const raced = await this.findByKey(userId, key)
		if (!raced) throw new Error("Deletion request could not be recorded")
		return this.receipt(raced)
	}

	private async findByKey(userId: string, key: string | null) {
		if (!key) return null
		const [row] = await db
			.select()
			.from(dataSubjectRequests)
			.where(
				and(
					eq(dataSubjectRequests.userId, userId),
					eq(dataSubjectRequests.kind, "deletion"),
					eq(dataSubjectRequests.idempotencyKey, key)
				)
			)
			.limit(1)
		return row ?? null
	}

	private receipt(row: { reference: string; createdAt: Date }): ReceiptDto {
		return {
			reference: row.reference,
			submittedAt: row.createdAt.toISOString(),
			retentionNotice: DELETION_RETENTION_NOTICE,
		}
	}
}

/** A short, quotable, opaque reference: it carries no name, email or user id. */
export function deletionReference(): string {
	return `DEL-${randomUUID().replace(/-/g, "").slice(0, 10).toUpperCase()}`
}
