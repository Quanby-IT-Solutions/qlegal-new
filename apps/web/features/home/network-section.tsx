"use client"

import type { Route } from "next"
import Image from "next/image"
import Link from "next/link"
import {
	ArrowRight01Icon,
	Building03Icon,
	Coins01Icon,
	ThumbsUpIcon,
	UserGroupIcon,
	UserIcon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { buttonVariants } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"
import { ConnectedPhilippinesAccent } from "@/features/home/connected-philippines-accent"
import { landingCardHoverClassName } from "@/features/home/lib/landing-card-styles"
import { NotarioPhLogo } from "@/features/home/notarioph-logo"
import { MotionEffect } from "@/features/home/ui/motion-effect"

const networkNodes = [
	{
		icon: UserIcon,
		title: "Consumers",
		subtitle: "Individuals and families",
	},
	{
		icon: null,
		title: "NotarioPH by QLegal",
		subtitle: "Trusted Digital Notarization Platform",
		isBrand: true,
	},
	{
		icon: UserGroupIcon,
		title: "Electronic Notary Publics (ENPs)",
		subtitle: "Commissioned and verified professionals",
	},
	{
		icon: Building03Icon,
		title: "Law Firms • Banks • Real Estate • Government",
		subtitle: "A more connected legal ecosystem",
	},
] as const

export function NetworkSection() {
	return (
		<section
			id="network"
			className="relative overflow-x-clip border-y border-[var(--brand-royal)]/15 py-12 sm:py-16 lg:py-24 dark:border-[var(--brand-royal)]/25"
			aria-labelledby="network-title"
		>
			{/* Cityscape background — light wash keeps cards readable */}
			<div className="pointer-events-none absolute inset-0" aria-hidden>
				<Image
					src="/home/network-section-cityscape.png"
					alt=""
					fill
					priority={false}
					sizes="100vw"
					className="object-cover object-[center_35%] dark:hidden"
				/>
				{/* Soft blue veil over the photo */}
				<div className="absolute inset-0 bg-[linear-gradient(180deg,color-mix(in_srgb,var(--brand-royal)_12%,#ffffff)_0%,color-mix(in_srgb,#e8eef8_72%,transparent)_42%,color-mix(in_srgb,#f4f7fc_88%,transparent)_100%)] dark:hidden" />
				{/* Dark theme: keep midnight wash (photo reads poorly on dark) */}
				<div className="absolute inset-0 hidden bg-[linear-gradient(165deg,color-mix(in_srgb,var(--brand-royal)_28%,var(--brand-midnight))_0%,var(--brand-midnight-muted)_40%,color-mix(in_srgb,var(--brand-royal)_22%,var(--brand-midnight-elevated))_72%,var(--brand-midnight)_100%)] dark:block" />
			</div>

			<div className="relative z-10 mx-auto max-w-7xl xl:max-w-[88rem] 2xl:max-w-[100rem] min-[1920px]:max-w-[112rem] min-[2560px]:max-w-[min(160rem,92vw)] px-6 sm:px-10 lg:px-14 xl:px-20 2xl:px-24 min-[1920px]:px-28 min-[2560px]:px-32">
				{/*
				  Header grid keeps the script accent in its own column on xl+
				  so it never overlaps the centered title/description.
				*/}
				<div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,40rem)_minmax(0,1fr)] xl:gap-4">
					<div className="hidden xl:block" aria-hidden />
					<MotionEffect
						inView
						fade
						slide={{ direction: "up", offset: 24 }}
						transition={{ duration: 0.5, ease: "easeOut" }}
						className="mx-auto w-full max-w-3xl text-center xl:mx-0"
					>
						<h2
							id="network-title"
							className="text-2xl font-bold tracking-tight text-[var(--brand-navy)] sm:text-3xl md:text-4xl dark:text-white"
						>
							One Network. One Trusted Experience.
						</h2>
						<p className="text-muted-foreground mt-3 text-base leading-relaxed sm:text-lg">
							NotarioPH by QLegal connects the people who need notarization with the ENPs and institutions that
							deliver it under one secure, Supreme Court–aligned platform.
						</p>
					</MotionEffect>
					<div className="flex justify-center xl:justify-end xl:pt-2">
						<ConnectedPhilippinesAccent />
					</div>
				</div>

				<ol className="mt-12 grid gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-4 lg:gap-6">
					{networkNodes.map((node, index) => (
						<li key={node.title} className="relative min-w-0">
							{index < networkNodes.length - 1 ? (
								<span
									className="pointer-events-none absolute top-1/2 left-full z-20 hidden h-0.5 w-6 -translate-y-1/2 lg:block"
									aria-hidden
								>
									<span className="absolute inset-y-0 left-0 right-2 my-auto h-0.5 rounded-full bg-[var(--brand-royal)] dark:bg-[var(--brand-royal-soft)]" />
									<span className="absolute top-1/2 right-0 size-0 -translate-y-1/2 border-y-[7px] border-l-[11px] border-y-transparent border-l-[var(--brand-royal)] dark:border-l-[var(--brand-royal-soft)]" />
								</span>
							) : null}

							<MotionEffect
								inView
								fade
								slide={{ direction: "up", offset: 22 }}
								delay={index * 0.05}
								transition={{ duration: 0.45, ease: "easeOut" }}
								className="h-full"
							>
								<div
									className={cn(
										"group border-border/60 bg-background flex h-full w-full flex-col items-center rounded-2xl border px-4 py-5 text-center sm:px-5 sm:py-6",
										landingCardHoverClassName
									)}
								>
									{"isBrand" in node && node.isBrand ? (
										<div className="mb-2 aspect-square w-[7.5rem] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.03] sm:mb-3 sm:w-[8.75rem]">
											<NotarioPhLogo
												href={null}
												size="lg"
												variant="orbit"
												className="size-full"
											/>
										</div>
									) : (
										<span className="mb-2 flex aspect-square w-[7.5rem] items-center justify-center text-[var(--brand-royal)] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.03] sm:mb-3 sm:w-[8.75rem]">
											{node.icon ? (
												<HugeiconsIcon
													icon={node.icon}
													strokeWidth={1.75}
													className="size-12 sm:size-14"
													aria-hidden
												/>
											) : null}
										</span>
									)}
									{"isBrand" in node && node.isBrand ? (
										<span className="sr-only">{node.title}</span>
									) : (
										<h3 className="text-base font-bold tracking-tight text-[var(--brand-navy)] sm:text-lg dark:text-white">
											{node.title}
										</h3>
									)}
									<p
										className={cn(
											"mt-1 leading-relaxed",
											"isBrand" in node && node.isBrand
												? "text-sm font-medium text-[var(--brand-navy)]/80 dark:text-white/80"
												: "text-muted-foreground text-xs sm:text-sm"
										)}
									>
										{node.subtitle}
									</p>
								</div>
							</MotionEffect>
						</li>
					))}
				</ol>

				<div className="mt-10 grid gap-4 lg:grid-cols-2 lg:gap-5">
					<MotionEffect
						inView
						fade
						slide={{ direction: "up", offset: 22 }}
						transition={{ duration: 0.45, ease: "easeOut" }}
						className="h-full"
					>
						<div
							className={cn(
								"group flex h-full items-start gap-4 rounded-xl border border-[var(--brand-royal)]/10 bg-white p-6 shadow-[0_10px_30px_-12px_rgba(2,26,74,0.18)] sm:gap-5 sm:p-7",
								"dark:border-white/10 dark:bg-[var(--brand-midnight-elevated)] dark:shadow-none",
								landingCardHoverClassName
							)}
						>
							<span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-[var(--brand-royal)]/10 text-[var(--brand-navy)] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.03] sm:size-14 dark:text-[var(--brand-royal-soft)]">
								<HugeiconsIcon
									icon={Coins01Icon}
									strokeWidth={1.75}
									className="size-6 sm:size-7"
									aria-hidden
								/>
							</span>
							<div className="min-w-0 flex-1">
								<h3 className="text-lg font-bold tracking-tight text-[var(--brand-navy)] dark:text-white">
									Transparent and Fair Fees
								</h3>
								<p className="text-muted-foreground mt-2 text-sm leading-relaxed">
									Notarial fees are set in accordance with Supreme Court rules. You can view an
									estimate before you start.
								</p>
								<Link
									href={"/#faqs" as Route}
									className={cn(
										buttonVariants({ variant: "outline", size: "sm" }),
										"mt-4 inline-flex border-[var(--brand-navy)]/30 bg-white text-[var(--brand-navy)] hover:bg-[var(--brand-royal)]/5 dark:border-white/25 dark:bg-transparent dark:text-white"
									)}
								>
									See Estimated Fees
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

					<MotionEffect
						inView
						fade
						slide={{ direction: "up", offset: 22 }}
						delay={0.06}
						transition={{ duration: 0.45, ease: "easeOut" }}
						className="h-full"
					>
						<div
							className={cn(
								"group flex h-full items-start gap-4 rounded-xl border border-[var(--brand-royal)]/10 bg-white p-6 shadow-[0_10px_30px_-12px_rgba(2,26,74,0.18)] sm:gap-5 sm:p-7",
								"dark:border-white/10 dark:bg-[var(--brand-midnight-elevated)] dark:shadow-none",
								landingCardHoverClassName
							)}
						>
							<span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-[var(--brand-royal)]/10 text-[var(--brand-navy)] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.03] sm:size-14 dark:text-[var(--brand-royal-soft)]">
								<HugeiconsIcon
									icon={ThumbsUpIcon}
									strokeWidth={1.75}
									className="size-6 sm:size-7"
									aria-hidden
								/>
							</span>
							<div className="min-w-0 flex-1">
								<h3 className="text-lg font-bold tracking-tight text-[var(--brand-navy)] dark:text-white">
									A More Accessible Legal Service
								</h3>
								<p className="text-muted-foreground mt-2 text-sm leading-relaxed">
									Save time. Reduce travel costs. Get the same legal validity with the convenience of
									a digital experience.
								</p>
							</div>
						</div>
					</MotionEffect>
				</div>
			</div>
		</section>
	)
}
