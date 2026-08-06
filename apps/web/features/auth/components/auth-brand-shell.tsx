"use client"

import * as React from "react"
import type { Route } from "next"
import Image from "next/image"
import Link from "next/link"
import { motion, useReducedMotion } from "motion/react"

import { ThemeSwitcher } from "@/core/components/mode-toggle"
import { cn } from "@/core/lib/utils"
import { BrandWave } from "@/features/home/brand-wave"
import { PoweredByQuanby } from "@/features/home/powered-by-quanby"

const AUTH_HOME_HREF = "/" as Route
const NOTARIOPH_DARK = "/notarioph-logo.png?v=18"

const BRAND_PILLARS = [
	{
		label: "Digital",
		title: "Modern notarization without boundaries.",
		body: "NotarioPH transforms traditional notarization into a seamless digital experience—making it easy to send, review, and notarize documents online, anytime, anywhere.",
	},
	{
		label: "Secure",
		title: "Protection in every transaction.",
		body: "Every document is handled with care and confidentiality through secure digital workflows and legally compliant processes.",
	},
	{
		label: "Trusted",
		title: "Built on legal integrity.",
		body: "NotarioPH combines the authority of commissioned notaries with technology you can rely on—delivering notarizations that are valid, binding, and trusted.",
	},
] as const

interface AuthBrandShellProps {
	children: React.ReactNode
	footer?: React.ReactNode
	desktopAlign?: "start" | "center"
}

const fadeUp = {
	hidden: { opacity: 0, y: 14 },
	visible: {
		opacity: 1,
		y: 0,
		transition: { duration: 0.35, ease: "easeOut" as const },
	},
}

const fadeRight = {
	hidden: { opacity: 0, x: 16 },
	visible: {
		opacity: 1,
		x: 0,
		transition: { duration: 0.4, ease: "easeOut" as const },
	},
}

const stagger = {
	hidden: {},
	visible: { transition: { staggerChildren: 0.06, delayChildren: 0.04 } },
}

function BrandBackdrop() {
	return (
		<>
			<div
				className="pointer-events-none absolute inset-0"
				style={{
					background: "linear-gradient(135deg, #021a4a 0%, #032d7a 42%, #0346b4 72%, #5b8dff 100%)",
				}}
			/>
			<div
				aria-hidden="true"
				className="pointer-events-none absolute inset-0 opacity-[0.12]"
				style={{
					backgroundImage:
						"linear-gradient(to right, rgba(255,255,255,0.35) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.35) 1px, transparent 1px)",
					backgroundSize: "28px 28px",
				}}
			/>
			<div
				aria-hidden="true"
				className="pointer-events-none absolute inset-0 opacity-[0.15] mix-blend-overlay"
				style={{
					backgroundImage:
						"url(\"data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E\")",
				}}
			/>
			<div
				aria-hidden="true"
				className="pointer-events-none absolute -top-24 left-[15%] size-[20rem] rounded-full bg-[#eef1f6]/10 blur-[100px] sm:size-[28rem]"
			/>
			{/* Soft lift so the wave reads as a shoreline under the pillars, not a hard cut */}
			<div
				aria-hidden="true"
				className="pointer-events-none absolute inset-x-0 bottom-0 h-[min(20vh,150px)] bg-linear-to-t from-[#010d28]/45 to-transparent sm:h-[min(28vh,220px)] sm:from-[#010d28]/50 lg:h-[min(36vh,280px)] lg:from-[#010d28]/55"
			/>
			{/*
			 * Brand wave: grounds the auth canvas (same language as landing) and
			 * lifts pixels toward the Digital / Secure / Trusted pillars —
			 * workflow flowing into trust, without competing with the form card.
			 */}
			<BrandWave
				tone="onDark"
				idPrefix="auth-wave"
				className="h-[min(14vh,105px)] opacity-80 sm:h-[min(18vh,140px)] sm:opacity-85 lg:h-[min(22vh,180px)] lg:opacity-90"
			/>
		</>
	)
}

