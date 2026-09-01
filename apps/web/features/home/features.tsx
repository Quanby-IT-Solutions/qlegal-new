"use client"

import * as React from "react"
import Image from "next/image"

import { HowItWorksLottie } from "@/features/home/components/how-it-works-lottie"
import { MotionEffect } from "@/features/home/ui/motion-effect"

type Solution = {
	title: string
	description: string
	lottieSrc?: string
	/** Compensate for extra padding in a Lottie canvas (e.g. device_adaptive). */
	lottieClassName?: string
	imageSrc?: string
	imageAlt?: string
	/** Preserve PNG transparency — Next optimizer can flatten alpha. */
	imageUnoptimized?: boolean
}

/** Platform solutions — Proof-style grid of what the product covers. */
const solutions: Solution[] = [
	{
		lottieSrc: "/home/lottie/features/device_adaptive.json",
		lottieClassName: "origin-center translate-x-3 scale-[1.9] sm:translate-x-4 sm:scale-[2]",
		title: "Device Adaptive",
		description:
			"Access Quanby Legal seamlessly on your desktop, laptop, tablet or smartphone with a secure and consistent experience wherever you are.",
	},
	{
		lottieSrc: "/home/lottie/features/liveness_kyc_verification.json",
		title: "Liveness KYC Verification",
		description:
			"Complete KYC with liveness detection, support for 13+ Philippine government-issued IDs, and PSA identity validation—designed to strengthen customer verification and align with BSP Circular Nos. 1213–1215.",
	},
	{
		lottieSrc: "/home/lottie/features/blockchain_secured.json",
		title: "Blockchain Secured",
		description:
			"Every notarized document is protected with an accredited digital notarial seal, backed by blockchain-secured, tamper-evident records that preserve the integrity, authenticity, and complete audit trail of every notarization session.",
	},
	{
		lottieSrc: "/home/lottie/features/location_verification.json",
		title: "Location Verification",
		description:
			"Detects VPNs, proxies, and suspicious activity while cross-checking device and session location to strengthen in person and remote notarization security.",
	},
	{
		imageSrc: "/home/enb_logo/electronic_notarial_book_logo.png",
		imageAlt: "Supreme Court Electronic Notary Services seal",
		imageUnoptimized: true,
		title: "Electronic Notarial Book",
		description:
			"Notarial acts, audit trails, and registry entries are captured and updated in real time eliminating manual logbooks and reconciliation.",
	},
	{
		imageSrc: "/home/24_7_logo/24_7_access.png",
		imageAlt: "24/7 document access",
		imageUnoptimized: true,
		title: "24/7 Document Access",
		description:
			"View, print, or download notarized documents, REN recordings, and templates securely anytime, anywhere.",
	},
]

function FeatureSolutionCard({ solution, index }: { solution: Solution; index: number }) {
	const [hovered, setHovered] = React.useState(false)
	const [toggled, setToggled] = React.useState(false)
	const hasLottie = Boolean(solution.lottieSrc)
	const hasImage = Boolean(solution.imageSrc)
	const playing = hasLottie && (hovered || toggled)

	return (
		<MotionEffect
			inView
			fade
			slide={{ direction: "up", offset: 20 }}
			delay={index * 0.04}
			transition={{ duration: 0.45 }}
			className="border-border/60 border-t pt-6"
			onMouseEnter={() => setHovered(true)}
			onMouseLeave={() => setHovered(false)}
			onFocus={() => setHovered(true)}
			onBlur={() => setHovered(false)}
		>
			<div
				className={hasLottie ? "cursor-pointer" : undefined}
				role={hasLottie ? "button" : undefined}
				tabIndex={hasLottie ? 0 : undefined}
				aria-pressed={hasLottie ? toggled : undefined}
				aria-label={
					hasLottie
						? `${solution.title}. ${playing ? "Animation playing" : "Play animation"}`
						: undefined
				}
				onClick={() => {
					if (!hasLottie) return
					setToggled(current => !current)
				}}
				onKeyDown={event => {
					if (!hasLottie) return
					if (event.key !== "Enter" && event.key !== " ") return
					event.preventDefault()
					setToggled(current => !current)
				}}
			>
				{hasLottie ? (
					<div className="mb-4 flex size-20 items-center justify-center overflow-visible sm:size-24">
						<HowItWorksLottie
							src={solution.lottieSrc!}
							playing={playing}
							className={solution.lottieClassName}
						/>
					</div>
				) : hasImage ? (
					<div className="mb-4 flex size-20 items-center justify-center sm:size-24">
						<Image
							src={solution.imageSrc!}
							alt={solution.imageAlt ?? ""}
							width={96}
							height={96}
							unoptimized={solution.imageUnoptimized}
							className="size-full bg-transparent object-contain"
						/>
					</div>
				) : null}
				<h3 className="text-lg font-semibold tracking-tight">{solution.title}</h3>
				<p className="text-muted-foreground mt-2 text-justify text-sm leading-relaxed">
					{solution.description}
				</p>
			</div>
		</MotionEffect>
	)
}

export function Features() {
	return (
		<section id="solutions" className="relative overflow-hidden py-20 lg:py-28">
			<div className="from-primary/5 via-background absolute inset-0 bg-linear-to-br to-pink-500/5" />
			<div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
				<MotionEffect
					inView
					fade
					slide={{ direction: "up", offset: 24 }}
					transition={{ duration: 0.5 }}
					className="mx-auto mb-12 max-w-3xl text-center"
				>
					<p className="text-primary text-sm font-semibold tracking-[0.18em] uppercase">
						A single platform
					</p>
					<h2 className="mt-3 text-3xl font-bold tracking-tight lg:text-5xl">
						A Solution for every Notarization
					</h2>
					<p className="text-muted-foreground mt-4 text-justify text-lg">
						One workflow from intake to sealed document — for clients, notaries, and compliance
						review.
					</p>
				</MotionEffect>

				<div className="grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
					{solutions.map((solution, index) => (
						<FeatureSolutionCard key={solution.title} solution={solution} index={index} />
					))}
				</div>
			</div>
		</section>
	)
}
