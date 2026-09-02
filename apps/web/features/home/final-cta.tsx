"use client"

import type { Route } from "next"
import Link from "next/link"
import { CheckmarkCircle02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { buttonVariants } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"
import type { HomeHref } from "@/features/auth/lib/admin-role"
import { LandingNotarizeButton } from "@/features/home/components/landing-notarize-button"
import { MotionEffect } from "@/features/home/ui/motion-effect"

/**
 * Restated near the button so the last objection is answered at the point of decision.
 * Both claims are taken verbatim from the pricing section — nothing new is asserted here.
 */
const riskReversals = ["Free forever", "No credit card required"]

export function FinalCTA({
	isLoggedIn = false,
	homeHref = "/dashboard",
}: {
	isLoggedIn?: boolean
	homeHref?: HomeHref
}) {
	return (
		<section className="relative overflow-hidden py-20 lg:py-28">
			<div className="from-primary/10 via-background absolute inset-0 bg-linear-to-br to-pink-500/10" />
			<div className="pointer-events-none absolute -top-24 left-1/2 size-80 -translate-x-1/2 rounded-full bg-[rgb(91,26,128)]/10 blur-3xl" />

			<div className="relative z-10 mx-auto max-w-3xl px-4 text-center sm:px-6 lg:px-8">
				<MotionEffect
					inView
					fade
					slide={{ direction: "up", offset: 24 }}
					transition={{ duration: 0.5 }}
				>
					<h2 className="text-3xl font-bold tracking-tight lg:text-5xl">
						Start your electronic notarization with Quanby Legal
					</h2>
					<p className="text-muted-foreground mt-4 text-justify text-lg">
						Upload an eligible document, verify your identity, and connect with a commissioned
						Electronic Notary Public through a Supreme Court-accredited ENF.
					</p>

					<div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
						{isLoggedIn ? (
							<Link
								href={homeHref as Route}
								className={cn(buttonVariants({ size: "lg" }), "h-12 px-7 text-base")}
							>
								Go to dashboard
							</Link>
						) : (
							<LandingNotarizeButton className="h-12 px-7 text-base" />
						)}
						{!isLoggedIn ? (
							<a
								href="/talk-to-sales"
								className={cn(
									buttonVariants({ variant: "outline", size: "lg" }),
									"h-12 px-7 text-base"
								)}
							>
								Talk to sales
							</a>
						) : null}
					</div>

					{!isLoggedIn ? (
						<div className="text-muted-foreground mt-6 flex flex-wrap justify-center gap-x-6 gap-y-2 text-sm">
							{riskReversals.map(item => (
								<div key={item} className="flex items-center gap-2">
									<HugeiconsIcon
										icon={CheckmarkCircle02Icon}
										strokeWidth={2}
										className="size-4 text-emerald-600"
										aria-hidden
									/>
									<span>{item}</span>
								</div>
							))}
						</div>
					) : null}
				</MotionEffect>
			</div>
		</section>
	)
}
