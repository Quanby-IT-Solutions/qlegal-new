"use client"

import { Calendar03Icon, Clock01Icon, GlobeIcon, Video01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { brand } from "@/core/brand/brand"
import { MotionEffect } from "@/features/home/ui/motion-effect"

/**
 * Credibility strip — Proof-style stats, but only claims the platform actually supports.
 */
const points = [
	{
		icon: Clock01Icon,
		title: "Available 24/7",
		description:
			"Start a notarization anytime, day or night, including weekends and holidays, whenever you need it.",
	},
	{
		icon: Calendar03Icon,
		title: "No Appointment Needed",
		description:
			"Begin your session when you’re ready. No queues, no waiting, and no limited office hours saves time and money.",
	},
	{
		icon: Video01Icon,
		title: "Remote or In Person",
		description:
			"Complete your notarization through REN (remote) or IEN (in person), based on your transaction requirements.",
	},
	{
		icon: GlobeIcon,
		title: "Accessible Nationwide",
		description:
			"Connect with a commissioned Notary Public from anywhere in the Philippines, with no travel required.",
	},
]

export function Availability() {
	return (
		<section aria-labelledby="availability-title" className="border-y">
			<div className="mx-auto max-w-7xl px-6 py-12 min-[1920px]:max-w-[112rem] min-[1920px]:px-28 min-[2560px]:max-w-[min(160rem,92vw)] min-[2560px]:px-32 sm:px-10 lg:px-14 lg:py-16 xl:max-w-[88rem] xl:px-20 2xl:max-w-[100rem] 2xl:px-24">
				<MotionEffect
					inView
					fade
					slide={{ direction: "up", offset: 20 }}
					transition={{ duration: 0.5 }}
					className="mb-10 max-w-3xl"
				>
					<p className="text-primary text-xs font-semibold tracking-[0.18em] uppercase">
						WHEN YOUR DOCUMENTS CAN’T WAIT
					</p>
					<h2
						id="availability-title"
						className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl lg:text-4xl"
					>
						Built for time-sensitive notarizations, 24 hours a day
					</h2>
					<p className="text-muted-foreground mt-3 text-base leading-relaxed sm:text-lg">
						When you are finalizing a transaction, filing a legal document, or meeting a critical
						deadline - {brand.name} gives you secure access to on demand electronic notarization.
					</p>
				</MotionEffect>

				<dl className="grid gap-x-8 gap-y-7 sm:grid-cols-2 lg:grid-cols-4">
					{points.map((point, index) => (
						<MotionEffect
							key={point.title}
							inView
							fade
							slide={{ direction: "up", offset: 16 }}
							delay={index * 0.05}
							transition={{ duration: 0.45 }}
						>
							<dt className="flex items-center gap-2.5 font-semibold">
								<HugeiconsIcon
									icon={point.icon}
									strokeWidth={2}
									className="text-primary size-5 shrink-0"
									aria-hidden
								/>
								{point.title}
							</dt>
							<dd className="text-muted-foreground mt-2 text-sm leading-relaxed">
								{point.description}
							</dd>
						</MotionEffect>
					))}
				</dl>
			</div>
		</section>
	)
}
