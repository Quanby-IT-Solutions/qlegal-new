"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { Award04FreeIcons } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import type { SessionBootstrap, UserProfile } from "@repo/contracts"

import {
	Tooltip,
	TooltipContent,
	TooltipProvider,
	TooltipTrigger,
} from "@/core/components/ui/tooltip"
import { cn } from "@/core/lib/utils"
import { shouldRedirectToOnboarding } from "@/features/auth/lib/should-redirect-to-onboarding"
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

	const inProgress = Boolean(profile?.hasEnpProfile && shouldRedirectToOnboarding(profile))

	const start = () => {
		if (ENP_APPLY_TEMPORARILY_DISABLED) {
			toast.message("Coming soon", { description: ENP_APPLY_COMING_SOON_MESSAGE })
			return
		}
		if (!inProgress && profile && !isProfileKycVerified(profile.identityStatus)) {
			setKycGateOpen(true)
			return
		}
		continueApply()
	}

	const continueApply = React.useCallback(() => {
		const run = inProgress ? Promise.resolve() : bootstrap.mutateAsync({ role: "enp" })
		void run
			.then(() => router.push("/onboarding"))
			.catch(e => {
				const msg =
					e && typeof e === "object" && "message" in e && typeof e.message === "string"
						? e.message
						: "Could not start ENP setup. Try again."
				toast.error(msg)
			})
	}, [bootstrap, inProgress, router])

	const label = bootstrap.isPending
		? "Starting…"
		: inProgress
			? "Continue ENP setup"
			: "Apply as ENP"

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
					onVerified={continueApply}
				/>
			) : null}
		</>
	)
}
