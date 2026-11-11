import { eq } from "drizzle-orm"

import { clientProfiles, enpProfiles } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

import { governmentIdGraceDaysForRole } from "./government-id-expiry-grace"
import {
	deriveGovernmentIdValidation,
	governmentIdValidationInputFromProfile,
} from "./government-id-expiry-validation"

const governmentIdColumns = {
	enp: {
		governmentIdValidUntil: enpProfiles.governmentIdValidUntil,
		governmentIdExpiryNoticeDismissals: enpProfiles.governmentIdExpiryNoticeDismissals,
		governmentIdExpiryNoticeSnoozeUntil: enpProfiles.governmentIdExpiryNoticeSnoozeUntil,
		governmentIdExpiryKind: enpProfiles.governmentIdExpiryKind,
		identityStatus: enpProfiles.identityStatus,
		governmentIdReviewStatus: enpProfiles.governmentIdReviewStatus,
	},
	client: {
		governmentIdValidUntil: clientProfiles.governmentIdValidUntil,
		governmentIdExpiryNoticeDismissals: clientProfiles.governmentIdExpiryNoticeDismissals,
		governmentIdExpiryNoticeSnoozeUntil: clientProfiles.governmentIdExpiryNoticeSnoozeUntil,
		governmentIdExpiryKind: clientProfiles.governmentIdExpiryKind,
		identityStatus: clientProfiles.identityStatus,
		governmentIdReviewStatus: clientProfiles.governmentIdReviewStatus,
	},
} as const

export async function assertGovernmentIdAllowsNotarialActs(
	userId: string
): Promise<{ ok: true } | { ok: false; detail: string }> {
	const [enp] = await db
		.select(governmentIdColumns.enp)
		.from(enpProfiles)
		.where(eq(enpProfiles.userId, userId))
		.limit(1)

	if (enp) {
		const validation = deriveGovernmentIdValidation(
			governmentIdValidationInputFromProfile(enp),
			new Date(),
			governmentIdGraceDaysForRole("enp")
		)
		if (validation.blocked && validation.blockReason) {
			return { ok: false, detail: validation.blockReason }
		}
		return { ok: true }
	}

	const [client] = await db
		.select(governmentIdColumns.client)
		.from(clientProfiles)
		.where(eq(clientProfiles.userId, userId))
		.limit(1)

	if (!client) {
		return { ok: true }
	}

	const validation = deriveGovernmentIdValidation(
		governmentIdValidationInputFromProfile(client),
		new Date(),
		governmentIdGraceDaysForRole("client")
	)
	if (validation.blocked && validation.blockReason) {
		return { ok: false, detail: validation.blockReason }
	}

	return { ok: true }
}
