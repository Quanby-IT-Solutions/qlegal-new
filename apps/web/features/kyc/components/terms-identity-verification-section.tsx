"use client"

import * as React from "react"
import { toast } from "sonner"

import type { UserProfile, UserRole } from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import { openNotieChat } from "@/features/home/chatbot/components/notie-support-widget"
import { SUPPORT_URL } from "@/features/navigation/lib/support-link"
import { cn } from "@/core/lib/utils"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import { useIdentityLatestWorkflowFlagsQuery } from "@/features/kyc/api/identity-workflow-flags.hooks"
import { HypervergeWorkflowFlagsPanel } from "@/features/kyc/components/hyperverge-workflow-flags-panel"
import { IdentityDuplicateBlockedNotice } from "@/features/kyc/components/identity-duplicate-blocked-notice"
import { useHyperVergeSdk } from "@/features/kyc/hooks/use-hyperverge-sdk"
import { usePendingIdentityStatusRefresh } from "@/features/kyc/hooks/use-pending-identity-status-refresh"
import { isIdentityBlockedAsDuplicate } from "@/features/kyc/lib/identity-renewal-pending"
import { PENDING_IDENTITY_DESCRIPTION } from "@/features/kyc/lib/identity-reverification-copy"
import {
	KYC_VERIFICATION_COMING_SOON_MESSAGE,
	KYC_VERIFICATION_TEMPORARILY_DISABLED,
} from "@/features/kyc/lib/kyc-verification-gate"
import { isProfileKycVerified } from "@/features/kyc/lib/profile-kyc-gate"

type IdentityStatus = UserProfile["identityStatus"]

