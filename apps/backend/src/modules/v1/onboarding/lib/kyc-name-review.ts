import { eq } from "drizzle-orm"

import { users } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

export type ConfirmedNameParts = {
	firstName: string
	middleName: string
	lastName: string
	suffix: string | null
}

/**
 * A verification is the account's first when identity has never been verified and
 * has never lapsed. Renewals, expired-ID reverification, and flow-upgrade resets
 * all leave `identityLastExpiredAt` set.
 */
export function isFirstIdentityVerification(row: {
	identityVerifiedAt: Date | null
	identityLastExpiredAt: Date | null
}): boolean {
	return (
		(row.identityVerifiedAt === null || row.identityVerifiedAt === undefined) &&
		(row.identityLastExpiredAt === null || row.identityLastExpiredAt === undefined)
	)
}

/** Ask the user to confirm the captured name, and hold the dialog until OCR finishes. */
export async function beginKycNameReview(userId: string, now = new Date()): Promise<void> {
	await db
		.update(users)
		.set({
			kycNameReviewRequired: true,
			kycNameCaptureSettled: false,
			updatedAt: now,
		})
		.where(eq(users.id, userId))
}

/** OCR finished or found nothing; the dialog can show the name currently on the profile. */
export async function settleKycNameCapture(userId: string, now = new Date()): Promise<void> {
	await db
		.update(users)
		.set({
			kycNameCaptureSettled: true,
			updatedAt: now,
		})
		.where(eq(users.id, userId))
}

/**
 * Writes produced when the user confirms or corrects the name captured from KYC.
 * A required review is cleared in the same user update so the dialog does not reopen.
 */
export function buildConfirmedNamePersistence(input: {
	now: Date
	reviewRequired: boolean
	displayName: string
	parts: ConfirmedNameParts
	enpSuffix: string | null | undefined
}) {
	const { firstName, middleName, lastName, suffix } = input.parts
	return {
		user: {
			name: input.displayName,
			updatedAt: input.now,
			...(input.reviewRequired
				? { kycNameReviewRequired: false as const, kycNameCaptureSettled: true as const }
				: {}),
		},
		identity: {
			firstName,
			middleName,
			lastName,
			suffix,
			source: "user_entered" as const,
			updatedAt: input.now,
		},
		client: {
			firstName,
			middleName,
			lastName,
			updatedAt: input.now,
		},
		enp: {
			firstName,
			middleName,
			lastName,
			suffix: suffix ?? input.enpSuffix ?? null,
			updatedAt: input.now,
		},
	}
}
