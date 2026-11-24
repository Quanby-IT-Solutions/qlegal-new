"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"

import type { UserProfile } from "@repo/contracts"

import { brand } from "@/core/brand/brand"
import { Button } from "@/core/components/ui/button"
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
import { cn } from "@/core/lib/utils"
import { shouldRedirectToOnboarding } from "@/features/auth/lib/should-redirect-to-onboarding"
import { ProfileKycRequiredDialog } from "@/features/kyc/components/profile-kyc-required-dialog"
import { isProfileKycVerified } from "@/features/kyc/lib/profile-kyc-gate"
import {
	ENP_APPLY_COMING_SOON_MESSAGE,
	ENP_APPLY_TEMPORARILY_DISABLED,
} from "@/features/navigation/components/apply-as-enp-button"
import { useBootstrapRoleMutation } from "@/features/onboarding/api/profile-onboarding.hooks"
import { CancelEnpOnboardingButton } from "@/features/onboarding/components/cancel-enp-onboarding-button"

function useBecomeEnpAction(profile: UserProfile) {
	const router = useRouter()
	const bootstrap = useBootstrapRoleMutation()
	const [err, setErr] = React.useState<string | null>(null)
	const [kycGateOpen, setKycGateOpen] = React.useState(false)

	const inProgress = profile.hasEnpProfile && shouldRedirectToOnboarding(profile)

	const start = () => {
		if (ENP_APPLY_TEMPORARILY_DISABLED) {
			toast.message("Coming soon", { description: ENP_APPLY_COMING_SOON_MESSAGE })
			return
		}
		if (!inProgress && !isProfileKycVerified(profile.identityStatus)) {
			setKycGateOpen(true)
			return
		}
		setErr(null)
		const run = inProgress ? Promise.resolve() : bootstrap.mutateAsync({ role: "enp" })
		void run
			.then(() => router.push("/onboarding"))
			.catch(e => {
				const msg =
					e &&
					typeof e === "object" &&
					"message" in e &&
					typeof (e as { message: unknown }).message === "string"
						? (e as { message: string }).message
						: "Could not start ENP setup. Try again."
				setErr(msg)
				toast.error(msg)
			})
	}

	return { inProgress, start, err, isPending: bootstrap.isPending, kycGateOpen, setKycGateOpen }
}

/** Compact ENP CTA for the profile header card. */
export function BecomeEnpPromo({
	profile,
	className,
}: {
	profile: UserProfile
	className?: string
}) {
	const { inProgress, start, err, isPending, kycGateOpen, setKycGateOpen } =
		useBecomeEnpAction(profile)

	if (profile.role !== "client") return null

	return (
		<>
			<div
				className={cn(
					"border-primary/20 bg-primary/5 flex flex-col justify-center gap-3 rounded-xl border p-4",
					className
				)}
			>
				<div className="space-y-1">
					<p className="text-sm font-semibold">
						{ENP_APPLY_TEMPORARILY_DISABLED
							? "Apply as ENP"
							: inProgress
								? "Continue ENP setup"
								: "Apply as ENP"}
					</p>
					<p className="text-muted-foreground text-xs leading-relaxed">
						{ENP_APPLY_TEMPORARILY_DISABLED
							? ENP_APPLY_COMING_SOON_MESSAGE
							: inProgress
								? `Finish certification to offer electronic notarization on ${brand.shortName}.`
								: "Offer notarization, manage appointments, and registry listing after certification."}
					</p>
				</div>
				<div className="flex flex-col gap-2">
					<Button
						type="button"
						className="min-h-10 w-full"
						disabled={ENP_APPLY_TEMPORARILY_DISABLED || isPending}
						onClick={start}
					>
						{ENP_APPLY_TEMPORARILY_DISABLED
							? "Coming soon"
							: isPending
								? "Starting…"
								: inProgress
									? "Continue setup"
									: "Apply as ENP"}
					</Button>
					{!ENP_APPLY_TEMPORARILY_DISABLED && inProgress ? (
						<CancelEnpOnboardingButton variant="outline" className="min-h-10 w-full" />
					) : null}
				</div>
				{err ? <p className="text-destructive text-xs">{err}</p> : null}
			</div>
			<ProfileKycRequiredDialog
				open={kycGateOpen}
				onOpenChange={setKycGateOpen}
				profile={profile}
				context="applyEnp"
			/>
		</>
	)
}

export function BecomeEnpCard({ profile }: { profile: UserProfile }) {
	const { inProgress, start, err, isPending, kycGateOpen, setKycGateOpen } =
		useBecomeEnpAction(profile)

	if (profile.role !== "client") return null

	return (
		<>
			<Card className="border-primary/25 bg-primary/5 border shadow-sm">
				<CardHeader>
					<CardTitle className="text-base">
						{ENP_APPLY_TEMPORARILY_DISABLED
							? "Apply as ENP"
							: inProgress
								? "Continue ENP setup"
								: "Apply as ENP"}
					</CardTitle>
					<CardDescription className="text-muted-foreground leading-relaxed">
						{ENP_APPLY_TEMPORARILY_DISABLED
							? ENP_APPLY_COMING_SOON_MESSAGE
							: inProgress
								? `Finish practice details, certification course, and exam to perform electronic notarization on ${brand.shortName}. Identity verification is available anytime from Profile.`
								: "Offer electronic notarization, manage appointments, IEN sessions, and registry listing after certification."}
					</CardDescription>
				</CardHeader>
				<CardContent className="space-y-3">
					<div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
						<Button
							type="button"
							size="lg"
							className="min-h-11"
							disabled={ENP_APPLY_TEMPORARILY_DISABLED || isPending}
							onClick={start}
						>
							{ENP_APPLY_TEMPORARILY_DISABLED
								? "Coming soon"
								: isPending
									? "Starting…"
									: inProgress
										? "Continue setup"
										: "Apply as ENP"}
						</Button>
						{!ENP_APPLY_TEMPORARILY_DISABLED && inProgress ? (
							<CancelEnpOnboardingButton variant="outline" size="lg" className="min-h-11" />
						) : null}
					</div>
					{err ? <p className="text-destructive text-sm">{err}</p> : null}
				</CardContent>
			</Card>
			<ProfileKycRequiredDialog
				open={kycGateOpen}
				onOpenChange={setKycGateOpen}
				profile={profile}
				context="applyEnp"
			/>
		</>
	)
}
