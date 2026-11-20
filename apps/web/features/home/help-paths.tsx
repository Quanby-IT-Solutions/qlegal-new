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

import { brand, isNotarioPh } from "@/core/brand/brand"
import { buttonVariants } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"
import type { HomeHref } from "@/features/auth/lib/admin-role"
import { EnpCampaignShowcase } from "@/features/home/enp-campaign-showcase"
import {
	exploreBusinessSolutionsHref,
	exploreForEnpsHref,
	startEnotarizationHref,
} from "@/features/home/lib/landing-cta-urls"
import { QuanbyLegalAttribution } from "@/features/home/quanby-legal-attribution"
import { MotionEffect } from "@/features/home/ui/motion-effect"

const paths = [
	{
		id: "start-enotarization" as const,
		icon: UserIcon,
		title: "I need a document notarized",
		description: "For individuals who need documents notarized securely and conveniently.",
		cta: "Start eNotarization",
		tone: "blue" as const,
		ctaVariant: "solid" as const,
	},
	{
		id: "explore-enps" as const,
		icon: Briefcase01Icon,
		title: "I'm a lawyer or Electronic Notary Public",
		description: `Take your notarial practice online and connect with clients through ${brand.name}.`,
		cta: "Explore for ENPs",
		tone: "rose" as const,
		ctaVariant: "outline" as const,
	},
	{
		id: "explore-business" as const,
		icon: Building03Icon,
		title: "I represent a business",
		description:
			"A secure, scalable electronic notarization solution for organizations and high-volume transactions.",
		cta: "Explore Business Solutions",
		tone: "blue" as const,
		ctaVariant: "outline" as const,
	},
] as const

const toneClassName = {
	blue: "bg-[color-mix(in_srgb,var(--brand-royal)_8%,#ffffff)] dark:bg-[color-mix(in_srgb,var(--brand-royal)_18%,var(--brand-midnight-elevated))]",
	rose: "bg-[color-mix(in_srgb,var(--brand-red)_7%,#ffffff)] dark:bg-[color-mix(in_srgb,var(--brand-red)_16%,var(--brand-midnight-elevated))]",
} as const

export function HelpPaths(_props: { isLoggedIn?: boolean; homeHref?: HomeHref }) {
	if (isNotarioPh) return <EnpCampaignShowcase />

	return (
		<section
			id="help-paths"
			className="border-t border-[var(--brand-navy)]/8 py-12 sm:py-16 lg:py-20 dark:border-white/8"
			aria-labelledby="help-paths-title"
		>
			<div className="mx-auto max-w-7xl px-6 min-[1920px]:max-w-[112rem] min-[1920px]:px-28 min-[2560px]:max-w-[min(160rem,92vw)] min-[2560px]:px-32 sm:px-10 lg:px-14 xl:max-w-[88rem] xl:px-20 2xl:max-w-[100rem] 2xl:px-24">
				<MotionEffect
					inView
					fade
					slide={{ direction: "up", offset: 24 }}
					transition={{ duration: 0.5, ease: "easeOut" }}
					className="mx-auto max-w-3xl text-center"
				>
					<h2
						id="help-paths-title"
						className="flex flex-col items-center gap-2 text-2xl font-bold tracking-tight text-[var(--brand-navy)] sm:flex-row sm:flex-wrap sm:justify-center sm:gap-x-3 sm:gap-y-2 sm:text-3xl md:text-4xl dark:text-white"
					>
						<span>How Can {brand.shortName}</span>
						<QuanbyLegalAttribution className="h-10 w-auto sm:h-11 md:h-12" />
						<span>Help You?</span>
					</h2>
					<p className="mt-3 text-base font-medium text-[var(--brand-navy)]/80 sm:text-lg dark:text-white/75">
						Choose your path and get started.
					</p>
				</MotionEffect>

				<ul className="mt-10 grid list-none items-stretch gap-4 sm:mt-12 sm:gap-5 xl:grid-cols-3">
					{paths.map((path, index) => {
						const href = (
							path.id === "start-enotarization"
								? startEnotarizationHref()
								: path.id === "explore-business"
									? exploreBusinessSolutionsHref()
									: exploreForEnpsHref()
						) as Route

						return (
							<li key={path.title} className="h-full min-h-0">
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
										<span className="flex size-14 shrink-0 items-center justify-center rounded-full bg-[var(--brand-navy)] text-white shadow-sm dark:bg-[var(--brand-royal)]">
											<HugeiconsIcon
												icon={path.icon}
												strokeWidth={1.75}
												className="size-7"
												aria-hidden
											/>
										</span>
										<h3 className="mt-5 min-h-[2.5lh] text-sm font-bold tracking-wide text-[var(--brand-navy)] uppercase sm:text-[0.95rem] dark:text-white">
											{path.title}
										</h3>
										<p className="mt-3 min-h-[3.5lh] flex-1 text-sm leading-relaxed text-[var(--brand-navy)]/75 dark:text-white/70">
											{path.description}
										</p>
										<div className="mt-auto w-full max-w-xs pt-4">
											<Link
												href={href}
												className={cn(
													buttonVariants({
														variant: path.ctaVariant === "solid" ? "default" : "outline",
														size: "lg",
													}),
													"h-auto min-h-12 w-full justify-center gap-2 px-5 py-3 text-base font-semibold whitespace-normal sm:min-h-14 sm:text-[1.05rem]",
													path.ctaVariant === "solid"
														? "bg-[var(--brand-navy)] text-white hover:bg-[var(--brand-navy)]/90 dark:bg-[var(--brand-royal)] dark:hover:bg-[var(--brand-royal)]/90"
														: "border-[var(--brand-navy)]/30 bg-white text-[var(--brand-navy)] hover:bg-white/90 dark:border-white/25 dark:bg-transparent dark:text-white dark:hover:bg-white/5"
												)}
											>
												<span className="min-w-0">{path.cta}</span>
												<HugeiconsIcon
													icon={ArrowRight01Icon}
													strokeWidth={2}
													className="size-5"
													aria-hidden
												/>
											</Link>
										</div>
									</article>
								</MotionEffect>
							</li>
						)
					})}
				</ul>
			</div>
		</section>
	)
}
