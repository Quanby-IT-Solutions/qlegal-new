"use client"

import type { Route } from "next"
import Link from "next/link"
import {
	ArrowRight01Icon,
	Briefcase01Icon,
	Building03Icon,
	UserIcon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { buttonVariants } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"
import { MotionEffect } from "@/features/home/ui/motion-effect"

const paths = [
	{
		icon: UserIcon,
		title: "I need a document notarized",
		description: "For individuals who need documents notarized securely and conveniently.",
		cta: "Start ENotarization",
		href: "/book-appointments" as Route,
		tone: "blue" as const,
		ctaVariant: "solid" as const,
	},
	{
		icon: Briefcase01Icon,
		title: "I'm an Electronic Notary Public / Lawyer",
		description: "Take your notarial practice online and connect with clients through NotarioPH by QLegal.",
		cta: "Explore for ENPs",
		href: "/enp-commission-application" as Route,
		tone: "rose" as const,
		ctaVariant: "outline" as const,
	},
	{
		icon: Building03Icon,
		title: "I represent a business",
		description:
			"A secure, scalable electronic notarization solution for organizations and high-volume transactions.",
		cta: "Explore Business Solutions",
		href: "/register/business" as Route,
		tone: "blue" as const,
		ctaVariant: "outline" as const,
	},
] as const

const toneClassName = {
	blue: "bg-[color-mix(in_srgb,var(--brand-royal)_8%,#ffffff)] dark:bg-[color-mix(in_srgb,var(--brand-royal)_18%,var(--brand-midnight-elevated))]",
	rose: "bg-[color-mix(in_srgb,var(--brand-red)_7%,#ffffff)] dark:bg-[color-mix(in_srgb,var(--brand-red)_16%,var(--brand-midnight-elevated))]",
} as const

export function HelpPaths() {
	return (
		<section
			id="help-paths"
			className="border-t border-[var(--brand-navy)]/8 py-12 sm:py-16 lg:py-20 dark:border-white/8"
			aria-labelledby="help-paths-title"
		>
			<div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
				<MotionEffect
					inView
					fade
					slide={{ direction: "up", offset: 24 }}
					transition={{ duration: 0.5, ease: "easeOut" }}
					className="mx-auto max-w-3xl text-center"
				>
					<h2
						id="help-paths-title"
						className="text-2xl font-bold tracking-tight text-[var(--brand-navy)] sm:text-3xl md:text-4xl dark:text-white"
					>
						How Can NotarioPH by QLegal Help You?
					</h2>
					<p className="mt-3 text-base font-medium text-[var(--brand-navy)]/80 sm:text-lg dark:text-white/75">
						Choose your path and get started.
					</p>
				</MotionEffect>

				<ul className="mt-10 grid list-none gap-4 sm:mt-12 sm:gap-5 md:grid-cols-3">
					{paths.map((path, index) => (
						<li key={path.title}>
							<MotionEffect
								inView
								fade
								slide={{ direction: "up", offset: 22 }}
								delay={index * 0.06}
								transition={{ duration: 0.45, ease: "easeOut" }}
								className="h-full"
							>
								<article
									className={cn(
										"flex h-full flex-col items-center rounded-2xl px-5 py-8 text-center sm:px-6 sm:py-9",
										toneClassName[path.tone]
									)}
								>
									<span className="flex size-14 items-center justify-center rounded-full bg-[var(--brand-navy)] text-white shadow-sm dark:bg-[var(--brand-royal)]">
										<HugeiconsIcon
											icon={path.icon}
											strokeWidth={1.75}
											className="size-7"
											aria-hidden
										/>
									</span>
									<h3 className="mt-5 text-sm font-bold tracking-wide text-[var(--brand-navy)] uppercase sm:text-[0.95rem] dark:text-white">
										{path.title}
									</h3>
									<p className="mt-3 text-sm leading-relaxed text-[var(--brand-navy)]/75 dark:text-white/70">
										{path.description}
									</p>
									<Link
										href={path.href}
										className={cn(
											buttonVariants({
												variant: path.ctaVariant === "solid" ? "default" : "outline",
												size: "default",
											}),
											"mt-auto w-full max-w-xs justify-center",
											path.ctaVariant === "solid"
												? "mt-8 bg-[var(--brand-navy)] text-white hover:bg-[var(--brand-navy)]/90 dark:bg-[var(--brand-royal)] dark:hover:bg-[var(--brand-royal)]/90"
												: "mt-8 border-[var(--brand-navy)]/30 bg-white text-[var(--brand-navy)] hover:bg-white/90 dark:border-white/25 dark:bg-transparent dark:text-white dark:hover:bg-white/5"
										)}
									>
										{path.cta}
										<HugeiconsIcon
											icon={ArrowRight01Icon}
											strokeWidth={2}
											className="size-4"
											aria-hidden
										/>
									</Link>
								</article>
							</MotionEffect>
						</li>
					))}
				</ul>
			</div>
		</section>
	)
}
