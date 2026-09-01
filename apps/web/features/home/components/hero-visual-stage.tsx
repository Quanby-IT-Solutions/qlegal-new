"use client"

import * as React from "react"
import dynamic from "next/dynamic"
import Image from "next/image"
import { Mail01Icon, UserAdd01Icon, UserIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import {
	Carousel,
	CarouselContent,
	CarouselItem,
	CarouselNext,
	CarouselPrevious,
	type CarouselApi,
} from "@/core/components/ui/carousel"
import { cn } from "@/core/lib/utils"
import { HomeDemoMuxPlayer } from "@/features/home/components/home-demo-mux-player"

const HeroCardStack = dynamic(
	() => import("@/features/home/components/hero-card-stack").then(mod => mod.HeroCardStack),
	{
		ssr: false,
		loading: () => (
			<div
				className="border-border/60 bg-muted/40 min-h-[560px] w-full rounded-2xl border motion-safe:animate-[hero-stage-pulse_1.4s_ease-in-out_infinite]"
				aria-hidden
			/>
		),
	}
)

const stageEnterClass = "motion-safe:animate-[hero-stage-enter_520ms_cubic-bezier(0.22,1,0.36,1)_both]"

const onboardingCards = [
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

function HeroDemoVideoPanel({
	onEnded,
	className,
	playerClassName,
	loop = true,
}: {
	onEnded: () => void
	className?: string
	playerClassName?: string
	loop?: boolean
}) {
	return (
		<div
			className={cn(
				"border-border/80 bg-card overflow-hidden rounded-2xl border shadow-lg",
				className
			)}
		>
			<HomeDemoMuxPlayer loop={loop} onEnded={onEnded} playerClassName={playerClassName} />
		</div>
	)
}

function HeroMobileOnboardingCarousel() {
	const [carouselApi, setCarouselApi] = React.useState<CarouselApi>()
	const [selectedSlide, setSelectedSlide] = React.useState(0)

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
		<>
			<Carousel
				setApi={setCarouselApi}
				opts={{ loop: true }}
				className="mx-auto w-full max-w-xl min-w-0"
				aria-label="How onboarding works"
			>
				<CarouselContent>
					{onboardingCards.map(card => (
						<CarouselItem key={card.step}>
							<div className="border-primary/35 bg-card shadow-primary/10 ring-primary/15 overflow-hidden rounded-xl border-2 shadow-lg ring-1">
								<div className="border-primary/20 bg-muted/95 flex items-center gap-2 border-b px-4 py-3">
									<span className="bg-primary flex size-6 items-center justify-center rounded-full text-[11px] font-bold text-white">
										{card.step}
									</span>
									<HugeiconsIcon icon={card.icon} strokeWidth={2} className="text-primary size-4" />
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
				{onboardingCards.map((card, index) => (
					<span
						key={card.step}
						className={cn(
							"bg-primary/25 h-1.5 rounded-full transition-all",
							selectedSlide === index ? "bg-primary w-6" : "w-2"
						)}
					/>
				))}
			</div>
		</>
	)
}

function HeroDesktopOnboardingStack() {
	return (
		<div className="pt-4 xl:pt-6">
			<HeroCardStack />
		</div>
	)
}

export function HeroVisualStage({
	variant,
	className,
}: {
	variant: "desktop" | "mobile"
	className?: string
}) {
	const [phase, setPhase] = React.useState<"video" | "onboarding">("video")

	const handleDemoEnded = React.useCallback(() => {
		setPhase("onboarding")
	}, [])

	if (variant === "mobile") {
		return (
			<div className={cn("w-full max-w-full min-w-0", className)}>
				<div key={phase} className={stageEnterClass}>
					{phase === "video" ? (
						<HeroDemoVideoPanel
							onEnded={handleDemoEnded}
							className="shadow-primary/10 mx-auto w-full max-w-xl"
						/>
					) : (
						<HeroMobileOnboardingCarousel />
					)}
				</div>
			</div>
		)
	}

	return (
		<div
			className={cn(
				"relative h-[clamp(300px,32vw,520px)] w-full min-w-0 overflow-visible",
				className
			)}
			aria-hidden
		>
			<div className="absolute top-0 right-0 origin-top-right scale-[0.62] xl:scale-[0.78] 2xl:scale-[0.92]">
				<div key={phase} className={stageEnterClass}>
					{phase === "video" ? (
						<div className="pt-4 xl:pt-6">
							<HeroDemoVideoPanel
								onEnded={handleDemoEnded}
								className="shadow-primary/15 w-[860px]"
							/>
						</div>
					) : (
						<HeroDesktopOnboardingStack />
					)}
				</div>
			</div>
		</div>
	)
}
