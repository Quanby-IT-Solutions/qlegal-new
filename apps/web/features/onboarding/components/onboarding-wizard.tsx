"use client"

import * as React from "react"

import type { OnboardingState } from "../lib/fixtures"
import {
	ENP_STEPS,
	loadOnboardingState,
	saveOnboardingState,
} from "../lib/fixtures"
import { CertifiedStep } from "./certified-step"
import { ClientOnboarding } from "./client-onboarding"
import { ExamSession } from "./exam-session"
import { ExamStep } from "./exam-step"
import { FixtureControls } from "./fixture-controls"
import { HorizontalStepper } from "./horizontal-stepper"
import { IdentityStep } from "./identity-step"
import { ProfileStep } from "./profile-step"

export function OnboardingWizard() {
	const [state, setState] = React.useState<OnboardingState | null>(null)
	const [inExam, setInExam] = React.useState(false)

	React.useEffect(() => {
		setState(loadOnboardingState())
	}, [])

	if (!state) return null

	function update(patch: Partial<OnboardingState>) {
		const next = saveOnboardingState(patch)
		if (next) setState(next)
	}

	if (state.role === "client") {
		return (
			<div className="space-y-6">
				<FixtureControls state={state} onUpdate={update} />
				<ClientOnboarding />
			</div>
		)
	}

	if (inExam) {
		return (
			<div className="space-y-6">
				<FixtureControls state={state} onUpdate={update} />
				<ExamSession
					onFinish={(passed) => {
						setInExam(false)
						update({
							examStatus: passed ? "passed" : "failed",
							currentStep: passed ? 3 : 2,
						})
					}}
					onCancel={() => setInExam(false)}
				/>
			</div>
		)
	}

	const stepContent = (() => {
		const stepKey = ENP_STEPS[state.currentStep]?.key ?? "profile"
		switch (stepKey) {
			case "profile":
				return (
					<ProfileStep
						onComplete={() => update({ currentStep: 1, profileComplete: true })}
					/>
				)
			case "identity":
				return (
					<IdentityStep
						status={state.identityStatus}
						onContinue={() => update({ currentStep: 2 })}
						onRetake={() => update({ identityStatus: "pending" })}
					/>
				)
			case "exam":
				return (
					<ExamStep
						status={state.examStatus}
						onStartExam={() => setInExam(true)}
						onContinue={() => update({ currentStep: 3 })}
					/>
				)
			case "certified":
				return <CertifiedStep />
			default:
				return null
		}
	})()

	return (
		<div className="space-y-6">
			<FixtureControls state={state} onUpdate={update} />
			<HorizontalStepper
				steps={ENP_STEPS}
				currentIndex={state.currentStep}
				onStepClick={(i) => i < state.currentStep && update({ currentStep: i })}
			/>
			{stepContent}
		</div>
	)
}
