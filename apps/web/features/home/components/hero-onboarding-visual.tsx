"use client"

import * as React from "react"
import type { JSX } from "react"
import dynamic from "next/dynamic"
import Image from "next/image"
import { Mail01Icon, UserAdd01Icon, UserIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { motion } from "motion/react"

import {
	Carousel,
	CarouselContent,
	CarouselItem,
	CarouselNext,
	CarouselPrevious,
	type CarouselApi,
} from "@/core/components/ui/carousel"
import { cn } from "@/core/lib/utils"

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

const HeroCardStack = dynamic(
	() => import("@/features/home/components/hero-card-stack").then(mod => mod.HeroCardStack),
	{ ssr: false, loading: () => <div className="min-h-[560px]" aria-hidden /> }
)

export function HeroOnboardingVisual(): JSX.Element {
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
		<>
			{/* Mobile-first carousel for readability. */}
			<div className="mt-2 w-full max-w-full min-w-0 lg:hidden">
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
							<HeroCardStack />
						</div>
					</motion.div>
				</div>
			) : null}
		</>
	)
}
