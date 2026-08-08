"use client"

import type { Route } from "next"
import Link from "next/link"
import { CheckmarkCircle02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { cn } from "@/core/lib/utils"
import { MotionEffect } from "@/features/home/ui/motion-effect"

const businessCtas = [
	{ label: "Join Quanby Legal for Business", href: "/register/business" as Route, primary: true },
	{ label: "Talk to Sales", href: "/talk-to-sales" as Route, primary: false },
	{ label: "Book an Enterprise Demo", href: "/talk-to-sales" as Route, primary: false },
] as const

const plans = [
	{
		name: "Individual",
		price: "Free",
		priceNote: "Forever · no credit card",
		tagline: "Great for getting started",
		features: [
			"Online notarization",
			"Upload and review documents",
			"Client workspace tools",
			"Supreme Court–aligned workflows",
			"Personalized Templates",
		],
		href: "/register" as Route,
		cta: "Create free account",
		featured: true,
		ctas: null,
	},
	{
		name: "Business",
		price: "Custom",
		priceNote: "For Firms, ENPs and Government Enterprises",
		tagline: "Built for teams that scale",
		features: [
			"Team workspaces and admin controls",
			"Higher volume notarization capacity",
			"Priority support and onboarding",
			"Partnership and integration options",
			"Customization and white labeling",
		],
		href: null,
		cta: null,
		featured: false,
		ctas: businessCtas,
	},
] as const

export function CTA() {
	return (
		<section id="get-started" className="relative overflow-hidden py-20 lg:py-28">
			<div className="via-background absolute inset-0 bg-linear-to-br from-[rgb(91,26,128)]/6 to-[rgb(233,30,140)]/6" />

			<div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
				<MotionEffect
					inView
					fade
					slide={{ direction: "up", offset: 24 }}
					transition={{ duration: 0.5 }}
					className="mx-auto mb-12 max-w-3xl text-center"
				>
					<p className="text-primary text-sm font-semibold tracking-[0.18em] uppercase">Pricing</p>
					<h2 className="text-foreground mt-3 text-3xl font-bold tracking-tight lg:text-5xl">
						Start Free. Scale When You Need To.
					</h2>
					<p className="text-muted-foreground mt-4 text-lg">
						Create an account at no cost, then notarize with Supreme Court–aligned workflows.
					</p>
					<p className="text-muted-foreground mx-auto mt-5 max-w-xl text-sm leading-relaxed">
						Creating an account is free. Each notarization carries a fee in pesos, set by the
						Electronic Notary Public handling your document — you&apos;ll see it before you confirm
						anything.
					</p>
				</MotionEffect>

				<div className="mx-auto grid max-w-4xl items-stretch gap-5 md:grid-cols-2">
					{plans.map((plan, index) => (
						<MotionEffect
							key={plan.name}
							inView
							fade
							slide={{ direction: "up", offset: 20 }}
							delay={index * 0.06}
							transition={{ duration: 0.45 }}
							className={cn(
								"relative flex h-full flex-col rounded-2xl border p-7 sm:p-8",
								plan.featured
									? "border-primary/40 bg-background shadow-[0_0_0_1px_rgba(91,26,128,0.08),0_24px_50px_-28px_rgba(91,26,128,0.35)]"
									: "border-border bg-muted/40"
							)}
						>
							{plan.featured ? (
								<span className="bg-primary absolute -top-3 left-7 rounded-full px-3 py-1 text-[0.7rem] font-semibold tracking-wide text-white uppercase">
									Most popular
								</span>
							) : null}

							<p className="text-muted-foreground text-sm font-medium">{plan.name}</p>

							<div className="mt-5">
								<p className="text-foreground text-5xl font-bold tracking-tight">{plan.price}</p>
								<p className="text-muted-foreground mt-2 min-h-10 text-sm">{plan.priceNote}</p>
							</div>

							<p className="text-foreground mt-6 text-sm font-semibold">{plan.tagline}</p>

							<ul className="mt-5 flex-1 space-y-3">
								{plan.features.map(feature => (
									<li key={feature} className="flex items-start gap-2.5 text-sm">
										<span className="bg-primary/10 text-primary mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full">
											<HugeiconsIcon
												icon={CheckmarkCircle02Icon}
												strokeWidth={2}
												className="size-3.5"
												aria-hidden
											/>
										</span>
										<span className="text-muted-foreground leading-snug">{feature}</span>
									</li>
								))}
							</ul>

							<div className="border-border/70 mt-6 space-y-2.5 border-t pt-5">
								{plan.ctas ? (
									<>
										{plan.ctas[0].href.startsWith("/#") ? (
											<a
												href={plan.ctas[0].href}
												className="bg-foreground text-background inline-flex h-9 w-full items-center justify-center rounded-lg px-3 text-center text-xs font-semibold transition-opacity hover:opacity-90"
											>
												{plan.ctas[0].label}
											</a>
										) : (
											<Link
												href={plan.ctas[0].href as Route}
												className="bg-foreground text-background inline-flex h-9 w-full items-center justify-center rounded-lg px-3 text-center text-xs font-semibold transition-opacity hover:opacity-90"
											>
												{plan.ctas[0].label}
											</Link>
										)}
										<div className="flex gap-2">
											{plan.ctas.slice(1).map(cta => {
												const className =
													"border-border/80 bg-background text-foreground hover:bg-muted/60 inline-flex h-8 flex-1 items-center justify-center rounded-lg border px-2.5 text-center text-[0.7rem] font-medium transition-colors"

												return cta.href.startsWith("/#") ? (
													<a key={cta.label} href={cta.href} className={className}>
														{cta.label}
													</a>
												) : (
													<Link key={cta.label} href={cta.href as Route} className={className}>
														{cta.label}
													</Link>
												)
											})}
										</div>
									</>
								) : (
									<>
										<Link
											href={plan.href}
											className={cn(
												"inline-flex h-9 w-full items-center justify-center rounded-lg px-3 text-center text-xs font-semibold transition-opacity hover:opacity-90",
												plan.featured
													? "bg-primary text-primary-foreground"
													: "bg-foreground text-background"
											)}
										>
											{plan.cta}
										</Link>
										{/* Keep primary CTA tops aligned with the Business card’s two-row actions. */}
										<div className="invisible flex h-8 gap-2" aria-hidden>
											<span className="flex-1" />
											<span className="flex-1" />
										</div>
									</>
								)}
							</div>
						</MotionEffect>
					))}
				</div>
			</div>
		</section>
	)
}
