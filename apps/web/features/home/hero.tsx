"use client"

import { useRef } from "react"
import type { Route } from "next"
import Link from "next/link"
import {
	Calendar03Icon,
	Certificate01Icon,
	File01Icon,
	Shield01Icon,
	SignatureIcon,
	UserGroupIcon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { motion, useReducedMotion, useScroll, useSpring, useTransform } from "motion/react"

import { brand, isNotarioPh } from "@/core/brand/brand"
import { Avatar, AvatarFallback, AvatarImage } from "@/core/components/ui/avatar"
import { buttonVariants } from "@/core/components/ui/button"
import { cn, getInitials } from "@/core/lib/utils"
import type { HomeHref } from "@/features/auth/lib/admin-role"
import { HeroTrustGrid } from "@/features/home/components/hero-trust-grid"
import { HeroAtmosphere } from "@/features/home/hero-atmosphere"
import type { LandingAccountUser } from "@/features/home/landing-account-menu"
import { NotarioPhLogo } from "@/features/home/notarioph-logo"
import { MotionEffect } from "@/features/home/ui/motion-effect"

const orbitItems = [
	{
		icon: Shield01Icon,
		label: "Compliant",
		shortLabel: "Compliant",
		angle: 0,
		className: "text-[var(--brand-royal-soft)] dark:text-white",
	},
	{
		icon: SignatureIcon,
		label: "E-sign",
		shortLabel: "E-sign",
		angle: 72,
		className: "text-[var(--brand-royal)] dark:text-white",
	},
	{
		icon: Certificate01Icon,
		label: "Official workflows",
		shortLabel: "Workflows",
		angle: 144,
		className: "text-[#3A3F4B] dark:text-white",
	},
	{
		icon: File01Icon,
		label: "Registry",
		shortLabel: "Registry",
		angle: 216,
		className: "text-[var(--brand-royal-soft)] dark:text-white",
	},
	{
		icon: UserGroupIcon,
		label: "Sessions",
		shortLabel: "Sessions",
		angle: 288,
		className: "text-[var(--brand-red)] dark:text-white",
	},
] as const

function orbitTransform(angle: number) {
	return `translate(-50%, -50%) rotate(${angle}deg) translateX(var(--orbit-r)) rotate(${-angle}deg)`
}

/** Script callout — upper-right of the orbit. */
function AccessibleMinutesAccent({ className }: { className?: string }) {
	const shouldReduceMotion = useReducedMotion()

	return (
		<motion.p
			aria-hidden
			className={cn(
				"pointer-events-none font-[family-name:var(--font-script)] text-[1rem] leading-[1.3] font-semibold tracking-normal whitespace-nowrap text-[var(--brand-navy)] select-none sm:text-[1.1rem] xl:text-[1.2rem]",
				"origin-top-left rotate-[-8deg] dark:text-[var(--brand-royal-soft)]",
				className
			)}
			animate={shouldReduceMotion ? undefined : { y: [0, -8, 0] }}
			transition={
				shouldReduceMotion
					? undefined
					: {
							duration: 4.2,
							repeat: Number.POSITIVE_INFINITY,
							ease: "easeInOut",
						}
			}
		>
			Request online anytime.
			<br />
			Sessions subject to{" "}
			<span className="relative inline-block pb-1">
				availability.
				<svg
					className="absolute -bottom-0.5 left-[-2%] h-2.5 w-[108%] text-[var(--brand-red)]"
					viewBox="0 0 180 12"
					fill="none"
					xmlns="http://www.w3.org/2000/svg"
				>
					<path
						d="M2 8.5C28 4.5 54 3 90 4.5C126 6 152 7.5 178 5"
						stroke="currentColor"
						strokeWidth="3.5"
						strokeLinecap="round"
					/>
				</svg>
			</span>
		</motion.p>
	)
}

/** Caps line — upper-left of the orbit, with the same gentle float. */
function NotarizeFromAnywhereAccent({ className }: { className?: string }) {
	const shouldReduceMotion = useReducedMotion()

	return (
		<motion.div
			aria-hidden
			className={cn(
				"pointer-events-none text-[var(--brand-navy)] select-none dark:text-white",
				className
			)}
			animate={shouldReduceMotion ? undefined : { y: [0, -8, 0] }}
			transition={
				shouldReduceMotion
					? undefined
					: {
							duration: 4.2,
							repeat: Number.POSITIVE_INFINITY,
							ease: "easeInOut",
							delay: 0.6,
						}
			}
		>
			<p className="text-[0.7rem] font-bold tracking-[0.14em] whitespace-nowrap uppercase sm:text-xs">
				Notarize
				<br />
				from anywhere
			</p>
			<span className="mt-1.5 block h-0.5 w-10 rounded-full bg-[var(--brand-red)]" />
		</motion.div>
	)
}

function HeroOrbit({
	className,
	orbitY,
	orbitScale,
	shouldReduceMotion,
}: {
	className?: string
	orbitY: ReturnType<typeof useSpring>
	orbitScale: ReturnType<typeof useSpring>
	shouldReduceMotion: boolean | null
}) {
	return (
		<motion.div
			initial={shouldReduceMotion ? false : { opacity: 0, scale: 0.96 }}
			animate={{ opacity: 1, scale: 1 }}
			transition={{ duration: 0.55, delay: 0.08 }}
			style={{
				y: orbitY,
				scale: orbitScale,
			}}
			className={cn(
				// Phone: smaller stage and a tighter radius so chips stay outside the logo.
				// sm and up keep the larger orbit.
				"relative mx-auto w-full max-w-[22rem] sm:w-[30rem] sm:max-w-none lg:w-[34rem] xl:w-[38rem] 2xl:w-[42rem]",
				"[--orbit-r:7.15rem] sm:[--orbit-r:10.5rem] lg:[--orbit-r:12rem] xl:[--orbit-r:13.5rem] 2xl:[--orbit-r:14.75rem]",
				className
			)}
			aria-hidden
		>
			<div className="relative aspect-square w-full">
				{/* Outer path — chips travel on this ring */}
				<div
					className="border-primary/30 pointer-events-none absolute top-1/2 left-1/2 rounded-full border dark:border-[var(--brand-gold)]/50"
					style={{
						width: "calc(var(--orbit-r) * 2)",
						height: "calc(var(--orbit-r) * 2)",
						transform: "translate(-50%, -50%)",
					}}
				/>
				{/* Inner path — pushed out so it clears the logo */}
				<div
					className="border-primary/20 pointer-events-none absolute top-1/2 left-1/2 rounded-full border dark:border-[var(--brand-gold)]/35"
					style={{
						width: "calc(var(--orbit-r) * 1.58)",
						height: "calc(var(--orbit-r) * 1.58)",
						transform: "translate(-50%, -50%)",
					}}
				/>

				{/* Center logo — gentle float; rings stay fixed */}
				<motion.div
					className="pointer-events-none absolute inset-[36%] z-10 sm:inset-[28%] lg:inset-[27%]"
					animate={shouldReduceMotion ? undefined : { y: [0, -10, 0] }}
					transition={
						shouldReduceMotion
							? undefined
							: {
									duration: 3.6,
									repeat: Number.POSITIVE_INFINITY,
									ease: "easeInOut",
								}
					}
				>
					<NotarioPhLogo href={null} size="hero" variant="orbit" priority className="size-full" />
				</motion.div>

				<div className="pointer-events-none absolute inset-0 z-20">
					{orbitItems.map(item => (
						<motion.div
							key={item.label}
							className={cn(
								"bg-background/95 absolute top-1/2 left-1/2 flex max-w-[5.25rem] items-center gap-1 rounded-full border px-1.5 py-0.5 text-[0.6rem] font-medium shadow-md backdrop-blur transition-[transform,box-shadow,border-color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] sm:max-w-[7rem] sm:gap-1.5 sm:px-2.5 sm:py-1 sm:text-xs xl:max-w-[7.75rem] xl:text-sm",
								item.className
							)}
							initial={{ transform: orbitTransform(item.angle) }}
							animate={
								shouldReduceMotion
									? { transform: orbitTransform(item.angle) }
									: { transform: orbitTransform(item.angle + 360) }
							}
							transition={
								shouldReduceMotion
									? { duration: 0 }
									: {
											duration: 28,
											repeat: Number.POSITIVE_INFINITY,
											ease: "linear",
										}
							}
						>
							<HugeiconsIcon
								icon={item.icon}
								strokeWidth={2}
								className="size-3.5 shrink-0 sm:size-4"
							/>
							<span className="truncate">{item.shortLabel}</span>
						</motion.div>
					))}
				</div>
			</div>
		</motion.div>
	)
}

export function Hero({
	isLoggedIn = false,
	user,
	homeHref = "/dashboard",
}: {
	isLoggedIn?: boolean
	user?: LandingAccountUser | null
	homeHref?: HomeHref
}) {
	const shouldReduceMotion = useReducedMotion()
	const sectionRef = useRef<HTMLElement>(null)
	const { scrollYProgress } = useScroll({
		target: sectionRef,
		offset: ["start start", "end start"],
	})
	const orbitY = useSpring(
		useTransform(scrollYProgress, [0, 1], shouldReduceMotion ? [0, 0] : [0, 48]),
		{ stiffness: 80, damping: 28 }
	)
	const orbitScale = useSpring(
		useTransform(scrollYProgress, [0, 1], shouldReduceMotion ? [1, 1] : [1, 0.96]),
		{ stiffness: 80, damping: 28 }
	)

	return (
		<section
			ref={sectionRef}
			className="relative isolate flex flex-col overflow-x-clip pt-14 sm:pt-16"
		>
			<HeroAtmosphere />
			<div className="relative z-10 mx-auto flex w-full max-w-7xl flex-col overflow-x-visible px-4 pt-6 pb-6 min-[1920px]:max-w-[112rem] min-[2560px]:max-w-[min(160rem,92vw)] sm:px-6 sm:pt-8 sm:pb-8 lg:px-8 lg:pt-10 lg:pb-10 xl:max-w-[88rem] xl:px-10 2xl:max-w-[100rem] 2xl:px-12">
				<div className="grid w-full items-center gap-8 overflow-x-visible sm:gap-10 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] lg:gap-6 xl:gap-8">
					<MotionEffect
						fade
						slide={{ direction: "up", offset: 24 }}
						transition={{
							duration: 0.5,
							ease: "easeOut",
							type: "spring",
							stiffness: 160,
							damping: 22,
						}}
						className="relative z-20 w-full min-w-0"
					>
						{isLoggedIn && user ? (
							<div className="bg-background mb-6 inline-flex max-w-full items-center gap-3 rounded-2xl border px-4 py-3 text-left shadow-sm">
								<Avatar className="size-11 shrink-0">
									{user.image ? <AvatarImage src={user.image} alt={user.name} /> : null}
									<AvatarFallback className="from-primary bg-gradient-to-tr to-[var(--brand-navy)] text-sm font-semibold text-white">
										{getInitials(user.name)}
									</AvatarFallback>
								</Avatar>
								<div className="min-w-0">
									<p className="text-sm font-semibold">You&apos;re signed in</p>
									<p className="text-xs text-[var(--brand-navy)]/70 sm:text-sm dark:text-white/70">
										Continue your notarization work from the dashboard.
									</p>
								</div>
							</div>
						) : null}

						<p className="text-[0.7rem] font-semibold tracking-[0.18em] text-[var(--brand-royal)] uppercase sm:text-xs sm:tracking-[0.22em]">
							Digital. Secure. Trusted.
						</p>

						<h1 className="mt-3 text-[1.85rem] leading-[1.15] font-bold tracking-tight text-[var(--brand-navy)] sm:mt-4 sm:text-5xl lg:text-[3.1rem] xl:text-6xl dark:text-white">
							Get Your Document
							<br />
							Notarized{" "}
							<span className="relative inline-block pb-1 text-[var(--brand-red)]">
								Online
								<svg
									className="absolute -bottom-0.5 left-[-2%] h-2.5 w-[108%] text-[var(--brand-royal)] sm:h-3"
									viewBox="0 0 180 12"
									fill="none"
									xmlns="http://www.w3.org/2000/svg"
									aria-hidden
								>
									<path
										d="M2 8.5C28 4.5 54 3 90 4.5C126 6 152 7.5 178 5"
										stroke="currentColor"
										strokeWidth="3.5"
										strokeLinecap="round"
									/>
								</svg>
							</span>
							.
						</h1>

						<p className="mt-4 max-w-2xl text-[0.95rem] leading-relaxed text-[var(--brand-navy)]/80 sm:mt-5 sm:text-lg 2xl:max-w-3xl dark:text-white/80">
							Connect with Supreme Court-accredited Electronic Notaries Public (ENPs) through{" "}
							<strong>{brand.shortName}</strong> for secure online or in-person electronic
							notarization anywhere in the Philippines.
						</p>

						<div className="mt-6 flex w-full flex-col gap-3 sm:mt-8 sm:flex-row sm:items-center">
							{isLoggedIn ? (
								<Link
									href={homeHref as Route}
									className={cn(
										buttonVariants({ size: "lg" }),
										"h-12 w-full bg-[var(--brand-red)] px-6 text-white sm:w-auto",
										"hover:bg-[color-mix(in_srgb,var(--brand-red)_72%,#000000)]",
										"[a]:hover:bg-[color-mix(in_srgb,var(--brand-red)_72%,#000000)]"
									)}
								>
									{homeHref === "/admin"
										? "Go to admin"
										: homeHref === "/secretary"
											? "Go to secretary"
											: "Go to dashboard"}
								</Link>
							) : (
								<>
									<Link
										href="https://notario.ph/consultation?purpose=notarization"
										className={cn(
											buttonVariants({ size: "lg" }),
											"h-12 w-full min-w-0 border-transparent bg-[var(--brand-royal)] px-6 text-white sm:flex-1",
											"hover:bg-[color-mix(in_srgb,var(--brand-royal)_72%,#000000)]",
											"[a]:hover:bg-[color-mix(in_srgb,var(--brand-royal)_72%,#000000)]"
										)}
									>
										Book a Notary
									</Link>
									<Link
										href="https://notario.ph/consultation"
										className={cn(
											buttonVariants({ size: "lg" }),
											"h-12 w-full min-w-0 gap-2 bg-[var(--brand-red)] px-6 text-white sm:flex-1",
											"hover:bg-[color-mix(in_srgb,var(--brand-red)_72%,#000000)]",
											"[a]:hover:bg-[color-mix(in_srgb,var(--brand-red)_72%,#000000)]"
										)}
									>
										<HugeiconsIcon
											icon={Calendar03Icon}
											strokeWidth={1.75}
											className="size-5"
											aria-hidden
										/>
										Book Consultation
									</Link>
								</>
							)}
						</div>

						{isNotarioPh ? (
							<aside
								role="note"
								aria-labelledby="hero-service-availability-title"
								className="mt-5 rounded-xl border border-yellow-300/70 bg-yellow-50/90 px-4 py-3 text-yellow-950 dark:border-yellow-600/50 dark:bg-yellow-950/40 dark:text-yellow-100"
							>
								<p
									id="hero-service-availability-title"
									className="mb-2 flex items-center gap-2 text-sm font-semibold"
								>
									<span
										aria-hidden
										className="flex size-4 shrink-0 items-center justify-center rounded-full border border-yellow-500/60 text-xs"
									>
										i
									</span>
									Service availability
								</p>
								<div className="grid gap-3 text-sm leading-relaxed sm:grid-cols-2 sm:gap-4">
									<p>
										<strong className="block font-semibold">Electronic notarization</strong>
										Available to Filipinos and foreigners who are physically within the Philippines
										only.
									</p>
									<p className="border-t border-yellow-400/30 pt-3 sm:border-t-0 sm:border-l sm:pt-0 sm:pl-4">
										<strong className="block font-semibold">Online legal consultation</strong>
										Available to Filipinos and foreigners within the Philippines and abroad.
									</p>
								</div>
							</aside>
						) : null}

						<HeroTrustGrid className="mt-6 sm:mt-8" />

						{/* Mobile orbit — floating accents stay desktop-only */}
						<div className="relative mt-8 flex w-full max-w-full flex-col items-center justify-center gap-4 px-2 lg:hidden">
							<div className="relative w-full max-w-[26rem] sm:max-w-[30rem]">
								<HeroOrbit
									orbitY={orbitY}
									orbitScale={orbitScale}
									shouldReduceMotion={shouldReduceMotion}
								/>
							</div>
						</div>
					</MotionEffect>

					{/*
					  Script: upper-right of the orbit.
					  “Notarize from anywhere”: upper-left outside the ring (~10–11 o’clock).
					*/}
					<div className="relative z-10 hidden w-full min-w-0 flex-col items-center justify-center overflow-visible lg:flex">
						<div className="relative shrink-0 overflow-visible">
							<HeroOrbit
								orbitY={orbitY}
								orbitScale={orbitScale}
								shouldReduceMotion={shouldReduceMotion}
								className="relative z-10"
							/>
							<AccessibleMinutesAccent className="absolute top-2 right-6 z-40 xl:top-3 xl:right-8" />
							<NotarizeFromAnywhereAccent className="absolute top-[4%] left-2 z-40 xl:top-[5%] xl:left-3" />
						</div>
					</div>
				</div>
			</div>
		</section>
	)
}
