"use client"

import type { Route } from "next"
import Link from "next/link"
import { Calendar03Icon, Clock01Icon, GlobeIcon, Video01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { buttonVariants } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"
import { LandingNotarizeButton } from "@/features/home/components/landing-notarize-button"
import { SupremeCourtPodcastCard } from "@/features/home/components/supreme-court-podcast-card"
import { MotionEffect } from "@/features/home/ui/motion-effect"

const linkClassName =
	"text-primary font-medium decoration-solid decoration-from-font underline-offset-2 hover:opacity-90"

/**
 * Credibility strip — Proof-style stats, but only claims the platform actually supports.
 */
const points = [
	{
		icon: Clock01Icon,
		title: "ENPs",
		description:
			"Connect with clients across the Philippines and abroad. Start and manage notarization sessions anytime day or night, including weekends and holidays.",
		cta: null,
		button: {
			label: "Apply as ENP",
			href: "/enp-commission-application" as Route,
		},
	},
	{
		icon: Calendar03Icon,
		title: "Flexible Scheduling",
		description:
			"Choose a time that works for you. Start when you’re ready and easily reschedule when plans change without the hassle of queues or fixed office hours.",
		cta: null,
		button: {
			label: "Notarize Now",
			action: "notarize" as const,
		},
	},
	{
		icon: Video01Icon,
		title: "Remote or In Person",
		description:
			"Complete your notarization through Remote Electronic Notary Public (REN) or In Person Electronic Notary Public (IEN) sessions depending on your requirements.",
		cta: null,
		button: null,
	},
	{
		icon: GlobeIcon,
		title: "Accessible Nationwide",
		description:
			"Connect with a commissioned Electronic Notary Public from anywhere in the Philippines without the need to travel.",
		cta: {
			label: "Join QLegal ENP Partner Network",
			href: "/enp-partner-network" as Route,
		},
		button: null,
	},
]

export function Availability() {
	return (
		<section aria-labelledby="availability-title" className="border-y">
			<div className="mx-auto max-w-7xl px-4 py-12 min-[1920px]:max-w-[96rem] sm:px-6 lg:px-8 lg:py-16">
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
							critical deadline <strong className="text-primary font-bold">QLegal</strong> gives you
							secure access to electronic notarization whenever you need it.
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
								{point.button ? (
									<div className="mt-3">
										{"action" in point.button && point.button.action === "notarize" ? (
											<LandingNotarizeButton size="sm" className="h-9">
												{point.button.label}
											</LandingNotarizeButton>
										) : (
											<Link
												href={point.button.href}
												className={cn(buttonVariants({ size: "sm" }), "inline-flex h-9")}
											>
												{point.button.label}
											</Link>
										)}
									</div>
								) : null}
							</dd>
						</MotionEffect>
					))}
				</dl>
			</div>
		</section>
	)
}
