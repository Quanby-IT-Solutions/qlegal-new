"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"

import type { UserProfile } from "@repo/contracts"

import { Button, buttonVariants } from "@/core/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { cn } from "@/core/lib/utils"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import { IdentityDecisionNotice } from "@/features/kyc/components/identity-decision-notice"
import { useHyperVergeSdk } from "@/features/kyc/hooks/use-hyperverge-sdk"
import { isIdentityBlockedAsDuplicate } from "@/features/kyc/lib/identity-renewal-pending"
import {
	identityCustomerNotice,
	PENDING_IDENTITY_DESCRIPTION,
} from "@/features/kyc/lib/identity-reverification-copy"
import { profilePath } from "@/features/profile/lib/profile-routes"

import { isProfileKycVerified, profileKycGateMessage } from "../lib/profile-kyc-gate"

interface ProfileKycRequiredDialogProps {
	open: boolean
	onOpenChange: (open: boolean) => void
	profile: Pick<UserProfile, "role">
	context: "booking" | "lobby" | "respond" | "applyEnp"
	/** Fired once when identity becomes verified while this dialog is open (applyEnp flow). */
	onVerified?: () => void
}

function isHypervergeSuccessStatus(rawStatus: string): boolean {
	const s = rawStatus.toLowerCase().replace(/\s+/g, "_")
	return s === "auto_approved" || s === "approved" || s === "success"
}

/** Shown only when the user tries a gated action — never auto-opened on load/refresh. */
export function ProfileKycRequiredDialog({
	open,
	onOpenChange,
	profile,
	context,
	onVerified,
}: ProfileKycRequiredDialogProps) {
	const isApplyEnp = context === "applyEnp"
	const profileQ = useAuthProfileMeQuery()
	const handledVerifiedRef = React.useRef(false)
	const onVerifiedRef = React.useRef(onVerified)
	React.useEffect(() => {
		onVerifiedRef.current = onVerified
	}, [onVerified])

	const closeAsVerified = React.useCallback(() => {
		if (handledVerifiedRef.current) return
		handledVerifiedRef.current = true
		onOpenChange(false)
		onVerifiedRef.current?.()
	}, [onOpenChange])

	const hv = useHyperVergeSdk({
		skipExpiryGate: true,
		onComplete: rawStatus => {
			if (!isApplyEnp) return
			if (isHypervergeSuccessStatus(rawStatus)) {
				closeAsVerified()
			}
		},
	})

	React.useEffect(() => {
		if (!open) {
			handledVerifiedRef.current = false
			return
		}
		const live = profileQ.data as UserProfile | undefined
		if (isProfileKycVerified(live?.identityStatus)) {
			closeAsVerified()
		}
	}, [closeAsVerified, open, profileQ.data])

	const liveProfile = profileQ.data as UserProfile | undefined
	const notice = identityCustomerNotice(liveProfile)
	const duplicateBlocked = isIdentityBlockedAsDuplicate(liveProfile)
	const verificationInProgress = liveProfile?.identityStatus === "pending" && !duplicateBlocked

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="sm:max-w-md">
				<DialogHeader>
					<DialogTitle>Identity verification required</DialogTitle>
					<DialogDescription>{profileKycGateMessage(profile.role, context)}</DialogDescription>
				</DialogHeader>
				{notice ? (
					<IdentityDecisionNotice text={notice.text} className="text-muted-foreground text-sm" />
				) : null}
				{duplicateBlocked ? null : isApplyEnp && verificationInProgress ? (
					<div className="space-y-2">
						{notice ? null : (
							<p className="text-muted-foreground text-sm">{PENDING_IDENTITY_DESCRIPTION}</p>
						)}
						<Button type="button" className="w-full" disabled>
							Verification in progress
						</Button>
					</div>
				) : isApplyEnp ? (
					<div className="space-y-2">
						<Button
							type="button"
							className="w-full"
							disabled={hv.isLoading}
							onClick={() => {
								void hv.launch()
							}}
						>
							{hv.isLoading ? "Opening verification..." : "Verify identity"}
						</Button>
						{hv.error ? <p className="text-destructive break-words text-xs">{hv.error}</p> : null}
					</div>
				) : (
					<Link
						href={profilePath(profile.role, { focus: "kyc", hashKyc: true }) as Route}
						onClick={() => onOpenChange(false)}
						className={cn(buttonVariants({ variant: "default" }), "self-start")}
					>
						Go to Profile verification
					</Link>
				)}
			</DialogContent>
		</Dialog>
	)
}
