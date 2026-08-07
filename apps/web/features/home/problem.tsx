"use client"

import {
	FileValidationIcon,
	SignatureIcon,
	UserCheck01Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { MotionEffect } from "@/features/home/ui/motion-effect"

/**
 * Proof-style outcome pillars — what every notarization must get right —
 * rather than pain-point cards about the old way.
 */
const pillars = [
	{
		icon: SignatureIcon,
		title: "Everything you notarize",
		description:
			"Remote or in-person sessions with a commissioned Electronic Notary Public — sealed so the act can’t be repudiated later.",
	},
	{
		icon: UserCheck01Icon,
		title: "Everyone who signs",
		description:
			"Facial liveness, government IDs, and identity checks confirm a real person — not a stolen or synthetic credential.",
	},
	{
		icon: FileValidationIcon,
		title: "Every record that follows",
		description:
			"Tamper-evident seals, session evidence, and registry-ready entries so you can show exactly what happened and when.",
	},
]

export function Problem() {
	return (
		<section id="pillars" className="relative overflow-hidden py-20 lg:py-28">
			<div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
				<MotionEffect
					inView
					fade
					slide={{ direction: "up", offset: 24 }}
					transition={{ duration: 0.5 }}
					className="mx-auto mb-12 max-w-3xl text-center"
				>
					<p className="text-primary text-sm font-semibold tracking-[0.18em] uppercase">
						Built for moments that can&apos;t go wrong
					</p>
					<h2 className="mt-3 text-3xl font-bold tracking-tight lg:text-5xl">
						Every notarization tied to a verified identity
					</h2>
					<p className="text-muted-foreground mt-4 text-lg">
						From the document you upload to the sealed file you download — each step is bound to
						who signed, when, and under which notarial act.
					</p>
				</MotionEffect>

				<div className="grid gap-8 md:grid-cols-3 md:gap-10">
					{pillars.map((pillar, index) => (
						<MotionEffect
							key={pillar.title}
							inView
							fade
							slide={{ direction: "up", offset: 20 }}
							delay={index * 0.06}
							transition={{ duration: 0.45 }}
							className="border-border/60 border-t pt-6"
						>
							<div className="bg-primary/10 text-primary mb-5 flex size-11 items-center justify-center rounded-lg">
								<HugeiconsIcon icon={pillar.icon} strokeWidth={2} className="size-5" aria-hidden />
							</div>
							<h3 className="text-xl font-semibold tracking-tight">{pillar.title}</h3>
							<p className="text-muted-foreground mt-3 text-sm leading-relaxed">
								{pillar.description}
							</p>
						</MotionEffect>
					))}
				</div>
			</div>
		</section>
	)
}
