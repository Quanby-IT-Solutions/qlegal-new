"use client"

import * as React from "react"
import type { Route } from "next"
import Image from "next/image"
import Link from "next/link"
import {
	ArrowLeft01Icon,
	Certificate01Icon,
	Shield01Icon,
	SmartPhone01Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { motion, useReducedMotion } from "motion/react"

import { ThemeSwitcher } from "@/core/components/mode-toggle"
import { cn } from "@/core/lib/utils"
import { BrandWave } from "@/features/home/brand-wave"
import { PoweredByQuanby } from "@/features/home/powered-by-quanby"

const AUTH_HOME_HREF = "/" as Route
const NOTARIOPH_DARK = "/notarioph-logo.png?v=18"

const BRAND_PILLARS = [
	{
		icon: SmartPhone01Icon,
		label: "Digital",
		title: "Modern notarization without boundaries.",
		body: "NotarioPH transforms traditional notarization into a seamless digital experience — making it easy to send, review, pay and notarize documents online, anytime, anywhere in the Philippines.",
	},
	{
		icon: Shield01Icon,
		label: "Secure",
		title: "Protection in every transaction.",
		body: "Every document is handled with care and confidentiality through secure digital workflows, encrypted records, and legally compliant processes that protect each transaction from start to finish.",
	},
	{
		icon: Certificate01Icon,
		label: "Trusted",
		title: "Built on legal integrity.",
		body: "NotarioPH combines the authority of commissioned Electronic Notaries Public with deliverable and reliable technology — delivering notarizations that are valid, binding, and trusted.",
	},
] as const

interface AuthBrandShellProps {
	children: React.ReactNode
	footer?: React.ReactNode
	desktopAlign?: "start" | "center"
	formWidth?: "narrow" | "wide"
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

function BackToHomeLink() {
	return (
		<Link
			href={AUTH_HOME_HREF}
			className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-medium text-white/90 shadow-lg backdrop-blur-md transition-colors hover:bg-white/20 hover:text-white sm:text-sm"
		>
			<HugeiconsIcon icon={ArrowLeft01Icon} className="size-3.5" strokeWidth={2} />
			Back to NotarioPH
		</Link>
	)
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
			<div
				aria-hidden="true"
				className="pointer-events-none absolute inset-x-0 bottom-0 h-[min(20vh,150px)] bg-linear-to-t from-[#010d28]/45 to-transparent sm:h-[min(28vh,220px)] sm:from-[#010d28]/50 lg:h-[min(36vh,280px)] lg:from-[#010d28]/55"
			/>
			<BrandWave
				tone="onDark"
				idPrefix="auth-wave"
				className="h-[min(14vh,105px)] opacity-80 sm:h-[min(18vh,140px)] sm:opacity-85 lg:h-[min(22vh,180px)] lg:opacity-90"
			/>
		</>
	)
}

function BrandPillars({ compact = false }: { compact?: boolean }) {
	return (
		<ul
			className={cn(
				compact
					? "grid grid-cols-3 gap-2"
					: "flex flex-col gap-3 [@media(max-height:700px)]:gap-2"
			)}
		>
			{BRAND_PILLARS.map(pillar => (
				<li
					key={pillar.label}
					className={cn(
						"border-white/15 bg-white/[0.08] rounded-2xl border backdrop-blur-sm",
						compact ? "px-2.5 py-3" : "p-4 [@media(max-height:700px)]:p-3"
					)}
				>
					{compact ? (
						<div className="flex flex-col items-start">
							<div className="flex size-8 items-center justify-center rounded-lg bg-white/10 text-white">
								<HugeiconsIcon icon={pillar.icon} className="size-4" strokeWidth={2} />
							</div>
							<p className="mt-2.5 text-[0.6rem] font-semibold tracking-[0.18em] text-white/85 uppercase">
								{pillar.label}
							</p>
							<div className="mt-1.5 h-px w-6 bg-[#d71920]" aria-hidden />
							<p className="mt-2 text-xs leading-snug font-semibold text-white">{pillar.title}</p>
						</div>
					) : (
						<div className="flex items-start gap-3">
							<div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-white/10 text-white">
								<HugeiconsIcon icon={pillar.icon} className="size-5" strokeWidth={2} />
							</div>
							<div className="min-w-0">
								<p className="text-[0.65rem] font-semibold tracking-[0.18em] text-white/85 uppercase">
									{pillar.label}
								</p>
								<div className="mt-1.5 h-px w-7 bg-[#d71920]" aria-hidden />
								<p className="mt-2 text-sm leading-snug font-semibold text-white">{pillar.title}</p>
								<p className="mt-1.5 text-xs leading-relaxed text-white/70">{pillar.body}</p>
							</div>
						</div>
					)}
				</li>
			))}
		</ul>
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
				className="mt-5 [@media(max-height:700px)]:mt-3 [@media(min-height:740px)]:mt-7"
			>
				<BrandPillars />
			</motion.div>
		</motion.aside>
	)
}

export function AuthBrandShell({ children, footer, formWidth = "narrow" }: AuthBrandShellProps) {
	const shouldReduceMotion = useReducedMotion()
	const motionProps = shouldReduceMotion
		? { initial: false as const, animate: undefined }
		: { initial: "hidden" as const, animate: "visible" as const }

	return (
		<div className="fixed inset-0 z-0 flex w-full flex-col overflow-hidden">
			<BrandBackdrop />

			<div className="absolute inset-x-2.5 top-2.5 z-30 flex items-center justify-between sm:inset-x-4 sm:top-4">
				<BackToHomeLink />
				<ThemeSwitcher className="border-white/15 bg-white/10 text-white shadow-lg backdrop-blur-md hover:bg-white/20 hover:text-white" />
			</div>

			<div className="relative z-10 flex min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain">
				<div
					className={cn(
						"mx-auto flex min-h-full w-full items-center justify-center",
						"flex-col gap-4 px-4 pt-14 pb-10",
						"sm:gap-5 sm:px-6 sm:pt-16 sm:pb-12",
						"max-lg:max-w-lg max-lg:portrait:pt-16 max-lg:portrait:pb-14",
						formWidth === "wide"
							? "lg:grid lg:max-w-6xl lg:grid-cols-[minmax(22rem,34rem)_minmax(0,1fr)] lg:items-center lg:gap-10 lg:px-10 lg:pt-16 lg:pb-16"
							: "lg:grid lg:max-w-5xl lg:grid-cols-2 lg:items-center lg:gap-12 lg:px-10 lg:pt-16 lg:pb-16",
						"xl:gap-14",
						"lg:landscape:gap-8 lg:landscape:py-12",
						"[@media(max-height:700px)]:gap-3 [@media(max-height:700px)]:pt-12 [@media(max-height:700px)]:pb-8"
					)}
				>
					<motion.div
						className={cn(
							"mx-auto w-full min-w-0",
							formWidth === "wide" ? "max-w-xl lg:max-w-2xl" : "max-w-md",
							"lg:mx-0 lg:justify-self-end"
						)}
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

						<div className="mt-4 hidden px-0.5 sm:block lg:hidden">
							<BrandPillars compact />
						</div>
					</motion.div>

					<div className="hidden lg:block lg:justify-self-start">
						<BrandAside reduceMotion={shouldReduceMotion} />
					</div>
				</div>
			</div>
		</div>
	)
}
