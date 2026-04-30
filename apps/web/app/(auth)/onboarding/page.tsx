import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"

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
			<div className="text-muted-foreground rounded-lg border border-dashed p-10 text-center text-sm">
				Onboarding shell coming soon.
			</div>
		</section>
	)
}
