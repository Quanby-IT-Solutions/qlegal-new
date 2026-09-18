"use client"

import type { Route } from "next"
import Link from "next/link"
import { CheckmarkCircle02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { cn } from "@/core/lib/utils"
import { MotionEffect } from "@/features/home/ui/motion-effect"

const businessCtas = [
	{ label: "Join QLegal for Business", href: "/register?type=enterprise" as Route, primary: true },
	{ label: "Talk to Sales", href: "/talk-to-sales" as Route, primary: false },
	{ label: "Book an Enterprise Demo", href: "/talk-to-sales" as Route, primary: false },
] as const

const plans = [
	{
		name: "Individual",
		price: "Free",
		priceNote: "Forever · No credit card required",
		tagline: "Perfect for getting started with QLegal",
		features: [
			"In-person & remote ENotarization",
			"Pay-as-you-go ENotarization",
			"Reschedule an Appointment",
			"Pay in Cash or Online",
			"Electronic documentary stamp purchase",
			"Secured messaging",
			"Unlimited Document Upload (15MB free; upgrade to 25MB or 50MB)",
			"Secured document upload and Review",
			"Password-secured Document Verification",
			"Personal Client Workspace",
			"Personalized Templates",
			"90 days Free Storage",
			"Option to Upgrade Storage Period",
			"Recordings Access",
			"ENotarization anywhere in the Philippines",
			"Notarized documents 24/7 access",
		],
		href: "/register" as Route,
		cta: "Create Free Account",
		featured: true,
		ctas: null,
	},
	{
		name: "Business",
		price: "Custom",
		priceNote: "For Law Firms, ENPs, IBP Chapters, Private Enterprises & Government Agencies",
		tagline: "Built for organizations that need secure, scalable notarization solutions",
		features: [
			"Unlimited user accounts",
			"Multi-user team workspaces and administrative controls",
			"Dedicated Secretary account and support",
			"Dedicated QLearn account for user onboarding, training, and continuous learning",
			"Upgradable Enterprise Webinar Access for live onboarding, training, and specialized enterprise courses",
			"Enterprise Calendar for centralized scheduling and appointment management",
			"Unlimited document uploads",
			"25 MB total accumulated document storage",
			"Upgradable document storage capacity",
			"High-volume notarization capacity",
			"In-person and remote electronic notarization",
			"Customized QR Code Sharing for convenient document access and verification",
			"Flexible payment options, including cash and online payments",
			"Enterprise SLA with defined service levels, support commitments, and escalation procedures",
			"Priority support and dedicated onboarding",
			"IBP Chapter and enterprise partnership options",
			"Integration with existing systems and workflows",
			"Customizable workflows and document management",
			"White-label and co-branded solutions",
			"Enterprise-grade security and audit trails",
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

			<div className="relative z-10 mx-auto max-w-7xl px-4 min-[1920px]:max-w-[96rem] sm:px-6 lg:px-8">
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
					<p className="text-muted-foreground mt-4 text-justify text-lg">
						Create your <strong className="text-primary font-bold">QLegal</strong> account for{" "}
						<strong className="text-primary font-bold">FREE</strong> and access secure, Supreme
						Court-aligned electric notarization.
					</p>
					{/* <p className="text-muted-foreground mx-auto mt-5 max-w-xl text-justify text-sm leading-relaxed">
						There is no fee to create an account. When you need a document notarized, you simply pay
						the notarization fee set by the commissioned Electronic Notary Public handling your
						transaction. The applicable fee will be shown before you checkout.
					</p> */}
				</MotionEffect>

				<div className="mx-auto flex max-w-6xl flex-col gap-4">
					{plans.map((plan, index) => (
						<MotionEffect
							key={plan.name}
							inView
							fade
							slide={{ direction: "up", offset: 20 }}
							delay={index * 0.06}
							transition={{ duration: 0.45 }}
							className={cn(
								"relative rounded-2xl border p-5 sm:p-6",
								plan.featured
									? "border-primary/40 bg-background shadow-[0_0_0_1px_rgba(91,26,128,0.08),0_24px_50px_-28px_rgba(91,26,128,0.35)]"
									: "border-border bg-muted/40"
							)}
						>
							{plan.featured ? (
								<span className="bg-primary absolute -top-3 left-5 rounded-full px-3 py-1 text-[0.7rem] font-semibold tracking-wide text-white uppercase sm:left-6">
									Most popular
								</span>
							) : null}

							<div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:gap-8">
								<div className="w-full shrink-0 lg:max-w-[15.5rem]">
									<p className="text-muted-foreground text-sm font-medium">{plan.name}</p>
									<p className="text-foreground mt-1.5 text-3xl font-bold tracking-tight sm:text-4xl">
										{plan.price}
									</p>
									<p className="text-muted-foreground mt-1.5 text-left text-sm leading-snug">
										{plan.priceNote}
									</p>
									<p className="text-foreground mt-2.5 text-left text-sm leading-snug font-semibold">
										{plan.tagline}
									</p>

									<div className="mt-4 space-y-2">
										{plan.ctas ? (
											<div className="flex flex-col gap-2">
												{plan.ctas.map((cta, ctaIndex) => (
													<Link
														key={cta.label}
														href={cta.href as Route}
														className={cn(
															"inline-flex min-h-9 w-full items-center justify-center rounded-lg px-3 py-2 text-center text-sm leading-snug font-semibold transition-opacity hover:opacity-90",
															ctaIndex === 0
																? "bg-foreground text-background"
																: "border-border/80 bg-background text-foreground hover:bg-muted/60 border text-xs font-medium"
														)}
													>
														{cta.label}
													</Link>
												))}
											</div>
										) : (
											<Link
												href={plan.href}
												className={cn(
													"inline-flex min-h-9 w-full items-center justify-center rounded-lg px-3 py-2 text-center text-sm font-semibold transition-opacity hover:opacity-90",
													plan.featured
														? "bg-primary text-primary-foreground"
														: "bg-foreground text-background"
												)}
											>
												{plan.cta}
											</Link>
										)}
									</div>
								</div>

								<ul className="grid flex-1 grid-cols-1 gap-x-4 gap-y-1.5 sm:grid-cols-2 lg:grid-cols-3">
									{plan.features.map(feature => (
										<li
											key={feature}
											className="flex items-start gap-1.5 text-xs sm:text-[0.8125rem]"
										>
											<span className="bg-primary/10 text-primary mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full">
												<HugeiconsIcon
													icon={CheckmarkCircle02Icon}
													strokeWidth={2}
													className="size-2.5"
													aria-hidden
												/>
											</span>
											<span className="text-muted-foreground text-left leading-snug">
												{feature}
											</span>
										</li>
									))}
								</ul>
							</div>
						</MotionEffect>
					))}
				</div>
			</div>
		</section>
	)
}
