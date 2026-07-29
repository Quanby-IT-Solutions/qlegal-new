"use client"

import * as React from "react"
import type { Route } from "next"
import Image from "next/image"
import Link from "next/link"
import {
	Certificate01Icon,
	CheckmarkCircle02Icon,
	Shield01Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { motion, useReducedMotion } from "motion/react"

import { ThemeSwitcher } from "@/core/components/mode-toggle"
import { cn } from "@/core/lib/utils"

const AUTH_HOME_HREF = "/" as Route
const NOTARIOPH_DARK = "/notarioph-logo.png?v=2"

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
					background:
						"linear-gradient(135deg, #021a4a 0%, #032d7a 42%, #0346b4 72%, #5b8dff 100%)",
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
			className={cn(
				"relative z-10 hidden min-w-0 shrink flex-col justify-center",
				/* Side-by-side from tablet landscape up — including short hubs like Nest Hub */
				"md:flex md:w-[min(100%,16rem)] lg:w-[min(100%,18rem)] xl:w-[20rem]"
			)}
			variants={reduceMotion ? undefined : stagger}
			{...motionProps}
		>
			<motion.div
				variants={reduceMotion ? undefined : fadeRight}
				className="flex flex-col gap-2 [@media(min-height:740px)]:gap-3"
			>
				<Link
					href={AUTH_HOME_HREF}
					aria-label="NotarioPH home"
					className="inline-block w-fit transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-white/50 focus-visible:outline-none"
				>
					<Image
						src={NOTARIOPH_DARK}
						alt="NotarioPH — Digital. Secure. Official."
						width={180}
						height={180}
						priority
						unoptimized
						className="h-auto w-[6.5rem] object-contain drop-shadow-lg [@media(min-height:740px)]:w-[8.5rem] xl:w-[9.5rem]"
					/>
				</Link>

				<div className="space-y-1">
					<h2 className="text-lg leading-tight font-bold tracking-tight text-white [@media(min-height:740px)]:text-xl xl:text-2xl">
						Electronic notarization for the Philippines
					</h2>
					<p className="text-xs leading-relaxed text-white/70 [@media(min-height:740px)]:text-sm">
						Court-compliant workflows for attorneys, ENPs, and clients.
					</p>
				</div>
			</motion.div>

			<motion.ul
				variants={reduceMotion ? undefined : fadeRight}
				className="mt-3 flex flex-col gap-1.5 [@media(min-height:740px)]:mt-4 [@media(min-height:740px)]:gap-2"
			>
				{TRUST_POINTS.map(point => (
					<li key={point.text} className="flex items-center gap-2 text-xs text-white/90 sm:text-sm">
						<span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-white/10 backdrop-blur-sm sm:size-6">
							<HugeiconsIcon
								icon={point.icon}
								strokeWidth={2}
								className="size-3 text-[#f3b11c] sm:size-3.5"
							/>
						</span>
						<span className="leading-snug">{point.text}</span>
					</li>
				))}
			</motion.ul>

			<motion.div
				variants={reduceMotion ? undefined : fadeRight}
				className="mt-3 flex items-center gap-2 border-t border-white/15 pt-2.5 [@media(min-height:740px)]:mt-4 [@media(min-height:740px)]:pt-3"
			>
				<span className="text-[10px] tracking-[0.14em] text-white/45 uppercase">Powered by</span>
				<Image
					src="/LOGO.png"
					alt="Quanby Legal"
					width={16}
					height={16}
					className="size-4 object-contain"
				/>
				<span className="text-xs font-medium text-white/75">Quanby Legal</span>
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
				<div className="rounded-lg border border-white/15 bg-white/10 p-0.5 shadow-lg backdrop-blur-md">
					<ThemeSwitcher />
				</div>
			</div>

			<div className="relative z-10 flex min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain">
				{/* Always centered — never pinned left */}
				<div
					className={cn(
						"mx-auto flex w-full min-h-full max-w-6xl items-center justify-center",
						"flex-col gap-4 px-3 py-4",
						"sm:gap-5 sm:px-5 sm:py-5",
						/* Side-by-side from md up; stays centered as a group */
						"md:flex-row md:items-center md:justify-center md:gap-6 md:px-5",
						"lg:gap-8 lg:px-6",
						"xl:gap-10 xl:px-8"
					)}
				>
					{/* Form card */}
					<motion.div
						className={cn(
							"mx-auto w-full min-w-0 shrink-0 md:mx-0",
							"max-w-[min(100%,26rem)]",
							!shouldReduceMotion &&
								"[@media(min-width:1024px)_and_(min-height:740px)]:-rotate-[3.5deg] [@media(min-width:1024px)_and_(min-height:740px)]:origin-center"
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
							<div className="flex flex-col gap-3 p-4 sm:gap-4 sm:p-5 [@media(min-height:740px)]:sm:p-6">
								<div className="flex items-center gap-2.5">
									<Image
										src="/LOGO.png"
										alt=""
										width={28}
										height={28}
										priority
										className="size-7 object-contain sm:size-8"
									/>
									<div className="min-w-0 leading-tight">
										<p className="truncate text-sm font-semibold tracking-tight text-[#021a4a] dark:text-white">
											Quanby Legal
										</p>
										<p className="text-[11px] text-[#0346b4]/80 dark:text-[#5b8dff]">
											Notario<span className="text-[#ba1318]">PH</span>
										</p>
									</div>
								</div>

								{/* Phone-only compact brand (md+ has the side panel) */}
								<div className="flex items-center gap-2 border-b border-[#021a4a]/8 pb-3 md:hidden dark:border-white/10">
									<Link
										href={AUTH_HOME_HREF}
										aria-label="NotarioPH home"
										className="inline-flex items-center gap-2"
									>
										<Image
											src={NOTARIOPH_DARK}
											alt=""
											width={36}
											height={36}
											priority
											unoptimized
											className="size-9 object-contain"
										/>
										<span className="text-sm font-semibold text-[#021a4a] dark:text-white">
											Notario<span className="text-[#ba1318]">PH</span>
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

						{/* Phone-only trust strip */}
						<div className="mt-4 space-y-3 px-0.5 md:hidden">
							<ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
								{TRUST_POINTS.map(point => (
									<li
										key={point.text}
										className="flex items-center gap-2 text-xs text-white/90"
									>
										<HugeiconsIcon
											icon={point.icon}
											strokeWidth={2}
											className="size-3.5 shrink-0 text-[#f3b11c]"
										/>
										<span className="leading-snug">{point.text}</span>
									</li>
								))}
							</ul>
							<div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/15 pt-3">
								<div className="flex items-center gap-2">
									<span className="text-[10px] tracking-[0.14em] text-white/45 uppercase">
										Powered by
									</span>
									<Image
										src="/LOGO.png"
										alt="Quanby Legal"
										width={16}
										height={16}
										className="size-4 object-contain"
									/>
									<span className="text-xs font-medium text-white/70">Quanby Legal</span>
								</div>
								<Link
									href={AUTH_HOME_HREF}
									className="text-xs text-white/45 transition-colors hover:text-white/80"
								>
									&larr; Back
								</Link>
							</div>
						</div>
					</motion.div>

					<BrandAside reduceMotion={shouldReduceMotion} />
				</div>
			</div>

			<div className="pointer-events-none absolute bottom-2 left-1/2 z-20 hidden -translate-x-1/2 md:block">
				<Link
					href={AUTH_HOME_HREF}
					className="pointer-events-auto text-xs text-white/50 transition-colors hover:text-white/85"
				>
					&larr; Back to NotarioPH
				</Link>
			</div>
		</div>
	)
}
