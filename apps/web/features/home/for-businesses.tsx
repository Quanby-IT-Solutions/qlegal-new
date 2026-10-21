"use client"

import type { Route } from "next"
import Image from "next/image"
import Link from "next/link"
import {
	ArrowRight01Icon,
	HierarchyIcon,
	Layers01Icon,
	SecurityCheckIcon,
	UserGroupIcon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { brand } from "@/core/brand/brand"
import { buttonVariants } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"
import { exploreBusinessSolutionsHref } from "@/features/home/lib/landing-cta-urls"
import { MotionEffect } from "@/features/home/ui/motion-effect"

const features = [
	{ icon: Layers01Icon, label: "High-volume Transactions" },
	{ icon: UserGroupIcon, label: "Team Workflows" },
	{ icon: SecurityCheckIcon, label: "Secure and Compliant" },
	{ icon: HierarchyIcon, label: "Enterprise Integration" },
] as const

function VerticalTagline({ className }: { className?: string }) {
	return (
		<div className={cn("text-right", className)}>
			<p className="text-base font-bold tracking-[0.14em] text-[var(--brand-navy)] uppercase sm:text-lg dark:text-white">
				Simpler processes.
				<br />
				Greater possibilities.
			</p>
			<span
				aria-hidden
				className="mt-2.5 ml-auto block h-0.5 w-14 rounded-full bg-[var(--brand-red)]"
			/>
		</div>
	)
}

/** Business / enterprise band — not linked from the navbar. */
export function ForBusinesses() {
	return (
		<section
			id="for-businesses"
			className="relative overflow-x-clip border-t border-[var(--brand-navy)]/8 bg-white dark:border-white/8 dark:bg-[var(--brand-midnight)]"
			aria-labelledby="for-businesses-title"
		>
			{/* Full-height right visual — fades in from the left via opacity mask */}
			<div
				aria-hidden
				className="pointer-events-none absolute inset-y-0 right-0 hidden w-[48%] lg:block xl:w-[46%]"
			>
				<div
					className="absolute inset-0 opacity-[0.7] dark:opacity-45"
					style={{
						WebkitMaskImage:
							"linear-gradient(90deg, transparent 0%, rgba(0,0,0,0.35) 18%, rgba(0,0,0,0.85) 42%, #000 62%)",
						maskImage:
							"linear-gradient(90deg, transparent 0%, rgba(0,0,0,0.35) 18%, rgba(0,0,0,0.85) 42%, #000 62%)",
					}}
				>
					<Image
						src="/home/for-businesses-skyline.png"
						alt=""
						fill
						priority={false}
						sizes="48vw"
						className="object-cover object-[center_35%]"
					/>
				</div>
				<div className="absolute top-10 right-[8%] z-[1] xl:top-14 xl:right-[10%]">
					<VerticalTagline />
				</div>
			</div>

			<div className="relative z-10 mx-auto grid max-w-7xl items-center gap-10 px-6 pt-12 pb-0 min-[1920px]:max-w-[112rem] min-[1920px]:px-28 min-[2560px]:max-w-[min(160rem,92vw)] min-[2560px]:px-32 sm:px-10 sm:pt-16 lg:min-h-[36rem] lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] lg:gap-0 lg:px-14 lg:py-20 xl:min-h-[40rem] xl:max-w-[88rem] xl:px-20 2xl:max-w-[100rem] 2xl:px-24">
				<MotionEffect
					inView
					fade
					slide={{ direction: "up", offset: 24 }}
					transition={{ duration: 0.5, ease: "easeOut" }}
					className="relative z-10 lg:pr-8 xl:pr-12"
				>
					<p className="text-xs font-bold tracking-[0.18em] text-[var(--brand-navy)] uppercase sm:text-[0.7rem] dark:text-[var(--brand-royal-soft)]">
						For Businesses
					</p>
					<h2
						id="for-businesses-title"
						className="mt-3 max-w-xl text-3xl font-bold tracking-tight text-[var(--brand-navy)] sm:text-4xl md:text-[2.65rem] md:leading-[1.08] dark:text-white"
					>
						Notarization For A Faster Tomorrow.
					</h2>
					<p className="mt-4 max-w-lg text-base leading-relaxed text-[var(--brand-navy)]/80 sm:text-lg dark:text-white/75">
						From individual documents to high-volume transactions, {brand.name} gives organizations
						a secure digital way to manage notarization.
					</p>

					<ul className="mt-8 grid list-none gap-5 sm:grid-cols-2 lg:grid-cols-4 lg:gap-0">
						{features.map((feature, index) => (
							<li
								key={feature.label}
								className={cn(
									"flex flex-col items-center gap-2 text-center sm:items-start sm:text-left lg:px-3 xl:px-4",
									index > 0 &&
										"lg:border-l lg:border-[var(--brand-navy)]/15 dark:lg:border-white/15"
								)}
							>
								<span className="flex size-9 items-center justify-center text-[var(--brand-navy)] dark:text-[var(--brand-royal-soft)]">
									<HugeiconsIcon
										icon={feature.icon}
										strokeWidth={1.75}
										className="size-7"
										aria-hidden
									/>
								</span>
								<p className="text-sm font-bold tracking-tight text-[var(--brand-navy)] dark:text-white">
									{feature.label}
								</p>
							</li>
						))}
					</ul>

					<Link
						href={exploreBusinessSolutionsHref() as Route}
						className={cn(
							buttonVariants({ variant: "default", size: "lg" }),
							"mx-auto mt-9 flex w-fit bg-[var(--brand-navy)] text-white hover:bg-[var(--brand-navy)]/90 sm:mx-0 dark:bg-[var(--brand-royal)] dark:hover:bg-[var(--brand-royal)]/90"
						)}
					>
						Explore Business Solutions
						<HugeiconsIcon icon={ArrowRight01Icon} strokeWidth={2} className="size-4" aria-hidden />
					</Link>
				</MotionEffect>

				{/* Mobile / tablet visual — full-bleed skyline with soft top fade into content */}
				<MotionEffect
					inView
					fade
					slide={{ direction: "up", offset: 22 }}
					delay={0.08}
					transition={{ duration: 0.5, ease: "easeOut" }}
					className="relative -mx-6 min-h-[22rem] w-[calc(100%+3rem)] overflow-hidden sm:-mx-10 sm:min-h-[26rem] sm:w-[calc(100%+5rem)] lg:hidden"
				>
					<div
						className="absolute inset-0 opacity-80 dark:opacity-55"
						style={{
							WebkitMaskImage:
								"linear-gradient(180deg, transparent 0%, rgba(0,0,0,0.35) 12%, rgba(0,0,0,0.85) 32%, #000 48%)",
							maskImage:
								"linear-gradient(180deg, transparent 0%, rgba(0,0,0,0.35) 12%, rgba(0,0,0,0.85) 32%, #000 48%)",
						}}
					>
						<Image
							src="/home/for-businesses-skyline.png"
							alt="Glass skyscrapers against a bright sky"
							fill
							priority={false}
							sizes="100vw"
							className="object-cover object-[center_35%]"
						/>
					</div>
					<div className="absolute top-6 right-5 z-[1] sm:top-8 sm:right-8">
						<VerticalTagline />
					</div>
				</MotionEffect>

				<div className="hidden lg:block" aria-hidden />
			</div>
		</section>
	)
}
