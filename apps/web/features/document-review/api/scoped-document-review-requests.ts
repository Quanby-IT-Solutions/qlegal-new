"use client"

import * as React from "react"

import { isUnclaimedOpenPoolRequest, type UserProfile } from "@repo/contracts"

import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import {
	isConsultationOnlyAccount,
	isConsultationOnlyPurpose,
} from "@/features/profile/lib/account-role-badge"

import { useDocumentReviewRequestsQuery } from "./document-review.hooks"

/**
 * The review requests this viewer's list is about.
 *
 * A client sees their own uploads; a notary sees everyone else's (their own uploads as a
 * client live on the booking pages); a lawyer account sees consultations only. Shared by the
 * list and the Appointments stat cards so the two never disagree.
 *
 * `bothSides` is the notary's Transactions page, which holds all of their uploads: the ones
 * clients sent them and the ones they sent another notary. Rows keep the notary's actions;
 * the list tells the two apart by `clientId`.
 */
export function useScopedDocumentReviewRequests({ asPrincipal = false, bothSides = false } = {}) {
	const profileQ = useAuthProfileMeQuery()
	const profile = profileQ.data as UserProfile | undefined
	const viewerId = profile?.id
	const isEnp = profile?.role === "enp" && !asPrincipal
	const consultationsOnly = isConsultationOnlyAccount(profile)
	const isFirmEnp = isEnp && Boolean(profile?.firmBranding)

	const listQuery = useDocumentReviewRequestsQuery()
	const requests = React.useMemo(() => {
		let all = listQuery.data ?? []
		if (bothSides && isEnp) {
			// Keep every row: the viewer's own uploads sit beside their clients'.
		} else if (viewerId && asPrincipal) all = all.filter(r => r.clientId === viewerId)
		else if (viewerId && isEnp) all = all.filter(r => r.clientId !== viewerId)
		if (isEnp && viewerId) {
			all = all.filter(
				request => !(isUnclaimedOpenPoolRequest(request) && request.clientId !== viewerId)
			)
		}
		if (!consultationsOnly) return all
		return all.filter(request => isConsultationOnlyPurpose(request.appointmentPurpose))
	}, [listQuery.data, viewerId, asPrincipal, bothSides, isEnp, consultationsOnly])

	return { profile, isEnp, consultationsOnly, isFirmEnp, listQuery, requests }
}
