"use client"

import * as React from "react"
import dynamic from "next/dynamic"
import Image from "next/image"
import { Mail01Icon, UserAdd01Icon, UserIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { AnimatePresence, motion } from "motion/react"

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
	{ ssr: false, loading: () => <div className="bg-muted/40 size-full min-h-[320px] animate-pulse rounded-xl" aria-hidden /> }
)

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

const phaseTransition = {
	initial: { opacity: 0 },
	animate: { opacity: 1 },
	exit: { opacity: 0 },
	transition: { duration: 0.45, ease: [0.22, 1, 0.36, 1] as const },
}

/** Design-size artboard for the desktop CardSwap — keep in sync with `HeroCardStack`. */
const DESKTOP_ARTBOARD_WIDTH = 860
const DESKTOP_CARD_SWAP_HEIGHT = 620
/** Room above the canvas so the stacked back-cards aren’t clipped. */
const DESKTOP_STACK_TOP_PAD = 104
const DESKTOP_ARTBOARD_HEIGHT = DESKTOP_STACK_TOP_PAD + DESKTOP_CARD_SWAP_HEIGHT
/** If the demo never fires `ended`, still reveal onboarding. */
const DEMO_FALLBACK_MS = 90_000

function useContainerFitScale(
	containerRef: React.RefObject<HTMLDivElement | null>,
	artboardWidth: number
) {
	const [scale, setScale] = React.useState(1)

	React.useLayoutEffect(() => {
		const container = containerRef.current
		if (!container) return

		const updateScale = () => {
			const width = container.getBoundingClientRect().width
			if (width <= 0) return
			setScale(Math.min(1, width / artboardWidth))
		}

		updateScale()
		const observer = new ResizeObserver(updateScale)
		observer.observe(container)
		window.addEventListener("resize", updateScale)
		return () => {
			observer.disconnect()
			window.removeEventListener("resize", updateScale)
		}
	}, [artboardWidth])

	return scale
}

function HeroDemoVideoPanel({
	onEnded,
	className,
	playerClassName,
}: {
	onEnded: () => void
	className?: string
	playerClassName?: string
}) {
	return (
		<div
			className={cn(
				"border-border/80 bg-card ring-primary/15 shadow-primary/10 aspect-video max-w-full overflow-hidden rounded-2xl border shadow-2xl ring-1",
				className
			)}
		>
			<HomeDemoMuxPlayer loop={false} onEnded={onEnded} playerClassName={playerClassName} />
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

function HeroDesktopOnboardingCards({ scale }: { scale: number }) {
	return (
		<div
			className="relative w-full max-w-full"
			style={{ height: DESKTOP_ARTBOARD_HEIGHT * scale }}
		>
			{/*
			 * No overflow clip / video-style frame here — the stack needs to breathe.
			 * Scale from top-left so the artboard still fits the column width.
			 */}
			<div
				className="absolute top-0 left-0"
				style={{
					width: DESKTOP_ARTBOARD_WIDTH,
					height: DESKTOP_ARTBOARD_HEIGHT,
					transform: `scale(${scale})`,
					transformOrigin: "top left",
				}}
			>
				<div
					className="flex w-full justify-center"
					style={{ paddingTop: DESKTOP_STACK_TOP_PAD }}
				>
					<HeroCardStack />
				</div>
			</div>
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
	const desktopStageRef = React.useRef<HTMLDivElement>(null)
	const desktopScale = useContainerFitScale(desktopStageRef, DESKTOP_ARTBOARD_WIDTH)

	const handleDemoEnded = React.useCallback(() => {
		setPhase("onboarding")
	}, [])

	React.useEffect(() => {
		if (phase !== "video") return
		const id = window.setTimeout(() => setPhase("onboarding"), DEMO_FALLBACK_MS)
		return () => window.clearTimeout(id)
	}, [phase])

	if (variant === "mobile") {
		return (
			<div className={cn("w-full max-w-full min-w-0", className)}>
				<AnimatePresence mode="wait">
					{phase === "video" ? (
						<motion.div key="hero-demo-video-mobile" {...phaseTransition}>
							<HeroDemoVideoPanel
								onEnded={handleDemoEnded}
								className="shadow-primary/10 mx-auto w-full max-w-xl"
							/>
						</motion.div>
					) : (
						<motion.div key="hero-onboarding-mobile" {...phaseTransition}>
							<HeroMobileOnboardingCarousel />
						</motion.div>
					)}
				</AnimatePresence>
			</div>
		)
	}

	return (
		<div
			ref={desktopStageRef}
			className={cn("relative w-full max-w-full min-w-0", className)}
			aria-hidden
		>
			<AnimatePresence mode="wait">
				{phase === "video" ? (
					<motion.div key="hero-demo-video-desktop" className="w-full min-w-0" {...phaseTransition}>
						<HeroDemoVideoPanel onEnded={handleDemoEnded} className="shadow-primary/15 w-full" />
					</motion.div>
				) : (
					<motion.div key="hero-onboarding-desktop" className="w-full min-w-0" {...phaseTransition}>
						<HeroDesktopOnboardingCards scale={desktopScale} />
					</motion.div>
				)}
			</AnimatePresence>
		</div>
	)
}
