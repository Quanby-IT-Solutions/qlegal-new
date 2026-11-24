"use client"

import * as React from "react"
import { useNextStep } from "nextstepjs"

import { brand } from "@/core/brand/brand"
import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import {
	getEnpApplyDemoStep,
	getIenLiveDemoSnapshot,
	subscribeIenLiveDemo,
} from "@/features/guided-tours/lib/ien-live-demo-bridge"
import {
	ENP_APPLY_COURSE_STEP,
	ENP_APPLY_PRACTICE_PROFILE_STEP,
	ENP_APPLY_TOUR,
	tourAnchors,
} from "@/features/guided-tours/lib/tour-ids"
import { HorizontalStepper } from "@/features/onboarding/components/horizontal-stepper"

const APPLICANT = {
	firstName: "Juan",
	middleName: "Miguel",
	lastName: "Reyes",
	phone: "+63 917 123 4567",
} as const

const ONBOARDING_STEPS = [
	{ key: "profile", label: "Practice profile" },
	{ key: "course", label: "Course" },
	{ key: "commission", label: "Commission" },
]

function useEnpApplyDemo() {
	return React.useSyncExternalStore(
		subscribeIenLiveDemo,
		getIenLiveDemoSnapshot,
		() => "" as string
	)
}

function OnboardingFrame({
	currentIndex,
	stepCountLabel,
	headline,
	supporting,
	children,
}: {
	currentIndex: number
	stepCountLabel: string
	headline: string
	supporting: string
	children: React.ReactNode
}) {
	return (
		<div className="mx-auto w-full max-w-2xl space-y-10 md:max-w-3xl">
			<div className="space-y-6">
				<div className="space-y-3 text-center">
					<p className="text-muted-foreground text-[0.6875rem] font-semibold tracking-[0.14em] uppercase">
						{stepCountLabel}
					</p>
					<h2 className="text-foreground text-2xl font-semibold tracking-tight md:text-3xl">
						{headline}
					</h2>
					<p className="text-muted-foreground mx-auto max-w-lg text-sm leading-relaxed text-pretty">
						{supporting}
					</p>
				</div>
				<HorizontalStepper
					steps={ONBOARDING_STEPS}
					currentIndex={currentIndex}
					className="px-1 sm:px-4"
				/>
			</div>
			{children}
		</div>
	)
}

/* --------------------------------- screens -------------------------------- */

function PracticeProfileScreen() {
	return (
		<OnboardingFrame
			currentIndex={0}
			stepCountLabel="Step 1 of 3"
			headline="Your practice details"
			supporting="Add your first, middle, and last name plus phone number so we can reach you during ENP setup."
		>
			<Card id={tourAnchors.enpApplyPracticeProfile} className="border-border/80 w-full shadow-md">
				<CardHeader className="space-y-1">
					<CardTitle className="text-xl">Practice profile</CardTitle>
					<CardDescription>
						Add your name, optional prefix, and phone number before the certification course.
						Complete identity verification anytime from Profile.
					</CardDescription>
				</CardHeader>
				<CardContent className="grid gap-5">
					<div className="space-y-2">
						<Label htmlFor="demo-name-prefix">Prefix (optional)</Label>
						<Input
							id="demo-name-prefix"
							placeholder="e.g. Atty., Atty. / ENP"
							defaultValue=""
							tabIndex={-1}
							readOnly
						/>
					</div>
					<div className="grid gap-4 sm:grid-cols-3">
						<div className="space-y-2">
							<Label htmlFor="demo-first-name">First name</Label>
							<Input id="demo-first-name" value={APPLICANT.firstName} tabIndex={-1} readOnly />
						</div>
						<div className="space-y-2">
							<Label htmlFor="demo-middle-name">Middle name</Label>
							<Input id="demo-middle-name" value={APPLICANT.middleName} tabIndex={-1} readOnly />
						</div>
						<div className="space-y-2">
							<Label htmlFor="demo-last-name">Last name</Label>
							<Input id="demo-last-name" value={APPLICANT.lastName} tabIndex={-1} readOnly />
						</div>
					</div>
					<div className="space-y-2">
						<Label htmlFor="demo-phone">Phone</Label>
						<Input id="demo-phone" type="tel" value={APPLICANT.phone} tabIndex={-1} readOnly />
					</div>
					<div className="flex items-center justify-between gap-3">
						<Button type="button" variant="outline" size="lg" className="min-h-11" tabIndex={-1}>
							Cancel ENP setup
						</Button>
						<Button type="button" size="lg" className="min-h-11" tabIndex={-1}>
							Save and continue
						</Button>
					</div>
				</CardContent>
			</Card>
		</OnboardingFrame>
	)
}

