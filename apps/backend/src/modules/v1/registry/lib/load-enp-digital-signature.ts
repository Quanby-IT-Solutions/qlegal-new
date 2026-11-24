import { and, eq } from "drizzle-orm"

import { enpProfiles, userSavedSignatures } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import {
	decryptEnvelopeString,
	isValidEnvelopeEncryptionKey,
} from "@/common/security/envelope-encryption"
import { env } from "@/config/env.config"

import {
	resolveEnpDigitalSignature,
	toEnpLedgerSignatureDto,
	type EnpDigitalSignatureDto,
	type EnpProfileSavedSignature,
	type ResolvedEnpDigitalSignature,
} from "./resolve-enp-digital-signature"

export type LoadedEnpDigitalSignature = {
	ledgerImageData: string | null
	ledgerUpdatedAt: Date | null
	profile: EnpProfileSavedSignature | null
	resolved: ResolvedEnpDigitalSignature | null
}

/**
 * Owner-only: loads this ENP's ledger image and their own profile saved signature.
 * Never queries another userId.
 */
export async function loadEnpDigitalSignature(
	enpUserId: string
): Promise<LoadedEnpDigitalSignature> {
	const [row] = await db
		.select({
			imageData: enpProfiles.ledgerSignatureImageData,
			updatedAt: enpProfiles.ledgerSignatureUpdatedAt,
		})
		.from(enpProfiles)
		.where(eq(enpProfiles.userId, enpUserId))
		.limit(1)
	const profile = await loadOwnerProfileSignature(enpUserId)
	const ledgerImageData = row?.imageData ?? null
	return {
		ledgerImageData,
		ledgerUpdatedAt: row?.updatedAt ?? null,
		profile,
		resolved: resolveEnpDigitalSignature({ ledgerImageData, profile }),
	}
}

export async function getEnpLedgerSignatureDto(enpUserId: string): Promise<EnpDigitalSignatureDto> {
	return toEnpLedgerSignatureDto(await loadEnpDigitalSignature(enpUserId))
}

async function loadOwnerProfileSignature(
	enpUserId: string
): Promise<EnpProfileSavedSignature | null> {
	const key = env.DATA_ENCRYPTION_KEY
	if (!isValidEnvelopeEncryptionKey(key)) return null
	const [row] = await db
		.select({
			signatureType: userSavedSignatures.signatureType,
			valueCiphertext: userSavedSignatures.valueCiphertext,
		})
		.from(userSavedSignatures)
		.where(
			and(eq(userSavedSignatures.userId, enpUserId), eq(userSavedSignatures.kind, "signature"))
		)
		.limit(1)
	if (!row) return null
	try {
		const value = decryptEnvelopeString(row.valueCiphertext, key).trim()
		if (!value) return null
		return { type: row.signatureType, value }
	} catch {
		return null
	}
}
