"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import { useRouter } from "next/navigation"

import type { UserProfile } from "@repo/contracts"

import { ErrorState, LoadingState } from "@/core/components/shared-states"
import { Button, buttonVariants } from "@/core/components/ui/button"
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
import {
	peekPostLoginRedirect,
	sanitizePostLoginRedirect,
} from "@/features/auth/lib/post-login-redirect"
import {
	canViewOnboarding,
	isCommissionCertificatePendingReview,
	shouldRedirectToOnboarding,
} from "@/features/auth/lib/should-redirect-to-onboarding"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import { EnpOnboardingPartnerCard } from "@/features/enp-onboarding/components/enp-onboarding-partner-card"
import { ProfileKycRequiredCard } from "@/features/kyc/components/profile-kyc-required-card"
import { isProfileKycVerified } from "@/features/kyc/lib/profile-kyc-gate"
import { CancelEnpOnboardingButton } from "@/features/onboarding/components/cancel-enp-onboarding-button"
import { CertificationCourseStep } from "@/features/onboarding/components/certification-course-step"
import {
	EnpApplyPathBackButton,
	EnpApplyPathChoice,
	EnpCommissionedPath,
	type EnpApplyPath,
} from "@/features/onboarding/components/enp-apply-path-choice"
import { EnpCertExamStep } from "@/features/onboarding/components/enp-cert-exam-step"
import { EnpProfessionalProfileStep } from "@/features/onboarding/components/enp-professional-profile-step"
import { HorizontalStepper } from "@/features/onboarding/components/horizontal-stepper"
import { isLmsOnboardingEnabled } from "@/features/onboarding/lib/lms-onboarding-enabled"
import {
	onboardingCurrentHeadline,
	onboardingCurrentSupportingCopy,
	resolveOnboardingStepper,
} from "@/features/onboarding/lib/onboarding-step-labels"

function OnboardingFrame({
	profile,
	lmsOnboarding,
	onBack,
	children,
}: {
	profile: UserProfile
	lmsOnboarding: boolean
	onBack?: () => void
	children: React.ReactNode
}) {
	if (profile.onboardingStep === "complete") {
		return <div className="mx-auto w-full max-w-2xl md:max-w-3xl">{children}</div>
	}

	const { steps, currentIndex, stepCountLabel } = resolveOnboardingStepper(profile, {
		lmsIntegration: lmsOnboarding,
	})
	const headline = onboardingCurrentHeadline(profile.onboardingStep, profile.role, {
		lmsIntegration: lmsOnboarding,
	})
	const supporting = onboardingCurrentSupportingCopy(profile.onboardingStep, profile.role, {
		lmsIntegration: lmsOnboarding,
	})
	const showPartnerGroupCard = profile.onboardingStep === "professional_profile"

	return (
		<div className="mx-auto w-full max-w-2xl space-y-10 md:max-w-3xl">
			{onBack ? <EnpApplyPathBackButton onBack={onBack} /> : null}
			<div className="space-y-6">
				<div className="space-y-3 text-center">
					<p className="text-muted-foreground text-[0.6875rem] font-semibold uppercase tracking-[0.14em]">
						{stepCountLabel}
					</p>
					<h2 className="text-foreground text-2xl font-semibold tracking-tight md:text-3xl">
						{headline}
					</h2>
					{supporting ? (
						<p className="text-muted-foreground mx-auto max-w-lg text-pretty text-sm leading-relaxed">
							{supporting}
						</p>
					) : null}
				</div>
				<HorizontalStepper steps={steps} currentIndex={currentIndex} className="px-1 sm:px-4" />
			</div>
			{showPartnerGroupCard ? <EnpOnboardingPartnerCard profile={profile} /> : null}
			{children}
			{profile.onboardingStep === "professional_profile" ? null : (
				<div className="flex flex-col items-center justify-center gap-2 pt-2 sm:flex-row sm:gap-3">
					<Link
						href={"/dashboard" as Route}
						className={buttonVariants({
							variant: "ghost",
							className: "text-muted-foreground hover:text-foreground",
						})}
					>
						Back to dashboard
					</Link>
					<CancelEnpOnboardingButton
						variant="ghost"
						className="text-muted-foreground hover:text-foreground"
					/>
				</div>
			)}
		</div>
	)
}

function EnpOnboardingComplete() {
	const router = useRouter()
	return (
		<Card className="border-border/80 w-full shadow-md">
			<CardHeader className="space-y-1 pb-2 text-center sm:text-left">
				<CardTitle className="text-xl md:text-2xl">ENP setup complete</CardTitle>
				<CardDescription className="text-base leading-relaxed">
					Compliance steps are on file. Use the dashboard for appointments, IEN sessions,
					certification, and registry.
				</CardDescription>
			</CardHeader>
			<CardContent className="space-y-3 pt-2">
				<p className="text-muted-foreground text-sm leading-relaxed">
					Reminder: add or update your commission details in Profile so bookings and registry
					records stay accurate.
				</p>
				<div className="flex flex-wrap gap-3">
					<Button
						type="button"
						size="lg"
						className="min-h-11"
						onClick={() => router.push("/dashboard")}
					>
						Go to dashboard
					</Button>
					<Link href="/profile" className={buttonVariants({ variant: "outline", size: "lg" })}>
						Profile
					</Link>
				</div>
			</CardContent>
		</Card>
	)
}

function EnpCommissionStep() {
	const router = useRouter()

	return (
		<Card className="border-border/80 w-full shadow-md">
			<CardContent className="space-y-5 p-6 sm:p-8">
				<p className="text-muted-foreground text-sm leading-relaxed">
					Add your commission number and validity in your profile so bookings and registry workflows
					stay accurate. You can update this anytime — your dashboard is ready now.
				</p>
				<div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
					<Button
						type="button"
						size="lg"
						className="min-h-11"
						onClick={() => router.push("/dashboard")}
					>
						Open dashboard
					</Button>
					<Link href="/profile" className={buttonVariants({ variant: "outline", size: "lg" })}>
						Edit commission in profile
					</Link>
				</div>
			</CardContent>
		</Card>
	)
}

