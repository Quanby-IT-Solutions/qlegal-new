"use client"

import * as React from "react"
import type { Route } from "next"
import Image from "next/image"
import Link from "next/link"
import { Certificate01Icon, CheckmarkCircle02Icon, Shield01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { motion, useReducedMotion } from "motion/react"

import { ThemeSwitcher } from "@/core/components/mode-toggle"
import { cn } from "@/core/lib/utils"
import { PoweredByQuanby } from "@/features/home/powered-by-quanby"

const AUTH_HOME_HREF = "/" as Route
const NOTARIOPH_DARK = "/notarioph-logo.png?v=7"

const TRUST_POINTS = [
	{
		icon: Shield01Icon,
		text: "Supreme Court-compliant e-notarization",
	},
	{
		icon: Certificate01Icon,
		text: "DICT National PKI verified",
	},
	{
		icon: CheckmarkCircle02Icon,
		text: "Data Privacy Act aligned",
	},
	{
		icon: CheckmarkCircle02Icon,
		text: "Secure registry & archiving",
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
				className="pointer-events-none absolute -top-24 left-[15%] size-[20rem] rounded-full bg-[#f3b11c]/10 blur-[100px] sm:size-[28rem]"
			/>
			<div
				aria-hidden="true"
				className="pointer-events-none absolute right-[5%] -bottom-28 size-[22rem] rounded-full bg-[#5b8dff]/25 blur-[110px] sm:size-[32rem]"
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
			className="relative z-10 flex w-full max-w-md min-w-0 flex-col justify-center"
			variants={reduceMotion ? undefined : stagger}
			{...motionProps}
		>
			<motion.div
				variants={reduceMotion ? undefined : fadeRight}
				className="flex flex-col gap-2.5 [@media(max-height:700px)]:gap-2 [@media(min-height:740px)]:gap-4"
			>
				<Link
					href={AUTH_HOME_HREF}
					aria-label="NotarialPH home"
					className="inline-block w-fit transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-white/50 focus-visible:outline-none"
				>
					<Image
						src={NOTARIOPH_DARK}
						alt="NotarialPH — Digital. Secure. Official."
						width={180}
						height={180}
						priority
						unoptimized
						className="h-auto w-[7rem] object-contain drop-shadow-lg lg:w-[8rem] xl:w-[11rem] [@media(max-height:700px)]:w-[6rem] [@media(min-height:740px)]:lg:w-[10rem]"
					/>
				</Link>
				<PoweredByQuanby tone="onDark" className="mt-1" />

				<div className="space-y-1.5 [@media(min-height:740px)]:space-y-2">
					<h2 className="text-xl leading-tight font-bold tracking-tight text-white lg:text-3xl xl:text-4xl [@media(max-height:700px)]:text-lg">
						Electronic notarization for the Philippines
					</h2>
					<p className="text-sm leading-relaxed text-white/75 lg:text-base xl:text-lg [@media(max-height:700px)]:text-xs">
						Court-compliant workflows for attorneys, ENPs, and clients.
					</p>
				</div>
			</motion.div>

			<motion.ul
				variants={reduceMotion ? undefined : fadeRight}
				className="mt-4 flex flex-col gap-2.5 [@media(max-height:700px)]:mt-3 [@media(max-height:700px)]:gap-2 [@media(min-height:740px)]:mt-6 [@media(min-height:740px)]:gap-3.5"
			>
				{TRUST_POINTS.map(point => (
					<li
						key={point.text}
						className="flex items-center gap-2.5 text-sm text-white/90 lg:gap-3 lg:text-base [@media(max-height:700px)]:text-xs"
					>
						<span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-white/10 backdrop-blur-sm lg:size-9 [@media(max-height:700px)]:size-6">
							<HugeiconsIcon
								icon={point.icon}
								strokeWidth={2}
								className="size-3.5 text-[#f3b11c] lg:size-5 [@media(max-height:700px)]:size-3"
							/>
						</span>
						<span className="leading-snug">{point.text}</span>
					</li>
				))}
			</motion.ul>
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
				 * Phone + tablet portrait: stacked form with trust strip.
				 * Tablet landscape + desktop (lg+ / ≥1024px): two columns.
				 * Short viewports tighten spacing so content stays usable.
				 */}
				<div
					className={cn(
						"mx-auto flex min-h-full w-full max-w-5xl items-center justify-center",
						"flex-col gap-4 px-4 py-4",
						"sm:gap-5 sm:px-6 sm:py-5",
						"max-lg:max-w-lg max-lg:portrait:py-6",
						"lg:grid lg:max-w-5xl lg:grid-cols-2 lg:items-center lg:gap-12 lg:px-10",
						"xl:max-w-6xl xl:gap-14",
						"lg:landscape:gap-8 lg:landscape:py-4",
						"[@media(max-height:700px)]:gap-3 [@media(max-height:700px)]:py-3"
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
										aria-label="NotarialPH home"
										className="inline-flex items-center gap-2.5"
									>
										<Image
											src="/notarioph-logo-light.png?v=7"
											alt="NotarialPH"
											width={40}
											height={40}
											priority
											unoptimized
											className="size-10 object-contain sm:size-11 dark:hidden"
										/>
										<Image
											src={NOTARIOPH_DARK}
											alt=""
											width={40}
											height={40}
											priority
											unoptimized
											className="hidden size-10 object-contain sm:size-11 dark:block"
										/>
										<span className="text-sm font-semibold tracking-tight text-[#021a4a] dark:text-white">
											Notarial
											<span className="text-[#ba1318]">PH</span>
										</span>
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

						{/* Compact trust strip — phones + tablet portrait only */}
						<div className="mt-4 space-y-3 px-0.5 lg:hidden">
							<ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
								{TRUST_POINTS.map(point => (
									<li key={point.text} className="flex items-center gap-2 text-xs text-white/90">
										<HugeiconsIcon
											icon={point.icon}
											strokeWidth={2}
											className="size-3.5 shrink-0 text-[#f3b11c]"
										/>
										<span className="leading-snug">{point.text}</span>
									</li>
								))}
							</ul>
							<div className="flex justify-end border-t border-white/15 pt-3">
								<Link
									href={AUTH_HOME_HREF}
									className="text-xs text-white/45 transition-colors hover:text-white/80"
								>
									&larr; Back to NotarialPH
								</Link>
							</div>
						</div>
					</motion.div>

					{/* Brand — tablet landscape + desktop */}
					<div className="hidden lg:block lg:justify-self-start">
						<BrandAside reduceMotion={shouldReduceMotion} />
					</div>
				</div>
			</div>

			<div className="pointer-events-none absolute bottom-2 left-1/2 z-20 hidden -translate-x-1/2 lg:block">
				<Link
					href={AUTH_HOME_HREF}
					className="pointer-events-auto text-xs text-white/50 transition-colors hover:text-white/85"
				>
					&larr; Back to NotarialPH
				</Link>
			</div>
		</div>
	)
}
