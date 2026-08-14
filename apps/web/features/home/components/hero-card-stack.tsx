"use client"

import Image from "next/image"
import { Mail01Icon, UserAdd01Icon, UserIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import CardSwap, { Card } from "@/core/components/CardSwap"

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

export function HeroCardStack() {
	return (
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
	)
}