function EnpReviewStep() {
	return (
		<Card className="border-border/80 w-full shadow-md">
			<CardContent className="space-y-5 p-6 sm:p-8">
				<p className="text-muted-foreground text-sm leading-relaxed">
					Check the compliance tiles on your dashboard for anything still pending.
				</p>
				<Link href="/dashboard" className={buttonVariants({ size: "lg" })}>
					Open dashboard
				</Link>
			</CardContent>
		</Card>
	)
}

export function RealOnboardingFlow() {
	const router = useRouter()
	const profileQ = useAuthProfileMeQuery()

	const profile = profileQ.data as UserProfile | undefined
	// In-page choice (no URL/history entry), so browser Back never loops between paths.
	const [chosenPath, setChosenPath] = React.useState<EnpApplyPath | null>(null)

	React.useEffect(() => {
		if (!profile) return
		if (!canViewOnboarding(profile)) {
			const returnPath = sanitizePostLoginRedirect(peekPostLoginRedirect())
			router.replace((returnPath ?? "/dashboard") as Route)
		}
	}, [profile, router])

	if (profileQ.isPending) {
		return (
			<Card className="border-border/80 mx-auto w-full max-w-2xl md:max-w-3xl">
				<CardContent className="py-20">
					<LoadingState message="Loading your setup…" />
				</CardContent>
			</Card>
		)
	}
	if (profileQ.isError || !profile) {
		return (
			<Card className="border-border/80 mx-auto w-full max-w-2xl md:max-w-3xl">
				<CardContent className="py-16">
					<ErrorState
						message="Could not load your account. Try signing in again."
						onRetry={() => void profileQ.refetch()}
					/>
				</CardContent>
			</Card>
		)
	}

	if (!profile.hasEnpProfile && !canViewOnboarding(profile)) {
		return (
			<Card className="border-border/80 mx-auto w-full max-w-2xl md:max-w-3xl">
				<CardContent className="py-10">
					<LoadingState message="Taking you to the dashboard…" />
				</CardContent>
			</Card>
		)
	}

	if (profile.onboardingStep === "complete") {
		const lmsOnboarding = isLmsOnboardingEnabled(profile)
		return (
			<OnboardingFrame profile={profile} lmsOnboarding={lmsOnboarding}>
				<EnpOnboardingComplete />
			</OnboardingFrame>
		)
	}

	if (!profile.hasEnpProfile) {
		return (
			<Card className="border-border/80 mx-auto w-full max-w-2xl md:max-w-3xl">
				<CardContent className="py-10">
					<LoadingState message="Taking you to the dashboard…" />
				</CardContent>
			</Card>
		)
	}

	if (!isProfileKycVerified(profile.identityStatus)) {
		return (
			<div className="mx-auto w-full max-w-2xl space-y-6 md:max-w-3xl">
				<ProfileKycRequiredCard
					profile={profile}
					context="applyEnp"
					backHref={"/dashboard" as Route}
					backLabel="Back to dashboard"
				/>
				<div className="flex justify-center">
					<CancelEnpOnboardingButton
						variant="ghost"
						className="text-muted-foreground hover:text-foreground"
					/>
				</div>
			</div>
		)
	}

	// Certificate pending review: QLearn and Commission steps are skipped entirely.
	if (isCommissionCertificatePendingReview(profile)) {
		return <EnpCommissionedPath profile={profile} />
	}

	const step = profile.onboardingStep
	const lmsOnboarding = isLmsOnboardingEnabled(profile)
	// Past step 1 of the stepper, the not-commissioned path is locked in.
	const lockedPath: EnpApplyPath | null =
		step === "professional_profile" && shouldRedirectToOnboarding(profile)
			? null
			: "not_commissioned"
	const activePath = lockedPath ?? chosenPath
	// Unmounting the abandoned path drops its unsaved file or fields.
	const backToChoice = lockedPath ? undefined : () => setChosenPath(null)

	if (!activePath) {
		return <EnpApplyPathChoice onChoose={setChosenPath} />
	}

	if (activePath === "commissioned") {
		return <EnpCommissionedPath profile={profile} onBack={backToChoice} />
	}

	return (
		<OnboardingFrame profile={profile} lmsOnboarding={lmsOnboarding} onBack={backToChoice}>
			{step === "professional_profile" && <EnpProfessionalProfileStep profile={profile} />}

			{step === "certification_course" && (
				<CertificationCourseStep lmsIntegrationEnabled={lmsOnboarding} />
			)}

			{(step === "professional_profile" || step === "certification_course") && (
				<>
					{step === "professional_profile" ? (
						<div className="flex flex-col items-center justify-center gap-3 pt-2 sm:flex-row">
							<Link
								href={"/dashboard" as Route}
								className={buttonVariants({
									variant: "outline",
									size: "lg",
									className: "min-h-11",
								})}
							>
								Back to dashboard
							</Link>
							<CancelEnpOnboardingButton variant="outline" size="lg" className="min-h-11" />
						</div>
					) : null}
				</>
			)}

			{step === "certificate_upload" &&
				(lmsOnboarding ? (
					<CertificationCourseStep lmsIntegrationEnabled={lmsOnboarding} />
				) : (
					<EnpCertExamStep />
				))}

			{step === "commission_details" && <EnpCommissionStep />}

			{step === "review" && <EnpReviewStep />}
		</OnboardingFrame>
	)
}