function CertificationCourseScreen() {
	return (
		<OnboardingFrame
			currentIndex={1}
			stepCountLabel="Step 2 of 3"
			headline="Certification course"
			supporting={`Finish the ${brand.shortName} Enp Certification course and Final Quiz on QLearn, then sync your progress to get certified.`}
		>
			<Card id={tourAnchors.enpApplyCourseCard} className="border-border/80 w-full shadow-md">
				<CardHeader className="space-y-1">
					<CardTitle className="text-xl">Certification course on QLearn</CardTitle>
					<CardDescription>
						Click below to open <strong>{brand.shortName} Enp Certification</strong> on QLearn in a
						new tab. Work through every module, then complete the <strong>Final Quiz</strong> at the
						bottom of the course. When you&apos;re done, return here and sync progress.
						<br />
						<br />
						Open the course on <span className="text-primary underline-offset-4">
							qlearns.com
						</span>{" "}
						— your account is synced and you should be signed in automatically when the course
						opens. If something doesn&apos;t work, contact support.
					</CardDescription>
				</CardHeader>
				<CardContent className="space-y-5">
					<p className="text-muted-foreground text-sm">QLearn progress: 0% · not_started</p>

					<p className="text-muted-foreground text-sm leading-relaxed">
						Reminder: scroll to the bottom of the course on QLearn and complete the{" "}
						<strong>Final Quiz</strong> before syncing — {brand.shortName} checks QLearn for a
						passed result.
					</p>

					<Button
						id={tourAnchors.enpApplyOpenCourseBtn}
						type="button"
						size="lg"
						className="min-h-11 w-full gap-2 sm:w-auto"
						tabIndex={-1}
					>
						Open course on QLearn
					</Button>

					<Button
						id={tourAnchors.enpApplySyncBtn}
						type="button"
						variant="secondary"
						className="min-h-11 w-full sm:w-auto"
						tabIndex={-1}
					>
						I finished on QLearn — sync progress
					</Button>

					<div className="border-border group rounded-lg border px-4 py-3">
						<p className="text-muted-foreground text-sm font-medium">
							▸ After the course — Final Quiz
						</p>
					</div>

					<div className="border-border group rounded-lg border px-4 py-3">
						<p className="text-muted-foreground text-sm font-medium">
							▸ Landed on the QLearn dashboard instead of the course?
						</p>
					</div>
				</CardContent>
			</Card>
		</OnboardingFrame>
	)
}

/* ---------------------------------- root ---------------------------------- */

export function EnpApplyDemo() {
	// Subscribe to the demo bridge (pre-renders the next screen before the tour
	// advances) AND to NextStep (guarantees a re-render on every step change).
	useEnpApplyDemo()
	const { currentTour, currentStep, isNextStepVisible } = useNextStep()
	const [mounted, setMounted] = React.useState(false)
	React.useEffect(() => setMounted(true), [])

	const onTour = isNextStepVisible && currentTour === ENP_APPLY_TOUR
	if (!mounted || !onTour) return null

	const bridgeStep = getEnpApplyDemoStep()
	const liveStep = typeof currentStep === "number" ? currentStep : 0
	const step = Math.max(bridgeStep, liveStep)

	// Step 0 highlights the real "Apply as ENP" header button — no overlay there.
	if (step < ENP_APPLY_PRACTICE_PROFILE_STEP) return null

	return (
		<div className="bg-background fixed inset-0 z-[1150] overflow-y-auto p-4 sm:p-6">
			<div className="mb-3 flex flex-wrap items-center gap-2">
				<Badge
					variant="outline"
					className="border-primary/40 text-[0.625rem] tracking-wide uppercase"
				>
					Guide preview
				</Badge>
				<p className="text-muted-foreground text-xs">
					Sample ENP application — nothing here is sent to the server or changes your account.
				</p>
			</div>
			{step >= ENP_APPLY_COURSE_STEP ? <CertificationCourseScreen /> : <PracticeProfileScreen />}
		</div>
	)
}
