import type { Metadata } from "next"

import { OnboardingWizard } from "@/features/onboarding/components/onboarding-wizard"

export const metadata: Metadata = {
	title: "Set up your account",
}

export default function OnboardingShellPage() {
	return (
		<section className="flex min-h-[70vh] flex-1 flex-col py-10 md:py-16">
			<div className="mx-auto w-full max-w-5xl px-4 sm:px-6">
				<OnboardingWizard />
			</div>
		</section>
	)
}
