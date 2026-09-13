"use client"

import {
	Calendar03Icon,
	File02Icon,
	SignatureIcon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { cn } from "@/core/lib/utils"
import { landingCardHoverClassName } from "@/features/home/lib/landing-card-styles"
import { MotionEffect } from "@/features/home/ui/motion-effect"

/** Three-step client flow matching the landing wireframe. */
const steps = [
	{
		icon: File02Icon,
		title: "Upload and Request",
		description:
			"Choose REN or IEN, pick your document type, and submit. A verified ENP reviews your request.",
	},
	{
		icon: Calendar03Icon,
		title: "Verify and Schedule",
		description:
			"Complete identity checks, review the quotation, and book your online or in-person session.",
	},
	{
		icon: SignatureIcon,
		title: "Sign and Receive",
		description:
			"Join the session, sign electronically, and download your sealed notarized document.",
	},
]

export function HowItWorks() {
	return (
		<section
			id="how-it-works"
			className="bg-background relative overflow-x-clip border-t border-[var(--brand-navy)]/8 py-12 sm:py-16 lg:py-20 dark:border-white/8"
			aria-labelledby="how-it-works-title"
		>
			<div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
				<MotionEffect
					inView
					fade
					slide={{ direction: "up", offset: 24 }}
					transition={{ duration: 0.5, ease: "easeOut" }}
					className="max-w-2xl"
				>
					<h2
						id="how-it-works-title"
						className="text-2xl font-bold tracking-tight text-[var(--brand-navy)] sm:text-3xl md:text-4xl dark:text-white"
					>
						How it works
					</h2>
					<p className="text-muted-foreground mt-2 text-sm leading-relaxed sm:mt-3 sm:text-base md:text-lg">
						From upload to sealed document: a clear path for electronic notarization.
					</p>
				</MotionEffect>

				<ol className="mt-12 grid gap-6 md:grid-cols-3 md:gap-6 lg:gap-8">
					{steps.map((step, index) => (
						<li key={step.title} className="relative">
							{index < steps.length - 1 ? (
								<span
									className="pointer-events-none absolute top-10 left-[calc(50%+2.75rem)] hidden h-px w-[calc(100%-2.5rem)] bg-[var(--brand-royal)]/30 md:block"
									aria-hidden
								>
									<span className="absolute top-1/2 right-0 size-2 -translate-y-1/2 rotate-45 border-t-2 border-r-2 border-[var(--brand-royal)]/45" />
								</span>
							) : null}

							<MotionEffect
								inView
								fade
								slide={{ direction: "up", offset: 22 }}
								delay={index * 0.06}
								transition={{ duration: 0.45, ease: "easeOut" }}
								className="h-full"
							>
								<div
									className={cn(
										"group border-border/60 bg-background flex h-full flex-col items-center rounded-2xl border px-4 py-6 text-center sm:px-5",
										landingCardHoverClassName
									)}
								>
									<div className="flex size-10 items-center justify-center rounded-full bg-[var(--brand-royal)] text-sm font-bold text-white shadow-sm transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.03]">
										{index + 1}
									</div>
									<div className="mt-5 flex size-14 items-center justify-center rounded-xl bg-[var(--brand-royal)]/8 text-[var(--brand-navy)] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.03] dark:text-white">
										<HugeiconsIcon
											icon={step.icon}
											strokeWidth={1.75}
											className="size-7"
											aria-hidden
										/>
									</div>
									<h3 className="mt-4 text-lg font-semibold tracking-tight text-[var(--brand-navy)] dark:text-white">
										{step.title}
									</h3>
									<p className="text-muted-foreground mx-auto mt-2 max-w-xs text-sm leading-relaxed">
										{step.description}
									</p>
								</div>
							</MotionEffect>
						</li>
					))}
				</ol>
			</div>
		</section>
	)
}
