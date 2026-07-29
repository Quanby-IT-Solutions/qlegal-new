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
	hidden: { opacity: 0, y: 18 },
	visible: {
		opacity: 1,
		y: 0,
		transition: { duration: 0.4, ease: "easeOut" as const },
	},
}

const fadeRight = {
	hidden: { opacity: 0, x: 24 },
	visible: {
		opacity: 1,
		x: 0,
		transition: { duration: 0.45, ease: "easeOut" as const },
	},
}

const stagger = {
	hidden: {},
	visible: { transition: { staggerChildren: 0.08, delayChildren: 0.06 } },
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
					backgroundSize: "32px 32px",
				}}
			/>
			<div
				aria-hidden="true"
				className="pointer-events-none absolute inset-0 opacity-[0.18] mix-blend-overlay"
				style={{
					backgroundImage:
						"url(\"data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E\")",
				}}
			/>
			<div
				aria-hidden="true"
				className="pointer-events-none absolute -top-32 left-[20%] size-[28rem] rounded-full bg-[#f3b11c]/12 blur-[120px]"
			/>
			<div
				aria-hidden="true"
				className="pointer-events-none absolute right-[10%] -bottom-40 size-[32rem] rounded-full bg-[#5b8dff]/25 blur-[140px]"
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
			className="relative z-10 hidden max-h-full w-[min(100%,20rem)] shrink-0 flex-col justify-center overflow-hidden xl:w-[22rem] lg:flex"
			variants={reduceMotion ? undefined : stagger}
			{...motionProps}
		>
			{/* Single stacked brand unit — logo leads straight into the pitch */}
			<motion.div
				variants={reduceMotion ? undefined : fadeRight}
				className="flex flex-col gap-3"
			>
				<Link
					href={AUTH_HOME_HREF}
					aria-label="NotarioPH home"
					className="inline-block w-fit transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-white/50 focus-visible:outline-none"
				>
					<Image
						src={NOTARIOPH_DARK}
						alt="NotarioPH — Digital. Secure. Official."
						width={200}
						height={200}
						priority
						unoptimized
						className="h-auto w-[9.5rem] object-contain drop-shadow-lg xl:w-[10.5rem]"
					/>
				</Link>

				<div className="space-y-2">
					<h2 className="text-2xl leading-tight font-bold tracking-tight text-white xl:text-[1.75rem]">
						Electronic notarization for the Philippines
					</h2>
					<p className="text-sm leading-relaxed text-white/70">
						Court-compliant workflows for attorneys, ENPs, and clients.
					</p>
				</div>
			</motion.div>

			<motion.ul
				variants={reduceMotion ? undefined : fadeRight}
				className="mt-5 flex flex-col gap-2.5"
			>
				{TRUST_POINTS.map(point => (
					<li key={point.text} className="flex items-center gap-2.5 text-sm text-white/90">
						<span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-white/10 backdrop-blur-sm">
							<HugeiconsIcon
								icon={point.icon}
								strokeWidth={2}
								className="size-3.5 text-[#f3b11c]"
							/>
						</span>
						<span className="leading-snug">{point.text}</span>
					</li>
				))}
			</motion.ul>

			<motion.div
				variants={reduceMotion ? undefined : fadeRight}
				className="mt-6 flex items-center gap-2.5 border-t border-white/15 pt-4"
			>
				<span className="text-[10px] tracking-[0.14em] text-white/45 uppercase">Powered by</span>
				<Image
					src="/LOGO.png"
					alt="Quanby Legal"
					width={20}
					height={20}
					className="size-5 object-contain"
				/>
				<span className="text-sm font-medium text-white/75">Quanby Legal</span>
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
		<div className="fixed inset-0 z-0 overflow-hidden">
			<BrandBackdrop />

			<div className="absolute top-3 right-3 z-30 sm:top-5 sm:right-5">
				<div className="rounded-lg border border-white/15 bg-white/10 p-0.5 shadow-lg backdrop-blur-md">
					<ThemeSwitcher />
				</div>
			</div>

			{/* Single scroll container — mobile only when content overflows */}
			<div className="relative z-10 flex h-full w-full items-center justify-center overflow-y-auto overscroll-none px-4 py-5 sm:px-6 lg:overflow-hidden lg:px-8 lg:py-6">
				<div className="mx-auto flex w-full max-w-5xl items-center justify-center gap-6 py-2 xl:max-w-6xl xl:gap-12">
					{/* Slanted form card */}
					<motion.div
						className={cn(
							"w-full max-w-[24rem] shrink-0 sm:max-w-[26rem]",
							!shouldReduceMotion && "lg:origin-center lg:-rotate-[4deg]"
						)}
						variants={shouldReduceMotion ? undefined : stagger}
						{...motionProps}
					>
						<motion.div
							variants={shouldReduceMotion ? undefined : fadeUp}
							className={cn(
								"relative rounded-2xl border border-white/25 bg-white shadow-[0_30px_90px_-24px_rgba(2,26,74,0.6)]",
								"dark:border-white/10 dark:bg-[#0a1a3d]/95 dark:shadow-[0_30px_90px_-24px_rgba(0,0,0,0.7)]"
							)}
						>
							<div className="flex flex-col gap-4 p-5 sm:gap-5 sm:p-7">
								<div className="flex items-center gap-2.5">
									<Image
										src="/LOGO.png"
										alt=""
										width={32}
										height={32}
										priority
										className="size-8 object-contain"
									/>
									<div className="leading-tight">
										<p className="text-sm font-semibold tracking-tight text-[#021a4a] dark:text-white">
											Quanby Legal
										</p>
										<p className="text-[11px] text-[#0346b4]/80 dark:text-[#5b8dff]">
											Notario<span className="text-[#ba1318]">PH</span>
										</p>
									</div>
								</div>

								<div className="flex justify-center border-b border-[#021a4a]/8 pb-3 lg:hidden dark:border-white/10">
									<Link href={AUTH_HOME_HREF} aria-label="NotarioPH home">
										<Image
											src={NOTARIOPH_DARK}
											alt="NotarioPH"
											width={120}
											height={120}
											priority
											unoptimized
											className="h-auto w-24 object-contain"
										/>
									</Link>
								</div>

								{React.Children.map(children, (child, index) => (
									<div key={index} className="w-full">
										{child}
									</div>
								))}

								{footer ? <div className="w-full pt-1">{footer}</div> : null}
							</div>
						</motion.div>

						{/* Mobile trust + powered-by under card */}
						<div className="mt-6 space-y-4 px-1 lg:hidden">
							<ul className="flex flex-col gap-2">
								{TRUST_POINTS.map(point => (
									<li
										key={point.text}
										className="flex items-center gap-2.5 text-sm text-white/90"
									>
										<HugeiconsIcon
											icon={point.icon}
											strokeWidth={2}
											className="size-4 shrink-0 text-[#f3b11c]"
										/>
										<span>{point.text}</span>
									</li>
								))}
							</ul>
							<div className="flex items-center gap-2 border-t border-white/15 pt-3">
								<span className="text-[10px] tracking-[0.14em] text-white/45 uppercase">
									Powered by
								</span>
								<Image
									src="/LOGO.png"
									alt="Quanby Legal"
									width={18}
									height={18}
									className="size-4.5 object-contain"
								/>
								<span className="text-xs font-medium text-white/70">Quanby Legal</span>
							</div>
							<p className="text-center text-xs text-white/45">
								<Link href={AUTH_HOME_HREF} className="transition-colors hover:text-white/80">
									&larr; Back to NotarioPH
								</Link>
							</p>
						</div>
					</motion.div>

					<BrandAside reduceMotion={shouldReduceMotion} />
				</div>
			</div>

			<div className="absolute bottom-3 left-1/2 z-20 hidden -translate-x-1/2 lg:block">
				<Link
					href={AUTH_HOME_HREF}
					className="text-xs text-white/50 transition-colors hover:text-white/85"
				>
					&larr; Back to NotarioPH
				</Link>
			</div>
		</div>
	)
}