function BrandAside({ reduceMotion }: { reduceMotion: boolean | null }) {
	const motionProps = reduceMotion
		? { initial: false as const, animate: undefined }
		: { initial: "hidden" as const, animate: "visible" as const }

	return (
		<motion.aside
			className="relative z-10 flex w-full max-w-xl min-w-0 flex-col justify-center"
			variants={reduceMotion ? undefined : stagger}
			{...motionProps}
		>
			<motion.div
				variants={reduceMotion ? undefined : fadeRight}
				className="flex flex-col gap-2.5 [@media(max-height:700px)]:gap-2 [@media(min-height:740px)]:gap-4"
			>
				<PoweredByQuanby tone="onDark" />

				<div className="space-y-1.5 [@media(min-height:740px)]:space-y-2">
					<h2 className="text-xl leading-tight font-bold tracking-tight text-white lg:text-3xl xl:text-4xl [@media(max-height:700px)]:text-lg">
						Electronic notarization for the Philippines
					</h2>
					<p className="text-sm leading-relaxed text-white/75 lg:text-base xl:text-lg [@media(max-height:700px)]:text-xs">
						Court-compliant workflows for attorneys, ENPs, and clients.
					</p>
				</div>
			</motion.div>

			<motion.div
				variants={reduceMotion ? undefined : fadeRight}
				className="mt-5 grid grid-cols-1 gap-4 border-t border-white/20 pt-5 sm:grid-cols-3 sm:gap-0 sm:divide-x sm:divide-white/20 [@media(max-height:700px)]:mt-3 [@media(max-height:700px)]:gap-3 [@media(max-height:700px)]:pt-3 [@media(min-height:740px)]:mt-7 [@media(min-height:740px)]:pt-6"
			>
				{BRAND_PILLARS.map(pillar => (
					<div key={pillar.label} className="sm:px-3 first:sm:pl-0 last:sm:pr-0">
						<p className="text-[0.65rem] font-semibold tracking-[0.18em] text-white/90 uppercase lg:text-xs">
							{pillar.label}
						</p>
						<div className="mt-1.5 h-px w-8 bg-[#d71920]" aria-hidden />
						<p className="mt-2 text-sm leading-snug font-semibold text-white lg:text-[0.95rem]">
							{pillar.title}
						</p>
						<p className="mt-1.5 text-xs leading-relaxed text-white/70 lg:text-[0.8rem]">
							{pillar.body}
						</p>
					</div>
				))}
			</motion.div>
		</motion.aside>
	)
}

