"use client"

import * as React from "react"
import { toast } from "sonner"

import type { UserProfile } from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
import { useHyperVergeSdk } from "@/features/kyc/hooks/use-hyperverge-sdk"
import { identityExpiryRenewalDescription } from "@/features/kyc/lib/identity-reverification-copy"
import { useUpdateAuthProfileMutation } from "@/features/onboarding/api/profile-onboarding.hooks"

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
	const updateProfile = useUpdateAuthProfileMutation()
	const [governmentIdExpiry, setGovernmentIdExpiry] = React.useState(profile.governmentIdExpiry ?? "")

	React.useEffect(() => {
		setGovernmentIdExpiry(profile.governmentIdExpiry ?? "")
	}, [profile.governmentIdExpiry])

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

	const description = renewalPending
		? identityExpiryRenewalDescription(profile.identityVerificationValidityDays)
		: profile.identityStatus === "verified"
			? profile.role === "client"
				? "Your identity is verified. You can book appointments, send messages, and manage documents on the platform."
				: "Your identity is verified. You meet the platform requirements for electronic notarization."
			: profile.role === "client"
				? "Verify your identity with HyperVerge to protect your bookings, messages, and documents on the platform."
				: "Complete HyperVerge identity verification to satisfy platform requirements for electronic notarization."

	return (
		<Card id="profile-kyc-verification" className="border-border/80 shadow-md">
			<CardHeader>
				<CardTitle className="text-base">Identity verification</CardTitle>
				<CardDescription className="leading-relaxed">{description}</CardDescription>
			</CardHeader>
			<CardContent className="space-y-4">
				<div className="space-y-1">
					<p className="text-muted-foreground text-xs font-medium">Status</p>
					<Badge variant="outline" className="w-fit">
						{statusLabel(profile.identityStatus)}
					</Badge>
				</div>
				{canStart ? (
					<Button
						type="button"
						size="lg"
						className="min-h-11"
						disabled={hv.isLoading}
						onClick={() => void hv.launch().then(() => onRefetch())}
					>
						{hv.isLoading ? "Opening verification…" : "Start verification"}
					</Button>
				) : null}
				{hv.error ? <p className="text-destructive text-xs break-words">{hv.error}</p> : null}
				<div className="space-y-2 border-t pt-4">
					<Label htmlFor="profile-government-id-expiry">Government ID valid until</Label>
					<p className="text-muted-foreground text-xs leading-relaxed">
						Enter the expiration date on your Philippine government-issued ID. Used for renewal reminders
						and notarial participation checks (ENP, principal, and witness).
					</p>
					<div className="flex flex-col gap-2 sm:flex-row sm:items-center">
						<Input
							id="profile-government-id-expiry"
							type="date"
							value={governmentIdExpiry}
							onChange={e => setGovernmentIdExpiry(e.target.value)}
							className="sm:max-w-xs"
						/>
						<Button
							type="button"
							variant="outline"
							disabled={updateProfile.isPending}
							onClick={() => {
								void updateProfile
									.mutateAsync({
										governmentIdExpiry: governmentIdExpiry.trim() || undefined,
									})
									.then(() => {
										toast.success("Government ID expiry saved")
										onRefetch()
									})
									.catch(() => toast.error("Could not save government ID expiry"))
							}}
						>
							{updateProfile.isPending ? "Saving…" : "Save expiry date"}
						</Button>
					</div>
				</div>
			</CardContent>
		</Card>
	)
}
