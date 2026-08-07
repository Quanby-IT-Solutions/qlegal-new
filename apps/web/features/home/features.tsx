"use client"

import {
	File02Icon,
	Notebook01Icon,
	SignatureIcon,
	UserCheck01Icon,
	UserGroupIcon,
	Video01Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { MotionEffect } from "@/features/home/ui/motion-effect"

/** Platform solutions — Proof-style grid of what the product covers. */
const solutions = [
	{
		icon: Video01Icon,
		title: "Remote notarization",
		description:
			"Complete a REN session online — no travel and no office queue, anywhere in the Philippines.",
	},
	{
		icon: UserGroupIcon,
		title: "In-person notarization",
		description:
			"Run an IEN session when the document or parties require a face-to-face act.",
	},
	{
		icon: UserCheck01Icon,
		title: "Identity verification",
		description:
			"Liveness checks, 13+ government IDs, and PSA validation — aligned with BSP Circulars 1213–1215.",
	},
	{
		icon: SignatureIcon,
		title: "Digital seal & audit trail",
		description:
			"Each file carries an accredited notarial seal and a tamper-evident trail of the session.",
	},
	{
		icon: Notebook01Icon,
		title: "Notarial register",
		description:
			"Acts, audit details, and registry entries update as you work — no separate logbook to reconcile.",
	},
	{
		icon: File02Icon,
		title: "Document review",
		description:
			"Clients upload first so the notary can approve the file before anything is scheduled.",
	},
]

export function Features() {
	return (
		<section id="solutions" className="relative overflow-hidden py-20 lg:py-28">
			<div className="from-primary/5 via-background absolute inset-0 bg-linear-to-br to-pink-500/5" />
			<div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
				<MotionEffect
					inView
					fade
					slide={{ direction: "up", offset: 24 }}
					transition={{ duration: 0.5 }}
					className="mx-auto mb-12 max-w-3xl text-center"
				>
					<p className="text-primary text-sm font-semibold tracking-[0.18em] uppercase">
						A single platform
					</p>
					<h2 className="mt-3 text-3xl font-bold tracking-tight lg:text-5xl">
						Solutions for every notarization
					</h2>
					<p className="text-muted-foreground mt-4 text-lg">
						One workflow from intake to sealed document — for clients, notaries, and compliance
						review.
					</p>
				</MotionEffect>

				<div className="grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
					{solutions.map((solution, index) => (
						<MotionEffect
							key={solution.title}
							inView
							fade
							slide={{ direction: "up", offset: 20 }}
							delay={index * 0.04}
							transition={{ duration: 0.45 }}
							className="border-border/60 border-t pt-6"
						>
							<div className="bg-primary/10 text-primary mb-4 flex size-10 items-center justify-center rounded-lg">
								<HugeiconsIcon
									icon={solution.icon}
									strokeWidth={2}
									className="size-5"
									aria-hidden
								/>
							</div>
							<h3 className="text-lg font-semibold tracking-tight">{solution.title}</h3>
							<p className="text-muted-foreground mt-2 text-sm leading-relaxed">
								{solution.description}
							</p>
						</MotionEffect>
					))}
				</div>
			</div>
		</section>
	)
}
