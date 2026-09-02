"use client"

import type { Route } from "next"
import Link from "next/link"
import { Calendar03Icon, Clock01Icon, GlobeIcon, Video01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { MotionEffect } from "@/features/home/ui/motion-effect"
import { SupremeCourtPodcastCard } from "@/features/home/components/supreme-court-podcast-card"

const linkClassName =
	"text-primary font-medium decoration-solid decoration-from-font underline-offset-2 hover:opacity-90"

/**
 * Credibility strip — Proof-style stats, but only claims the platform actually supports.
 */
const points = [
	{
		icon: Clock01Icon,
		title: "ENPs",
		description: "Start a notarization anytime, day or night, including weekends and holidays.",
		cta: null,
	},
	{
		icon: Calendar03Icon,
		title: "No Appointment Needed",
		description: "Begin your session when your ready. No queues or limited office hours.",
		cta: null,
	},
	{
		icon: Video01Icon,
		title: "Remote or In Person",
		description:
			"Complete your notarization through Remote Electronic Notary Public (REN) or In Person Electronic Notary Public (IEN) sessions depending on your requirements.",
		cta: null,
	},
	{
		icon: GlobeIcon,
		title: "Accessible Nationwide",
		description:
			"Connect with a commissioned Electronic Notary Public from anywhere in the Philippines without the need to travel.",
		cta: {
			label: "Join Quanby Legal ENP Partner Network",
			href: "/enp-partner-network" as Route,
		},
	},
]

export function Availability() {
	return (
		<section aria-labelledby="availability-title" className="border-y">
			<div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8 lg:py-16">
				<div className="mb-10 space-y-8">
					<MotionEffect
						inView
						fade
						slide={{ direction: "up", offset: 20 }}
						transition={{ duration: 0.5 }}
						className="mx-auto max-w-3xl text-center"
					>
						<p className="text-primary text-xs font-semibold tracking-[0.18em] uppercase">
							Available when your documents can&apos;t wait
						</p>
						<h2
							id="availability-title"
							className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl lg:text-4xl"
						>
							Built for time-sensitive notarizations, 24 hours a day
						</h2>
						<p className="text-muted-foreground mt-3 text-base leading-relaxed sm:text-lg">
							Whether you&apos;re closing a transaction, filing a legal document, or meeting a
							critical deadline Quanby Legal gives you secure access to electronic notarization
							whenever you need it.
						</p>
					</MotionEffect>

					<MotionEffect
						inView
						fade
						slide={{ direction: "up", offset: 20 }}
						delay={0.08}
						transition={{ duration: 0.5 }}
						className="mx-auto w-full max-w-3xl"
					>
						<SupremeCourtPodcastCard />
					</MotionEffect>
				</div>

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
							<dd className="text-muted-foreground mt-2 text-justify text-sm leading-relaxed">
								{point.description}
								{point.cta ? (
									<>
										{" "}
										<Link
											href={point.cta.href}
											className={linkClassName}
											style={{ textDecorationLine: "underline" }}
										>
											{point.cta.label}
										</Link>
									</>
								) : null}
							</dd>
						</MotionEffect>
					))}
				</dl>
			</div>
		</section>
	)
}
