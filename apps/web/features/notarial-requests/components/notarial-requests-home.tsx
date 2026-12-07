"use client"

import type { UserProfile } from "@repo/contracts"

import { Alert, AlertDescription } from "@/core/components/ui/alert"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import { isProfileKycVerified } from "@/features/kyc/lib/profile-kyc-gate"
import { isEnpPortalRole } from "@/features/navigation/lib/site-role-from-profile"

import {
	useEnpNotarialRequestsQuery,
	useMyNotarialRequestsQuery,
} from "../api/notarial-requests.hooks"
import { NotarialRequestTypePicker } from "./notarial-request-type-picker"
import { NotarialRequestsList } from "./notarial-requests-list"

/** Notarial Request home: pick a type, then follow your requests (and, for ENPs, the ones to review). */
export function NotarialRequestsHome() {
	const profileQ = useAuthProfileMeQuery()
	const profile = profileQ.data as UserProfile | undefined
	const isEnp = isEnpPortalRole(profile?.role)
	const isPrincipal = profile?.role === "client" || isEnp
	const kycVerified = isProfileKycVerified(profile?.identityStatus)
	// listForEnp filters by enp_user_id only — always fetch when signed in so a
	// mis-tagged role still shows "Requests for your review".
	const mineQ = useMyNotarialRequestsQuery(Boolean(profile))
	const enpQ = useEnpNotarialRequestsQuery(Boolean(profile))
	const showEnpReview = isEnp || (enpQ.data?.length ?? 0) > 0

	return (
		<div className="space-y-8">
			<section className="space-y-3">
				<h2 className="text-base font-semibold">New request</h2>
				{profile && !isPrincipal ? (
					<Alert>
						<AlertDescription>Notarial requests are filed from a client account.</AlertDescription>
					</Alert>
				) : profile && !kycVerified ? (
					<Alert>
						<AlertDescription>
							Complete identity verification on your Profile before filing a notarial request.
						</AlertDescription>
					</Alert>
				) : null}
				<NotarialRequestTypePicker disabled={!profile || !isPrincipal || !kycVerified} />
			</section>

			{showEnpReview ? (
				<section className="space-y-3">
					<h2 className="text-base font-semibold">Requests for your review</h2>
					{enpQ.isPending ? (
						<p className="text-muted-foreground text-sm">Loading…</p>
					) : enpQ.isError ? (
						<Alert>
							<AlertDescription>
								Could not load requests for your review. Refresh the page and try again.
							</AlertDescription>
						</Alert>
					) : (
						<NotarialRequestsList
							requests={enpQ.data ?? []}
							hrefFor={r => `/notarial-request/${r.id}`}
							show="requester"
							empty="No requests are addressed to you yet."
						/>
					)}
				</section>
			) : null}

			<section className="space-y-3">
				<h2 className="text-base font-semibold">My requests</h2>
				{mineQ.isPending ? (
					<p className="text-muted-foreground text-sm">Loading…</p>
				) : (
					<NotarialRequestsList
						requests={mineQ.data ?? []}
						hrefFor={r => `/notarial-request/${r.id}`}
						show="enp"
						empty="You have not filed a notarial request yet."
					/>
				)}
			</section>
		</div>
	)
}
