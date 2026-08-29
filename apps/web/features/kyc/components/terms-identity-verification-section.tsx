"use client"

import * as React from "react"
import { toast } from "sonner"

import type { UserProfile, UserRole } from "@repo/contracts"

type IdentityStatus = UserProfile["identityStatus"]

import { Button } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import { useIdentityLatestWorkflowFlagsQuery } from "@/features/kyc/api/identity-workflow-flags.hooks"
import { HypervergeWorkflowFlagsPanel } from "@/features/kyc/components/hyperverge-workflow-flags-panel"
import { useHyperVergeSdk } from "@/features/kyc/hooks/use-hyperverge-sdk"
import {
	KYC_VERIFICATION_COMING_SOON_MESSAGE,
	KYC_VERIFICATION_TEMPORARILY_DISABLED,
} from "@/features/kyc/lib/kyc-verification-gate"
import { isProfileKycVerified } from "@/features/kyc/lib/profile-kyc-gate"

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
		return "Your identity is verified. You can enter the platform once you accept the terms below."
	}
	if (status === "pending") {
		return "Your verification is processing. If you just finished, wait a moment and try again."
	}
	if (status === "rejected") {
		return "Verification was declined. Start again with a clear, valid government-issued ID."
	}
	if (role === "client") {
		return "Verify your identity to protect your account before entering the platform."
	}
	return "Complete identity verification to satisfy platform requirements before entering."
}

function statusBadgeClass(status: IdentityStatus): string {
	switch (status) {
		case "verified":
			return "border-emerald-400/40 bg-emerald-500/15 text-emerald-200"
		case "pending":
			return "border-amber-400/40 bg-amber-500/15 text-amber-100"
		case "rejected":
		case "expired":
			return "border-red-400/40 bg-red-500/15 text-red-100"
		default:
			return "border-white/15 bg-white/[0.06] text-[#d8cdef]"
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
	const showWorkflowFlags = identityStatus === "rejected"
	const workflowFlagsQ = useIdentityLatestWorkflowFlagsQuery(showWorkflowFlags)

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

	const canStart =
		!kycVerified &&
		(identityStatus === "unverified" ||
			identityStatus === "pending" ||
			identityStatus === "rejected" ||
			identityStatus === "expired")

	return (
		<div className="mb-3 rounded-xl border border-[#6d18d8] bg-[#8b5cf6]/12 p-3 sm:p-3.5">
			<div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
				<div className="min-w-0 flex-1 space-y-2">
					<div className="flex flex-wrap items-center gap-2">
						<p className="font-poppins text-sm font-bold text-white">Identity verification</p>
						<span
							className={cn(
								"font-montserrat rounded-full border px-2 py-0.5 text-[10px] font-semibold sm:text-[11px]",
								statusBadgeClass(identityStatus)
							)}
						>
							{statusLabel(identityStatus)}
						</span>
					</div>
					<p className="font-montserrat text-[11px] leading-relaxed text-[#d8cdef] sm:text-xs">
						{KYC_VERIFICATION_TEMPORARILY_DISABLED
							? KYC_VERIFICATION_COMING_SOON_MESSAGE
							: statusDescription(identityStatus, role)}
					</p>
					{hv.error && !kycVerified ? (
						<p className="font-montserrat text-[11px] leading-relaxed text-red-300">{hv.error}</p>
					) : null}
					{showWorkflowFlags && !workflowFlagsQ.isLoading ? (
						<HypervergeWorkflowFlagsPanel
							flags={workflowFlagsQ.data?.workflowFlags ?? []}
							compact
						/>
					) : null}
				</div>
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
