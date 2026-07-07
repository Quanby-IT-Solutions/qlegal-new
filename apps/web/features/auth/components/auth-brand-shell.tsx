"use client"

import * as React from "react"
import type { Route } from "next"
import Image from "next/image"
import Link from "next/link"
import { CheckmarkCircle02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { motion, useReducedMotion } from "motion/react"

import { Logo } from "@/core/components/logo"
import { ThemeSwitcher } from "@/core/components/mode-toggle"
import { cn } from "@/core/lib/utils"

const AUTH_HOME_HREF = "/" as Route

const TRUST_POINTS = [
	"Court-compliant electronic notarization",
	"Data Privacy Act aligned processing",
	"Verified identity workflows",
	"Secure document archiving",
] as const

interface AuthBrandShellProps {
	children: React.ReactNode
	footer?: React.ReactNode
	desktopAlign?: "start" | "center"
}

const fadeUpItem = {
	hidden: { opacity: 0, y: 14 },
	visible: {
		opacity: 1,
		y: 0,
		transition: { duration: 0.32, ease: "easeOut" as const },
	},
}

const fadeLeftItem = {
	hidden: { opacity: 0, x: -18 },
	visible: {
		opacity: 1,
		x: 0,
		transition: { duration: 0.38, ease: "easeOut" as const },
	},
}

const staggerContainer = {
	hidden: {},
	visible: {
		transition: { staggerChildren: 0.07, delayChildren: 0.04 },
	},
}

const formStaggerContainer = {
	hidden: {},
	visible: {
		transition: { staggerChildren: 0.09, delayChildren: 0.08 },
	},
}

const FORM_FLOATING_ORBS = [
	{
		className: "top-[6%] right-[8%] size-52 bg-primary/22",
		duration: 16,
		drift: { y: 22, x: 14 },
	},
	{
		className: "top-[38%] -left-16 size-64 bg-fuchsia-500/14",
		duration: 20,
		drift: { y: -18, x: 16 },
	},
	{
		className: "right-[18%] bottom-[12%] size-44 bg-violet-400/16",
		duration: 18,
		drift: { y: 16, x: -12 },
	},
	{
		className: "bottom-[38%] left-[28%] size-36 bg-primary/12",
		duration: 22,
		drift: { y: -14, x: -10 },
	},
] as const

function AuthFormFloatingOrbs({ paused }: { paused: boolean }) {
	return (
		<>
			{FORM_FLOATING_ORBS.map((orb, index) => (
				<motion.div
					key={index}
					className={cn("absolute rounded-full blur-3xl", orb.className)}
					animate={
						paused
							? undefined
							: {
									y: [0, orb.drift.y, 0],
									x: [0, orb.drift.x, 0],
									scale: [1, 1.06, 1],
								}
					}
					transition={
						paused
							? undefined
							: {
									duration: orb.duration,
									repeat: Infinity,
									ease: "easeInOut",
								}
					}
				/>
			))}
		</>
	)
}

export function AuthBrandShell({ children, footer, desktopAlign = "start" }: AuthBrandShellProps) {
	const shouldReduceMotion = useReducedMotion()
	const motionProps = shouldReduceMotion
		? { initial: false as const, animate: undefined }
		: { initial: "hidden" as const, animate: "visible" as const }

	return (
		<div className="bg-background relative flex min-h-dvh w-full flex-col overflow-x-hidden lg:flex-row">
			{/* Brand panel — desktop left */}
			<aside className="bg-foreground text-background relative hidden w-full flex-col justify-between overflow-hidden border-r px-8 py-10 lg:flex lg:min-h-dvh lg:w-[44%] lg:max-w-[34rem] lg:shrink-0 lg:px-12 lg:py-14 xl:w-[42%]">
				<div
					className="pointer-events-none absolute inset-0 opacity-90"
					style={{
						background:
							"linear-gradient(160deg, rgb(91 26 128 / 0.92) 0%, rgb(45 12 68 / 0.96) 45%, rgb(20 8 32) 100%)",
					}}
				/>
				<div
					aria-hidden="true"
					className="pointer-events-none absolute inset-0 opacity-[0.14]"
					style={{
						backgroundImage:
							"radial-gradient(circle at 1px 1px, rgb(255 255 255 / 0.35) 1px, transparent 0)",
						backgroundSize: "28px 28px",
					}}
				/>
				<div
					aria-hidden="true"
					className="pointer-events-none absolute -top-20 -right-16 size-72 rounded-full bg-fuchsia-400/20 blur-3xl"
				/>
				<div
					aria-hidden="true"
					className="pointer-events-none absolute -bottom-24 left-8 size-64 rounded-full bg-violet-300/10 blur-3xl"
				/>
				<motion.div
					className="relative z-10 flex flex-col gap-10"
					variants={shouldReduceMotion ? undefined : staggerContainer}
					{...motionProps}
				>
					<motion.div variants={shouldReduceMotion ? undefined : fadeLeftItem}>
						<Link
							href={AUTH_HOME_HREF}
							aria-label="Go to QLegal home"
							className="w-fit rounded-md transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:outline-none"
						>
							<Image
								src="/qlegal_long.png"
								alt="Quanby Legal"
								width={280}
								height={72}
								priority
								className="h-12 w-auto object-contain brightness-0 invert md:h-14"
							/>
						</Link>
					</motion.div>

					<motion.div
						className="space-y-4"
						variants={shouldReduceMotion ? undefined : fadeLeftItem}
					>
						<h1 className="max-w-md text-2xl leading-tight font-semibold tracking-tight text-white md:text-3xl xl:text-4xl">
							Digital notarization made secure, simple, and trusted.
						</h1>
						<p className="max-w-md text-sm leading-relaxed text-white/80 md:text-base">
							One platform for remote and in-person electronic notarization — appointments, signing,
							registry, and compliance in a single workspace.
						</p>
					</motion.div>

					<motion.ul
						className="grid max-w-md gap-2 sm:grid-cols-2 sm:gap-2.5"
						variants={shouldReduceMotion ? undefined : fadeLeftItem}
					>
						{TRUST_POINTS.map(point => (
							<li
								key={point}
								className="flex items-start gap-2 rounded-lg border border-white/10 bg-white/5 px-3 py-2.5 text-sm text-white/90 backdrop-blur-sm"
							>
								<HugeiconsIcon
									icon={CheckmarkCircle02Icon}
									strokeWidth={2}
									className="mt-0.5 size-4 shrink-0 text-emerald-300"
								/>
								<span className="leading-snug">{point}</span>
							</li>
						))}
					</motion.ul>
				</motion.div>

				<motion.p
					className="relative z-10 text-xs text-white/50"
					initial={shouldReduceMotion ? false : { opacity: 0 }}
					animate={{ opacity: 1 }}
					transition={shouldReduceMotion ? { duration: 0 } : { duration: 0.4, delay: 0.35 }}
				>
					&copy; {new Date().getFullYear()} Quanby Legal
				</motion.p>
			</aside>

			{/* Form column */}
			<div className="relative flex w-full flex-1 flex-col overflow-hidden">
				<div aria-hidden="true" className="pointer-events-none absolute inset-0">
					<AuthFormFloatingOrbs paused={shouldReduceMotion === true} />
					<div
						className="absolute inset-0 opacity-[0.22] dark:opacity-[0.14]"
						style={{
							backgroundImage:
								"radial-gradient(circle at 1px 1px, color-mix(in oklab, var(--primary) 18%, transparent) 1px, transparent 0)",
							backgroundSize: "32px 32px",
						}}
					/>
				</div>
				<motion.div
					className="absolute top-4 right-4 z-20 sm:top-6 sm:right-6"
					initial={shouldReduceMotion ? false : { opacity: 0, y: -8 }}
					animate={{ opacity: 1, y: 0 }}
					transition={shouldReduceMotion ? { duration: 0 } : { duration: 0.28, delay: 0.1 }}
				>
					<ThemeSwitcher />
				</motion.div>

				<motion.div
					className="border-primary/10 from-primary/5 relative z-10 border-b bg-linear-to-r to-transparent px-4 py-4 sm:px-6 lg:hidden"
					initial={shouldReduceMotion ? false : { opacity: 0, y: -10 }}
					animate={{ opacity: 1, y: 0 }}
					transition={shouldReduceMotion ? { duration: 0 } : { duration: 0.3, ease: "easeOut" }}
				>
					<Logo href={AUTH_HOME_HREF} text="Quanby Legal" size="sm" />
				</motion.div>

				<div className="relative z-10 flex flex-1 flex-col overflow-y-auto px-4 py-5 sm:px-6 sm:py-8 lg:px-10 lg:py-10 xl:px-14">
					<motion.div
						className={cn(
							"mx-auto flex w-full max-w-[28rem] flex-1 flex-col gap-4 sm:max-w-[26rem]",
							desktopAlign === "center" ? "justify-center" : "justify-start lg:pt-4"
						)}
						variants={shouldReduceMotion ? undefined : formStaggerContainer}
						{...motionProps}
					>
						{React.Children.map(children, (child, index) => (
							<motion.div
								key={index}
								variants={shouldReduceMotion ? undefined : fadeUpItem}
								className="w-full"
							>
								{child}
							</motion.div>
						))}
					</motion.div>

					{footer ? (
						<motion.div
							className="mx-auto w-full max-w-[26rem] shrink-0 pt-4"
							initial={shouldReduceMotion ? false : { opacity: 0, y: 10 }}
							animate={{ opacity: 1, y: 0 }}
							transition={
								shouldReduceMotion
									? { duration: 0 }
									: { duration: 0.3, delay: 0.28, ease: "easeOut" }
							}
						>
							{footer}
						</motion.div>
					) : null}
				</div>
			</div>
		</div>
	)
}
