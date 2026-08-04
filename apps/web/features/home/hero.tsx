"use client"

import type { Route } from "next"
import Link from "next/link"
import {
	Certificate01Icon,
	CheckmarkCircle02Icon,
	File01Icon,
	Shield01Icon,
	SignatureIcon,
	UserGroupIcon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { motion } from "motion/react"

import { Avatar, AvatarFallback, AvatarImage } from "@/core/components/ui/avatar"
import { buttonVariants } from "@/core/components/ui/button"
import { cn, getInitials } from "@/core/lib/utils"
import type { LandingAccountUser } from "@/features/home/landing-account-menu"
import { NotarioPhLogo } from "@/features/home/notarioph-logo"
import { MotionEffect } from "@/features/home/ui/motion-effect"

type LandingHomeHref = "/admin" | "/dashboard" | "/secretary"

const proofPoints = [
	"DICT National PKI Verified",
	"PropTech Consortium Endorsed",
	"Secured by DOCONCHAIN",
	"Hyperledger Fabric Audit",
] as const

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
		className: "text-[var(--brand-gold)]",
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
	homeHref?: LandingHomeHref
}) {
	return (
		<section
			className={cn(
				"relative isolate flex flex-col justify-center overflow-hidden pt-20 pb-12",
				"min-h-dvh",
				/* Tablet landscape: don’t force full viewport height when chrome eats space */
				"md:landscape:min-h-0 md:landscape:py-16",
				"lg:min-h-dvh lg:py-0 lg:pt-20 lg:pb-12"
			)}
		>
			{/* Atmosphere + grid — same stack in light and dark (only --grid-line / --background flip) */}
			<div
				className="pointer-events-none absolute inset-0 opacity-[0.55]"
				style={{
					backgroundImage:
						"linear-gradient(to right, color-mix(in srgb, var(--grid-line) 14%, transparent) 1px, transparent 1px), linear-gradient(to bottom, color-mix(in srgb, var(--grid-line) 14%, transparent) 1px, transparent 1px)",
					backgroundSize: "24px 24px",
				}}
			/>
			<div className="via-background pointer-events-none absolute inset-0 bg-linear-to-br from-[var(--brand-royal)]/15 to-[var(--brand-navy)]/10" />

			<div
				className={cn(
					"relative z-10 mx-auto grid w-full max-w-7xl items-center gap-10 px-4 sm:px-6",
					/* Portrait tablet: stacked, readable column */
					"max-lg:portrait:max-w-3xl max-lg:portrait:gap-8",
					/* Landscape tablet: side-by-side without waiting for lg */
					"md:landscape:grid-cols-[1fr_0.9fr] md:landscape:gap-8 md:landscape:px-8",
					/* Desktop */
					"lg:grid-cols-[1fr_0.8fr] lg:gap-12 lg:px-8"
				)}
			>
				<MotionEffect
					fade
					slide={{ direction: "up", offset: 24 }}
					transition={{ duration: 0.6, type: "spring", stiffness: 160, damping: 22 }}
					className={cn(
						"max-w-3xl text-center",
						"md:landscape:text-left",
						"lg:text-left"
					)}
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
					) : (
						<div className="bg-background/70 mb-6 inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-medium shadow-sm backdrop-blur">
							<HugeiconsIcon icon={Shield01Icon} strokeWidth={2} className="text-primary size-4" />
							Supreme Court-compliant · DICT National PKI
						</div>
					)}

					<h1 className="text-5xl leading-none font-bold tracking-tight sm:text-6xl md:landscape:text-5xl lg:text-7xl">
						<span className="bg-linear-to-r from-[var(--brand-navy)] to-[var(--brand-royal)] bg-clip-text text-transparent dark:from-[var(--brand-royal-soft)] dark:to-white">
							Notario
						</span>
						<span className="text-[var(--brand-red)]">PH</span>
					</h1>
					<p className="text-foreground mt-4 text-xl font-medium tracking-tight sm:text-2xl md:landscape:text-xl lg:text-3xl">
						Electronic notarization for the Philippines
					</p>

					<p
						className={cn(
							"text-muted-foreground mx-auto mt-5 max-w-2xl text-base leading-relaxed sm:text-lg",
							"md:landscape:mx-0",
							"lg:mx-0"
						)}
					>
						Online appointments, document signing, notarial registers, and compliance workflows —
						built for ENPs and the people they serve.
					</p>

					<div
						className={cn(
							"mt-8 flex flex-col items-center gap-3 sm:flex-row sm:justify-center",
							"md:landscape:justify-start",
							"lg:justify-start"
						)}
					>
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

					{/* 2×2 grid avoids the orphan wrap at tablet widths */}
					<div
						className={cn(
							"text-muted-foreground mt-8 grid grid-cols-1 gap-x-6 gap-y-3 text-sm sm:grid-cols-2",
							"max-lg:portrait:mx-auto max-lg:portrait:max-w-md",
							"md:landscape:mx-0 md:landscape:max-w-xl",
							"lg:mx-0 lg:max-w-xl"
						)}
					>
						{proofPoints.map(point => (
							<div key={point} className="flex items-center gap-2 text-left">
								<HugeiconsIcon
									icon={CheckmarkCircle02Icon}
									strokeWidth={2}
									className="size-4 shrink-0 text-[var(--brand-gold)]"
								/>
								<span>{point}</span>
							</div>
						))}
					</div>
				</MotionEffect>

				{/* Orbit: visible on tablet+ (portrait below copy, landscape beside it) */}
				<motion.div
					initial={{ opacity: 0, scale: 0.94 }}
					animate={{ opacity: 1, scale: 1 }}
					transition={{ duration: 0.7, delay: 0.1 }}
					className={cn(
						"relative mx-auto flex aspect-square w-full items-center justify-center",
						/* Phones: copy-only. Tablet+: show orbit (under copy in portrait, beside in landscape). */
						"hidden md:flex",
						"[--orbit-r:10rem] max-w-[340px]",
						"md:landscape:[--orbit-r:10.5rem] md:landscape:max-w-[360px]",
						"lg:[--orbit-r:13rem] lg:max-w-[520px]",
						"max-lg:portrait:mt-2"
					)}
				>
					<div className="border-primary/25 absolute inset-[12%] rounded-full border sm:inset-8 dark:border-[var(--brand-gold)]/45" />
					<div className="border-primary/35 absolute inset-[22%] rounded-full border sm:inset-20 dark:border-[var(--brand-gold)]/60" />
					<div className="relative z-10 flex size-36 items-center justify-center overflow-hidden sm:size-40 md:size-44 lg:size-56">
						<NotarioPhLogo
							href={null}
							size="hero"
							priority
							className="[&_img]:h-auto [&_img]:w-full [&_img]:max-w-full"
						/>
					</div>
					<div className="absolute inset-0 z-20" aria-hidden>
						{orbitItems.map(item => (
							<motion.div
								key={item.label}
								className={cn(
									"bg-background/90 absolute top-1/2 left-1/2 flex items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-xs font-medium shadow-lg backdrop-blur sm:gap-2 sm:px-3 sm:py-1.5 sm:text-sm lg:px-4 lg:py-2",
									item.className
								)}
								initial={{ transform: orbitTransform(item.angle) }}
								animate={{ transform: orbitTransform(item.angle + 360) }}
								transition={{
									duration: 28,
									repeat: Number.POSITIVE_INFINITY,
									ease: "linear",
								}}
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