export function AuthBrandShell({ children, footer }: AuthBrandShellProps) {
	const shouldReduceMotion = useReducedMotion()
	const motionProps = shouldReduceMotion
		? { initial: false as const, animate: undefined }
		: { initial: "hidden" as const, animate: "visible" as const }

	return (
		<div className="fixed inset-0 z-0 flex w-full flex-col overflow-hidden">
			<BrandBackdrop />

			<div className="absolute top-2.5 right-2.5 z-30 sm:top-4 sm:right-4">
				<ThemeSwitcher className="border-white/15 bg-white/10 text-white shadow-lg backdrop-blur-md hover:bg-white/20 hover:text-white" />
			</div>

			<div className="relative z-10 flex min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain">
				{/*
				 * Phone + tablet portrait: stacked form.
				 * Tablet landscape + desktop (lg+ / ≥1024px): two columns.
				 * Short viewports tighten spacing so content stays usable.
				 */}
				<div
					className={cn(
						"mx-auto flex min-h-full w-full max-w-5xl items-center justify-center",
						"flex-col gap-4 px-4 py-4 pb-16",
						"sm:gap-5 sm:px-6 sm:py-5 sm:pb-22",
						"max-lg:max-w-lg max-lg:portrait:py-6 max-lg:portrait:pb-22",
						"lg:grid lg:max-w-5xl lg:grid-cols-2 lg:items-center lg:gap-12 lg:px-10 lg:pb-28",
						"xl:max-w-6xl xl:gap-14",
						"lg:landscape:gap-8 lg:landscape:py-4 lg:landscape:pb-24",
						"[@media(max-height:700px)]:gap-3 [@media(max-height:700px)]:py-3 [@media(max-height:700px)]:pb-14"
					)}
				>
					{/* Form card — right-aligned in left column so the pair sits centered */}
					<motion.div
						className={cn("mx-auto w-full max-w-md min-w-0", "lg:mx-0 lg:justify-self-end")}
						variants={shouldReduceMotion ? undefined : stagger}
						{...motionProps}
					>
						<motion.div
							variants={shouldReduceMotion ? undefined : fadeUp}
							className={cn(
								"relative rounded-2xl border border-white/25 bg-white shadow-[0_24px_70px_-20px_rgba(2,26,74,0.55)]",
								"dark:border-white/10 dark:bg-[#0a1a3d]/95 dark:shadow-[0_24px_70px_-20px_rgba(0,0,0,0.65)]"
							)}
						>
							<div className="flex flex-col gap-3 p-4 sm:gap-4 sm:p-5 [@media(max-height:700px)]:gap-2.5 [@media(max-height:700px)]:p-3.5 [@media(min-height:740px)]:sm:p-6">
								<div className="flex items-center gap-2.5">
									<Link
										href={AUTH_HOME_HREF}
										aria-label="NotarioPH home"
										className="inline-flex items-center"
									>
										<Image
											src="/notarioph-logo-light.png?v=18"
											alt="NotarioPH"
											width={180}
											height={68}
											priority
											unoptimized
											className="h-10 w-auto object-contain sm:h-11 dark:hidden"
										/>
										<Image
											src={NOTARIOPH_DARK}
											alt=""
											width={180}
											height={68}
											priority
											unoptimized
											className="hidden h-10 w-auto object-contain sm:h-11 dark:block"
										/>
									</Link>
								</div>

								{React.Children.map(children, (child, index) => (
									<div key={index} className="w-full min-w-0">
										{child}
									</div>
								))}

								{footer ? <div className="w-full pt-0.5">{footer}</div> : null}
							</div>
						</motion.div>

						{/* Tablet portrait only: keep pillars below the card; phones stay simplified */}
						<div className="mt-4 hidden space-y-4 px-0.5 sm:block lg:hidden">
							<div className="grid grid-cols-3 gap-0 divide-x divide-white/20 border-t border-white/20 pt-4">
								{BRAND_PILLARS.map(pillar => (
									<div key={pillar.label} className="px-2.5 first:pl-0 last:pr-0">
										<p className="text-[0.65rem] font-semibold tracking-[0.18em] text-white/90 uppercase">
											{pillar.label}
										</p>
										<div className="mt-1.5 h-px w-7 bg-[#d71920]" aria-hidden />
										<p className="mt-2 text-xs leading-snug font-semibold text-white">
											{pillar.title}
										</p>
										<p className="mt-1 text-[0.7rem] leading-relaxed text-white/65">
											{pillar.body}
										</p>
									</div>
								))}
							</div>
							<div className="flex justify-end">
								<Link
									href={AUTH_HOME_HREF}
									className="text-xs text-white/45 transition-colors hover:text-white/80"
								>
									&larr; Back to NotarioPH
								</Link>
							</div>
						</div>
						<div className="mt-4 flex justify-end px-0.5 sm:hidden">
							<Link
								href={AUTH_HOME_HREF}
								className="text-xs text-white/45 transition-colors hover:text-white/80"
							>
								&larr; Back to NotarioPH
							</Link>
						</div>
					</motion.div>

					{/* Brand — tablet landscape + desktop */}
					<div className="hidden lg:block lg:justify-self-start">
						<BrandAside reduceMotion={shouldReduceMotion} />
					</div>
				</div>
			</div>

			<div className="pointer-events-none absolute bottom-6 left-1/2 z-20 hidden -translate-x-1/2 lg:block sm:bottom-8">
				<Link
					href={AUTH_HOME_HREF}
					className="pointer-events-auto text-xs text-white/70 transition-colors hover:text-white"
				>
					&larr; Back to NotarioPH
				</Link>
			</div>
		</div>
	)
}
