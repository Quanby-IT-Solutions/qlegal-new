"use client"

import {
	IdentityCardIcon,
	SignatureIcon,
	Upload04Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { cn } from "@/core/lib/utils"
import { BookEnpQr } from "@/features/home/components/book-enp-qr"
import { landingCardHoverClassName } from "@/features/home/lib/landing-card-styles"
import { MotionEffect } from "@/features/home/ui/motion-effect"

/** Three-step client flow matching the landing wireframe. */
const steps = [
	{
		icon: Upload04Icon,
		title: "Upload your document",
		description:
			"Create an account, provide the required information, and upload your document.",
	},
	{
		icon: IdentityCardIcon,
		title: "Verify your identity & meet your ENP",
		description:
			"Complete identity verification and meet with a commissioned ENP via secure video or in person.",
	},
	{
		icon: SignatureIcon,
		title: "Sign, notarize & get your secure document",
		description:
			"Electronically sign, have your document notarized, and receive a copy with a digital seal and verification.",
	},
]

export function HowItWorks() {
	return (
		<section
			id="how-it-works"
			className="relative overflow-x-clip border-t border-[var(--brand-navy)]/8 py-12 sm:py-16 lg:py-20 dark:border-white/8"
			aria-labelledby="how-it-works-title"
		>
			{/* Soft blue → red wash behind the steps */}
			<div
				aria-hidden
				className="pointer-events-none absolute inset-0 bg-[linear-gradient(105deg,color-mix(in_srgb,var(--brand-royal)_14%,#ffffff)_0%,color-mix(in_srgb,var(--brand-royal)_6%,#ffffff)_38%,color-mix(in_srgb,var(--brand-red)_7%,#ffffff)_72%,color-mix(in_srgb,var(--brand-red)_12%,#ffffff)_100%)] dark:bg-[linear-gradient(105deg,color-mix(in_srgb,var(--brand-royal)_28%,var(--brand-midnight))_0%,var(--brand-midnight-muted)_42%,color-mix(in_srgb,var(--brand-red)_18%,var(--brand-midnight))_100%)]"
			/>
			<div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
				<MotionEffect
					inView
					fade
					slide={{ direction: "up", offset: 24 }}
					transition={{ duration: 0.5, ease: "easeOut" }}
					className="mx-auto max-w-2xl text-center"
				>
					<h2
						id="how-it-works-title"
						className="text-2xl font-bold tracking-tight text-[var(--brand-navy)] sm:text-3xl md:text-4xl dark:text-white"
					>
						How it works
					</h2>
				</MotionEffect>

				<div className="mt-12 flex flex-col items-center gap-10 lg:flex-row lg:items-stretch lg:gap-8 xl:gap-10">
					<ol className="grid w-full flex-1 gap-6 md:grid-cols-3 md:gap-6 lg:gap-8">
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
											"group border-border/60 flex h-full flex-col items-center rounded-2xl border bg-white/90 px-4 py-6 text-center backdrop-blur-sm sm:px-5 dark:bg-[var(--brand-midnight-elevated)]/90",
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

					<MotionEffect
						inView
						fade
						slide={{ direction: "up", offset: 22 }}
						delay={0.18}
						transition={{ duration: 0.45, ease: "easeOut" }}
						className="flex shrink-0 items-center justify-center lg:pl-2"
					>
						<BookEnpQr />
					</MotionEffect>
				</div>
			</div>
		</section>
	)
}
