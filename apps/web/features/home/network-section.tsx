"use client"

import type { Route } from "next"
import Image from "next/image"
import Link from "next/link"
import {
	ArrowRight01Icon,
	Calendar03Icon,
	Coins01Icon,
	LaptopIcon,
	PresentationBarChart01Icon,
	ThumbsUpIcon,
	UserIcon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { brand } from "@/core/brand/brand"
import { buttonVariants } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"
import { ConnectedPhilippinesAccent } from "@/features/home/connected-philippines-accent"
import { EventPosterAttribution } from "@/features/home/event-poster-attribution"
import { landingCardHoverClassName } from "@/features/home/lib/landing-card-styles"
import { notarioEvents } from "@/features/home/lib/notario-events"
import { QuanbyLegalAttribution } from "@/features/home/quanby-legal-attribution"
import { MotionEffect } from "@/features/home/ui/motion-effect"

const networkNodes = [
	{
		icon: UserIcon,
		title: "Webinars",
		subtitle: (
			<>
				Electrical notarial facility <QuanbyLegalAttribution className="mx-1 w-20" /> walkthrough
				and onboarding
			</>
		),
	},
	{
		icon: LaptopIcon,
		title: "Online Training Sessions",
		subtitle: "Online hands-on training",
	},
	{
		icon: PresentationBarChart01Icon,
		title: "Onsite Training Schedule",
		subtitle: "Enterprise onsite training",
	},
	{
		icon: Calendar03Icon,
		title: "Join us at these events",
		subtitle: `Meet the ${brand.shortName} team and discover what’s next`,
	},
] as const

export function NetworkSection() {
	return (
		<section
			id="network"
			className="relative overflow-x-clip border-y border-[var(--brand-royal)]/15 py-12 sm:py-16 lg:py-24 dark:border-[var(--brand-royal)]/25"
			aria-labelledby="network-title"
		>
			{/* Cityscape background — light/dark veils keep cards readable */}
			<div className="pointer-events-none absolute inset-0" aria-hidden>
				<Image
					src="/home/network-section-cityscape.png"
					alt=""
					fill
					priority={false}
					sizes="100vw"
					className="object-cover object-[center_35%] opacity-100 dark:opacity-55"
				/>
				{/* Soft blue veil over the photo — light */}
				<div className="absolute inset-0 bg-[linear-gradient(180deg,color-mix(in_srgb,var(--brand-royal)_12%,#ffffff)_0%,color-mix(in_srgb,#e8eef8_72%,transparent)_42%,color-mix(in_srgb,#f4f7fc_88%,transparent)_100%)] dark:hidden" />
				{/* Soft midnight veil over the photo — dark */}
				<div className="absolute inset-0 hidden bg-[linear-gradient(180deg,color-mix(in_srgb,var(--brand-midnight)_72%,transparent)_0%,color-mix(in_srgb,var(--brand-midnight-muted)_55%,transparent)_38%,color-mix(in_srgb,var(--brand-midnight)_78%,transparent)_100%)] dark:block" />
			</div>

			<div className="relative z-10 mx-auto max-w-7xl px-6 min-[1920px]:max-w-[112rem] min-[1920px]:px-28 min-[2560px]:max-w-[min(160rem,92vw)] min-[2560px]:px-32 sm:px-10 lg:px-14 xl:max-w-[88rem] xl:px-20 2xl:max-w-[100rem] 2xl:px-24">
				{/*
				  Header grid keeps the script accent in its own column on xl+
				  so it never overlaps the centered title/description.
				*/}
				<div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,40rem)_minmax(0,1fr)] xl:gap-4">
					<div className="hidden xl:block" aria-hidden />
					<MotionEffect
						inView
						fade
						slide={{ direction: "up", offset: 24 }}
						transition={{ duration: 0.5, ease: "easeOut" }}
						className="mx-auto w-full max-w-3xl text-center xl:mx-0"
					>
						<h2
							id="network-title"
							className="text-2xl font-bold tracking-tight text-[var(--brand-navy)] sm:text-3xl md:text-4xl dark:text-white"
						>
							One Network. One Trusted Experience.
						</h2>
						<p className="text-muted-foreground mt-3 text-base leading-relaxed sm:text-lg">
							{brand.name} connects the people who need notarization with the ENPs and institutions
							that deliver it under one secure, Supreme Court–aligned electrical notarial facility{" "}
							<QuanbyLegalAttribution className="mx-1 w-24" />.
						</p>
					</MotionEffect>
					<div className="flex justify-center xl:justify-end xl:pt-2">
						<ConnectedPhilippinesAccent />
					</div>
				</div>

				<div className="mt-12">
					<EventsGrid />
				</div>

				<div className="mt-10 grid gap-4 lg:grid-cols-2 lg:gap-5">
					<MotionEffect
						inView
						fade
						slide={{ direction: "up", offset: 22 }}
						transition={{ duration: 0.45, ease: "easeOut" }}
						className="h-full"
					>
						<div
							className={cn(
								"group flex h-full items-start gap-4 rounded-xl border border-[var(--brand-royal)]/10 bg-white p-6 shadow-[0_10px_30px_-12px_rgba(2,26,74,0.18)] sm:gap-5 sm:p-7",
								"dark:border-white/10 dark:bg-[var(--brand-midnight-elevated)] dark:shadow-none",
								landingCardHoverClassName
							)}
						>
							<span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-[var(--brand-royal)]/10 text-[var(--brand-navy)] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.03] sm:size-14 dark:text-[var(--brand-royal-soft)]">
								<HugeiconsIcon
									icon={Coins01Icon}
									strokeWidth={1.75}
									className="size-6 sm:size-7"
									aria-hidden
								/>
							</span>
							<div className="min-w-0 flex-1">
								<h3 className="text-lg font-bold tracking-tight text-[var(--brand-navy)] dark:text-white">
									Transparent and Fair Fees
								</h3>
								<p className="text-muted-foreground mt-2 text-sm leading-relaxed">
									Notarial fees are set in accordance with Supreme Court rules. You can view an
									estimate before you start.
								</p>
								<Link
									href={"/#faqs" as Route}
									className={cn(
										buttonVariants({ variant: "outline", size: "sm" }),
										"mt-4 inline-flex border-[var(--brand-navy)]/30 bg-white text-[var(--brand-navy)] hover:bg-[var(--brand-royal)]/5 dark:border-white/25 dark:bg-transparent dark:text-white"
									)}
								>
									See Estimated Fees
									<HugeiconsIcon
										icon={ArrowRight01Icon}
										strokeWidth={2}
										className="size-4"
										aria-hidden
									/>
								</Link>
							</div>
						</div>
					</MotionEffect>

					<MotionEffect
						inView
						fade
						slide={{ direction: "up", offset: 22 }}
						delay={0.06}
						transition={{ duration: 0.45, ease: "easeOut" }}
						className="h-full"
					>
						<div
							className={cn(
								"group flex h-full items-start gap-4 rounded-xl border border-[var(--brand-royal)]/10 bg-white p-6 shadow-[0_10px_30px_-12px_rgba(2,26,74,0.18)] sm:gap-5 sm:p-7",
								"dark:border-white/10 dark:bg-[var(--brand-midnight-elevated)] dark:shadow-none",
								landingCardHoverClassName
							)}
						>
							<span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-[var(--brand-royal)]/10 text-[var(--brand-navy)] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.03] sm:size-14 dark:text-[var(--brand-royal-soft)]">
								<HugeiconsIcon
									icon={ThumbsUpIcon}
									strokeWidth={1.75}
									className="size-6 sm:size-7"
									aria-hidden
								/>
							</span>
							<div className="min-w-0 flex-1">
								<h3 className="text-lg font-bold tracking-tight text-[var(--brand-navy)] dark:text-white">
									A More Accessible Legal Service
								</h3>
								<p className="text-muted-foreground mt-2 text-sm leading-relaxed">
									Save time. Reduce travel costs. Get the same legal validity with the convenience
									of a digital experience.
								</p>
							</div>
						</div>
					</MotionEffect>
				</div>
			</div>
		</section>
	)
}

