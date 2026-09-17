"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { Award04FreeIcons } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import type { SessionBootstrap, UserProfile } from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import {
	Tooltip,
	TooltipContent,
	TooltipProvider,
	TooltipTrigger,
} from "@/core/components/ui/tooltip"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { cn } from "@/core/lib/utils"
import { shouldRedirectToOnboarding } from "@/features/auth/lib/should-redirect-to-onboarding"
import { EnpOnboardingSubOrgSelect } from "@/features/enp-onboarding/components/enp-onboarding-sub-org-select"
import {
	getStoredEnpOnboardingSubOrgId,
	isEnpOnboardingSubOrgLocked,
	setEnpOnboardingSubOrgCookie,
} from "@/features/enp-onboarding/lib/enp-onboarding-sub-org-cookie"
import { tourAnchors } from "@/features/guided-tours/lib/tour-ids"
import { ProfileKycRequiredDialog } from "@/features/kyc/components/profile-kyc-required-dialog"
import { isProfileKycVerified } from "@/features/kyc/lib/profile-kyc-gate"
import { useBootstrapRoleMutation } from "@/features/onboarding/api/profile-onboarding.hooks"

/** Temporary gate — set to `false` to re-enable ENP apply CTAs. */
export const ENP_APPLY_TEMPORARILY_DISABLED = false

export const ENP_APPLY_COMING_SOON_MESSAGE =
	"ENP applications will be available soon. Thanks for your interest — we'll open applications shortly."

function isUserProfile(
	profile: UserProfile | SessionBootstrap | null | undefined
): profile is UserProfile {
	return Boolean(profile && "subOrgId" in profile)
}

function initialPartnerSubOrgId(
	profile: UserProfile | SessionBootstrap | null | undefined
): string {
	if (isUserProfile(profile) && profile.subOrgName && profile.subOrgId) {
		return profile.subOrgId
	}
	return getStoredEnpOnboardingSubOrgId() ?? ""
}

function partnerLockedFromProfile(
	profile: UserProfile | SessionBootstrap | null | undefined
): boolean {
	if (isUserProfile(profile) && profile.enpOnboardingSubOrgLocked) return true
	return isEnpOnboardingSubOrgLocked()
}

/**
 * Header CTA that starts (or resumes) the ENP onboarding flow. Non-ENP users have
 * no ENP profile yet, so we must bootstrap the role before `/onboarding` will render
 * instead of redirecting back to the dashboard.
 */
