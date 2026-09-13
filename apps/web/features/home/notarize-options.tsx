"use client"

import type { Route } from "next"
import Link from "next/link"
import {
	CheckmarkCircle02Icon,
	Location01Icon,
	Video01Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { buttonVariants } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"
import { landingCardHoverClassName } from "@/features/home/lib/landing-card-styles"
import { MotionEffect } from "@/features/home/ui/motion-effect"

const options = [
	{
		icon: Video01Icon,
		iconClassName: "bg-[var(--brand-royal)]/10 text-[var(--brand-royal)]",
		title: "Remote Electronic Notarization (REN)",
		description:
			"Complete your notarization online through a secure live video session with a verified ENP, with no travel required.",
		features: [
			"Available nationwide via secure video",
			"Identity verification and e-signature included",
			"Ideal for affidavits, SPAs, and most documents",
		],
		cta: { label: "Start Online ENotarization", href: "/book-appointments", variant: "solid" as const },
	},
	{
		icon: Location01Icon,
		iconClassName: "bg-[var(--brand-red)]/10 text-[var(--brand-red)]",
		title: "In-Person Electronic Notarization (IEN)",
		description:
			"Meet an ENP in person when your document or parties require a face-to-face electronic notarial act.",
		features: [
			"Book a nearby verified ENP",
			"Electronic seal and digital registry sync",
			"Best for deeds and multi-party transactions",
		],
		cta: {
			label: "Find an ENP Near You",
			href: "/book-appointments",
			variant: "outline" as const,
		},
	},
] as const

export function NotarizeOptions() {
	return (
		<section
			id="notarize-options"
			className="bg-background relative overflow-x-clip border-t border-[var(--brand-navy)]/8 py-12 sm:py-16 lg:py-20 dark:border-white/8"
			aria-labelledby="notarize-options-title"
		>
			<div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
				<MotionEffect
					inView
					fade
					slide={{ direction: "up", offset: 24 }}
					transition={{ duration: 0.5, ease: "easeOut" }}
					className="mx-auto max-w-2xl text-center"
				>
					<h2
						id="notarize-options-title"
						className="text-2xl font-bold tracking-tight text-[var(--brand-navy)] sm:text-3xl md:text-4xl dark:text-white"
					>
						Choose how you want to notarize
					</h2>
					<p className="text-muted-foreground mt-2 text-sm leading-relaxed sm:mt-3 sm:text-base md:text-lg">
						Both options use Supreme Court–aligned electronic notarization workflows on NotarioPH.
					</p>
				</MotionEffect>

				<div className="mt-12 grid gap-6 lg:grid-cols-2">
					{options.map((option, index) => (
						<MotionEffect
							key={option.title}
							inView
							fade
							slide={{ direction: "up", offset: 24 }}
							delay={index * 0.06}
							transition={{ duration: 0.5, ease: "easeOut" }}
							className="h-full min-w-0"
						>
							<div
								className={cn(
									"group border-border/60 bg-background flex h-full min-w-0 flex-col rounded-2xl border p-5 sm:p-8",
									landingCardHoverClassName
								)}
							>
								<span
									className={cn(
										"mb-5 flex size-12 items-center justify-center rounded-xl transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.03]",
										option.iconClassName
									)}
								>
									<HugeiconsIcon icon={option.icon} strokeWidth={2} className="size-6" aria-hidden />
								</span>
								<h3 className="text-lg font-semibold tracking-tight text-[var(--brand-navy)] sm:text-xl dark:text-white">
									{option.title}
								</h3>
								<p className="text-muted-foreground mt-3 text-sm leading-relaxed sm:text-base">
									{option.description}
								</p>
								<ul className="mt-6 flex-1 space-y-3">
									{option.features.map(feature => (
										<li key={feature} className="flex items-start gap-2.5 text-sm">
											<HugeiconsIcon
												icon={CheckmarkCircle02Icon}
												strokeWidth={2}
												className="mt-0.5 size-4 shrink-0 text-[var(--brand-royal)]"
												aria-hidden
											/>
											<span className="text-foreground/90">{feature}</span>
										</li>
									))}
								</ul>
								<Link
									href={option.cta.href as Route}
									className={cn(
										buttonVariants({
											size: "lg",
											variant: option.cta.variant === "outline" ? "outline" : "default",
										}),
										"mt-8 h-12 w-full transition-[transform,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:opacity-95 active:scale-[0.99]",
										option.cta.variant === "solid" &&
											"bg-[var(--brand-royal)] hover:bg-[var(--brand-royal)]/90"
									)}
								>
									{option.cta.label}
								</Link>
							</div>
						</MotionEffect>
					))}
				</div>
			</div>
		</section>
	)
}
