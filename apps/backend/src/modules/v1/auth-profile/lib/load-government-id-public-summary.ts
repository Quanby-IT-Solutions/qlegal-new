import { inArray } from "drizzle-orm"

import { clientProfiles, enpProfiles } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

import { governmentIdGraceDaysForRole } from "./government-id-expiry-grace"
import {
	clientGovernmentIdPublicSummary,
	deriveGovernmentIdValidation,
	governmentIdValidationInputFromProfile,
	type ClientGovernmentIdPublicSummary,
} from "./government-id-expiry-validation"

/**
 * Same profile order as `assertGovernmentIdAllowsNotarialActs`: ENP row wins when present.
 * Returns nothing that includes an ID number or image.
 */
export async function loadGovernmentIdPublicSummaries(
	userIds: string[]
): Promise<Map<string, ClientGovernmentIdPublicSummary>> {
	const ids = [...new Set(userIds.filter(Boolean))]
	const summaries = new Map<string, ClientGovernmentIdPublicSummary>()
	if (ids.length === 0) return summaries

	const [enps, clients] = await Promise.all([
		db
			.select({
				userId: enpProfiles.userId,
				governmentIdValidUntil: enpProfiles.governmentIdValidUntil,
				governmentIdExpiryNoticeDismissals: enpProfiles.governmentIdExpiryNoticeDismissals,
				governmentIdExpiryNoticeSnoozeUntil: enpProfiles.governmentIdExpiryNoticeSnoozeUntil,
				governmentIdExpiryKind: enpProfiles.governmentIdExpiryKind,
				identityStatus: enpProfiles.identityStatus,
				governmentIdReviewStatus: enpProfiles.governmentIdReviewStatus,
			})
			.from(enpProfiles)
			.where(inArray(enpProfiles.userId, ids)),
		db
			.select({
				userId: clientProfiles.userId,
				governmentIdValidUntil: clientProfiles.governmentIdValidUntil,
				governmentIdExpiryNoticeDismissals: clientProfiles.governmentIdExpiryNoticeDismissals,
				governmentIdExpiryNoticeSnoozeUntil: clientProfiles.governmentIdExpiryNoticeSnoozeUntil,
				governmentIdExpiryKind: clientProfiles.governmentIdExpiryKind,
				identityStatus: clientProfiles.identityStatus,
				governmentIdReviewStatus: clientProfiles.governmentIdReviewStatus,
			})
			.from(clientProfiles)
			.where(inArray(clientProfiles.userId, ids)),
	])

	const enpById = new Map(enps.map(row => [row.userId, row]))
	const clientById = new Map(clients.map(row => [row.userId, row]))
	for (const userId of ids) {
		const enp = enpById.get(userId)
		const client = clientById.get(userId)
		const row = enp ?? client
		if (!row) continue
		const role = enp ? "enp" : "client"
		summaries.set(
			userId,
			clientGovernmentIdPublicSummary(
				deriveGovernmentIdValidation(
					governmentIdValidationInputFromProfile(row),
					new Date(),
					governmentIdGraceDaysForRole(role)
				)
			)
		)
	}
	return summaries
}
