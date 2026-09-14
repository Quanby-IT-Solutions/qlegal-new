"use client"

import { useRef } from "react"
import type { Route } from "next"
import Link from "next/link"
import {
	Certificate01Icon,
	CourtHouseIcon,
	File01Icon,
	SecurityCheckIcon,
	Shield01Icon,
	SignatureIcon,
	UserGroupIcon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { motion, useReducedMotion, useScroll, useSpring, useTransform } from "motion/react"

import { Avatar, AvatarFallback, AvatarImage } from "@/core/components/ui/avatar"
import { buttonVariants } from "@/core/components/ui/button"
import { cn, getInitials } from "@/core/lib/utils"
import type { HomeHref } from "@/features/auth/lib/admin-role"
import type { LandingAccountUser } from "@/features/home/landing-account-menu"
import { NotarioPhLogo } from "@/features/home/notarioph-logo"
import { HeroAtmosphere } from "@/features/home/hero-atmosphere"
import { MotionEffect } from "@/features/home/ui/motion-effect"

const trustItems = [
	{
		icon: CourtHouseIcon,
		title: "Supreme Court-accredited ENP",
		subtitle: null,
	},
	{
		icon: UserGroupIcon,
		title: "Verified ENPs",
		subtitle: "Licensed and commissioned",
	},
	{
		icon: SecurityCheckIcon,
		title: "Secure identity verification",
		subtitle: "Your identity, our priority",
	},
	{
		icon: File01Icon,
		title: "Digital records & verification",
		subtitle: "Tamper-evident and secure",
	},
] as const

const orbitItems = [
	{
		icon: Shield01Icon,
		label: "Compliant",
		shortLabel: "Compliant",
		angle: 0,
		className: "text-[var(--brand-royal-soft)]",
	},
	{
		icon: SignatureIcon,
		label: "E-sign",
		shortLabel: "E-sign",
		angle: 72,
		className: "text-[var(--brand-royal)]",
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
		className: "text-[var(--brand-royal-soft)]",
	},
	{
		icon: UserGroupIcon,
		label: "Sessions",
		shortLabel: "Sessions",
		angle: 288,
		className: "text-[var(--brand-red)]",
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
				"pointer-events-none select-none font-[family-name:var(--font-script)] text-[1.25rem] leading-[1.2] font-semibold tracking-normal whitespace-nowrap text-[var(--brand-navy)] sm:text-[1.4rem] xl:text-[1.55rem]",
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
			24/7 Accessible.
			<br />
			Done in{" "}
			<span className="relative inline-block pb-1">
				Minutes.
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
				"pointer-events-none select-none text-[var(--brand-navy)] dark:text-white",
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
				// Larger orbit radius for ring clearance; logo stays full-size via lower inset.
				"relative mx-auto w-[24rem] max-w-full sm:w-[28rem] lg:w-[28rem] xl:w-[32rem]",
				"[--orbit-r:8.25rem] sm:[--orbit-r:9.5rem] lg:[--orbit-r:9.75rem] xl:[--orbit-r:11rem]",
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
					className="pointer-events-none absolute inset-[24%] z-10 sm:inset-[22%] lg:inset-[20%]"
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
					<NotarioPhLogo
						href={null}
						size="hero"
						variant="orbit"
						priority
						className="size-full"
					/>
				</motion.div>

				<div className="pointer-events-none absolute inset-0 z-20">
					{orbitItems.map(item => (
						<motion.div
							key={item.label}
							className={cn(
								"bg-background/95 absolute top-1/2 left-1/2 flex max-w-[6.25rem] items-center gap-1 rounded-full border px-2 py-1 text-[0.65rem] font-medium shadow-md backdrop-blur transition-[transform,box-shadow,border-color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] sm:max-w-[7rem] sm:gap-1.5 sm:px-2.5 sm:text-xs xl:max-w-[7.75rem] xl:text-sm",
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
			className="relative isolate flex min-h-dvh flex-col overflow-x-clip pt-20 sm:pt-24"
		>
			<HeroAtmosphere />
			<div className="relative z-10 mx-auto flex w-full max-w-7xl flex-1 flex-col justify-center gap-8 overflow-x-visible px-4 py-8 sm:gap-10 sm:px-6 lg:px-8 lg:py-10">
				<div className="grid w-full items-center gap-8 overflow-x-visible sm:gap-10 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:gap-4 xl:gap-6">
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
									<p className="text-muted-foreground text-xs sm:text-sm">
										Continue your notarization work from the dashboard.
									</p>
								</div>
							</div>
						) : null}

						<p className="text-[0.7rem] font-semibold tracking-[0.18em] text-[var(--brand-royal)] uppercase sm:text-xs sm:tracking-[0.22em]">
							Trusted. Secure. Accessible.
						</p>

						<h1 className="mt-3 text-[1.85rem] leading-[1.15] font-bold tracking-tight text-[var(--brand-navy)] sm:mt-4 sm:text-5xl lg:text-[3.1rem] xl:text-6xl dark:text-white">
							Get Your Document
							<br />
							Notarized <span className="text-[var(--brand-red)]">Online</span>.
						</h1>

						<p className="text-muted-foreground mt-4 max-w-xl text-[0.95rem] leading-relaxed sm:mt-5 sm:text-lg">
							Connect with a Supreme Court–accredited Electronic Notary Public (ENP) through secure
							online or in-person electronic notarization, anywhere in the Philippines.
						</p>

						<div className="mt-6 flex w-full flex-col gap-3 sm:mt-8 sm:flex-row sm:items-center">
							{isLoggedIn ? (
								<Link
									href={homeHref as Route}
									className={cn(
										buttonVariants({ size: "lg" }),
										"h-12 w-full bg-[var(--brand-red)] px-6 hover:bg-[var(--brand-red)]/90 sm:w-auto"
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
										href={"/book-appointments" as Route}
										className={cn(
											buttonVariants({ size: "lg" }),
											"h-12 w-full bg-[var(--brand-red)] px-6 hover:bg-[var(--brand-red)]/90 sm:w-auto"
										)}
									>
										Start ENotarization
									</Link>
									<Link
										href={"/book-appointments" as Route}
										className={cn(
											buttonVariants({ variant: "outline", size: "lg" }),
											"h-12 w-full border-[var(--brand-navy)]/20 px-6 sm:w-auto"
										)}
									>
										Find an ENP
									</Link>
								</>
							)}
						</div>

						{/* Mobile orbit */}
						<div className="relative mt-8 flex w-full max-w-full flex-col items-center justify-center gap-4 px-2 lg:hidden">
							<AccessibleMinutesAccent />
							<div className="relative w-full max-w-[24rem] sm:max-w-[28rem]">
								<HeroOrbit
									orbitY={orbitY}
									orbitScale={orbitScale}
									shouldReduceMotion={shouldReduceMotion}
								/>
								<NotarizeFromAnywhereAccent className="absolute top-[4%] left-1 z-40" />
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

				<ul className="grid w-full grid-cols-2 gap-5 pb-8 sm:gap-6 sm:pb-10 lg:grid-cols-4 lg:gap-8 lg:pb-12">
					{trustItems.map(item => (
						<li key={item.title} className="flex min-w-0 flex-col items-center text-center">
							<span className="flex items-center justify-center text-[var(--brand-royal)] dark:text-[var(--brand-royal-soft)]">
								<HugeiconsIcon
									icon={item.icon}
									strokeWidth={1.75}
									className="size-9 sm:size-10"
									aria-hidden
								/>
							</span>
							<span className="mt-3 text-sm font-bold tracking-tight text-[var(--brand-navy)] sm:text-[0.95rem] dark:text-white">
								{item.title}
							</span>
							{item.subtitle ? (
								<span className="text-muted-foreground mt-1 text-xs leading-snug sm:text-[0.8rem]">
									{item.subtitle}
								</span>
							) : null}
						</li>
					))}
				</ul>
			</div>
		</section>
	)
}
