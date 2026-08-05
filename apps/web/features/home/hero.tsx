"use client"

import type { Route } from "next"
import Image from "next/image"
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
import { PoweredByQuanby } from "@/features/home/powered-by-quanby"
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
		<section className="relative isolate flex min-h-dvh flex-col justify-center overflow-hidden pt-20 pb-12">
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

			{/*
			 * Phone: copy only, centered.
			 * Tablet (md–lg): copy + orbit stacked.
			 * Desktop (lg+): side-by-side — no landscape variants that also hit monitors.
			 */}
			<div className="relative z-10 mx-auto grid w-full max-w-7xl items-center gap-10 px-4 sm:px-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] lg:gap-8 lg:px-8 xl:gap-12">
				<MotionEffect
					fade
					slide={{ direction: "up", offset: 24 }}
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
					) : (
						<a
							href="https://sc.judiciary.gov.ph/enotary-services/enotarization-rules/"
							target="_blank"
							rel="noopener noreferrer"
							className="bg-background/80 hover:border-primary/40 mb-6 inline-flex max-w-full items-center gap-3 rounded-2xl border py-2.5 pr-4 pl-2.5 text-sm font-medium shadow-sm backdrop-blur transition-colors sm:text-base"
						>
							<span className="flex shrink-0 items-center gap-1.5">
								<Image
									src="/partners/sc-ens-seal.png?v=4"
									alt="Supreme Court Electronic Notary Services seal"
									width={44}
									height={44}
									className="size-11 object-contain"
									priority
									unoptimized
								/>
								<Image
									src="/partners/sc-seal.png?v=4"
									alt="Supreme Court of the Philippines seal"
									width={44}
									height={44}
									className="size-11 object-contain"
									priority
									unoptimized
								/>
							</span>
							<span className="text-left leading-snug">Supreme Court accredited ENF</span>
						</a>
					)}

					<h1 className="text-5xl leading-none font-bold tracking-tight sm:text-6xl lg:text-6xl xl:text-7xl">
						<span className="bg-linear-to-r from-[var(--brand-navy)] to-[var(--brand-royal)] bg-clip-text text-transparent dark:from-[var(--brand-royal-soft)] dark:to-white">
							Notario
						</span>
						<span className="text-[var(--brand-red)]">PH</span>
					</h1>
					<p className="text-foreground mt-4 text-xl font-medium tracking-tight sm:text-2xl lg:text-2xl xl:text-3xl">
						Electronic notarization for the Philippines
					</p>

					<p className="text-muted-foreground mx-auto mt-5 max-w-2xl text-base leading-relaxed sm:text-lg lg:mx-0">
						Online appointments, document signing, notarial registers, and compliance workflows —
						built for ENPs and the people they serve.
					</p>

					<div className="mt-5 flex justify-center lg:justify-start">
						<PoweredByQuanby />
					</div>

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

					<div className="text-muted-foreground mx-auto mt-8 grid max-w-md grid-cols-1 gap-x-6 gap-y-3 text-sm sm:grid-cols-2 lg:mx-0 lg:max-w-xl">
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

				{/* Tablet: under copy. Desktop: beside copy. */}
				<motion.div
					initial={{ opacity: 0, scale: 0.94 }}
					animate={{ opacity: 1, scale: 1 }}
					transition={{ duration: 0.7, delay: 0.1 }}
					className={cn(
						"relative mx-auto flex aspect-square w-full max-w-[360px] items-center justify-center",
						"hidden md:flex",
						"[--orbit-r:10rem]",
						"lg:max-w-[440px] lg:justify-self-end lg:[--orbit-r:11.5rem]",
						"xl:max-w-[500px] xl:[--orbit-r:12.5rem]"
					)}
				>
					<div className="border-primary/25 absolute inset-8 rounded-full border dark:border-[var(--brand-gold)]/45" />
					<div className="border-primary/35 absolute inset-16 rounded-full border lg:inset-20 dark:border-[var(--brand-gold)]/60" />
					<div className="relative z-10 flex w-[8.5rem] items-center justify-center sm:w-[9.5rem] lg:w-[11rem] xl:w-[12.5rem]">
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
									"bg-background/90 absolute top-1/2 left-1/2 flex items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-xs font-medium shadow-lg backdrop-blur sm:gap-2 sm:px-3 sm:text-sm lg:px-3.5 lg:py-2",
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
