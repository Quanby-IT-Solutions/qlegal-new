"use client"

import * as React from "react"
import Image from "next/image"

import { HowItWorksLottie } from "@/features/home/components/how-it-works-lottie"
import { MotionEffect } from "@/features/home/ui/motion-effect"

/**
 * Four steps, mirroring the client workflow described in the FAQ.
 * CTA lives in pricing / final CTA — this section is the product story only.
 */
type HowItWorksStep = {
	title: string
	lottieSrc: string | null
	imageSrc: string | null
	imageAlt: string | null
	items: readonly string[]
}

const steps: HowItWorksStep[] = [
	{
		title: "Upload Document",
		lottieSrc: "/home/lottie/upload_a_document_2.json",
		imageSrc: null,
		imageAlt: null,
		items: [
			"Upload your signed or unsigned electronic document",
			"Choose in-person (IEN) or remote (REN) electronic notarization",
			"Select the type of notarial act or document",
			"Submit the request for online ENP review",
		],
	},
	{
		title: "Review & Pay",
		lottieSrc: "/home/lottie/review_and_pay.json",
		imageSrc: null,
		imageAlt: null,
		items: ["Review the ENP quote", "Pay online or in cash, where available"],
	},
	{
		title: "Verify & Sign",
		lottieSrc: "/home/lottie/review_and_sign.json",
		imageSrc: null,
		imageAlt: null,
		items: [
			"Complete liveness and KYC verification",
			"Confirm session and location requirements",
			"Acknowledge the document contents",
			"Sign the document electronically",
		],
	},
	{
		title: "Notarization Complete",
		lottieSrc: null,
		imageSrc: "/home/gold_seal/qlegal_gold_seal.png",
		imageAlt: "QLegal gold seal",
		items: ["Receive the completed notarized document", "View, download, or verify the record"],
	},
]

function HowItWorksStepCard({ step, index }: { step: HowItWorksStep; index: number }) {
	const [hovered, setHovered] = React.useState(false)
	const [toggled, setToggled] = React.useState(false)
	const playing = hovered || toggled
	const hasLottie = Boolean(step.lottieSrc)
	const hasMedia = hasLottie || Boolean(step.imageSrc)

	return (
		<MotionEffect
			inView
			fade
			slide={{ direction: "up", offset: 20 }}
			delay={index * 0.06}
			transition={{ duration: 0.45 }}
			className="group bg-background/80 hover:border-primary/30 hover:shadow-primary/10 w-full rounded-lg border p-6 shadow-sm backdrop-blur transition-all duration-300 hover:-translate-y-1 hover:shadow-lg sm:p-7"
			onMouseEnter={() => setHovered(true)}
			onMouseLeave={() => setHovered(false)}
			onFocus={() => setHovered(true)}
			onBlur={() => setHovered(false)}
		>
			<div
				className={`flex w-full flex-col text-left ${hasLottie ? "cursor-pointer" : ""}`}
				role={hasLottie ? "button" : undefined}
				tabIndex={hasLottie ? 0 : undefined}
				aria-pressed={hasLottie ? toggled : undefined}
				aria-label={
					hasLottie
						? `${step.title}. ${playing ? "Animation playing" : "Play animation"}`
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
				<div className="mb-5 flex items-start gap-3">
					<span
						className="text-muted-foreground/40 group-hover:text-primary/45 text-3xl font-bold tabular-nums transition-colors duration-300"
						aria-hidden
					>
						{index + 1}
					</span>
					{hasMedia ? (
						<div className="ml-auto flex size-24 shrink-0 items-center justify-center sm:size-28 lg:size-32">
							{step.lottieSrc ? (
								<HowItWorksLottie src={step.lottieSrc} playing={playing} />
							) : step.imageSrc ? (
								<Image
									src={step.imageSrc}
									alt={step.imageAlt ?? ""}
									width={128}
									height={128}
									className="size-full object-contain"
								/>
							) : null}
						</div>
					) : null}
				</div>
				<h3 className="text-lg font-semibold">{step.title}</h3>
				<ul className="text-muted-foreground mt-2 space-y-2 text-sm leading-relaxed">
					{step.items.map(item => (
						<li key={item} className="flex gap-2 text-left">
							<span className="bg-primary mt-2 size-1.5 shrink-0 rounded-full" aria-hidden />
							<span>{item}</span>
						</li>
					))}
				</ul>
			</div>
		</MotionEffect>
	)
}

export function HowItWorks() {
	return (
		<section id="how-it-works" className="relative overflow-hidden py-20 lg:py-28">
			<div className="from-background via-primary/5 absolute inset-0 bg-linear-to-br to-pink-500/5" />
			<div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
				<MotionEffect
					inView
					fade
					slide={{ direction: "up", offset: 24 }}
					transition={{ duration: 0.5 }}
					className="mx-auto mb-12 max-w-3xl text-center"
				>
					<p className="text-primary text-sm font-semibold tracking-[0.18em] uppercase">
						How it works
					</p>
					<h2 className="mt-3 text-3xl font-bold tracking-tight lg:text-5xl">
						Complete an electronic notarization request online
					</h2>
					<p className="text-muted-foreground mt-4 text-justify text-lg">
						No unnecessary office visits. No printing. No couriers. Start the electronic
						notarization workflow in your browser and complete the required ENP review, identity
						verification, signing, and record steps online.
					</p>
				</MotionEffect>

				<ol className="grid gap-5 md:grid-cols-2 lg:grid-cols-4">
					{steps.map((step, index) => (
						<li key={step.title} className="flex">
							<HowItWorksStepCard step={step} index={index} />
						</li>
					))}
				</ol>
			</div>
		</section>
	)
}
