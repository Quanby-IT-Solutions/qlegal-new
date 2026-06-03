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

function formatGovernmentIdExpiry(ymd: string): string {
	const [y, m, d] = ymd.split("-").map(Number)
	if (!y || !m || !d) return ymd
	return new Date(y, m - 1, d).toLocaleDateString(undefined, {
		year: "numeric",
		month: "long",
		day: "numeric",
	})
}

/** Reminder/blocking status only — not a claim that the date was read from the physical ID. */
function governmentIdExpiryReminderBadge(profile: UserProfile): {
	label: string
	variant: "destructive" | "secondary"
} | null {
	const validation = profile.governmentIdValidation
	if (!profile.governmentIdExpiry || !validation) return null
	if (validation.blocked) {
		return { label: "Past saved date", variant: "destructive" }
	}
	if (validation.status === "expiring" && validation.daysRemaining !== null) {
		const days = validation.daysRemaining
		return {
			label: days === 1 ? "1 day left (saved date)" : `${days} days left (saved date)`,
			variant: "secondary",
		}
	}
	return null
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

	const managesGovernmentIdExpiry = profile.role === "enp" || profile.role === "client"
	const identityVerified = profile.identityStatus === "verified"
	const govIdReminder = identityVerified ? governmentIdExpiryReminderBadge(profile) : null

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
				{managesGovernmentIdExpiry ? (
					<div className="space-y-3 border-t pt-4">
						<div className="space-y-1">
							<p className="text-sm font-medium">Government ID expiration</p>
							{identityVerified ? (
								<p className="text-muted-foreground text-xs leading-relaxed">
									HyperVerge verified your identity but does{" "}
									<span className="text-foreground font-medium">not</span> copy the expiration date
									from your driver&apos;s license or other ID. The date below is only what was saved
									on your profile—for reminders and notarial checks.
								</p>
							) : (
								<p className="text-muted-foreground text-xs leading-relaxed">
									After verification, enter the expiration date printed on your Philippine
									government-issued ID (driver&apos;s license, passport, etc.).
								</p>
							)}
						</div>
						{identityVerified && profile.governmentIdExpiry ? (
							<div className="bg-muted/40 rounded-md border px-3 py-2.5">
								<p className="text-muted-foreground text-xs font-medium">Saved on profile</p>
								<div className="mt-1 flex flex-wrap items-center gap-2">
									<p className="text-sm font-medium">
										{formatGovernmentIdExpiry(profile.governmentIdExpiry)}
									</p>
									{govIdReminder ? (
										<Badge variant={govIdReminder.variant} className="w-fit">
											{govIdReminder.label}
										</Badge>
									) : null}
								</div>
								<p className="text-muted-foreground mt-2 text-xs leading-relaxed">
									If this does not match your license, update the date in the field below and save.
								</p>
							</div>
						) : null}
						<div className="space-y-2">
							<Label htmlFor="profile-government-id-expiry">
								{identityVerified
									? "Expiration date on your ID (driver's license, etc.)"
									: "Government ID valid until"}
							</Label>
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
					</div>
				) : null}
			</CardContent>
		</Card>
	)
}