export function ApplyAsEnpButton({
	className,
	id = tourAnchors.enpApplyBtn,
	profile,
	visibility = "desktop",
}: {
	className?: string
	id?: string
	profile: UserProfile | SessionBootstrap | null | undefined
	visibility?: "desktop" | "mobile"
}) {
	const router = useRouter()
	const bootstrap = useBootstrapRoleMutation()
	const [kycGateOpen, setKycGateOpen] = React.useState(false)
	const [partnerDialogOpen, setPartnerDialogOpen] = React.useState(false)
	const [subOrgId, setSubOrgId] = React.useState("")
	const [subOrgLocked, setSubOrgLocked] = React.useState(false)
	const [defaultSubOrgId, setDefaultSubOrgId] = React.useState("")

	const inProgress = Boolean(profile?.hasEnpProfile && shouldRedirectToOnboarding(profile))

	const openPartnerDialog = React.useCallback(() => {
		setSubOrgId(initialPartnerSubOrgId(profile))
		setSubOrgLocked(partnerLockedFromProfile(profile))
		setPartnerDialogOpen(true)
	}, [profile])

	const start = () => {
		if (ENP_APPLY_TEMPORARILY_DISABLED) {
			toast.message("Coming soon", { description: ENP_APPLY_COMING_SOON_MESSAGE })
			return
		}
		if (profile && !isProfileKycVerified(profile.identityStatus)) {
			setKycGateOpen(true)
			return
		}
		openPartnerDialog()
	}

	const continueAfterKyc = React.useCallback(() => {
		openPartnerDialog()
	}, [openPartnerDialog])

	const confirmPartnerAndBootstrap = React.useCallback(() => {
		const id = subOrgId.trim() || defaultSubOrgId
		if (!id) {
			toast.error("Quanby Legal partner group is not available. Try again later.")
			return
		}
		void bootstrap
			.mutateAsync({
				role: "enp",
				enpOnboardingSubOrgId: id,
				enpOnboardingSubOrgLocked: subOrgLocked,
			})
			.then(() => {
				setEnpOnboardingSubOrgCookie(id, subOrgLocked)
				setPartnerDialogOpen(false)
				router.push("/onboarding")
			})
			.catch(e => {
				toast.error(getOrpcMutationErrorMessage(e, "Could not start ENP setup. Try again."))
			})
	}, [bootstrap, subOrgId, defaultSubOrgId, subOrgLocked, router])

	const label = bootstrap.isPending
		? "Starting…"
		: inProgress
			? "Continue ENP setup"
			: "Apply as ENP"

	const dialogContinueLabel = inProgress
		? bootstrap.isPending
			? "Saving…"
			: "Continue to onboarding"
		: bootstrap.isPending
			? "Starting…"
			: "Continue"

	const selectedPartnerLabel =
		isUserProfile(profile) && profile.subOrgName ? profile.subOrgName : null

	const buttonClassName = cn(
		"bg-primary text-primary-foreground hover:bg-primary/90 h-8 items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60",
		visibility === "mobile" ? "flex sm:hidden" : "hidden sm:inline-flex",
		className
	)

	if (ENP_APPLY_TEMPORARILY_DISABLED) {
		return (
			<TooltipProvider delay={200}>
				<Tooltip>
					<TooltipTrigger
						render={
							<button type="button" id={id} disabled className={buttonClassName}>
								<HugeiconsIcon icon={Award04FreeIcons} className="size-4" strokeWidth={2} />
								{label}
							</button>
						}
					/>
					<TooltipContent
						side="bottom"
						align="end"
						className="max-w-64 flex-col items-start gap-1 p-3"
					>
						<p className="font-semibold">Coming soon</p>
						<p className="text-background/80 leading-relaxed">{ENP_APPLY_COMING_SOON_MESSAGE}</p>
					</TooltipContent>
				</Tooltip>
			</TooltipProvider>
		)
	}

	return (
		<>
			<button
				type="button"
				id={id}
				onClick={start}
				disabled={bootstrap.isPending}
				className={buttonClassName}
			>
				<HugeiconsIcon icon={Award04FreeIcons} className="size-4" strokeWidth={2} />
				{label}
			</button>
			{profile && kycGateOpen ? (
				<ProfileKycRequiredDialog
					open={kycGateOpen}
					onOpenChange={setKycGateOpen}
					profile={profile}
					context="applyEnp"
					onVerified={continueAfterKyc}
				/>
			) : null}
			<Dialog open={partnerDialogOpen} onOpenChange={setPartnerDialogOpen}>
				<DialogContent className="sm:max-w-md">
					<DialogHeader>
						<DialogTitle>
							{inProgress ? "Your partner group" : "Choose your partner group"}
						</DialogTitle>
						<DialogDescription>
							Quanby Legal is the ENP onboarding hub. Select the partner that referred you, or
							continue with no partner group.
							{selectedPartnerLabel ? (
								<>
									{" "}
									Current assignment:{" "}
									<span className="text-foreground font-medium">{selectedPartnerLabel}</span>.
								</>
							) : null}
						</DialogDescription>
					</DialogHeader>
					<EnpOnboardingSubOrgSelect
						value={subOrgId}
						onChange={setSubOrgId}
						locked={subOrgLocked}
						required={false}
						allowNoPartner
						onDefaultSubOrgIdChange={setDefaultSubOrgId}
					/>
					<DialogFooter className="gap-2 sm:gap-0">
						<Button
							type="button"
							variant="outline"
							onClick={() => setPartnerDialogOpen(false)}
							disabled={bootstrap.isPending}
						>
							Cancel
						</Button>
						<Button
							type="button"
							onClick={confirmPartnerAndBootstrap}
							disabled={bootstrap.isPending || (!subOrgId.trim() && !defaultSubOrgId)}
						>
							{dialogContinueLabel}
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>
		</>
	)
}
