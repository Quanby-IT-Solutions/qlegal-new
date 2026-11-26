"use client"

import { useEffect, useLayoutEffect, useRef } from "react"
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
import {
	animate,
	motion,
	useMotionValue,
	useReducedMotion,
	useScroll,
	useSpring,
	useTransform,
} from "motion/react"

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

/** Coordinated hero load-in (loading2). Times in seconds. */
export const HERO_LOAD = {
	navbarDuration: 0.4,
	navbarOffset: 10,
	copyDelay: 0.05,
	copyDuration: 0.6,
	copyOffset: 14,
	supportDelay: 0.21,
	emblemDelay: 0.12,
	emblemDuration: 0.5,
	innerRingDelay: 0.28,
	innerRingDuration: 0.55,
	outerRingDelay: 0.4,
	outerRingDuration: 0.55,
	chipStart: 0.62,
	chipStagger: 0.12,
	chipDuration: 0.45,
	orbitDelay: 0.7,
	orbitPeriod: 28,
	accentDelay: 1.35,
	accentDuration: 0.5,
} as const

const heroEase = [0.22, 1, 0.36, 1] as const

/** Padded viewBox so stroke is never clipped. Outer r=100 maps to --orbit-r. */
const RING_VB = 240
const RING_CENTER = 120
const RING_OUTER_R = 100
const RING_INNER_R = 79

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

