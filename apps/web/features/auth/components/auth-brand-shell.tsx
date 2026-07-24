"use client"

import * as React from "react"
import type { Route } from "next"
import Image from "next/image"
import Link from "next/link"
import { motion, useReducedMotion } from "motion/react"

import { ThemeSwitcher } from "@/core/components/mode-toggle"
import { cn } from "@/core/lib/utils"
import { AuthFontSwitcher, useAuthFont } from "@/features/auth/components/auth-font-switcher"
import { LANDING_BRAND } from "@/features/home/lib/landing-brand"

const AUTH_HOME_HREF = "/" as Route

interface AuthBrandShellProps {
	children: React.ReactNode
	footer?: React.ReactNode
	desktopAlign?: "start" | "center"
}

function AuthWordmark({ className }: { className?: string }) {
	return (
		<Link
			href={AUTH_HOME_HREF}
			aria-label={`Go to ${LANDING_BRAND.name} home`}
			className={cn(
				"focus-visible:ring-primary/50 inline-flex w-fit rounded-sm transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:outline-none",
				className
			)}
		>
			<span className="light:hidden relative block">
				<Image
					src={LANDING_BRAND.logoSrc}
					alt={LANDING_BRAND.logoAlt}
					width={280}
					height={72}
					priority
					className="h-8 w-auto max-w-[9.5rem] object-contain sm:h-9 sm:max-w-[11rem] md:h-10 md:max-w-[13rem]"
				/>
			</span>
			<span className="light:block relative hidden">
				<Image
					src={LANDING_BRAND.logoSrcDark}
					alt={LANDING_BRAND.logoAlt}
					width={280}
					height={72}
					priority
					className="h-8 w-auto max-w-[9.5rem] object-contain sm:h-9 sm:max-w-[11rem] md:h-10 md:max-w-[13rem]"
				/>
			</span>
		</Link>
	)
}

function AuthMonogramBackdrop({ paused }: { paused: boolean }) {
	const enterTransition = paused
		? { duration: 0 }
		: { duration: 0.9, ease: [0.22, 1, 0.36, 1] as const }
	const floatTransition = {
		duration: 12,
		repeat: Infinity,
		ease: "easeInOut" as const,
		delay: paused ? 0 : 0.85,
	}

	return (
		<div
			aria-hidden="true"
			className="pointer-events-none absolute inset-0 overflow-hidden select-none"
		>
			{/* Solid stage — page color comes from .auth-gorriceta --background */}
			<div className="bg-background absolute inset-0" />

			{/* Grid only (no radial glow / vignette — those read as a gradient) */}
			<div
				className="absolute inset-0"
				style={{
					backgroundImage:
						"linear-gradient(to right, var(--landing-grid) 1px, transparent 1px), linear-gradient(to bottom, var(--landing-grid) 1px, transparent 1px)",
					backgroundSize: "24px 24px",
				}}
			/>

			{/*
			  Positioning stays on this wrapper (Tailwind translate). Motion runs on the
			  inner nodes so float/entrance never overwrite centering transforms.
			  Mobile: faint watermark behind form. Desktop+: behind brand copy at ~24%.
			*/}
			<div
				className={cn(
					"absolute top-[38%] left-1/2 size-[min(78vw,18rem)] -translate-x-1/2 -translate-y-1/2",
					"sm:top-[40%] sm:size-[min(70vw,22rem)]",
					"lg:top-[48%] lg:left-[24%] lg:size-[min(40vw,32rem)]",
					"xl:size-[min(38vw,36rem)]",
					"2xl:left-[22%] 2xl:size-[min(34vw,40rem)]",
					"opacity-[0.06] sm:opacity-[0.07] lg:opacity-[0.16]",
					/* Gold on white needs more presence than white-on-navy */
					"light:opacity-[0.18] sm:light:opacity-[0.22] lg:light:opacity-[0.34]"
				)}
			>
				<motion.div
					className="relative size-full"
					initial={paused ? false : { opacity: 0, scale: 0.88 }}
					animate={{ opacity: 1, scale: 1 }}
					transition={enterTransition}
				>
					<motion.div
						className="relative size-full will-change-transform"
						animate={
							paused
								? undefined
								: {
										y: [0, -14, 0],
										rotate: [0, 1.8, 0],
									}
						}
						transition={paused ? undefined : floatTransition}
					>
						<span className="light:hidden absolute inset-0">
							<Image
								src={LANDING_BRAND.logoSrc3dLight}
								alt=""
								fill
								priority
								sizes="(max-width: 640px) 78vw, (max-width: 1024px) 70vw, 40vw"
								className="object-contain"
							/>
						</span>
						<span className="light:block absolute inset-0 hidden">
							<Image
								src={LANDING_BRAND.logoSrc3dGold}
								alt=""
								fill
								priority
								sizes="(max-width: 640px) 78vw, (max-width: 1024px) 70vw, 40vw"
								className="object-contain [filter:saturate(1.15)_contrast(1.05)]"
							/>
						</span>
					</motion.div>
				</motion.div>
			</div>
		</div>
	)
}

