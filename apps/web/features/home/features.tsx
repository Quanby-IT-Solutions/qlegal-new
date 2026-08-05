"use client"

import {
	BookOpen01Icon,
	File02Icon,
	Shield01Icon,
	SignatureIcon,
	UserGroupIcon,
	Video01Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { MotionEffect } from "@/features/home/ui/motion-effect"

const features = [
	{
		icon: Video01Icon,
		title: "Online Notary Services",
		description:
			"Perform online (REN) or in person notarizations (IEN) securely anywhere throughout the Philippines.",
	},
	{
		icon: Shield01Icon,
		title: "DICT National PKI Authentication",
		description:
			"Verified Identity & Secure Authentication. Advanced eKYC with facial liveness detection, 13+ supported government IDs, PSA validation, and compliance with BSP Circulars 1213, 1214, and 1215.",
	},
	{
		icon: SignatureIcon,
		title: "Electronic Signatures & Seal",
		description:
			"Electronically sign and secure your documents with an accredited digital notarial seal and a tamper-evident audit trail that records every step of the notarization process.",
	},
	{
		icon: BookOpen01Icon,
		title: "Notarial Register",
		description:
			"Track notarial acts, audit details, and registry entries from the same operational workspace.",
	},
	{
		icon: File02Icon,
		title: "Document Review",
		description:
			"Let clients upload documents for review, then convert approved files into signing sessions.",
	},
	{
		icon: UserGroupIcon,
		title: "Client & ENP Workspaces",
		description:
			"Separate client and notary workflows keep appointments, documents, recordings, and signed files organized.",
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
						Everything You Need to Notarize Documents Online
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
								<HugeiconsIcon icon={feature.icon} strokeWidth={2} className="size-5" />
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