export function EventsGrid() {
	const visibleNetworkNodes = notarioEvents.length > 0 ? networkNodes : networkNodes.slice(0, -1)
	const hasUpcomingEvents = notarioEvents.length > 0

	return (
		<ol className="grid gap-4 sm:grid-cols-3 sm:gap-5 lg:grid-cols-3 lg:gap-6">
			{visibleNetworkNodes.map((node, index) => {
				const isEventsNode = node.title === "Join us at these events"
				return (
					<li
						key={node.title}
						className={cn("relative min-w-0", isEventsNode && "sm:col-span-3 lg:col-span-3")}
					>
						{index <
						(hasUpcomingEvents ? networkNodes.length - 2 : visibleNetworkNodes.length - 1) ? (
							<span
								className="pointer-events-none absolute top-1/2 left-full z-20 hidden h-0.5 w-6 -translate-y-1/2 lg:block"
								aria-hidden
							>
								<span className="absolute inset-y-0 right-2 left-0 my-auto h-0.5 rounded-full bg-[var(--brand-royal)] dark:bg-[var(--brand-royal-soft)]" />
								<span className="absolute top-1/2 right-0 size-0 -translate-y-1/2 border-y-[7px] border-l-[11px] border-y-transparent border-l-[var(--brand-royal)] dark:border-l-[var(--brand-royal-soft)]" />
							</span>
						) : null}

						<MotionEffect
							inView
							fade
							slide={{ direction: "up", offset: 22 }}
							delay={index * 0.05}
							transition={{ duration: 0.45, ease: "easeOut" }}
							className="h-full"
						>
							<div
								className={cn(
									"group border-border/60 bg-background flex h-full w-full flex-col items-center rounded-2xl border px-4 py-5 text-center sm:px-5 sm:py-6",
									landingCardHoverClassName
								)}
							>
								<span className="mb-3 flex size-16 items-center justify-center rounded-2xl bg-[var(--brand-royal)]/8 text-[var(--brand-royal)] sm:size-20">
									<HugeiconsIcon
										icon={node.icon}
										strokeWidth={1.75}
										className="size-10 sm:size-12"
										aria-hidden
									/>
								</span>
								<h3 className="text-lg font-bold tracking-tight text-[var(--brand-navy)] dark:text-white">
									{node.title}
								</h3>
								<p className="text-muted-foreground mt-1 text-sm leading-relaxed">
									{node.subtitle}
								</p>
								{isEventsNode ? (
									<ul className="mt-4 grid w-full grid-flow-row-dense gap-4 text-left sm:grid-cols-2 lg:grid-cols-4">
										{notarioEvents.map(event => {
											const isLandscape = event.width > event.height
											return (
												<li
													key={event.id}
													className={cn(
														"flex flex-col gap-4 rounded-xl border border-[var(--brand-royal)]/15 bg-[var(--brand-royal)]/5 p-4",
														isLandscape && "sm:col-span-2"
													)}
												>
													<a
														href="#notarioph-events"
														className="relative block overflow-hidden rounded-lg border bg-white focus-visible:outline-2 focus-visible:outline-offset-2"
														aria-label={`View poster: ${event.title}`}
													>
														<Image
															src={event.src}
															alt={event.alt}
															width={event.width}
															height={event.height}
															sizes={
																isLandscape
																	? "(max-width: 640px) 90vw, (max-width: 1024px) 80vw, 560px"
																	: "(max-width: 640px) 90vw, (max-width: 1024px) 40vw, 280px"
															}
															className="h-auto w-full"
														/>
														<EventPosterAttribution landscape={isLandscape} />
													</a>
													<div className={cn("min-w-0", isLandscape && "lg:mt-auto")}>
														<p className="text-xs font-semibold text-[var(--brand-royal)]">
															{event.category}
														</p>
														<h4 className="mt-1 text-lg font-bold text-[var(--brand-navy)] dark:text-white">
															{event.title}
														</h4>
														<time
															dateTime={event.date}
															className="mt-2 block text-sm font-semibold"
														>
															{event.dateLabel}
														</time>
														{event.time ? (
															<p className="text-muted-foreground mt-1 text-sm">{event.time}</p>
														) : null}
														{event.location ? (
															<p className="text-muted-foreground mt-1 text-xs leading-relaxed">
																{event.location}
															</p>
														) : null}
													</div>
												</li>
											)
										})}
									</ul>
								) : null}
								{isEventsNode ? (
									<a
										href="#notarioph-events"
										className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-lg px-2 text-sm font-semibold text-[var(--brand-royal)] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2"
									>
										View event posters{" "}
										<HugeiconsIcon icon={ArrowRight01Icon} className="size-4" aria-hidden />
									</a>
								) : null}
							</div>
						</MotionEffect>
					</li>
				)
			})}
		</ol>
	)
}
