import { Injectable, Logger } from "@nestjs/common"
import { ORPCError } from "@orpc/server"
import { and, eq } from "drizzle-orm"

import type {
	DeleteSavedSignatureInput,
	DeleteSavedSignatureResult,
	SavedSignature,
	SavedSignatures,
	SaveSavedSignatureInput,
} from "@repo/contracts"
import { userSavedSignatures } from "@repo/db/schema"
import { signatureValueProblem } from "@repo/qsign-contracts/signature-value"

import { db } from "@/common/database/database.client"
import {
	decryptEnvelopeString,
	encryptEnvelopeString,
	isValidEnvelopeEncryptionKey,
} from "@/common/security/envelope-encryption"
import { env } from "@/config/env.config"

export const SAVED_SIGNATURE_KEY_MISSING_MESSAGE =
	"Saving signatures is not available right now. Your signature was not saved."

type SavedSignatureRow = typeof userSavedSignatures.$inferSelect

/**
 * "Save for next time" in the qsign ceremony: one saved signature and one saved
 * initials per user, for that user only. Values are sealed with the app envelope key
 * (AES-256-GCM, DATA_ENCRYPTION_KEY) and are never stored or logged in plaintext.
 * Separate from the ENP's ENB ledger signature, which this never reads or writes.
 */
@Injectable()
export class QsignSavedSignatureService {
	private readonly logger = new Logger(QsignSavedSignatureService.name)

	/** Both saved marks, decrypted. Unreadable rows (or no usable key) come back as null. */
	async getSavedSignatures(userId: string): Promise<SavedSignatures> {
		const empty: SavedSignatures = { signature: null, initials: null }
		const key = env.DATA_ENCRYPTION_KEY
		if (!isValidEnvelopeEncryptionKey(key)) return empty
		const rows = await db
			.select()
			.from(userSavedSignatures)
			.where(eq(userSavedSignatures.userId, userId))
		const result = { ...empty }
		for (const row of rows) {
			const saved = this.decryptRow(row, key)
			if (saved) result[saved.kind] = saved
		}
		return result
	}

	/** Save or replace one kind. Refuses rather than store plaintext when the key is unusable. */
	async saveSavedSignature(
		userId: string,
		input: SaveSavedSignatureInput
	): Promise<SavedSignature> {
		const problem = signatureValueProblem(input.signatureType, input.value)
		if (problem) throw new ORPCError("BAD_REQUEST", { message: problem })
		const key = env.DATA_ENCRYPTION_KEY
		if (!isValidEnvelopeEncryptionKey(key)) {
			this.logger.error("Saved signature refused: DATA_ENCRYPTION_KEY is missing or invalid")
			throw new ORPCError("PRECONDITION_FAILED", { message: SAVED_SIGNATURE_KEY_MISSING_MESSAGE })
		}
		const valueCiphertext = encryptEnvelopeString(input.value, key)
		const now = new Date()
		await db
			.insert(userSavedSignatures)
			.values({
				userId,
				kind: input.kind,
				signatureType: input.signatureType,
				valueCiphertext,
				createdAt: now,
				updatedAt: now,
			})
			.onConflictDoUpdate({
				target: [userSavedSignatures.userId, userSavedSignatures.kind],
				set: { signatureType: input.signatureType, valueCiphertext, updatedAt: now },
			})
		return {
			kind: input.kind,
			signatureType: input.signatureType,
			value: input.value,
			updatedAt: now.toISOString(),
		}
	}

	/** Clear one kind, or both when `kind` is omitted. */
	async deleteSavedSignature(
		userId: string,
		input: DeleteSavedSignatureInput
	): Promise<DeleteSavedSignatureResult> {
		const deleted = await db
			.delete(userSavedSignatures)
			.where(
				input.kind
					? and(eq(userSavedSignatures.userId, userId), eq(userSavedSignatures.kind, input.kind))
					: eq(userSavedSignatures.userId, userId)
			)
			.returning({ kind: userSavedSignatures.kind })
		return { deleted: deleted.length }
	}

	private decryptRow(row: SavedSignatureRow, key: string | undefined): SavedSignature | null {
		try {
			return {
				kind: row.kind,
				signatureType: row.signatureType,
				value: decryptEnvelopeString(row.valueCiphertext, key),
				updatedAt: row.updatedAt.toISOString(),
			}
		} catch {
			// Key rotated or the row is damaged: treat it as not saved. Never log the value.
			this.logger.warn(`Saved ${row.kind} for a user could not be decrypted; ignoring it`)
			return null
		}
	}
}
