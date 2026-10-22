"use client"

import type { Route } from "next"
import Image from "next/image"
import Link from "next/link"
import {
	ArrowRight01Icon,
	ChartBarLineIcon,
	LaptopIcon,
	SecurityCheckIcon,
	UserGroupIcon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { motion, useReducedMotion } from "motion/react"

import { brand } from "@/core/brand/brand"
import { buttonVariants } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"
import { exploreForEnpsHref } from "@/features/home/lib/landing-cta-urls"
import { MotionEffect } from "@/features/home/ui/motion-effect"

const features = [
	{
		icon: LaptopIcon,
		title: "Digital Workspace",
		description: "Manage your practice in one place.",
	},
	{
		icon: UserGroupIcon,
		title: "Connect with Clients",
		description: "Serve clients beyond the traditional office.",
	},
	{
		icon: SecurityCheckIcon,
		title: "Secure Workflows",
		description: "Identity verification, electronic documents and digital notarial records.",
	},
	{
		icon: ChartBarLineIcon,
		title: "Built for ENPs",
		description: "Tools and support designed for the electronic notarization process.",
	},
] as const

function MoreClientsAccent({ className }: { className?: string }) {
	const shouldReduceMotion = useReducedMotion()

	return (
		<motion.p
			aria-hidden
			className={cn(
				"pointer-events-none font-[family-name:var(--font-script)] text-[1.65rem] leading-[1.15] font-semibold tracking-normal text-[var(--brand-navy)] select-none sm:text-[1.9rem] lg:text-[2.05rem]",
				"rotate-[-8deg] dark:text-[var(--brand-royal-soft)]",
				className
			)}
			animate={shouldReduceMotion ? undefined : { y: [0, -8, 0] }}
			transition={
				shouldReduceMotion
					? undefined
					: {
							duration: 4.2,
							repeat: Number.POSITIVE_INFINITY,
							ease: "easeInOut",
						}
			}
		>
			More clients.
			<br />
			A more connected
			<br />
			<span className="relative inline-block pb-1">
				Philippines.
				<svg
					className="absolute -bottom-0.5 left-[-4%] h-2.5 w-[108%] text-[var(--brand-red)]"
					viewBox="0 0 180 12"
					fill="none"
					xmlns="http://www.w3.org/2000/svg"
					aria-hidden
				>
					<path
						d="M2 8.5C28 4.5 54 3 90 4.5C126 6 152 7.5 178 5"
						stroke="currentColor"
						strokeWidth="3.5"
						strokeLinecap="round"
					/>
				</svg>
			</span>
		</motion.p>
	)
}

/** ENP / lawyer recruitment band — not linked from the navbar. */
export function EnpPractice() {
	return (
		<section
			id="enp-practice"
			className="relative overflow-x-clip border-t border-[var(--brand-navy)]/8 bg-white dark:border-white/8 dark:bg-[var(--brand-midnight)]"
			aria-labelledby="enp-practice-title"
		>
			{/* Full-height right visual — fades in from the left via opacity mask */}
			<div
				aria-hidden
				className="pointer-events-none absolute inset-y-0 right-0 hidden w-[48%] lg:block xl:w-[46%]"
			>
				<div
					className="absolute inset-0 opacity-[0.55] dark:opacity-40"
					style={{
						WebkitMaskImage:
							"linear-gradient(90deg, transparent 0%, rgba(0,0,0,0.35) 18%, rgba(0,0,0,0.85) 42%, #000 62%)",
						maskImage:
							"linear-gradient(90deg, transparent 0%, rgba(0,0,0,0.35) 18%, rgba(0,0,0,0.85) 42%, #000 62%)",
					}}
				>
					<Image
						src="/home/enp-practice-laptop.png"
						alt=""
						fill
						priority={false}
						sizes="48vw"
						className="object-cover object-[center_40%]"
					/>
				</div>
				<div className="absolute top-10 right-[8%] z-[1] xl:top-14 xl:right-[10%]">
					<MoreClientsAccent />
				</div>
				<div className="absolute right-[10%] bottom-14 z-[1] max-w-[11rem] text-right xl:right-[12%] xl:bottom-16">
					<p className="text-base font-bold tracking-[0.12em] text-[var(--brand-navy)] uppercase dark:text-white">
						Secure.
						<br />
						Efficient.
						<br />
						Future-ready.
					</p>
					<span className="mt-2 ml-auto block h-0.5 w-12 rounded-full bg-[var(--brand-red)]" />
				</div>
			</div>

			<div className="relative z-10 mx-auto grid max-w-7xl items-center gap-10 px-6 pt-12 pb-0 min-[1920px]:max-w-[112rem] min-[1920px]:px-28 min-[2560px]:max-w-[min(160rem,92vw)] min-[2560px]:px-32 sm:px-10 sm:pt-16 lg:min-h-[36rem] lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] lg:gap-0 lg:px-14 lg:py-20 xl:min-h-[40rem] xl:max-w-[88rem] xl:px-20 2xl:max-w-[100rem] 2xl:px-24">
				<MotionEffect
					inView
					fade
					slide={{ direction: "up", offset: 24 }}
					transition={{ duration: 0.5, ease: "easeOut" }}
					className="relative z-10 text-center sm:text-left lg:pr-8 xl:pr-12"
				>
					<p className="text-xs font-bold tracking-[0.18em] text-[var(--brand-navy)] uppercase sm:text-[0.7rem] dark:text-[var(--brand-royal-soft)]">
						For Electronic Notaries Public &amp; Lawyers
					</p>
					<h2
						id="enp-practice-title"
						className="mx-auto mt-3 max-w-xl text-3xl font-bold tracking-tight text-[var(--brand-navy)] sm:mx-0 sm:text-4xl md:text-[2.65rem] md:leading-[1.08] dark:text-white"
					>
						Take Your Notarial Practice <span className="text-[var(--brand-red)]">Online.</span>
					</h2>
					<p className="mx-auto mt-4 max-w-lg text-base leading-relaxed text-[var(--brand-navy)]/80 sm:mx-0 sm:text-lg dark:text-white/75">
						Be part of the {brand.name} network and serve clients through a secure platform built
						for electronic notarization.
					</p>

					<ul className="mt-8 grid list-none gap-5 sm:grid-cols-2 lg:grid-cols-4 lg:gap-0">
						{features.map((feature, index) => (
							<li
								key={feature.title}
								className={cn(
									"flex flex-col items-center gap-2 text-center sm:items-start sm:text-left lg:px-3 xl:px-4",
									index > 0 &&
										"lg:border-l lg:border-[var(--brand-navy)]/15 dark:lg:border-white/15"
								)}
							>
								<span className="flex size-9 items-center justify-center text-[var(--brand-navy)] dark:text-[var(--brand-royal-soft)]">
									<HugeiconsIcon
										icon={feature.icon}
										strokeWidth={1.75}
										className="size-7"
										aria-hidden
									/>
								</span>
								<h3 className="text-sm font-bold tracking-tight text-[var(--brand-navy)] dark:text-white">
									{feature.title}
								</h3>
								<p className="text-muted-foreground text-xs leading-relaxed sm:text-[0.8rem]">
									{feature.description}
								</p>
							</li>
						))}
					</ul>

					<Link
						href={exploreForEnpsHref() as Route}
						className={cn(
							buttonVariants({ variant: "default", size: "lg" }),
							"mx-auto mt-9 flex w-fit bg-[var(--brand-navy)] text-white hover:bg-[var(--brand-navy)]/90 sm:mx-0 dark:bg-[var(--brand-royal)] dark:hover:bg-[var(--brand-royal)]/90"
						)}
					>
						Explore {brand.shortName} for ENPs
						<HugeiconsIcon icon={ArrowRight01Icon} strokeWidth={2} className="size-4" aria-hidden />
					</Link>
				</MotionEffect>

				{/* Mobile / tablet visual — full-bleed laptop with soft top fade into content */}
				<MotionEffect
					inView
					fade
					slide={{ direction: "up", offset: 22 }}
					delay={0.08}
					transition={{ duration: 0.5, ease: "easeOut" }}
					className="relative -mx-6 min-h-[22rem] w-[calc(100%+3rem)] overflow-hidden sm:-mx-10 sm:min-h-[26rem] sm:w-[calc(100%+5rem)] lg:hidden"
				>
					<div
						className="absolute inset-0 opacity-80 dark:opacity-55"
						style={{
							WebkitMaskImage:
								"linear-gradient(180deg, transparent 0%, rgba(0,0,0,0.35) 12%, rgba(0,0,0,0.85) 32%, #000 48%)",
							maskImage:
								"linear-gradient(180deg, transparent 0%, rgba(0,0,0,0.35) 12%, rgba(0,0,0,0.85) 32%, #000 48%)",
						}}
					>
						<Image
							src="/home/enp-practice-laptop.png"
							alt={`Laptop showing an electronic notarization workspace on ${brand.name}`}
							fill
							priority={false}
							sizes="100vw"
							className="object-cover object-[center_40%]"
						/>
					</div>
					<div className="absolute top-6 right-5 z-[1] sm:top-8 sm:right-8">
						<MoreClientsAccent />
					</div>
					<div className="absolute right-5 bottom-8 z-[1] max-w-[11rem] text-right sm:right-8 sm:bottom-10">
						<p className="text-sm font-bold tracking-[0.12em] text-[var(--brand-navy)] uppercase sm:text-base dark:text-white">
							Secure.
							<br />
							Efficient.
							<br />
							Future-ready.
						</p>
						<span
							aria-hidden
							className="mt-2 ml-auto block h-0.5 w-12 rounded-full bg-[var(--brand-red)]"
						/>
					</div>
				</MotionEffect>

				{/* Desktop spacer so the grid keeps the right column for the absolute image */}
				<div className="hidden lg:block" aria-hidden />
			</div>
		</section>
	)
}
