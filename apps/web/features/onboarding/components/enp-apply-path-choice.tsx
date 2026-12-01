"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"

import type { UserProfile } from "@repo/contracts"

import { Button, buttonVariants } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"
import { EnpCommissionCertificateCard } from "@/features/enp-commission-certificate/components/enp-commission-certificate-card"
import { CancelEnpOnboardingButton } from "@/features/onboarding/components/cancel-enp-onboarding-button"

export type EnpApplyPath = "commissioned" | "not_commissioned"

const CHOICES: { path: EnpApplyPath; title: string; description: string }[] = [
	{
		path: "commissioned",
		title: "I'm already a Supreme Court commissioned ENP",
		description: "Upload your commission certificate for review.",
	},
	{
		path: "not_commissioned",
		title: "Not commissioned yet",
		description: "Complete practice details and the QLearn course to get certified.",
	},
]

/** First screen of Apply as ENP: pick the commissioned upload path or the certification stepper. */
export function EnpApplyPathChoice({ onChoose }: { onChoose: (path: EnpApplyPath) => void }) {
	return (
		<div className="mx-auto w-full max-w-2xl space-y-8 md:max-w-3xl">
			<h2 className="text-foreground text-center text-2xl font-semibold tracking-tight md:text-3xl">
				How would you like to apply?
			</h2>
			<div className="grid gap-4 sm:grid-cols-2">
				{CHOICES.map(choice => (
					<button
						key={choice.path}
						type="button"
						onClick={() => onChoose(choice.path)}
						className={cn(
							"bg-card border-border/80 text-card-foreground flex flex-col gap-2 rounded-xl border p-6 text-left shadow-md transition-colors",
							"hover:border-primary focus-visible:border-primary focus-visible:ring-ring/50 focus-visible:outline-none focus-visible:ring-[3px]",
							"active:bg-muted"
						)}
					>
						<span className="text-base font-semibold">{choice.title}</span>
						<span className="text-muted-foreground text-sm leading-relaxed">
							{choice.description}
						</span>
					</button>
				))}
			</div>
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
		</div>
	)
}

/** "Back" link that returns to the two choice cards. */
export function EnpApplyPathBackButton({ onBack }: { onBack: () => void }) {
	return (
		<Button
			type="button"
			variant="ghost"
			size="sm"
			className="text-muted-foreground hover:text-foreground -ml-2"
			onClick={onBack}
		>
			← Back
		</Button>
	)
}

/** Commissioned path: only the Supreme Court ENP Commission Certificate upload. */
export function EnpCommissionedPath({
	profile,
	onBack,
}: {
	profile: UserProfile
	onBack?: () => void
}) {
	return (
		<div className="mx-auto w-full max-w-2xl space-y-6 md:max-w-3xl">
			{onBack ? <EnpApplyPathBackButton onBack={onBack} /> : null}
			<EnpCommissionCertificateCard
				profile={profile}
				title="Attach Supreme Court ENP Commission Certificate"
				description="Upload your Supreme Court ENP Commission Certificate. A Superadmin reviews it before your ENP access turns on."
			/>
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
		</div>
	)
}
