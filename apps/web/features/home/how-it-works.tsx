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
 * Four steps, mirroring the client workflow described in the FAQ.
 * CTA lives in pricing / final CTA — this section is the product story only.
 */
const steps = [
	{
		icon: File02Icon,
		title: "Upload your document",
		description:
			"Submit your file for review first, so the notary can check it before anything is scheduled.",
	},
	{
		icon: Calendar03Icon,
		title: "Book your appointment",
		description:
			"Find an Electronic Notary Public and set the details for a remote (REN) or in-person (IEN) session.",
	},
	{
		icon: SignatureIcon,
		title: "Verify and sign",
		description:
			"Complete the identity checks, then sign your assigned fields in a live notarization session.",
	},
	{
		icon: CheckmarkBadge01Icon,
		title: "Get your notarized file",
		description:
			"Download the sealed document from your workspace once the notarization workflow is complete.",
	},
]

export function HowItWorks() {
	return (
		<section id="how-it-works" className="relative overflow-hidden py-20 lg:py-28">
			<div className="from-background via-primary/5 absolute inset-0 bg-linear-to-br to-pink-500/5" />
			<div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
				<MotionEffect
					inView
					fade
					slide={{ direction: "up", offset: 24 }}
					transition={{ duration: 0.5 }}
					className="mx-auto mb-12 max-w-3xl text-center"
				>
					<p className="text-primary text-sm font-semibold tracking-[0.18em] uppercase">
						How it works
					</p>
					<h2 className="mt-3 text-3xl font-bold tracking-tight lg:text-5xl">
						A frictionless path to a sealed document
					</h2>
					<p className="text-muted-foreground mt-4 text-lg">
						No office visit, no printing, no couriers. The whole workflow runs in your browser,
						24/7.
					</p>
				</MotionEffect>

				<ol className="grid gap-5 md:grid-cols-2 lg:grid-cols-4">
					{steps.map((step, index) => (
						<li key={step.title} className="flex">
							<MotionEffect
								inView
								fade
								slide={{ direction: "up", offset: 20 }}
								delay={index * 0.06}
								transition={{ duration: 0.45 }}
								className="group bg-background/80 hover:border-primary/30 hover:shadow-primary/10 w-full rounded-lg border p-6 shadow-sm backdrop-blur transition-all duration-300 hover:-translate-y-1 hover:shadow-lg"
							>
								<div className="mb-5 flex items-center gap-3">
									<div className="bg-primary/10 text-primary group-hover:bg-primary group-hover:text-primary-foreground flex size-11 items-center justify-center rounded-lg transition-colors duration-300">
										<HugeiconsIcon
											icon={step.icon}
											strokeWidth={2}
											className="size-5 transition-transform duration-300 group-hover:scale-110"
											aria-hidden
										/>
									</div>
									<span
										className="text-muted-foreground/40 group-hover:text-primary/45 text-3xl font-bold tabular-nums transition-colors duration-300"
										aria-hidden
									>
										{index + 1}
									</span>
								</div>
								<h3 className="text-lg font-semibold">{step.title}</h3>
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