function statusLabel(status: IdentityStatus): string {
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

function statusDescription(status: IdentityStatus, role: UserRole): string {
	if (status === "verified") {
		return "Your identity is verified. Accept the terms below to enter the facility."
	}
	if (status === "pending") {
		return PENDING_IDENTITY_DESCRIPTION
	}
	if (status === "rejected") {
		return "Verification was declined. Start again with a clear, valid government-issued ID."
	}
	if (role === "client") {
		return "Verify your identity to protect your account before entering the facility."
	}
	return "Complete identity verification to meet facility requirements before entering."
}

function statusBadgeClass(status: IdentityStatus): string {
	switch (status) {
		case "verified":
			return "border-emerald-600/30 bg-emerald-500/10 text-emerald-700 dark:border-emerald-400/40 dark:bg-emerald-500/15 dark:text-emerald-200"
		case "pending":
			return "border-amber-600/30 bg-amber-500/10 text-amber-700 dark:border-amber-400/40 dark:bg-amber-500/15 dark:text-amber-100"
		case "rejected":
		case "expired":
			return "border-red-600/30 bg-red-500/10 text-red-700 dark:border-red-400/40 dark:bg-red-500/15 dark:text-red-100"
		default:
			return "border-primary/25 bg-primary/10 text-primary dark:border-white/15 dark:bg-white/[0.06] dark:text-[#d8cdef]"
	}
}

export interface TermsIdentityVerificationSectionProps {
	initialIdentityStatus: IdentityStatus
	role: UserRole
	onIdentityStatusChange?: (status: IdentityStatus) => void
}

export function TermsIdentityVerificationSection({
	initialIdentityStatus,
	role,
	onIdentityStatusChange,
}: TermsIdentityVerificationSectionProps) {
	const profileQ = useAuthProfileMeQuery()
	const profile = profileQ.data as UserProfile | undefined
	const identityStatus = profile?.identityStatus ?? initialIdentityStatus
	const kycVerified = isProfileKycVerified(identityStatus)
	const duplicateBlocked = isIdentityBlockedAsDuplicate(profile)
	const showWorkflowFlags = identityStatus === "rejected" && !duplicateBlocked
	const workflowFlagsQ = useIdentityLatestWorkflowFlagsQuery(showWorkflowFlags)
	usePendingIdentityStatusRefresh({ identityStatus }, profileQ.refetch)

	React.useEffect(() => {
		onIdentityStatusChange?.(identityStatus)
	}, [identityStatus, onIdentityStatusChange])

	const hv = useHyperVergeSdk({
		skipExpiryGate: true,
		initialProfile: profile,
		onComplete: () => {
			void profileQ.refetch().then(result => {
				const status = (result.data as UserProfile | undefined)?.identityStatus
				if (status === "rejected") {
					void workflowFlagsQ.refetch()
				}
			})
		},
	})

	const isPendingReview = identityStatus === "pending" && !duplicateBlocked

	const canStart =
		!kycVerified &&
		!duplicateBlocked &&
		(identityStatus === "unverified" ||
			identityStatus === "rejected" ||
			identityStatus === "expired")

	return (
		<div className="border-primary/30 bg-primary/10 mb-3 rounded-xl border p-3 sm:p-3.5 dark:border-[#6d18d8] dark:bg-[#8b5cf6]/12">
			<div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
				<div className="min-w-0 flex-1 space-y-2">
					<div className="flex flex-wrap items-center gap-2">
						<p className="text-foreground font-poppins text-sm font-bold">Identity verification</p>
						<span
							className={cn(
								"font-montserrat rounded-full border px-2 py-0.5 text-[0.625rem] font-semibold sm:text-[0.6875rem]",
								statusBadgeClass(duplicateBlocked ? "rejected" : identityStatus)
							)}
						>
							{duplicateBlocked ? "Blocked" : statusLabel(identityStatus)}
						</span>
					</div>
					{duplicateBlocked ? (
						<IdentityDuplicateBlockedNotice
							reference={profile?.identityBlockedReference}
							className="font-montserrat text-[0.6875rem] sm:text-xs"
						/>
					) : (
						<p className="text-muted-foreground font-montserrat text-[0.6875rem] leading-relaxed sm:text-xs dark:text-[#d8cdef]">
							{KYC_VERIFICATION_TEMPORARILY_DISABLED
								? KYC_VERIFICATION_COMING_SOON_MESSAGE
								: statusDescription(identityStatus, role)}
						</p>
					)}
					{hv.error && !kycVerified && !duplicateBlocked ? (
						<p className="font-montserrat text-[0.6875rem] leading-relaxed text-red-600 dark:text-red-300">
							{hv.error}
						</p>
					) : null}
					{isPendingReview ? (
						<p className="text-muted-foreground font-montserrat text-[0.6875rem] leading-relaxed sm:text-xs dark:text-[#d8cdef]">
							Most reviews finish within a few minutes during business hours (8:00 AM–5:00 PM PHT).
							Need help while waiting?
						</p>
					) : null}
					{showWorkflowFlags && !workflowFlagsQ.isLoading ? (
						<HypervergeWorkflowFlagsPanel
							flags={workflowFlagsQ.data?.workflowFlags ?? []}
							compact
						/>
					) : null}
				</div>
				{isPendingReview ? (
					<Button
						type="button"
						variant="outline"
						onClick={() => {
							if (!openNotieChat()) {
								window.open(SUPPORT_URL, "_blank", "noopener,noreferrer")
							}
						}}
						className="font-montserrat h-10 shrink-0 rounded-xl text-xs font-semibold sm:h-11 sm:px-4"
					>
						Chat with support
					</Button>
				) : null}
				{canStart ? (
					<Button
						type="button"
						disabled={KYC_VERIFICATION_TEMPORARILY_DISABLED || hv.isLoading}
						onClick={() => {
							if (KYC_VERIFICATION_TEMPORARILY_DISABLED) {
								toast.message("Coming soon", {
									description: KYC_VERIFICATION_COMING_SOON_MESSAGE,
								})
								return
							}
							void hv.launch()
						}}
						className="font-montserrat h-10 shrink-0 rounded-xl border border-[#c084fc]/40 bg-[#6d18d8] text-xs font-semibold text-white hover:bg-[#7c3aed] sm:h-11 sm:px-4"
					>
						{KYC_VERIFICATION_TEMPORARILY_DISABLED
							? "Coming soon"
							: hv.isLoading
								? "Opening verification…"
								: "Start verification"}
					</Button>
				) : null}
			</div>
		</div>
	)
}
