"use client"

import type { Route } from "next"
import Link from "next/link"
import {
	ArrowRight01Icon,
	LaptopIcon,
	Location01Icon,
	Tick02Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { brand } from "@/core/brand/brand"
import { buttonVariants } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"
import type { HomeHref } from "@/features/auth/lib/admin-role"
import { startEnotarizationHref } from "@/features/home/lib/landing-cta-urls"
import { MotionEffect } from "@/features/home/ui/motion-effect"

const options = [
	{
		id: "start-online" as const,
		icon: LaptopIcon,
		tone: "blue" as const,
		title: "Remote Electronic Notarization (REN)",
		description: "Notarize from anywhere in the Philippines.",
		features: [
			"Meet your ENP via secure video",
			"Complete identity verification online",
			"Convenient, safe and accessible",
		],
		cta: {
			label: "Start Online ENotarization",
			variant: "solid" as const,
		},
	},
	{
		id: "find-enp" as const,
		icon: Location01Icon,
		tone: "red" as const,
		title: "In-Person Electronic Notarization (IEN)",
		description: "Visit an accredited ENP or partner office.",
		features: [
			"Face-to-face session using secure digital tools",
			"Identity verification and electronic signing",
			"Same legal validity, with a modern experience",
		],
		cta: {
			label: "Find an ENP Near You",
			variant: "outline" as const,
		},
	},
] as const

const toneStyles = {
	blue: {
		card: [
			"border-[var(--brand-royal)]/15",
			"bg-[color-mix(in_srgb,var(--brand-royal)_9%,#ffffff)]",
			"dark:border-[var(--brand-royal)]/35",
			"dark:bg-[color-mix(in_srgb,var(--brand-royal)_22%,var(--brand-midnight-elevated))]",
		].join(" "),
		icon: "text-[var(--brand-navy)] dark:text-[var(--brand-royal-soft)]",
		title: "text-[var(--brand-navy)] dark:text-white",
		body: "text-[var(--brand-navy)]/70 dark:text-white/70",
		feature: "text-[var(--brand-navy)]/85 dark:text-white/85",
		check: "bg-[var(--brand-navy)] text-white dark:bg-[var(--brand-royal)]",
		pixelLight:
			"linear-gradient(to right, color-mix(in srgb, var(--brand-royal) 14%, transparent) 1px, transparent 1px), linear-gradient(to bottom, color-mix(in srgb, var(--brand-royal) 14%, transparent) 1px, transparent 1px)",
		pixelDark:
			"linear-gradient(to right, color-mix(in srgb, var(--brand-royal-soft) 22%, transparent) 1px, transparent 1px), linear-gradient(to bottom, color-mix(in srgb, var(--brand-royal-soft) 22%, transparent) 1px, transparent 1px)",
		cta: [
			"border-transparent bg-[var(--brand-navy)] text-white",
			"hover:bg-[color-mix(in_srgb,var(--brand-navy)_72%,#000000)]",
			"[a]:hover:bg-[color-mix(in_srgb,var(--brand-navy)_72%,#000000)]",
			"dark:bg-[var(--brand-royal)] dark:hover:bg-[color-mix(in_srgb,var(--brand-royal)_72%,#000000)]",
			"dark:[a]:hover:bg-[color-mix(in_srgb,var(--brand-royal)_72%,#000000)]",
		].join(" "),
	},
	red: {
		card: [
			"border-[var(--brand-red)]/15",
			"bg-[color-mix(in_srgb,var(--brand-red)_8%,#ffffff)]",
			"dark:border-[var(--brand-red)]/35",
			"dark:bg-[color-mix(in_srgb,var(--brand-red)_20%,var(--brand-midnight-elevated))]",
		].join(" "),
		icon: "text-[var(--brand-red)] dark:text-[#ff8a8e]",
		title: "text-[var(--brand-navy)] dark:text-white",
		body: "text-[var(--brand-navy)]/70 dark:text-white/70",
		feature: "text-[var(--brand-navy)]/85 dark:text-white/85",
		check: "bg-[var(--brand-navy)] text-white dark:bg-[var(--brand-red)]",
		pixelLight:
			"linear-gradient(to right, color-mix(in srgb, var(--brand-red) 12%, transparent) 1px, transparent 1px), linear-gradient(to bottom, color-mix(in srgb, var(--brand-red) 12%, transparent) 1px, transparent 1px)",
		pixelDark:
			"linear-gradient(to right, color-mix(in srgb, #ff8a8e 20%, transparent) 1px, transparent 1px), linear-gradient(to bottom, color-mix(in srgb, #ff8a8e 20%, transparent) 1px, transparent 1px)",
		cta: [
			"border-transparent bg-[var(--brand-red)] text-white",
			"hover:bg-[color-mix(in_srgb,var(--brand-red)_72%,#000000)]",
			"[a]:hover:bg-[color-mix(in_srgb,var(--brand-red)_72%,#000000)]",
		].join(" "),
	},
} as const

export function NotarizeOptions({
	isLoggedIn = false,
	homeHref = "/dashboard",
}: {
	isLoggedIn?: boolean
	homeHref?: HomeHref
}) {
	return (
		<section
			id="notarize-options"
			className="bg-background relative overflow-x-clip border-t border-[var(--brand-navy)]/8 py-12 sm:py-16 lg:py-20 dark:border-white/8"
			aria-labelledby="notarize-options-title"
		>
			<div className="mx-auto max-w-7xl px-6 min-[1920px]:max-w-[112rem] min-[1920px]:px-28 min-[2560px]:max-w-[min(160rem,92vw)] min-[2560px]:px-32 sm:px-10 lg:px-14 xl:max-w-[88rem] xl:px-20 2xl:max-w-[100rem] 2xl:px-24">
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
						Both options use Supreme Court–aligned electronic notarization workflows on{" "}
						{brand.shortName} by
						{brand.shortName}.
					</p>
				</MotionEffect>

				<div className="mt-12 grid gap-6 lg:grid-cols-2">
					{options.map((option, index) => {
						const tone = toneStyles[option.tone]
						const href =
							option.id === "find-enp" ? "/register" : startEnotarizationHref(isLoggedIn, homeHref)

						return (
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
										"group relative flex h-full min-w-0 flex-col overflow-hidden rounded-2xl border p-5 shadow-sm transition-[transform,box-shadow,background-color,border-color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 hover:shadow-md sm:p-8",
										tone.card
									)}
								>
									{/* Soft pixel grid — light */}
									<div
										aria-hidden
										className="pointer-events-none absolute inset-0 opacity-40 dark:hidden"
										style={{
											backgroundImage: tone.pixelLight,
											backgroundSize: "18px 18px",
											maskImage:
												"radial-gradient(ellipse 90% 80% at 80% 20%, #000 0%, transparent 70%)",
											WebkitMaskImage:
												"radial-gradient(ellipse 90% 80% at 80% 20%, #000 0%, transparent 70%)",
										}}
									/>
									{/* Soft pixel grid — dark */}
									<div
										aria-hidden
										className="pointer-events-none absolute inset-0 hidden opacity-30 dark:block"
										style={{
											backgroundImage: tone.pixelDark,
											backgroundSize: "18px 18px",
											maskImage:
												"radial-gradient(ellipse 90% 80% at 80% 20%, #000 0%, transparent 70%)",
											WebkitMaskImage:
												"radial-gradient(ellipse 90% 80% at 80% 20%, #000 0%, transparent 70%)",
										}}
									/>

									<div className="relative z-10 flex h-full flex-col">
										<span
											className={cn(
												"mb-5 inline-flex size-11 items-center justify-center transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.03]",
												tone.icon
											)}
										>
											<HugeiconsIcon
												icon={option.icon}
												strokeWidth={1.75}
												className="size-8"
												aria-hidden
											/>
										</span>
										<h3
											className={cn("text-lg font-semibold tracking-tight sm:text-xl", tone.title)}
										>
											{option.title}
										</h3>
										<p className={cn("mt-2 text-sm leading-relaxed sm:text-base", tone.body)}>
											{option.description}
										</p>
										<ul className="mt-6 flex-1 space-y-3">
											{option.features.map(feature => (
												<li key={feature} className="flex items-start gap-2.5 text-sm">
													<span
														className={cn(
															"mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full",
															tone.check
														)}
													>
														<HugeiconsIcon
															icon={Tick02Icon}
															strokeWidth={2.5}
															className="size-3"
															aria-hidden
														/>
													</span>
													<span className={cn("leading-snug", tone.feature)}>{feature}</span>
												</li>
											))}
										</ul>
										<Link
											href={href as Route}
											className={cn(
												buttonVariants({ size: "lg" }),
												"mt-8 inline-flex h-12 w-full items-center justify-center gap-2 border transition-[transform,opacity,background-color,border-color,color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:opacity-95 active:scale-[0.99]",
												tone.cta
											)}
										>
											{option.cta.label}
											<HugeiconsIcon
												icon={ArrowRight01Icon}
												strokeWidth={2}
												className="size-4"
												aria-hidden
											/>
										</Link>
									</div>
								</div>
							</MotionEffect>
						)
					})}
				</div>
			</div>
		</section>
	)
}
