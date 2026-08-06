"use client"

import type { Route } from "next"
import Link from "next/link"
import { Briefcase01Icon, CheckmarkCircle02Icon, UserAdd01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { buttonVariants } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"
import { MotionEffect } from "@/features/home/ui/motion-effect"

const plans = [
	{
		icon: UserAdd01Icon,
		title: "Free account",
		priceLabel: "Free forever",
		badge: "Best for getting started",
		description: "Create an account at no cost and start using core notarization workflows.",
		features: [
			"Book notarization appointments",
			"Upload and review documents",
			"Access client workspace tools",
			"No credit card to sign up",
		],
		href: "/register",
		label: "Create free account",
		featured: true,
	},
	{
		icon: Briefcase01Icon,
		title: "Enterprise subscription",
		priceLabel: "Custom pricing",
		badge: "For firms & teams",
		description: "Volume workflows, dedicated support, and tailored onboarding for organizations.",
		features: [
			"Team workspaces and admin controls",
			"Higher volume notarization capacity",
			"Priority support and onboarding",
			"Partnership and integration options",
		],
		href: "/#contact",
		label: "Contact sales",
		featured: false,
	},
]

export function CTA() {
	return (
		<section id="get-started" className="relative overflow-hidden py-20 lg:py-28">
			<div className="from-primary/10 via-background absolute inset-0 bg-linear-to-br to-pink-500/10" />
			<div className="pointer-events-none absolute -top-24 left-1/2 size-80 -translate-x-1/2 rounded-full bg-[rgb(91,26,128)]/10 blur-3xl" />
			<div className="pointer-events-none absolute right-0 bottom-0 size-72 rounded-full bg-[rgb(233,30,140)]/10 blur-3xl" />

			<div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
				<MotionEffect
					inView
					fade
					slide={{ direction: "up", offset: 24 }}
					transition={{ duration: 0.5 }}
					className="mx-auto mb-10 max-w-3xl"
				>
					<div className="text-center">
						<p className="text-primary text-sm font-semibold tracking-[0.18em] uppercase">
							Get started
						</p>
						<h2 className="mt-3 text-3xl font-bold tracking-tight lg:text-5xl">
							Notarize your document?
							<span className="mt-2 block text-[0.85em] font-semibold lg:mt-3">
								Start your workflow
							</span>
						</h2>
						<p className="text-muted-foreground mt-4 text-lg">
							Pick a plan, then notarize online with Supreme Court–aligned workflows.
						</p>
						{/* Stated up front: the account is free, the notarial act is not. Notaries set
						    their own fee per document, so no single price can be quoted here. */}
						<p className="text-muted-foreground/90 border-primary/30 mx-auto mt-5 max-w-xl border-l-2 pl-4 text-left text-sm leading-relaxed">
							Creating an account is free. Each notarization carries a fee in pesos, set by the
							Electronic Notary Public handling your document — you&apos;ll see it before you
							confirm anything.
						</p>
					</div>
				</MotionEffect>

				<div className="mx-auto grid max-w-5xl gap-6 md:grid-cols-2">
					{plans.map((plan, index) => (
						<MotionEffect
							key={plan.title}
							inView
							fade
							slide={{ direction: "up", offset: 20 }}
							delay={index * 0.06}
							transition={{ duration: 0.45 }}
							className={cn(
								"group relative flex flex-col overflow-hidden rounded-2xl border p-7 shadow-sm backdrop-blur transition-all duration-300",
								"hover:border-primary/40 hover:shadow-[0_20px_50px_-28px_rgba(91,26,128,0.55)]",
								plan.featured
									? "border-primary/35 from-primary/8 via-background to-accent/10 bg-linear-to-br"
									: "bg-background/85 border-border"
							)}
						>
							{plan.featured ? (
								<div className="from-primary absolute inset-x-0 top-0 h-1 bg-linear-to-r to-[rgb(233,30,140)]" />
							) : null}

							<div className="flex items-start justify-between gap-3">
								<div
									className={cn(
										"mb-5 flex size-12 items-center justify-center rounded-xl",
										plan.featured
											? "from-primary to-accent shadow-primary/25 bg-linear-to-br text-white shadow-md"
											: "bg-primary/10 text-primary"
									)}
								>
									<HugeiconsIcon icon={plan.icon} strokeWidth={2} className="size-6" />
								</div>
								<span
									className={cn(
										"rounded-full px-3 py-1 text-[0.7rem] font-semibold tracking-wide uppercase",
										plan.featured ? "bg-primary/15 text-primary" : "bg-muted text-muted-foreground"
									)}
								>
									{plan.badge}
								</span>
							</div>

							<h3 className="text-2xl font-semibold tracking-tight">{plan.title}</h3>
							<p className="text-primary mt-2 text-sm font-semibold">{plan.priceLabel}</p>
							<p className="text-muted-foreground mt-3 text-sm leading-relaxed">
								{plan.description}
							</p>

							<ul className="mt-6 space-y-3">
								{plan.features.map(feature => (
									<li key={feature} className="flex items-start gap-2.5 text-sm">
										<HugeiconsIcon
											icon={CheckmarkCircle02Icon}
											strokeWidth={2}
											className="text-primary mt-0.5 size-4 shrink-0"
										/>
										<span className="text-foreground/90 leading-snug">{feature}</span>
									</li>
								))}
							</ul>

							<Link
								href={plan.href as Route}
								className={cn(
									buttonVariants({
										variant: plan.featured ? "default" : "outline",
										size: "lg",
									}),
									"mt-8 w-full"
								)}
							>
								{plan.label}
							</Link>
						</MotionEffect>
					))}
				</div>
			</div>
		</section>
	)
}
