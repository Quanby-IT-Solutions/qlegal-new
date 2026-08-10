"use client"

import * as React from "react"
import type { Route } from "next"
import Image from "next/image"
import Link from "next/link"
import {
	CheckmarkCircle02Icon,
	Mail01Icon,
	UserAdd01Icon,
	UserIcon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { motion } from "motion/react"

import CardSwap, { Card } from "@/core/components/CardSwap"
import { Avatar, AvatarFallback, AvatarImage } from "@/core/components/ui/avatar"
import { buttonVariants } from "@/core/components/ui/button"
import {
	Carousel,
	CarouselContent,
	CarouselItem,
	CarouselNext,
	CarouselPrevious,
	type CarouselApi,
} from "@/core/components/ui/carousel"
import { cn, getInitials } from "@/core/lib/utils"
import type { LandingAccountUser } from "@/features/home/landing-account-menu"
import { MotionEffect } from "@/features/home/ui/motion-effect"

type LandingHomeHref = "/admin" | "/dashboard" | "/secretary"

const proofPoints = [
	"Supreme Court–aligned workflows",
	"Verified Identity in Every Session",
	"Secured and Encrypted Records",
	"24/7 Access",
]

/**
 * Account setup only. The ENP-commission steps that used to live here described a different
 * audience's journey and contradicted the client flow in the "How it works" section.
 */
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
	const [carouselApi, setCarouselApi] = React.useState<CarouselApi>()
	const [selectedSlide, setSelectedSlide] = React.useState(0)
	const [showDesktopStack, setShowDesktopStack] = React.useState(false)

	React.useEffect(() => {
		const media = window.matchMedia("(min-width: 1024px)")
		const sync = () => setShowDesktopStack(media.matches)
		sync()
		media.addEventListener("change", sync)
		return () => media.removeEventListener("change", sync)
	}, [])

	React.useEffect(() => {
		if (!carouselApi) return

		const syncSelected = () => setSelectedSlide(carouselApi.selectedScrollSnap())
		syncSelected()
		carouselApi.on("select", syncSelected)
		carouselApi.on("reInit", syncSelected)

		return () => {
			carouselApi.off("select", syncSelected)
			carouselApi.off("reInit", syncSelected)
		}
	}, [carouselApi])

	React.useEffect(() => {
		if (!carouselApi) return

		const id = window.setInterval(() => {
			carouselApi.scrollNext()
		}, 5000)

		return () => window.clearInterval(id)
	}, [carouselApi])

	return (
		<section className="relative isolate min-h-dvh overflow-hidden pt-28 pb-16">
			<div className="absolute inset-0 bg-[linear-gradient(to_right,#8080800d_1px,transparent_1px),linear-gradient(to_bottom,#8080800d_1px,transparent_1px)] bg-size-[24px_24px]" />
			<div className="via-background absolute inset-0 bg-linear-to-br from-[rgb(91,26,128)]/8 to-[rgb(233,30,140)]/8" />

			<div className="relative z-10 mx-auto grid w-full max-w-full min-w-0 grid-cols-1 items-center gap-10 px-4 sm:px-6 lg:min-h-[calc(100dvh-7rem)] lg:grid-cols-[minmax(0,min(34rem,42%))_minmax(0,1fr)] lg:gap-6 lg:px-10 xl:grid-cols-[minmax(0,min(36rem,38%))_minmax(0,1fr)] xl:pr-10 xl:pl-20 2xl:pl-28">
				<MotionEffect
					fade
					slide={{ direction: "up", offset: 24 }}
					transition={{ duration: 0.6, type: "spring", stiffness: 160, damping: 22 }}
					className="relative z-20 mx-auto w-full max-w-xl min-w-0 text-center lg:mx-0 lg:max-w-none lg:pr-2 lg:text-left"
				>
					{isLoggedIn && user ? (
						<div className="bg-background/80 mb-6 inline-flex max-w-full items-center gap-3 rounded-2xl border px-4 py-3 text-left shadow-sm backdrop-blur">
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
					) : null}

					<div className="border-border/50 bg-background/60 mb-6 inline-flex max-w-full items-center gap-3 rounded-full border px-3 py-2 shadow-[0_1px_2px_rgba(15,23,42,0.04)] backdrop-blur-md sm:gap-3.5 sm:px-3.5 sm:py-2.5">
						<div className="flex shrink-0 items-center -space-x-1.5">
							<span className="bg-background ring-border/60 relative z-10 flex size-9 items-center justify-center rounded-full ring-1 sm:size-10">
								<Image
									src="/partners/sc-ens-seal.png"
									alt="Supreme Court Electronic Notary Services seal"
									width={36}
									height={36}
									className="size-7 object-contain sm:size-8"
								/>
							</span>
							<span className="bg-background ring-border/60 relative flex size-9 items-center justify-center rounded-full ring-1 sm:size-10">
								<Image
									src="/partners/sc-seal.png"
									alt="Supreme Court of the Philippines seal"
									width={36}
									height={36}
									className="size-7 object-contain sm:size-8"
								/>
							</span>
						</div>
						<span className="bg-border/70 hidden h-6 w-px shrink-0 sm:block" aria-hidden />
						<div className="min-w-0 pr-1 text-left">
							<p className="text-muted-foreground text-[0.65rem] font-medium tracking-[0.18em] uppercase">
								Accreditation
							</p>
							<p className="text-foreground text-xs font-semibold tracking-[0.04em] sm:text-[0.8125rem]">
								Supreme Court Accredited ENF
							</p>
						</div>
					</div>

					<h1 className="max-w-full text-3xl leading-[1.15] font-bold tracking-tight text-balance wrap-break-word sm:text-4xl md:text-5xl lg:text-5xl xl:text-6xl">
						<span className="inline bg-linear-to-r from-[rgb(91,26,128)] to-[rgb(233,30,140)] bg-clip-text text-transparent">
							24/7 Electronic Notarization
						</span>{" "}
						<span className="text-foreground">— Anywhere in the Philippines</span>
					</h1>

					<p className="text-muted-foreground mx-auto mt-6 max-w-full text-base leading-relaxed text-pretty sm:max-w-2xl sm:text-lg lg:mx-0 lg:text-lg xl:text-xl">
						Upload your document, verify your identity, and complete notarization in a secure
						session with a commissioned Electronic Notary Public — anytime from the comfort of your
						home.
					</p>

					<div className="mt-8 flex w-full min-w-0 flex-col items-center gap-3 sm:flex-row sm:flex-wrap lg:justify-start">
						{isLoggedIn ? (
							<>
								<Link
									href={homeHref as Route}
									className={cn(buttonVariants({ size: "lg" }), "h-12 w-full px-6 sm:w-auto")}
								>
									{homeHref === "/admin"
										? "Go to admin"
										: homeHref === "/secretary"
											? "Go to secretary"
											: "Go to dashboard"}
								</Link>
								<a
									href="#demo"
									className={cn(
										buttonVariants({ variant: "outline", size: "lg" }),
										"h-12 w-full px-6 sm:w-auto"
									)}
								>
									View demo
								</a>
							</>
						) : (
							<>
								<Link
									href={"/register" as Route}
									className={cn(buttonVariants({ size: "lg" }), "h-12 w-full px-6 sm:w-auto")}
								>
									Notarize now
								</Link>
								<a
									href="/talk-to-sales"
									className={cn(
										buttonVariants({ variant: "outline", size: "lg" }),
										"h-12 w-full px-6 sm:w-auto"
									)}
								>
									Talk to sales
								</a>
								<a
									href="#demo"
									className={cn(
										buttonVariants({ variant: "outline", size: "lg" }),
										"h-12 w-full px-6 sm:w-auto"
									)}
								>
									View demo
								</a>
							</>
						)}
					</div>

					{!isLoggedIn ? (
						<p className="text-muted-foreground mt-3 text-sm">
							Free Account · No Credit Card to Sign Up
						</p>
					) : null}

					<ul className="text-muted-foreground mx-auto mt-8 grid w-full max-w-md grid-cols-1 gap-x-8 gap-y-3 text-sm sm:max-w-lg sm:grid-cols-2 lg:mx-0">
						{proofPoints.map(point => (
							<li key={point} className="flex items-center justify-center gap-2 sm:justify-start">
								<HugeiconsIcon
									icon={CheckmarkCircle02Icon}
									strokeWidth={2}
									className="size-4 shrink-0 text-emerald-600"
									aria-hidden
								/>
								<span className="text-left leading-snug">{point}</span>
							</li>
						))}
					</ul>
				</MotionEffect>

				{/* Mobile-first carousel for readability. */}
				<div className="mt-2 w-full max-w-full min-w-0 lg:hidden">
					<Carousel
						setApi={setCarouselApi}
						opts={{ loop: true }}
						className="mx-auto w-full max-w-xl min-w-0"
						aria-label="How onboarding works"
					>
						<CarouselContent>
							{swapCards.map(card => (
								<CarouselItem key={card.step}>
									<div className="border-primary/35 bg-card shadow-primary/10 ring-primary/15 overflow-hidden rounded-xl border-2 shadow-lg ring-1">
										<div className="border-primary/20 bg-muted/95 flex items-center gap-2 border-b px-4 py-3">
											<span className="bg-primary flex size-6 items-center justify-center rounded-full text-[11px] font-bold text-white">
												{card.step}
											</span>
											<HugeiconsIcon
												icon={card.icon}
												strokeWidth={2}
												className="text-primary size-4"
											/>
											<span className="text-foreground text-sm font-semibold sm:text-base">
												{card.title}
											</span>
										</div>
										<div className="relative aspect-16/10 w-full overflow-hidden bg-[#f3e8f5]">
											<Image
												src={card.image}
												alt={card.title}
												fill
												sizes="(min-width: 640px) 600px, 100vw"
												className="object-cover object-center"
											/>
										</div>
									</div>
								</CarouselItem>
							))}
						</CarouselContent>
						<CarouselPrevious
							className="top-1/2 left-2 -translate-y-1/2"
							aria-label="Previous onboarding panel"
						/>
						<CarouselNext
							className="top-1/2 right-2 -translate-y-1/2"
							aria-label="Next onboarding panel"
						/>
					</Carousel>
					<div className="mt-3 flex items-center justify-center gap-2" aria-hidden>
						{swapCards.map((card, index) => (
							<span
								key={card.step}
								className={cn(
									"bg-primary/25 h-1.5 rounded-full transition-all",
									selectedSlide === index ? "bg-primary w-6" : "w-2"
								)}
							/>
						))}
					</div>
				</div>

				{/* Desktop visual stack — only mounted at lg+ so the fixed 860px cards
				    cannot widen the page and clip the headline on phones. */}
				{showDesktopStack ? (
					<div className="relative h-[min(78vh,780px)] min-h-[460px] w-full min-w-0" aria-hidden>
						<motion.div
							initial={{ opacity: 0, scale: 0.94 }}
							animate={{ opacity: 1, scale: 1 }}
							transition={{ duration: 0.7, delay: 0.1 }}
							className="absolute top-0 right-0 origin-top-right scale-[0.68] xl:scale-[0.86] 2xl:scale-[1.02]"
						>
							<div className="translate-x-[8%] pt-6 xl:translate-x-[10%] xl:pt-8">
								<CardSwap
									width={860}
									height={620}
									cardDistance={100}
									verticalDistance={115}
									delay={5000}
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
												<Image
													src={card.image}
													alt=""
													fill
													sizes="(min-width: 1536px) 791px, (min-width: 1280px) 645px, 499px"
													className="object-cover object-center"
												/>
											</div>
										</Card>
									))}
								</CardSwap>
							</div>
						</motion.div>
					</div>
				) : null}
			</div>
		</section>
	)
}
