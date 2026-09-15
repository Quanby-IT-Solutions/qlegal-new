"use client"

import {
	IdentityCardIcon,
	SignatureIcon,
	Upload04Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { BookEnpQr } from "@/features/home/components/book-enp-qr"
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

const cardShellClassName =
	"border-border/60 relative z-0 flex h-full min-h-[22rem] flex-col items-center rounded-2xl border bg-white/90 px-4 py-6 text-center shadow-sm backdrop-blur-sm sm:min-h-[24rem] sm:px-5 dark:bg-[var(--brand-midnight-elevated)]/90"

function StepConnector() {
	return (
		<span
			className="pointer-events-none absolute top-1/2 left-full z-20 hidden h-0.5 w-6 -translate-y-1/2 lg:block xl:w-8"
			aria-hidden
		>
			<span className="absolute inset-y-0 left-0 right-1.5 my-auto h-0.5 rounded-full bg-[var(--brand-royal)]/80 dark:bg-[var(--brand-royal-soft)]/85" />
			<span className="absolute top-1/2 right-0 size-2.5 -translate-y-1/2 rotate-45 border-t-2 border-r-2 border-[var(--brand-royal)]/90 dark:border-[var(--brand-royal-soft)]" />
		</span>
	)
}

function StepCard({
	step,
	index,
}: {
	step: (typeof steps)[number]
	index: number
}) {
	return (
		<div className={cardShellClassName}>
			<div className="inline-flex h-10 items-center justify-center rounded-full bg-[var(--brand-royal)] px-3.5 text-sm font-bold text-white shadow-sm">
				Step {index + 1}
			</div>
			<div className="mt-5 flex size-14 shrink-0 items-center justify-center rounded-xl bg-[var(--brand-royal)]/8 text-[var(--brand-navy)] dark:text-white">
				<HugeiconsIcon icon={step.icon} strokeWidth={1.75} className="size-7" aria-hidden />
			</div>
			<h3 className="mt-4 min-h-[2.75lh] text-lg font-semibold tracking-tight text-[var(--brand-navy)] dark:text-white">
				{step.title}
			</h3>
			<p className="text-muted-foreground mx-auto mt-2 min-h-[4.5lh] max-w-xs flex-1 text-sm leading-relaxed">
				{step.description}
			</p>
		</div>
	)
}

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
			<div className="relative z-10 mx-auto max-w-7xl xl:max-w-[88rem] 2xl:max-w-[100rem] min-[1920px]:max-w-[112rem] min-[2560px]:max-w-[min(160rem,92vw)] px-6 sm:px-10 lg:px-14 xl:px-20 2xl:px-24 min-[1920px]:px-28 min-[2560px]:px-32">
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
						How It Works
					</h2>
				</MotionEffect>

				<ol className="mt-12 grid list-none items-stretch gap-6 sm:grid-cols-2 lg:grid-cols-4 lg:gap-6 xl:gap-8">
					{steps.map((step, index) => (
						<li key={step.title} className="relative z-0 h-full">
							{index < steps.length - 1 ? <StepConnector /> : null}
							<MotionEffect
								inView
								fade
								slide={{ direction: "up", offset: 22 }}
								delay={index * 0.06}
								transition={{ duration: 0.45, ease: "easeOut" }}
								className="relative z-0 h-full"
							>
								<StepCard step={step} index={index} />
							</MotionEffect>
						</li>
					))}

					<li className="relative z-0 h-full">
						<MotionEffect
							inView
							fade
							slide={{ direction: "up", offset: 22 }}
							delay={0.18}
							transition={{ duration: 0.45, ease: "easeOut" }}
							className="relative z-0 h-full"
						>
							<div className={cardShellClassName}>
								<BookEnpQr />
							</div>
						</MotionEffect>
					</li>
				</ol>
			</div>
		</section>
	)
}
