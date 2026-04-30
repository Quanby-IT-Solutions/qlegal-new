import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { OnboardingWizard } from "@/features/onboarding/components/onboarding-wizard"

export const metadata: Metadata = {
	title: "Onboarding",
}

export default function OnboardingShellPage() {
	return (
		<section className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center gap-6 py-10">
			<PageHeader
				title="Onboarding"
				description="Your onboarding flow will resume from the first incomplete step."
			/>
			<OnboardingWizard />
		</section>
	)
}
