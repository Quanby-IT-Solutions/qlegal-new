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
]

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
]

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

			<div className="relative z-10 mx-auto grid w-full max-w-7xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-[1fr_0.8fr] lg:px-8">
				<MotionEffect
					fade
					slide={{ direction: "up", offset: 24 }}
					transition={{ duration: 0.6, type: "spring", stiffness: 160, damping: 22 }}
					className="max-w-3xl text-center lg:text-left"
				>
					{isLoggedIn && user ? (
						<div className="bg-background/80 mb-6 inline-flex items-center gap-3 rounded-2xl border px-4 py-3 text-left shadow-sm backdrop-blur">
							<Avatar className="size-11 shrink-0">
								{user.image ? <AvatarImage src={user.image} alt={user.name} /> : null}
								<AvatarFallback className="from-primary to-[var(--brand-navy)] bg-gradient-to-tr text-sm font-semibold text-white">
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

					<h1 className="text-5xl leading-none font-bold tracking-tight sm:text-6xl lg:text-7xl">
						<span className="bg-linear-to-r from-[var(--brand-navy)] to-[var(--brand-royal)] bg-clip-text text-transparent dark:from-[var(--brand-royal-soft)] dark:to-white">
							Notario
						</span>
						<span className="text-[var(--brand-red)]">PH</span>
					</h1>
					<p className="text-foreground mt-4 text-xl font-medium tracking-tight sm:text-2xl lg:text-3xl">
						Electronic notarization for the Philippines
					</p>

					<p className="text-muted-foreground mx-auto mt-5 max-w-2xl text-base leading-relaxed sm:text-lg lg:mx-0">
						Online appointments, document signing, notarial registers, and compliance workflows —
						built for ENPs and the people they serve.
					</p>

					<div className="mt-8 flex flex-col items-center gap-3 sm:flex-row lg:justify-start">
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

					<div className="text-muted-foreground mt-8 flex flex-wrap justify-center gap-x-6 gap-y-3 text-sm lg:justify-start">
						{proofPoints.map(point => (
							<div key={point} className="flex items-center gap-2">
								<HugeiconsIcon
									icon={CheckmarkCircle02Icon}
									strokeWidth={2}
									className="size-4 text-[var(--brand-gold)]"
								/>
								<span>{point}</span>
							</div>
						))}
					</div>
				</MotionEffect>

				<motion.div
					initial={{ opacity: 0, scale: 0.94 }}
					animate={{ opacity: 1, scale: 1 }}
					transition={{ duration: 0.7, delay: 0.1 }}
					className="relative mx-auto hidden aspect-square w-full max-w-[520px] items-center justify-center lg:flex"
				>
					<div className="border-primary/20 absolute inset-8 rounded-full border" />
					<div className="border-primary/30 absolute inset-20 rounded-full border" />
					{/* subtle red/gold accent ring matching logo swoosh */}
					<div
						className="pointer-events-none absolute inset-[4.5rem] rounded-full opacity-40"
						style={{
							background:
								"conic-gradient(from 200deg, transparent 0 55%, var(--brand-gold) 62%, transparent 70%, var(--brand-red) 82%, transparent 92%)",
							maskImage: "radial-gradient(farthest-side, transparent calc(100% - 2px), #000 calc(100% - 1px))",
							WebkitMaskImage:
								"radial-gradient(farthest-side, transparent calc(100% - 2px), #000 calc(100% - 1px))",
						}}
					/>
					<div className="relative z-10 flex size-56 items-center justify-center">
						<NotarioPhLogo href={null} size="hero" priority />
					</div>
					<div className="absolute inset-0" aria-hidden>
						{orbitItems.map(item => (
							<motion.div
								key={item.label}
								className={cn(
									"bg-background/90 absolute top-1/2 left-1/2 flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-medium shadow-lg backdrop-blur",
									item.className
								)}
								initial={{
									transform: `translate(-50%, -50%) rotate(${item.angle}deg) translateX(13rem) rotate(-${item.angle}deg)`,
								}}
								animate={{
									transform: `translate(-50%, -50%) rotate(${item.angle + 360}deg) translateX(13rem) rotate(-${item.angle + 360}deg)`,
								}}
								transition={{
									duration: 28,
									repeat: Number.POSITIVE_INFINITY,
									ease: "linear",
								}}
							>
								<HugeiconsIcon icon={item.icon} strokeWidth={2} className="size-5" />
								{item.label}
							</motion.div>
						))}
					</div>
				</motion.div>
			</div>
		</section>
	)
}
