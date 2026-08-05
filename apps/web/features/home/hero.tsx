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
		image: "/home/onboarding/01-create-account.png",
	},
	{
		step: "2",
		icon: Mail01Icon,
		title: "Verify your email",
		image: "/home/onboarding/02-verify-email.png",
	},
	{
		step: "3",
		icon: UserIcon,
		title: "Get started",
		image: "/home/onboarding/03-get-started.png",
	},
	{
		step: "4",
		icon: LegalDocument01Icon,
		title: "Apply as an ENP",
		image: "/home/onboarding/04-apply-enp.png",
	},
	{
		step: "5",
		icon: Shield01Icon,
		title: "Sync with the SC",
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

			<div className="relative z-10 mx-auto grid min-h-[calc(100dvh-7rem)] w-full items-center gap-10 px-4 sm:px-6 lg:grid-cols-[minmax(0,min(34rem,42%))_minmax(0,1fr)] lg:gap-6 lg:px-10 xl:grid-cols-[minmax(0,min(36rem,38%))_minmax(0,1fr)] xl:pl-20 xl:pr-10 2xl:pl-28">
				<MotionEffect
					fade
					slide={{ direction: "up", offset: 24 }}
					transition={{ duration: 0.6, type: "spring", stiffness: 160, damping: 22 }}
					className="relative z-20 mx-auto max-w-xl text-center lg:mx-0 lg:max-w-none lg:pr-2 lg:text-left"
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

					<h1 className="text-5xl leading-tight font-bold tracking-tight sm:text-6xl lg:text-6xl xl:text-7xl">
						<span className="bg-linear-to-r from-[rgb(91,26,128)] to-[rgb(233,30,140)] bg-clip-text text-transparent">
							24/7 Electronic
						</span>{" "}
						Notarization
					</h1>

					<p className="text-muted-foreground mx-auto mt-6 max-w-2xl text-base leading-relaxed sm:text-lg lg:mx-0 lg:text-lg xl:text-xl">
						Experience secure and easy online notarization of legal documents anytime, anywhere in
						the Philippines.
					</p>

					{!isLoggedIn ? (
						<div className="border-primary/30 bg-primary/10 text-primary mt-5 inline-flex max-w-full items-center gap-2 rounded-full border px-4 py-2 text-sm font-semibold shadow-sm">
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

				{/* Right column reserves space; stack scales down on smaller desktops */}
				<div
					className="relative hidden h-[min(72vh,720px)] min-h-[420px] w-full lg:block"
					aria-hidden
				>
					<motion.div
						initial={{ opacity: 0, scale: 0.94 }}
						animate={{ opacity: 1, scale: 1 }}
						transition={{ duration: 0.7, delay: 0.1 }}
						className="absolute top-0 right-0 origin-top-right scale-[0.58] xl:scale-[0.75] 2xl:scale-[0.92]"
					>
						<div className="translate-x-[6%] pt-[5.5rem] xl:pt-[6.5rem]">
							<CardSwap
								width={860}
								height={620}
								cardDistance={80}
								verticalDistance={92}
								delay={10000}
								pauseOnHover
								opticalCenter={false}
							>
								{swapCards.map(card => (
									<Card
										key={card.step}
										customClass="flex flex-col overflow-hidden border-2 border-primary/45 bg-card shadow-xl shadow-primary/20 ring-1 ring-primary/20 dark:border-primary/50 dark:bg-black dark:shadow-2xl dark:shadow-primary/25 dark:ring-primary/30"
									>
										<div className="border-primary/20 bg-muted/95 dark:border-primary/30 flex shrink-0 items-center gap-2 border-b px-5 py-3.5 dark:bg-black/90">
											<span className="bg-primary flex size-6 items-center justify-center rounded-full text-[11px] font-bold text-white">
												{card.step}
											</span>
											<HugeiconsIcon
												icon={card.icon}
												strokeWidth={2}
												className="text-primary size-4"
											/>
											<span className="text-foreground text-base font-semibold tracking-wide dark:text-white">
												{card.title}
											</span>
										</div>
										<div className="relative min-h-0 w-full flex-1 overflow-hidden bg-[#f3e8f5]">
											{/* eslint-disable-next-line @next/next/no-img-element -- static onboarding slide art */}
											<img
												src={card.image}
												alt=""
												className="absolute inset-0 size-full object-cover object-center"
											/>
										</div>
									</Card>
								))}
							</CardSwap>
						</div>
					</motion.div>
				</div>
			</div>
		</section>
	)
}
