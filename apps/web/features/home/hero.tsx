"use client"

import type { Route } from "next"
import Link from "next/link"
import {
	CheckmarkCircle02Icon,
	LegalDocument01Icon,
	Mail01Icon,
	Shield01Icon,
	UserAdd01Icon,
	UserIcon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { motion } from "motion/react"

import CardSwap, { Card } from "@/core/components/CardSwap"
import { Avatar, AvatarFallback, AvatarImage } from "@/core/components/ui/avatar"
import { buttonVariants } from "@/core/components/ui/button"
import { cn, getInitials } from "@/core/lib/utils"
import type { LandingAccountUser } from "@/features/home/landing-account-menu"
import { MotionEffect } from "@/features/home/ui/motion-effect"

type LandingHomeHref = "/admin" | "/dashboard" | "/secretary"

const proofPoints = [
	"DICT National PKI Verified",
	"PropTech Consortium Endorsed",
	"Secured by DOCONCHAIN",
	"Hyperledger Fabric Audit",
]

const swapCards = [
	{
		step: "1",
		icon: UserAdd01Icon,
		title: "Create your account",
		description: "Sign up with your name, email, and password (or Google), and accept the terms.",
		image: "/home/onboarding/01-create-account.png",
	},
	{
		step: "2",
		icon: Mail01Icon,
		title: "Verify your email",
		description: "Enter the one-time code we send so we know it's really you.",
		image: "/home/onboarding/02-verify-email.png",
	},
	{
		step: "3",
		icon: UserIcon,
		title: "Get started",
		description: "Once verified, you can sign in and use the platform as a client.",
		image: "/home/onboarding/03-get-started.png",
	},
	{
		step: "4",
		icon: LegalDocument01Icon,
		title: "Apply as an ENP",
		description: "When you're ready to notarize, apply to become an Electronic Notary Public.",
		image: "/home/onboarding/04-apply-enp.png",
	},
	{
		step: "5",
		icon: Shield01Icon,
		title: "Sync with the SC",
		description:
			"Complete your notarial credentials so your commission can sync with the Supreme Court.",
		image: "/home/onboarding/05-sync-sc.png",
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
		<section className="relative isolate min-h-dvh overflow-hidden pt-28 pb-16">
			<div className="absolute inset-0 bg-[linear-gradient(to_right,#8080800d_1px,transparent_1px),linear-gradient(to_bottom,#8080800d_1px,transparent_1px)] bg-size-[24px_24px]" />
			<div className="via-background absolute inset-0 bg-linear-to-br from-[rgb(91,26,128)]/8 to-[rgb(233,30,140)]/8" />

			<div className="relative z-10 mx-auto grid min-h-[calc(100dvh-7rem)] max-w-7xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-[1fr_0.8fr] lg:px-8">
				<MotionEffect
					fade
					slide={{ direction: "up", offset: 24 }}
					transition={{ duration: 0.6, type: "spring", stiffness: 160, damping: 22 }}
					className="max-w-3xl text-center lg:-translate-y-12 lg:text-left"
				>
					{isLoggedIn && user ? (
						<div className="bg-background/80 mb-6 inline-flex items-center gap-3 rounded-2xl border px-4 py-3 text-left shadow-sm backdrop-blur">
							<Avatar className="size-11 shrink-0">
								{user.image ? <AvatarImage src={user.image} alt={user.name} /> : null}
								<AvatarFallback className="from-primary to-accent bg-gradient-to-tr text-sm font-semibold text-white">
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
							Supreme Court-compliant electronic notarization
						</div>
					)}

					<h1 className="text-5xl leading-tight font-bold tracking-tight sm:text-6xl lg:text-7xl">
						<span className="bg-linear-to-r from-[rgb(91,26,128)] to-[rgb(233,30,140)] bg-clip-text text-transparent">
							24/7 Notarization
						</span>{" "}
						Platform
					</h1>

					<p className="text-muted-foreground mx-auto mt-6 max-w-2xl text-base leading-relaxed sm:text-lg lg:mx-0 lg:text-xl">
						Experience secure and easy online notarization of legal documents anytime, anywhere in
						the Philippines.
					</p>

					{!isLoggedIn ? (
						<div className="border-primary/30 bg-primary/10 text-primary mt-5 inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-semibold shadow-sm">
							<HugeiconsIcon
								icon={CheckmarkCircle02Icon}
								strokeWidth={2}
								className="size-4 shrink-0"
							/>
							<span>
								Free subscription — create an account at{" "}
								<span className="decoration-primary/40 underline underline-offset-2">no cost</span>
							</span>
						</div>
					) : null}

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
									Get started free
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
									className="size-4 text-emerald-600"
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
					className="relative mx-auto hidden h-full min-h-[560px] w-full max-w-[620px] items-center justify-center lg:flex"
					aria-hidden
				>
					<div className="translate-x-14 -translate-y-32">
						<CardSwap
							width={480}
							height={350}
							cardDistance={60}
							verticalDistance={70}
							delay={5000}
							pauseOnHover={false}
						>
							{swapCards.map(card => (
								<Card
									key={card.step}
									customClass="flex flex-col overflow-hidden border-2 border-primary/45 bg-card shadow-xl shadow-primary/20 ring-1 ring-primary/20 dark:border-primary/50 dark:bg-black dark:shadow-2xl dark:shadow-primary/25 dark:ring-primary/30"
								>
									<div className="border-primary/20 bg-muted/95 dark:border-primary/30 flex items-center gap-2 border-b px-5 py-3 dark:bg-black/90">
										<span className="bg-primary flex size-5 items-center justify-center rounded-full text-[10px] font-bold text-white">
											{card.step}
										</span>
										<HugeiconsIcon
											icon={card.icon}
											strokeWidth={2}
											className="text-primary size-4"
										/>
										<span className="text-foreground text-sm font-semibold tracking-wide dark:text-white">
											{card.title}
										</span>
									</div>
									<div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
										{/* eslint-disable-next-line @next/next/no-img-element -- static onboarding slide art */}
										<img
											src={card.image}
											alt=""
											className="absolute inset-0 size-full object-cover object-center"
										/>
										<p className="text-foreground relative mt-auto p-5 text-sm leading-relaxed font-medium [text-shadow:0_1px_2px_rgba(255,255,255,0.9),0_0_12px_rgba(255,255,255,0.7)] dark:text-white dark:[text-shadow:0_1px_3px_rgba(0,0,0,0.85)]">
											{card.description}
										</p>
									</div>
								</Card>
							))}
						</CardSwap>
					</div>
				</motion.div>
			</div>
		</section>
	)
}
