"use client"

import type { Route } from "next"
import Link from "next/link"
import {
	Building03Icon,
	CheckmarkCircle02Icon,
	UserGroupIcon,
	UserIcon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { buttonVariants } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"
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
		title: "NotarioPH",
		subtitle: "The trusted platform",
		isBrand: true,
	},
	{
		icon: UserGroupIcon,
		title: "Electronic Notary Publics",
		subtitle: "Verified ENPs nationwide",
	},
	{
		icon: Building03Icon,
		title: "Institutions",
		subtitle: "Law firms, banks, real estate & government",
	},
] as const

export function NetworkSection() {
	return (
		<section
			id="network"
			className="relative overflow-x-clip border-y border-[var(--brand-royal)]/15 py-12 sm:py-16 lg:py-24 dark:border-[var(--brand-royal)]/25"
			aria-labelledby="network-title"
		>
			{/* Bluish wash — light: soft sky→royal; dark: midnight→royal (same geometry) */}
			<div
				aria-hidden
				className="pointer-events-none absolute inset-0 bg-[linear-gradient(165deg,color-mix(in_srgb,var(--brand-royal)_10%,#f4f7fc)_0%,#e8eef8_38%,color-mix(in_srgb,var(--brand-royal)_14%,#ffffff)_72%,#eef3fa_100%)] dark:bg-[linear-gradient(165deg,color-mix(in_srgb,var(--brand-royal)_28%,var(--brand-midnight))_0%,var(--brand-midnight-muted)_40%,color-mix(in_srgb,var(--brand-royal)_22%,var(--brand-midnight-elevated))_72%,var(--brand-midnight)_100%)]"
			/>
			<div
				aria-hidden
				className="pointer-events-none absolute inset-x-0 top-0 h-40 bg-[radial-gradient(ellipse_at_top,color-mix(in_srgb,var(--brand-royal-soft)_28%,transparent),transparent_70%)] opacity-80 dark:opacity-50"
			/>

			<div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
				<MotionEffect
					inView
					fade
					slide={{ direction: "up", offset: 24 }}
					transition={{ duration: 0.5, ease: "easeOut" }}
					className="mx-auto max-w-3xl text-center"
				>
					<h2
						id="network-title"
						className="text-2xl font-bold tracking-tight text-[var(--brand-navy)] sm:text-3xl md:text-4xl dark:text-white"
					>
						One Network. One Trusted Experience.
					</h2>
					<p className="text-muted-foreground mt-3 text-base leading-relaxed sm:text-lg">
						NotarioPH connects the people who need notarization with the ENPs and institutions that
						deliver it under one secure, Supreme Court–aligned platform.
					</p>
				</MotionEffect>

				<ol className="mt-12 grid gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-4 lg:gap-6">
					{networkNodes.map((node, index) => (
						<li key={node.title} className="relative min-w-0">
							{index < networkNodes.length - 1 ? (
								<span
									className="pointer-events-none absolute top-1/2 -right-3 z-10 hidden size-0 -translate-y-1/2 border-y-[5px] border-l-[8px] border-y-transparent border-l-[var(--brand-royal)]/45 lg:block xl:-right-3.5"
									aria-hidden
								/>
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
										<div className="mb-3 flex items-center justify-center px-2 py-1 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.03]">
											<NotarioPhLogo href={null} size="sm" variant="header" />
										</div>
									) : (
										<span className="mb-3 flex size-11 items-center justify-center rounded-full bg-[var(--brand-royal)]/10 text-[var(--brand-royal)] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.03]">
											{node.icon ? (
												<HugeiconsIcon
													icon={node.icon}
													strokeWidth={2}
													className="size-5"
													aria-hidden
												/>
											) : null}
										</span>
									)}
									<h3 className="text-sm font-semibold tracking-tight text-[var(--brand-navy)] dark:text-white">
										{node.title}
									</h3>
									<p className="text-muted-foreground mt-1 text-xs leading-relaxed">{node.subtitle}</p>
								</div>
							</MotionEffect>
						</li>
					))}
				</ol>

				<div className="mt-10 grid gap-4 lg:grid-cols-2">
					<MotionEffect
						inView
						fade
						slide={{ direction: "up", offset: 22 }}
						transition={{ duration: 0.45, ease: "easeOut" }}
						className="h-full"
					>
						<div
							className={cn(
								"border-border/60 bg-background flex h-full flex-col gap-4 rounded-2xl border p-5 sm:flex-row sm:items-center sm:justify-between sm:p-7",
								landingCardHoverClassName
							)}
						>
							<div className="min-w-0">
								<h3 className="text-lg font-semibold tracking-tight text-[var(--brand-navy)] dark:text-white">
									Transparent and Fair Fees
								</h3>
								<p className="text-muted-foreground mt-2 text-sm leading-relaxed">
									See clear estimates before you book, with no hidden notarial fees.
								</p>
							</div>
							<Link
								href={"/#faqs" as Route}
								className={cn(
									buttonVariants({ size: "default" }),
									"w-full shrink-0 bg-[var(--brand-royal)] transition-opacity hover:bg-[var(--brand-royal)]/90 hover:opacity-95 sm:w-auto"
								)}
							>
								See Estimated Fees
							</Link>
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
								"group border-border/60 bg-background flex h-full flex-col gap-4 rounded-2xl border p-5 sm:p-7",
								landingCardHoverClassName
							)}
						>
							<div className="flex min-w-0 gap-3">
								<span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full bg-[var(--brand-royal)]/10 text-[var(--brand-royal)] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.03]">
									<HugeiconsIcon icon={CheckmarkCircle02Icon} strokeWidth={2} className="size-5" />
								</span>
								<div className="min-w-0">
									<h3 className="text-lg font-semibold tracking-tight text-[var(--brand-navy)] dark:text-white">
										A More Accessible Legal Service
									</h3>
									<p className="text-muted-foreground mt-2 text-sm leading-relaxed">
										Electronic notarization that works for every region of the Philippines.
									</p>
								</div>
							</div>
						</div>
					</MotionEffect>
				</div>
			</div>
		</section>
	)
}