/** Script callout — upper-right of the orbit. */
function AccessibleMinutesAccent({ className }: { className?: string }) {
	const shouldReduceMotion = Boolean(useReducedMotion())

	return (
		<motion.div
			aria-hidden
			data-hero-accent="minutes"
			data-hero-accent-delay={HERO_LOAD.accentDelay}
			className={cn("pointer-events-none", className)}
			initial={shouldReduceMotion ? false : { opacity: 0, y: 10 }}
			animate={{ opacity: 1, y: 0 }}
			transition={
				shouldReduceMotion
					? { duration: 0 }
					: {
							type: "tween",
							duration: HERO_LOAD.accentDuration,
							delay: HERO_LOAD.accentDelay,
							ease: "easeOut",
						}
			}
		>
			<motion.p
				className={cn(
					"font-[family-name:var(--font-script)] text-[1rem] leading-[1.3] font-semibold tracking-normal whitespace-nowrap text-[var(--brand-navy)] select-none sm:text-[1.1rem] xl:text-[1.2rem]",
					"origin-top-left rotate-[-8deg] dark:text-[var(--brand-royal-soft)]"
				)}
				animate={shouldReduceMotion ? undefined : { y: [0, -8, 0] }}
				transition={
					shouldReduceMotion
						? undefined
						: {
								duration: 4.2,
								repeat: Number.POSITIVE_INFINITY,
								ease: "easeInOut",
								delay: HERO_LOAD.accentDelay + HERO_LOAD.accentDuration,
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
		</motion.div>
	)
}

/** Caps line — upper-left of the orbit, with the same gentle float. */
function NotarizeFromAnywhereAccent({ className }: { className?: string }) {
	const shouldReduceMotion = Boolean(useReducedMotion())

	return (
		<motion.div
			aria-hidden
			data-hero-accent="anywhere"
			data-hero-accent-delay={HERO_LOAD.accentDelay}
			className={cn(
				"pointer-events-none text-[var(--brand-navy)] select-none dark:text-white",
				className
			)}
			initial={shouldReduceMotion ? false : { opacity: 0, y: 10 }}
			animate={{ opacity: 1, y: 0 }}
			transition={
				shouldReduceMotion
					? { duration: 0 }
					: {
							type: "tween",
							duration: HERO_LOAD.accentDuration,
							delay: HERO_LOAD.accentDelay,
							ease: "easeOut",
						}
			}
		>
			<motion.div
				animate={shouldReduceMotion ? undefined : { y: [0, -8, 0] }}
				transition={
					shouldReduceMotion
						? undefined
						: {
								duration: 4.2,
								repeat: Number.POSITIVE_INFINITY,
								ease: "easeInOut",
								delay: HERO_LOAD.accentDelay + HERO_LOAD.accentDuration + 0.6,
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
		</motion.div>
	)
}

/**
 * Draw a ring by animating the SVG attribute `stroke-dashoffset` (unitless)
 * against `pathLength="1"` + `stroke-dasharray="1"`, matching loading2.html.
 * Do not use motion/react's `pathLength` visual — it overwrites dasharray/offset
 * and can leave the circle as a broken arc.
 */
function DrawCircle({
	variant,
	r,
	delay,
	duration,
	shouldReduceMotion,
	strokeWidth,
	className,
}: {
	variant: "inner" | "outer"
	r: number
	delay: number
	duration: number
	shouldReduceMotion: boolean
	strokeWidth: number
	className?: string
}) {
	const ref = useRef<SVGCircleElement>(null)
	const offset = useMotionValue(shouldReduceMotion ? 0 : 1)

	const applyOffset = (value: number) => {
		ref.current?.setAttribute("stroke-dashoffset", String(value))
	}

	useLayoutEffect(() => {
		applyOffset(offset.get())
	})

	useEffect(() => {
		applyOffset(offset.get())
		const unsub = offset.on("change", applyOffset)
		if (shouldReduceMotion) {
			offset.set(0)
			return unsub
		}
		const controls = animate(offset, 0, {
			type: "tween",
			duration,
			delay,
			ease: heroEase,
		})
		return () => {
			controls.stop()
			unsub()
		}
	}, [delay, duration, offset, shouldReduceMotion])

	return (
		<circle
			ref={ref}
			data-hero-orbit-ring={variant}
			cx={RING_CENTER}
			cy={RING_CENTER}
			r={r}
			fill="none"
			stroke="currentColor"
			strokeWidth={strokeWidth}
			strokeLinecap="round"
			pathLength={1}
			strokeDasharray="1"
			strokeDashoffset={shouldReduceMotion ? 0 : 1}
			className={className}
		/>
	)
}

function OrbitRings({ shouldReduceMotion }: { shouldReduceMotion: boolean }) {
	return (
		<svg
			className="pointer-events-none absolute top-1/2 left-1/2 overflow-visible"
			viewBox={`0 0 ${RING_VB} ${RING_VB}`}
			fill="none"
			overflow="visible"
			aria-hidden
			style={{
				width: `calc(var(--orbit-r) * ${(RING_VB / RING_OUTER_R).toString()})`,
				height: `calc(var(--orbit-r) * ${(RING_VB / RING_OUTER_R).toString()})`,
				transform: "translate(-50%, -50%)",
				overflow: "visible",
			}}
		>
			<motion.g
				initial={shouldReduceMotion ? false : { scale: 0.42, rotate: -42, opacity: 0 }}
				animate={{ scale: 1, rotate: 0, opacity: 1 }}
				transition={
					shouldReduceMotion
						? { duration: 0 }
						: {
								type: "tween",
								duration: HERO_LOAD.innerRingDuration,
								delay: HERO_LOAD.innerRingDelay,
								ease: heroEase,
							}
				}
				style={{ transformOrigin: `${RING_CENTER}px ${RING_CENTER}px` }}
				className="text-primary/30 dark:text-[var(--brand-gold)]/35"
			>
				<DrawCircle
					variant="inner"
					r={RING_INNER_R}
					delay={HERO_LOAD.innerRingDelay}
					duration={HERO_LOAD.innerRingDuration}
					shouldReduceMotion={shouldReduceMotion}
					strokeWidth={1.5}
				/>
			</motion.g>
			<motion.g
				initial={shouldReduceMotion ? false : { scale: 0.42, rotate: -28, opacity: 0 }}
				animate={{ scale: 1, rotate: 0, opacity: 1 }}
				transition={
					shouldReduceMotion
						? { duration: 0 }
						: {
								type: "tween",
								duration: HERO_LOAD.outerRingDuration,
								delay: HERO_LOAD.outerRingDelay,
								ease: heroEase,
							}
				}
				style={{ transformOrigin: `${RING_CENTER}px ${RING_CENTER}px` }}
				className="text-primary/40 dark:text-[var(--brand-gold)]/50"
			>
				<DrawCircle
					variant="outer"
					r={RING_OUTER_R}
					delay={HERO_LOAD.outerRingDelay}
					duration={HERO_LOAD.outerRingDuration}
					shouldReduceMotion={shouldReduceMotion}
					strokeWidth={1.75}
				/>
			</motion.g>
		</svg>
	)
}

function OrbitChip({
	item,
	index,
	shouldReduceMotion,
}: {
	item: (typeof orbitItems)[number]
	index: number
	shouldReduceMotion: boolean
}) {
	const chipDelay = HERO_LOAD.chipStart + index * HERO_LOAD.chipStagger
	const progress = useMotionValue(shouldReduceMotion ? 1 : 0)
	const x = useTransform(progress, value => `calc(var(--orbit-r) * ${value})`)

	useEffect(() => {
		if (shouldReduceMotion) {
			progress.set(1)
			return
		}
		progress.set(0)
		const controls = animate(progress, 1, {
			type: "spring",
			stiffness: 280,
			damping: 20,
			delay: chipDelay,
		})
		return () => controls.stop()
	}, [chipDelay, progress, shouldReduceMotion])

	return (
		<div
			className="absolute top-1/2 left-1/2"
			style={{ transform: `translate(-50%, -50%) rotate(${item.angle}deg)` }}
		>
			<motion.div style={{ x }}>
				<motion.div
					data-hero-orbit-chip={item.shortLabel}
					className={cn(
						"bg-background/95 flex max-w-[5.25rem] items-center gap-1 rounded-full border px-1.5 py-0.5 text-[0.6rem] font-medium shadow-md backdrop-blur transition-[box-shadow,border-color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] sm:max-w-[7rem] sm:gap-1.5 sm:px-2.5 sm:py-1 sm:text-xs xl:max-w-[7.75rem] xl:text-sm",
						item.className
					)}
					initial={
						shouldReduceMotion
							? { opacity: 1, scale: 1, rotate: -item.angle }
							: { opacity: 0, scale: 0.45, rotate: -item.angle }
					}
					animate={
						shouldReduceMotion
							? { opacity: 1, scale: 1, rotate: -item.angle }
							: { opacity: 1, scale: 1, rotate: -item.angle - 360 }
					}
					transition={
						shouldReduceMotion
							? { duration: 0 }
							: {
									opacity: {
										type: "tween",
										duration: 0.28,
										delay: chipDelay,
										ease: "easeOut",
									},
									scale: {
										type: "spring",
										stiffness: 280,
										damping: 18,
										delay: chipDelay,
									},
									rotate: {
										duration: HERO_LOAD.orbitPeriod,
										repeat: Number.POSITIVE_INFINITY,
										ease: "linear",
										delay: HERO_LOAD.orbitDelay,
									},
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
			</motion.div>
		</div>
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
	const reduce = Boolean(shouldReduceMotion)

	return (
		<motion.div
			style={{
				y: orbitY,
				scale: orbitScale,
			}}
			className={cn(
				// Phone: smaller stage and a tighter radius so chips stay outside the logo.
				// sm and up keep the larger orbit.
				"relative mx-auto w-full max-w-[22rem] overflow-visible sm:w-[30rem] sm:max-w-none lg:w-[34rem] xl:w-[38rem] 2xl:w-[42rem]",
				"[--orbit-r:7.15rem] sm:[--orbit-r:10.5rem] lg:[--orbit-r:12rem] xl:[--orbit-r:13.5rem] 2xl:[--orbit-r:14.75rem]",
				className
			)}
			aria-hidden
			data-hero-orbit
		>
			<div className="relative aspect-square w-full overflow-visible">
				<OrbitRings shouldReduceMotion={reduce} />

				{/* Soft glow pulse behind the emblem — fades out so the settled look is unchanged */}
				<motion.div
					data-hero-orbit-glow
					className="pointer-events-none absolute top-1/2 left-1/2 z-[9] h-[58%] w-[58%] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,color-mix(in_srgb,var(--brand-royal)_42%,transparent)_0%,transparent_70%)] dark:bg-[radial-gradient(circle,color-mix(in_srgb,var(--brand-royal)_70%,transparent)_0%,transparent_70%)]"
					initial={reduce ? { opacity: 0, scale: 1 } : { opacity: 0, scale: 0.7 }}
					animate={
						reduce
							? { opacity: 0, scale: 1 }
							: { opacity: [0, 0.9, 0], scale: [0.7, 1.25, 1] }
					}
					transition={
						reduce
							? { duration: 0 }
							: {
									type: "tween",
									duration: HERO_LOAD.emblemDuration,
									delay: HERO_LOAD.emblemDelay,
									ease: "easeOut",
									times: [0, 0.55, 1],
								}
					}
				/>

				{/* Center logo — pop/scale in, then the existing gentle float */}
				<motion.div
					data-hero-orbit-emblem
					className="pointer-events-none absolute inset-[36%] z-10 sm:inset-[28%] lg:inset-[27%]"
					initial={reduce ? false : { opacity: 0, scale: 0.75 }}
					animate={
						reduce
							? { opacity: 1, scale: 1, y: 0 }
							: { opacity: 1, scale: [0.75, 1.08, 1], y: [0, -10, 0] }
					}
					transition={
						reduce
							? { duration: 0 }
							: {
									opacity: {
										type: "tween",
										duration: 0.28,
										delay: HERO_LOAD.emblemDelay,
										ease: "easeOut",
									},
									scale: {
										type: "tween",
										duration: HERO_LOAD.emblemDuration,
										delay: HERO_LOAD.emblemDelay,
										ease: "easeOut",
										times: [0, 0.62, 1],
									},
									y: {
										duration: 3.6,
										repeat: Number.POSITIVE_INFINITY,
										ease: "easeInOut",
										delay: HERO_LOAD.emblemDelay + HERO_LOAD.emblemDuration,
									},
								}
					}
				>
					<NotarioPhLogo href={null} size="hero" variant="orbit" priority className="size-full" />
				</motion.div>

				<motion.div
					className="pointer-events-none absolute inset-0 z-20 overflow-visible"
					initial={{ rotate: 0 }}
					animate={reduce ? { rotate: 0 } : { rotate: 360 }}
					transition={
						reduce
							? { duration: 0 }
							: {
									duration: HERO_LOAD.orbitPeriod,
									repeat: Number.POSITIVE_INFINITY,
									ease: "linear",
									delay: HERO_LOAD.orbitDelay,
								}
					}
				>
					{orbitItems.map((item, index) => (
						<OrbitChip
							key={item.label}
							item={item}
							index={index}
							shouldReduceMotion={reduce}
						/>
					))}
				</motion.div>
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
					<div className="relative z-20 w-full min-w-0">
						<MotionEffect
							fade
							slide={{ direction: "down", offset: HERO_LOAD.copyOffset }}
							delay={HERO_LOAD.copyDelay}
							transition={{
								type: "tween",
								duration: HERO_LOAD.copyDuration,
								ease: "easeOut",
							}}
							data-hero-copy=""
							className="w-full min-w-0"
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
						</MotionEffect>

						<MotionEffect
							fade
							slide={{ direction: "down", offset: HERO_LOAD.copyOffset }}
							delay={HERO_LOAD.supportDelay}
							transition={{
								type: "tween",
								duration: HERO_LOAD.copyDuration,
								ease: "easeOut",
							}}
							data-hero-support=""
							className="w-full min-w-0"
						>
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
						</MotionEffect>

						{/* Mobile orbit — floating accents stay desktop-only */}
						<div className="relative mt-8 flex w-full max-w-full flex-col items-center justify-center gap-4 overflow-visible px-2 lg:hidden">
							<div className="relative w-full max-w-[26rem] overflow-visible sm:max-w-[30rem]">
								<HeroOrbit
									orbitY={orbitY}
									orbitScale={orbitScale}
									shouldReduceMotion={shouldReduceMotion}
								/>
							</div>
						</div>
					</div>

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
