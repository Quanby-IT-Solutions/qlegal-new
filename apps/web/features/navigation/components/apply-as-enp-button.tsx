"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { ArrowRight01Icon, Award04FreeIcons } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import type { SessionBootstrap, UserProfile } from "@repo/contracts"

import {
	Tooltip,
	TooltipContent,
	TooltipProvider,
	TooltipTrigger,
} from "@/core/components/ui/tooltip"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { cn } from "@/core/lib/utils"
import { shouldRedirectToOnboarding } from "@/features/auth/lib/should-redirect-to-onboarding"
import {
	getStoredEnpOnboardingSubOrgId,
	isEnpOnboardingSubOrgLocked,
} from "@/features/enp-onboarding/lib/enp-onboarding-sub-org-cookie"
import { tourAnchors } from "@/features/guided-tours/lib/tour-ids"
import { ProfileKycRequiredDialog } from "@/features/kyc/components/profile-kyc-required-dialog"
import { isProfileKycVerified } from "@/features/kyc/lib/profile-kyc-gate"
import { useBootstrapRoleMutation } from "@/features/onboarding/api/profile-onboarding.hooks"

/** Temporary gate — set to `false` to re-enable ENP apply CTAs. */
export const ENP_APPLY_TEMPORARILY_DISABLED = false

export const ENP_APPLY_COMING_SOON_MESSAGE =
	"ENP applications will be available soon. Thanks for your interest — we'll open applications shortly."

/**
 * Header CTA that starts (or resumes) the ENP onboarding flow. Non-ENP users have
 * no ENP profile yet, so we must bootstrap the role before `/onboarding` will render
 * instead of redirecting back to the dashboard.
 *
 * Partner group selection happens on the practice profile step (`EnpOnboardingPartnerCard`),
 * not in a pre-flight dialog. Invite-link cookies are forwarded on bootstrap when present.
 */
export function ApplyAsEnpButton({
	className,
	id = tourAnchors.enpApplyBtn,
	profile,
	visibility = "desktop",
	glyph = "award",
}: {
	className?: string
	id?: string
	profile: UserProfile | SessionBootstrap | null | undefined
	visibility?: "desktop" | "mobile" | "always"
	/** Header keeps the award mark. The dashboard card uses a trailing arrow. */
	glyph?: "award" | "arrow"
}) {
	const router = useRouter()
	const bootstrap = useBootstrapRoleMutation()
	const [kycGateOpen, setKycGateOpen] = React.useState(false)

	const inProgress = Boolean(profile?.hasEnpProfile && shouldRedirectToOnboarding(profile))

	const goToOnboarding = React.useCallback(() => {
		const storedSubOrgId = getStoredEnpOnboardingSubOrgId()
		const run = inProgress
			? Promise.resolve()
			: bootstrap.mutateAsync({
					role: "enp",
					...(storedSubOrgId
						? {
								enpOnboardingSubOrgId: storedSubOrgId,
								enpOnboardingSubOrgLocked: isEnpOnboardingSubOrgLocked(),
							}
						: {}),
				})
		void run
			.then(() => router.push("/onboarding"))
			.catch(e => {
				toast.error(getOrpcMutationErrorMessage(e, "Could not start ENP setup. Try again."))
			})
	}, [bootstrap, inProgress, router])

	const start = () => {
		if (ENP_APPLY_TEMPORARILY_DISABLED) {
			toast.message("Coming soon", { description: ENP_APPLY_COMING_SOON_MESSAGE })
			return
		}
		if (!inProgress && profile && !isProfileKycVerified(profile.identityStatus)) {
			setKycGateOpen(true)
			return
		}
		goToOnboarding()
	}

	const label = bootstrap.isPending
		? "Starting…"
		: inProgress
			? "Continue ENP setup"
			: "Apply as ENP"

	const buttonClassName = cn(
		"bg-primary text-primary-foreground hover:bg-primary/90 h-8 items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60",
		visibility === "mobile"
			? "flex sm:hidden"
			: visibility === "always"
				? "inline-flex"
				: "hidden sm:inline-flex",
		className
	)
	const glyphIcon = (
		<HugeiconsIcon
			icon={glyph === "arrow" ? ArrowRight01Icon : Award04FreeIcons}
			className="size-4"
			strokeWidth={2}
			aria-hidden
		/>
	)

	if (ENP_APPLY_TEMPORARILY_DISABLED) {
		return (
			<TooltipProvider delay={200}>
				<Tooltip>
					<TooltipTrigger
						render={
							<button type="button" id={id} disabled className={buttonClassName}>
								{glyph === "award" ? glyphIcon : null}
								{label}
								{glyph === "arrow" ? glyphIcon : null}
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
				{glyph === "award" ? glyphIcon : null}
				{label}
				{glyph === "arrow" ? glyphIcon : null}
			</button>
			{profile && kycGateOpen ? (
				<ProfileKycRequiredDialog
					open={kycGateOpen}
					onOpenChange={setKycGateOpen}
					profile={profile}
					context="applyEnp"
					onVerified={goToOnboarding}
				/>
			) : null}
		</>
	)
}
