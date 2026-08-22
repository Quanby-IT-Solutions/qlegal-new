"use client"

import type { Route } from "next"
import Link from "next/link"
import {
	ComputerPhoneSyncIcon,
	File02Icon,
	Notebook01Icon,
	SignatureIcon,
	UserCheck01Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { buttonVariants } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"
import { MotionEffect } from "@/features/home/ui/motion-effect"

/** Platform solutions — Proof-style grid of what the product covers. */
const solutions = [
	{
		icon: ComputerPhoneSyncIcon,
		title: "Service Adaptive",
		description:
			"Access Quanby Legal seamlessly on your desktop, laptop, tablet or smartphone with a secure and consistent experience wherever you are.",
	},
	{
		icon: UserCheck01Icon,
		title: "Identity Verification",
		description:
			"Liveness checks, 13+ government IDs, and PSA validation — aligned with BSP Circulars 1213–1215.",
	},
	{
		icon: SignatureIcon,
		title: "Digital Seal & Audit Trail",
		description:
			"Each file carries an accredited notarial seal and a tamper-evident trail of the session.",
	},
	{
		icon: Notebook01Icon,
		title: "Electronic Notarial Book",
		description:
			"Acts, audit details, and registry entries update as you work — no separate logbook to reconcile.",
	},
	{
		icon: File02Icon,
		title: "24/7 Document Access",
		description: "View, Print or download your notarized documents securely anytime, anywhere.",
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
					<p className="text-muted-foreground mt-4 text-justify text-lg">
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
							<p className="text-muted-foreground mt-2 text-justify text-sm leading-relaxed">
								{solution.description}
							</p>
						</MotionEffect>
					))}
					<MotionEffect
						inView
						fade
						slide={{ direction: "up", offset: 20 }}
						delay={solutions.length * 0.04}
						transition={{ duration: 0.45 }}
						className="border-border/60 flex flex-col justify-center border-t pt-6"
					>
						<Link
							href={"/verify/document" as Route}
							className={cn(
								buttonVariants({ size: "lg" }),
								"h-auto min-h-12 w-full px-4 py-3 text-center text-sm leading-snug font-semibold whitespace-normal sm:text-base"
							)}
						>
							Verify a Quanby Legal Notarized Document
						</Link>
					</MotionEffect>
				</div>
			</div>
		</section>
	)
}
