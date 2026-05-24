"use client"

import type { UserProfile } from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
import { useHyperVergeSdk } from "@/features/kyc/hooks/use-hyperverge-sdk"
import { identityExpiryRenewalDescription } from "@/features/kyc/lib/identity-reverification-copy"

function statusLabel(status: UserProfile["identityStatus"]): string {
	switch (status) {
		case "verified":
			return "Verified"
		case "pending":
			return "In progress"
		case "rejected":
			return "Declined"
		case "expired":
			return "Expired"
		default:
			return "Not started"
	}
}

export function IdentityVerificationCard({
	profile,
	onRefetch,
}: {
	profile: UserProfile
	onRefetch: () => void
}) {
	const hv = useHyperVergeSdk({ skipExpiryGate: true })
	const renewalPending =
		profile.identityStatus === "unverified" &&
		profile.identityLastExpiredAt !== null &&
		profile.identityLastExpiredAt !== undefined &&
		String(profile.identityLastExpiredAt).length > 0

	const canStart =
		profile.identityStatus === "unverified" ||
		profile.identityStatus === "pending" ||
		profile.identityStatus === "rejected"

	return (
		<Card id="profile-kyc-verification" className="border-border/80 shadow-md">
			<CardHeader className="pb-2">
				<CardTitle className="text-base">Identity verification</CardTitle>
			</CardHeader>
			<CardContent className="space-y-4">
				<div className="flex flex-wrap items-center gap-2">
					<span className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
						Status
					</span>
					<Badge variant="outline">{statusLabel(profile.identityStatus)}</Badge>
				</div>
				{renewalPending ? (
					<p className="text-muted-foreground text-sm leading-relaxed">
						{identityExpiryRenewalDescription(profile.identityVerificationValidityDays)}
					</p>
				) : (
					<p className="text-muted-foreground text-sm leading-relaxed">
						{profile.role === "client"
							? "Verify your identity with HyperVerge to protect your bookings, messages, and documents on the platform."
							: "Complete HyperVerge identity verification to satisfy platform requirements for electronic notarization."}
					</p>
				)}
				{canStart ? (
					<div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
						<Button
							type="button"
							size="lg"
							className="min-h-11"
							disabled={hv.isLoading}
							onClick={() => void hv.launch().then(() => onRefetch())}
						>
							{hv.isLoading ? "Opening verification…" : "Start verification"}
						</Button>
						<Button
							type="button"
							variant="outline"
							size="lg"
							className="min-h-11"
							onClick={() => onRefetch()}
						>
							Refresh status
						</Button>
					</div>
				) : (
					<Button
						type="button"
						variant="outline"
						size="lg"
						className="min-h-11"
						onClick={() => onRefetch()}
					>
						Refresh status
					</Button>
				)}
				{hv.error ? <p className="text-destructive text-xs break-words">{hv.error}</p> : null}
			</CardContent>
		</Card>
	)
}
