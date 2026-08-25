"use client"

import { useRef } from "react"
import type { Route } from "next"
import Link from "next/link"
import {
	Certificate01Icon,
	File01Icon,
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
import { HeroAtmosphere } from "@/features/home/hero-atmosphere"
import type { LandingAccountUser } from "@/features/home/landing-account-menu"
import { NotarioPhLogo } from "@/features/home/notarioph-logo"
import { PoweredByQuanby } from "@/features/home/powered-by-quanby"
import { MotionEffect } from "@/features/home/ui/motion-effect"
import { ParallaxLayer } from "@/features/home/ui/scroll-parallax"

const orbitItems = [
	{
		icon: Shield01Icon,
		label: "Compliant",
		angle: 0,
		className: "text-[var(--brand-royal-soft)]",
	},
	{
		icon: SignatureIcon,
		label: "E-sign",
		angle: 72,
		className: "text-[var(--brand-royal)]",
	},
	{
		icon: Certificate01Icon,
		label: "Official workflows",
		angle: 144,
		className: "text-[#3A3F4B] dark:text-white",
	},
	{
		icon: File01Icon,
		label: "Registry",
		angle: 216,
		className: "text-[var(--brand-royal-soft)]",
	},
	{
		icon: UserGroupIcon,
		label: "Sessions",
		angle: 288,
		className: "text-[var(--brand-red)]",
	},
] as const

function orbitTransform(angle: number) {
	return `translate(-50%, -50%) rotate(${angle}deg) translateX(var(--orbit-r)) rotate(${-angle}deg)`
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
		useTransform(scrollYProgress, [0, 1], shouldReduceMotion ? [0, 0] : [0, 90]),
		{ stiffness: 80, damping: 28 }
	)
	const orbitScale = useSpring(
		useTransform(scrollYProgress, [0, 1], shouldReduceMotion ? [1, 1] : [1, 0.92]),
		{ stiffness: 80, damping: 28 }
	)
	const orbitRotate = useSpring(
		useTransform(scrollYProgress, [0, 1], shouldReduceMotion ? [0, 0] : [0, -6]),
		{ stiffness: 80, damping: 28 }
	)

	return (
		<section
			ref={sectionRef}
			className="relative isolate flex min-h-dvh flex-col justify-center overflow-hidden pt-20 pb-20 sm:pb-24"
		>
			<ParallaxLayer speed={0.35} className="pointer-events-none absolute inset-0">
				<HeroAtmosphere />
			</ParallaxLayer>

			<div className="relative z-10 mx-auto grid w-full max-w-7xl items-center gap-10 px-4 sm:px-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] lg:gap-8 lg:px-8 xl:gap-12">
				<MotionEffect
					fade
					slide={{ direction: "up", offset: 24 }}
					zoom={{ initialScale: 0.98, scale: 1 }}
					transition={{ duration: 0.6, type: "spring", stiffness: 160, damping: 22 }}
					className="mx-auto w-full max-w-2xl text-center lg:mx-0 lg:max-w-xl lg:justify-self-start lg:text-left xl:max-w-2xl"
				>
					{isLoggedIn && user ? (
						<div className="bg-background/80 mb-6 inline-flex items-center gap-3 rounded-2xl border px-4 py-3 text-left shadow-sm backdrop-blur">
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

					<h1 className="text-4xl leading-[1.2] font-bold tracking-tight text-[var(--brand-navy)] sm:text-5xl sm:leading-[1.18] lg:text-5xl xl:text-6xl xl:leading-[1.15] dark:text-white">
						Making Notarization Simple, Secure, and Trusted.
					</h1>

					<p className="text-muted-foreground mx-auto mt-6 max-w-2xl text-base leading-relaxed sm:text-lg lg:mx-0">
						NotarioPH by QLegal brings notarial authority online — for ENPs, law firms, and anyone
						who needs a document notarized, online or in person. Supreme Court–accredited, secure,
						and available anywhere in the Philippines.
					</p>

					<PoweredByQuanby className="mt-8 justify-center lg:justify-start" />

					<div className="mt-8 flex flex-col items-center gap-3 sm:flex-row sm:justify-center lg:justify-start">
						{isLoggedIn ? (
							<Link
								href={homeHref as Route}
								className={cn(buttonVariants({ size: "lg" }), "h-11 px-5")}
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
									href={"/register" as Route}
									className={cn(buttonVariants({ size: "lg" }), "h-11 px-5")}
								>
									Get started
								</Link>
								<Link
									href={"/login" as Route}
									className={cn(buttonVariants({ variant: "outline", size: "lg" }), "h-11 px-5")}
								>
									Sign in
								</Link>
							</>
						)}
					</div>
				</MotionEffect>

				<motion.div
					initial={{ opacity: 0, scale: 0.94, rotateY: shouldReduceMotion ? 0 : 12 }}
					animate={{ opacity: 1, scale: 1, rotateY: 0 }}
					transition={{ duration: 0.7, delay: 0.1 }}
					style={{
						y: orbitY,
						scale: orbitScale,
						rotateZ: orbitRotate,
						transformPerspective: 1200,
					}}
					className={cn(
						"relative mx-auto aspect-square w-full max-w-[360px]",
						"hidden md:block",
						"[--orbit-r:10rem]",
						"lg:max-w-[440px] lg:justify-self-end lg:[--orbit-r:11.5rem]",
						"xl:max-w-[500px] xl:[--orbit-r:12.5rem]",
						"will-change-transform"
					)}
				>
					<div className="border-primary/25 absolute inset-8 rounded-full border dark:border-[var(--brand-gold)]/45" />
					<div className="border-primary/35 absolute inset-16 rounded-full border lg:inset-20 dark:border-[var(--brand-gold)]/60" />
					<div className="pointer-events-none absolute inset-0 z-10 grid place-items-center">
						<div className="grid size-[56%] place-items-center">
							<NotarioPhLogo
								href={null}
								size="hero"
								variant="orbit"
								priority
								className="size-full"
							/>
						</div>
					</div>
					<div className="absolute inset-0 z-20" aria-hidden>
						{orbitItems.map(item => (
							<motion.div
								key={item.label}
								className={cn(
									"bg-background/90 absolute top-1/2 left-1/2 flex items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-xs font-medium shadow-lg backdrop-blur sm:gap-2 sm:px-3 sm:text-sm lg:px-3.5 lg:py-2",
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
								<HugeiconsIcon icon={item.icon} strokeWidth={2} className="size-4 lg:size-5" />
								{item.label}
							</motion.div>
						))}
					</div>
				</motion.div>
			</div>
		</section>
	)
}
