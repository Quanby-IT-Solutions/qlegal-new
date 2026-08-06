"use client"

import { Calendar03Icon, Clock01Icon, GlobeIcon, Video01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { MotionEffect } from "@/features/home/ui/motion-effect"

/**
 * Substantiates the 24/7 headline claim. Every point here reflects how the platform
 * actually works — instant booking with no timeslot offers (see the backend's
 * `resolveInstantQuoteScheduledAt`) — rather than a response-time promise.
 */
const points = [
	{
		icon: Clock01Icon,
		title: "No office hours",
		description: "Start a notarization at any hour, including weekends and holidays.",
	},
	{
		icon: Calendar03Icon,
		title: "No booking queues",
		description:
			"There are no timeslot offers to wait on — your session opens as soon as you're ready.",
	},
	{
		icon: Video01Icon,
		title: "Remote or in person",
		description:
			"Run the session online (REN) or in person (IEN), whichever your document calls for.",
	},
	{
		icon: GlobeIcon,
		title: "Anywhere in the country",
		description: "Notarize from any province in the Philippines without travelling to an office.",
	},
]

export function Availability() {
	return (
		<section aria-labelledby="availability-title" className="border-y">
			<div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8 lg:py-16">
				<MotionEffect
					inView
					fade
					slide={{ direction: "up", offset: 20 }}
					transition={{ duration: 0.5 }}
					className="mb-8 max-w-2xl"
				>
					<p className="text-primary text-xs font-semibold tracking-[0.18em] uppercase">
						Always open
					</p>
					<h2
						id="availability-title"
						className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl"
					>
						What 24/7 actually means here
					</h2>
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
