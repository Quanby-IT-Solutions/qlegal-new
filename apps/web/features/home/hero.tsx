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
import { LANDING_BRAND } from "@/features/home/lib/landing-brand"
import { useLandingLogo } from "@/features/home/lib/use-landing-logo"
import { MotionEffect } from "@/features/home/ui/motion-effect"

const proofPoints = [
	"DICT National PKI Verified",
	"PropTech Consortium Endorsed",
	"Secured by DOCONCHAIN",
	"Hyperledger Fabric Audit",
]

const orbitItems = [
	{ icon: Shield01Icon, label: "Compliant", angle: 0 },
	{ icon: SignatureIcon, label: "E-sign", angle: 72 },
	{ icon: Certificate01Icon, label: "Official workflows", angle: 144 },
	{ icon: File01Icon, label: "Registry", angle: 216 },
	{ icon: UserGroupIcon, label: "Sessions", angle: 288 },
]

export function Hero({
	isLoggedIn = false,
	user,
	homeHref = "/dashboard",
}: {
	isLoggedIn?: boolean
	user?: LandingAccountUser | null
	homeHref?: "/admin" | "/dashboard" | "/secretary"
}) {
	const { tone } = useLandingLogo()
	// Light mode → black monogram; dark/navy → white monogram
	const logo3d =
		tone === "dark" ? LANDING_BRAND.logoSrc3dDark : LANDING_BRAND.logoSrc3dLight

	return (
		<section className="relative isolate min-h-dvh overflow-hidden pt-28 pb-16">
			<div
				className="absolute inset-0 bg-size-[24px_24px]"
				style={{
					backgroundImage:
						"linear-gradient(to right, var(--landing-grid) 1px, transparent 1px), linear-gradient(to bottom, var(--landing-grid) 1px, transparent 1px)",
				}}
			/>
			<div
				className="absolute inset-0"
				style={{
					background:
						"radial-gradient(ellipse at center, var(--landing-glow) 0%, transparent 55%)",
				}}
			/>

			<div className="relative z-10 mx-auto grid min-h-[calc(100dvh-7rem)] max-w-7xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-[1fr_0.8fr] lg:px-8">
				<MotionEffect
					fade
					slide={{ direction: "up", offset: 24 }}
					transition={{ duration: 0.6, type: "spring", stiffness: 160, damping: 22 }}
					className="max-w-3xl text-center lg:text-left"
				>
					{isLoggedIn && user ? (
						<div className="bg-card/80 mb-6 inline-flex items-center gap-3 rounded-2xl border px-4 py-3 text-left shadow-sm backdrop-blur">
							<Avatar className="size-11 shrink-0">
								{user.image ? <AvatarImage src={user.image} alt={user.name} /> : null}
								<AvatarFallback className="bg-muted text-foreground text-sm font-semibold">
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
						<div className="bg-background/70 mb-6 inline-flex items-center gap-2 rounded-full border border-primary/40 px-4 py-2 text-sm font-medium shadow-sm backdrop-blur">
							<HugeiconsIcon icon={Shield01Icon} strokeWidth={2} className="text-primary size-4" />
							Supreme Court-compliant electronic notarization platform
						</div>
					)}

					<h1 className="landing-display text-5xl leading-tight font-bold tracking-tight sm:text-6xl lg:text-7xl">
						Electronic Notarization <span className="text-primary">Platform</span>
					</h1>

					<p className="text-muted-foreground mx-auto mt-6 max-w-2xl text-base leading-relaxed sm:text-lg lg:mx-0 lg:text-xl">
						{LANDING_BRAND.fullName} — a secure legal consultation and electronic notarization
						platform for online appointments, document signing, notarial registers, and compliance
						workflows.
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
									className="text-primary size-4"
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
					className="relative mx-auto hidden aspect-square w-full max-w-[520px] items-center justify-center overflow-hidden lg:flex"
				>
					<div className="absolute inset-8 rounded-full border border-border" />
					<div className="absolute inset-20 rounded-full border border-primary/40" />
					<div className="relative z-10 flex size-64 items-center justify-center">
						<Image
							src={logo3d}
							alt={LANDING_BRAND.logoAlt}
							width={320}
							height={340}
							priority
							quality={100}
							unoptimized
							className="size-56 object-contain"
						/>
					</div>
					<div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
						{orbitItems.map(item => (
							<motion.div
								key={item.label}
								className="bg-background/90 text-primary absolute top-1/2 left-1/2 flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-medium shadow-lg backdrop-blur"
								initial={{
									transform: `translate(-50%, -50%) rotate(${item.angle}deg) translateX(11.5rem) rotate(-${item.angle}deg)`,
								}}
								animate={{
									transform: `translate(-50%, -50%) rotate(${item.angle + 360}deg) translateX(11.5rem) rotate(-${item.angle + 360}deg)`,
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
