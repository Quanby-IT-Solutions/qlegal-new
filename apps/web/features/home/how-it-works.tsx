"use client"

import {
	Calendar03Icon,
	CheckmarkBadge01Icon,
	File02Icon,
	SignatureIcon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { MotionEffect } from "@/features/home/ui/motion-effect"

/**
 * Client notarization flow as a horizontal NotarioPH process strip —
 * typography-first, no card grid and no vertical timeline.
 */
const steps = [
	{
		icon: File02Icon,
		title: "Upload Your Document",
		description:
			"Choose IEN or REN, pick the document type, and submit. An ENP reviews your request and sends a quote.",
	},
	{
		icon: Calendar03Icon,
		title: "Review and Pay",
		description:
			"Message the ENP if you have questions, accept the quotation, then pay online or with cash.",
	},
	{
		icon: SignatureIcon,
		title: "Verify and Sign",
		description:
			"Complete eKYC / liveness, then sign the required fields in your IEN or REN session.",
	},
	{
		icon: CheckmarkBadge01Icon,
		title: "Receive Your Notarized Document",
		description:
			"The ENP finalizes the act, the file syncs to the Supreme Court registry, and you download it from your account.",
	},
]

export function HowItWorks() {
	return (
		<section
			id="how-it-works"
			className="bg-background relative overflow-hidden py-16 lg:py-24"
			aria-labelledby="how-it-works-title"
		>
			<div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
				<MotionEffect
					inView
					fade
					slide={{ direction: "up", offset: 20 }}
					transition={{ duration: 0.45 }}
					className="max-w-2xl"
				>
					<p className="text-xs font-semibold tracking-[0.22em] text-[var(--brand-red)] uppercase">
						How it works
					</p>
					<h2
						id="how-it-works-title"
						className="mt-3 text-3xl font-bold tracking-tight text-[var(--brand-navy)] sm:text-4xl lg:text-5xl dark:text-white"
					>
						Get a legally secured document in minutes
					</h2>
					<p className="text-muted-foreground mt-4 text-base leading-relaxed sm:text-lg">
						No office visits. No printing. No couriers. Complete the entire notarization process in
						your browser, anytime 24/7.
					</p>
				</MotionEffect>

				<ol className="mt-14 grid gap-10 sm:grid-cols-2 lg:mt-16 lg:grid-cols-4 lg:gap-0">
					{steps.map((step, index) => (
						<li key={step.title} className="relative">
							{index < steps.length - 1 ? (
								<span
									className="pointer-events-none absolute top-5 right-0 left-[2.75rem] hidden h-px bg-[var(--brand-navy)]/15 lg:block"
									aria-hidden
								>
									<span className="absolute top-1/2 right-3 size-1.5 -translate-y-1/2 rounded-full bg-[var(--brand-red)]" />
								</span>
							) : null}

							<MotionEffect
								inView
								fade
								slide={{ direction: "up", offset: 16 }}
								delay={index * 0.05}
								transition={{ duration: 0.4 }}
								className="lg:pr-8"
							>
								<div className="flex items-center gap-3">
									<div className="flex size-10 items-center justify-center rounded-full bg-[var(--brand-navy)] text-white dark:bg-white dark:text-[var(--brand-navy)]">
										<HugeiconsIcon
											icon={step.icon}
											strokeWidth={2}
											className="size-4"
											aria-hidden
										/>
									</div>
									<span className="text-sm font-semibold tracking-[0.18em] text-[var(--brand-red)] tabular-nums">
										{String(index + 1).padStart(2, "0")}
									</span>
								</div>
								<h3 className="mt-5 text-lg font-semibold tracking-tight text-[var(--brand-navy)] dark:text-white">
									{step.title}
								</h3>
								<p className="text-muted-foreground mt-2 text-sm leading-relaxed">
									{step.description}
								</p>
							</MotionEffect>
						</li>
					))}
				</ol>
			</div>
		</section>
	)
}