export function AuthBrandShell({ children, footer, desktopAlign = "center" }: AuthBrandShellProps) {
	const shouldReduceMotion = useReducedMotion()
	const { font: authFont } = useAuthFont()
	const authFontClass = authFont === "pt-serif" ? "font-pt-serif" : "font-inter"
	const enterTransition = shouldReduceMotion
		? { duration: 0 }
		: { duration: 0.45, ease: [0.22, 1, 0.36, 1] as const }

	return (
		<div
			className={cn(
				"auth-gorriceta bg-background relative flex min-h-dvh w-full flex-col overflow-x-hidden",
				authFontClass
			)}
		>
			<AuthMonogramBackdrop paused={shouldReduceMotion === true} />

			<header className="relative z-20 flex shrink-0 items-center justify-between gap-3 px-4 py-4 sm:gap-4 sm:px-6 sm:py-5 md:px-8 lg:px-10 xl:px-14">
				<motion.div
					initial={shouldReduceMotion ? false : { opacity: 0, y: -8 }}
					animate={{ opacity: 1, y: 0 }}
					transition={enterTransition}
				>
					<AuthWordmark />
				</motion.div>
				<motion.div
					initial={shouldReduceMotion ? false : { opacity: 0, y: -8 }}
					animate={{ opacity: 1, y: 0 }}
					transition={shouldReduceMotion ? { duration: 0 } : { ...enterTransition, delay: 0.06 }}
					className="flex items-center gap-2"
				>
					<AuthFontSwitcher />
					<ThemeSwitcher />
				</motion.div>
			</header>

			<main className="relative z-10 flex flex-1 flex-col px-4 pb-6 sm:px-6 sm:pb-8 md:px-8 lg:px-10 lg:pb-10 xl:px-14">
				<div
					className={cn(
						"mx-auto flex w-full max-w-lg flex-1 flex-col",
						"md:max-w-xl",
						/* Right gutter pulls the form column left of the far edge */
						"lg:grid lg:max-w-6xl lg:grid-cols-[minmax(0,1fr)_minmax(20rem,24rem)_minmax(0,2.5rem)] lg:items-center lg:gap-8",
						"xl:max-w-7xl xl:grid-cols-[minmax(0,1.05fr)_minmax(22rem,26rem)_minmax(0,4rem)] xl:gap-10",
						"2xl:max-w-[88rem] 2xl:grid-cols-[minmax(0,1.1fr)_minmax(24rem,28rem)_minmax(0,6rem)] 2xl:gap-12",
						desktopAlign === "start" && "lg:items-start lg:pt-4 xl:pt-6"
					)}
				>
					{/* Brand copy — tablet+ abbreviated strip; full panel from lg */}
					<motion.div
						className={cn(
							"mb-5 hidden flex-col text-center md:mb-6 md:flex lg:mb-0 lg:max-w-lg lg:justify-center lg:text-left xl:max-w-xl",
							desktopAlign === "start" && "lg:justify-start lg:pt-2"
						)}
						initial={shouldReduceMotion ? false : { opacity: 0, x: -16 }}
						animate={{ opacity: 1, x: 0 }}
						transition={shouldReduceMotion ? { duration: 0 } : { ...enterTransition, delay: 0.08 }}
					>
						<p className="text-primary mb-2 text-[10px] font-semibold tracking-[0.2em] uppercase sm:mb-3 sm:text-xs sm:tracking-[0.22em] lg:mb-4">
							Electronic notarization
						</p>
						<p className="landing-display text-2xl leading-[1.15] font-semibold tracking-tight text-balance sm:text-3xl md:text-4xl lg:text-4xl xl:text-5xl 2xl:text-[3.25rem]">
							Secure signing, <span className="text-primary">trusted</span> by design.
						</p>
						<p className="text-muted-foreground mx-auto mt-3 max-w-md text-sm leading-relaxed sm:mt-4 sm:text-[0.9375rem] lg:mx-0 lg:mt-5 lg:text-base">
							Appointments, remote notarization, and registry — in one workspace for{" "}
							{LANDING_BRAND.fullName}.
						</p>
						<div
							aria-hidden="true"
							className="from-primary/80 mx-auto mt-5 hidden h-px w-20 bg-linear-to-r to-transparent sm:mt-6 lg:mx-0 lg:mt-8 lg:block lg:w-24"
						/>
					</motion.div>

					{/* Mobile-only short brand line (logo already in header) */}
					<p className="text-primary mb-4 text-center text-[10px] font-semibold tracking-[0.2em] uppercase md:hidden">
						Electronic notarization
					</p>

					<motion.div
						className={cn(
							"mx-auto flex w-full max-w-[22rem] flex-1 flex-col sm:max-w-[24rem] md:max-w-[26rem] lg:col-start-2 lg:mx-0 lg:max-w-none",
							desktopAlign === "center" ? "justify-center" : "justify-start",
							"max-md:justify-start max-md:pt-1"
						)}
						initial={shouldReduceMotion ? false : { opacity: 0, y: 18 }}
						animate={{ opacity: 1, y: 0 }}
						transition={shouldReduceMotion ? { duration: 0 } : { ...enterTransition, delay: 0.12 }}
					>
						<div className="flex w-full flex-col gap-4 sm:gap-5">{children}</div>

						{footer ? <div className="mt-4 w-full shrink-0 sm:mt-5">{footer}</div> : null}
					</motion.div>
				</div>
			</main>

			<footer className="relative z-10 shrink-0 px-4 py-3 sm:px-6 sm:py-4 md:px-8 lg:px-10 xl:px-14">
				<p className="text-muted-foreground/70 text-center text-[10px] tracking-wide sm:text-[11px] lg:text-left">
					&copy; {new Date().getFullYear()} {LANDING_BRAND.fullName}
				</p>
			</footer>
		</div>
	)
}
