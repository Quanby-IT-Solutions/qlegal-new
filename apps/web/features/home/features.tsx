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

const features = [
	{
		icon: Video01Icon,
		title: "Notarize from anywhere",
		description:
			"Complete a notarization remotely (REN) or in person (IEN) — no travel and no office queue, anywhere in the Philippines.",
	},
	{
		icon: UserCheck01Icon,
		title: "Identity you can prove",
		description:
			"Facial liveness checks, 13+ government IDs, and PSA validation confirm every signer — aligned with BSP Circulars 1213, 1214, and 1215.",
	},
	{
		icon: SignatureIcon,
		title: "Documents that hold up later",
		description:
			"Each file carries an accredited digital notarial seal and a tamper-evident trail, so you can show exactly what happened and when.",
	},
	{
		icon: Notebook01Icon,
		title: "Your register stays current",
		description:
			"Notarial acts, audit details, and registry entries update as you work — no separate logbook to reconcile at the end of the day.",
	},
	{
		icon: File02Icon,
		title: "Catch problems before the session",
		description:
			"Clients upload documents for review first, so you approve the file and convert it into a signing session without a wasted appointment.",
	},
	{
		icon: UserGroupIcon,
		title: "Everyone sees only their own work",
		description:
			"Separate client and notary workspaces keep appointments, documents, recordings, and signed files organized by role.",
	},
]

export function Features() {
	return (
		<section id="features" className="relative overflow-hidden py-20 lg:py-28">
			<div className="from-primary/5 via-background absolute inset-0 bg-linear-to-br to-pink-500/5" />
			<div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
				<MotionEffect
					inView
					fade
					slide={{ direction: "up", offset: 24 }}
					transition={{ duration: 0.5 }}
					className="mx-auto mb-12 max-w-3xl text-center"
				>
					<h2 className="text-3xl font-bold tracking-tight lg:text-5xl">
						Everything you need to notarize documents online
					</h2>
					<p className="text-muted-foreground mt-4 text-lg">
						Secure, simple, and hassle-free. From uploading to receiving your notarized documents,
						all in one place.
					</p>
				</MotionEffect>

				<div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
					{features.map((feature, index) => (
						<MotionEffect
							key={feature.title}
							inView
							fade
							slide={{ direction: "up", offset: 20 }}
							delay={index * 0.04}
							transition={{ duration: 0.45 }}
							className="bg-background/80 rounded-lg border p-6 shadow-sm backdrop-blur"
						>
							<div className="bg-primary/10 text-primary mb-5 flex size-11 items-center justify-center rounded-lg">
								<HugeiconsIcon icon={feature.icon} strokeWidth={2} className="size-5" aria-hidden />
							</div>
							<h3 className="text-xl font-semibold">{feature.title}</h3>
							<p className="text-muted-foreground mt-3 text-sm leading-relaxed">
								{feature.description}
							</p>
						</MotionEffect>
					))}
				</div>

			</div>
		</section>
	)
}
