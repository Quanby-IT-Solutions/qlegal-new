"use client"

import { useEffect, useState } from "react"
import type { Route } from "next"
import Image from "next/image"
import Link from "next/link"
import { Calendar03Icon, ExternalLink } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import MuxPlayer from "@mux/mux-player-react"

import { brand, isNotarioPh } from "@/core/brand/brand"
import { buttonVariants } from "@/core/components/ui/button"
import {
	Carousel,
	CarouselContent,
	CarouselItem,
	CarouselNext,
	CarouselPrevious,
	type CarouselApi,
} from "@/core/components/ui/carousel"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/core/components/ui/tabs"
import { cn } from "@/core/lib/utils"
import { EventPosterAttribution } from "@/features/home/event-poster-attribution"
import { MUX_ACCENT, resolveMuxPosterSrc } from "@/features/home/lib/home-demo-video-config"
import { notarioEvents } from "@/features/home/lib/notario-events"
import { usePosterCarouselRotation } from "@/features/home/lib/use-poster-carousel-rotation"
import { env } from "@/env"

const slides = [
	{
		src: "/update/update-1.jpg",
		alt: "Supreme Court explanation of an Electronic Notary Public (ENP)",
	},
	{
		src: "/update/update-2.jpg",
		alt: "Required documents for applying to become an Electronic Notary Public",
	},
	{
		src: "/update/update-3.jpg",
		alt: "Five-step Electronic Notary Public commissioning process",
	},
	{
		src: "/update/update-4.jpg",
		alt: "Electronic notarial commission applications begin on August 10, 2026",
	},
] as const

const externalLinks = [
	["ENS microsite", "https://sc.judiciary.gov.ph/enotarization/"],
	["ENS Helpdesk", "https://tinyurl.com/ENSHelpdeskForm"],
	["Read the Rules", "https://tinyurl.com/RulesOnElectronicNotarization"],
] as const

const FACEBOOK_POST_HREF = "https://www.facebook.com/share/p/1GHaTh6BD8/"

const trainingSlides = [
	{
		src: "/training/training-1.jpg",
		alt: `${brand.shortName} webinar: platform walkthrough and onboarding; scan the poster QR code to register`,
	},
	{
		src: "/training/training-2.jpg",
		alt: `${brand.shortName} enterprise online hands-on training; scan the poster QR code to register`,
	},
	{
		src: "/training/training-3.jpg",
		alt: `${brand.shortName} enterprise onsite training; scan the poster QR code to register`,
	},
] as const

export function EnsCommissionAnnouncement(_props: { isLoggedIn?: boolean }) {
	const [activeTab, setActiveTab] = useState<string | null>(
		isNotarioPh ? "notarization-guide" : "video"
	)
	const [eventsApi, setEventsApi] = useState<CarouselApi>()
	const [trainingApi, setTrainingApi] = useState<CarouselApi>()
	usePosterCarouselRotation(trainingApi, isNotarioPh && activeTab === "training")
	const [selectedEventIndex, setSelectedEventIndex] = useState(0)
	const selectedEvent = notarioEvents[selectedEventIndex] ?? notarioEvents[0]
	const playbackId =
		env.NEXT_PUBLIC_NOTARIO_DEMO_MUX_PLAYBACK_ID?.trim() ||
		"NpUs9RSJq1ZTj15xY02eJnc6nc3nPhcpy02szIhcCYTzA"

	useEffect(() => {
		if (!eventsApi) return
		const syncSelected = () => setSelectedEventIndex(eventsApi.selectedScrollSnap())
		syncSelected()
		eventsApi.on("select", syncSelected)
		eventsApi.on("reInit", syncSelected)
		return () => {
			eventsApi.off("select", syncSelected)
			eventsApi.off("reInit", syncSelected)
		}
	}, [eventsApi])

	useEffect(() => {
		const activateAnnouncement = () => {
			if (window.location.hash === "#upcoming-events") setActiveTab("announcement")
			if (window.location.hash === "#notarioph-events")
				setActiveTab(isNotarioPh ? "training" : "events")
		}
		const handleAnchorClick = (event: MouseEvent) => {
			if (!(event.target instanceof Element)) return
			const anchor = event.target.closest("a[href]")
			if (!(anchor instanceof HTMLAnchorElement)) return
			if (
				["#upcoming-events", "#notarioph-events"].includes(anchor.hash) &&
				anchor.pathname === window.location.pathname
			) {
				setActiveTab(
					anchor.hash === "#notarioph-events"
						? isNotarioPh
							? "training"
							: "events"
						: "announcement"
				)
			}
		}
		activateAnnouncement()
		window.addEventListener("hashchange", activateAnnouncement)
		document.addEventListener("click", handleAnchorClick)
		return () => {
			window.removeEventListener("hashchange", activateAnnouncement)
			document.removeEventListener("click", handleAnchorClick)
		}
	}, [])

	return (
		<section
			id="ens-announcement"
			aria-label={`${brand.shortName} videos, announcements, ${isNotarioPh ? "trainings and webinars" : "events, and training"}`}
			className="bg-muted/20 relative overflow-hidden border-y py-16 lg:py-24"
		>
			<span id="upcoming-events" aria-hidden className="absolute top-0 scroll-mt-24" />
			<span id="notarioph-events" aria-hidden className="absolute top-0 scroll-mt-24" />
			<div className="from-primary/8 via-background pointer-events-none absolute inset-0 bg-linear-to-br to-pink-500/8" />
			<Tabs value={activeTab} onValueChange={setActiveTab} className="relative gap-8">
				<div className="mx-auto w-[calc(100%-2rem)] max-w-3xl overflow-x-auto rounded-full p-1">
					<TabsList
						aria-label={`Explore ${brand.shortName}`}
						className={cn(
							"bg-background/80 h-12 w-full rounded-full border p-1",
							isNotarioPh ? "min-w-[38rem]" : "min-w-[32rem]"
						)}
					>
						{[
							...(isNotarioPh
								? ([["Notarization Guide", "notarization-guide"]] as const)
								: []),
							["Video", "video"],
							["Announcements", "announcement"],
							...(!isNotarioPh ? ([["Events", "events"]] as const) : []),
							isNotarioPh
								? (["Trainings & Webinars", "training"] as const)
								: (["Training", "training"] as const),
						].map(([label, value]) => (
							<TabsTrigger
								key={value}
								value={value}
								className="data-active:bg-primary min-h-10 rounded-full px-3 py-2 text-xs font-semibold transition-colors duration-300 ease-out data-active:text-white motion-reduce:transition-none sm:px-4 sm:text-sm"
							>
								{label}
							</TabsTrigger>
						))}
					</TabsList>
				</div>
				{isNotarioPh ? (
					<TabsContent
						value="notarization-guide"
						className="animate-in fade-in slide-in-from-bottom-2 mx-auto grid max-w-7xl items-center gap-10 px-4 text-base duration-300 ease-out motion-reduce:animate-none sm:px-6 lg:grid-cols-[0.9fr_1.1fr] lg:gap-16 lg:px-8"
					>
						<div>
							<p className="text-primary border-primary/20 bg-primary/10 mb-4 inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold tracking-wide uppercase">
								<HugeiconsIcon
									icon={Calendar03Icon}
									className="size-4"
									strokeWidth={2}
									aria-hidden
								/>
								5-minute platform walkthrough
							</p>
							<h2 className="text-3xl font-bold tracking-tight text-[var(--brand-navy)] sm:text-4xl dark:text-white">
								Notarization &amp; Verification
							</h2>
							<p className="text-muted-foreground mt-5 leading-relaxed">
								See how in-person electronic notarization (IEN) and remote electronic notarization
								(REN) work in {brand.shortName}, from identity verification and document upload to
								ENP review, quotations, and electronic signing.
							</p>
							<p className="text-muted-foreground mt-3 leading-relaxed">
								Follow the client and ENP through the process, then learn how to access the
								completed document and use its QR code for verification.
							</p>
						</div>
						<div className="bg-background shadow-primary/10 w-full rounded-2xl border p-3 shadow-xl sm:p-5">
							<video
								controls
								playsInline
								preload="none"
								poster="/videos/notarioph-notarization-verification.jpg"
								src="/videos/notarioph-notarization-verification.mp4"
								aria-label={`${brand.shortName}: Notarization & Verification`}
								className="aspect-video w-full rounded-xl bg-[var(--brand-navy)]"
							>
								Your browser does not support embedded video.{" "}
								<a href="/videos/notarioph-notarization-verification.mp4">
									Watch the notarization guide
								</a>
								.
							</video>
							<p className="text-muted-foreground mt-3 text-center text-xs">
								{brand.shortName}: Notarization &amp; Verification · 4:59
							</p>
						</div>
					</TabsContent>
				) : null}
				<TabsContent
					value="video"
					className="animate-in fade-in slide-in-from-bottom-2 mx-auto grid max-w-7xl items-center gap-10 px-4 text-base duration-300 ease-out motion-reduce:animate-none sm:px-6 lg:grid-cols-[0.9fr_1.1fr] lg:gap-16 lg:px-8"
				>
					<div>
						<p className="text-primary border-primary/20 bg-primary/10 mb-4 inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold tracking-wide uppercase">
							<HugeiconsIcon icon={Calendar03Icon} className="size-4" strokeWidth={2} aria-hidden />
							{brand.name}
						</p>
						<h2 className="text-3xl font-bold tracking-tight text-[var(--brand-navy)] sm:text-4xl dark:text-white">
							The Future Needs You
						</h2>
						<p className="text-muted-foreground mt-5 leading-relaxed">
							Watch the {brand.shortName} video and discover the future of electronic notarization.
						</p>
						<p className="text-muted-foreground mt-3 leading-relaxed">
							Explore Announcements and {isNotarioPh ? "Trainings & Webinars" : "Training"} for news
							and learning resources.
						</p>
					</div>
					<div className="bg-background shadow-primary/10 w-full rounded-2xl border p-3 shadow-xl sm:p-5">
						<MuxPlayer
							playbackId={playbackId}
							streamType="on-demand"
							poster={resolveMuxPosterSrc(playbackId)}
							metadata={{ video_title: `${brand.shortName}: The Future Needs You` }}
							accentColor={MUX_ACCENT}
							playsInline
							preload="none"
							aria-label={`${brand.shortName}: The Future Needs You`}
							className="aspect-video w-full rounded-xl bg-[var(--brand-navy)]"
						/>
						<p className="text-muted-foreground mt-3 text-center text-xs">
							{brand.shortName}: The Future Needs You
						</p>
					</div>
				</TabsContent>
				<TabsContent
					value="announcement"
					className="animate-in fade-in slide-in-from-bottom-2 duration-300 ease-out motion-reduce:animate-none"
				>
					<CommissionAnnouncement autoRotate={isNotarioPh && activeTab === "announcement"} />
				</TabsContent>
				{!isNotarioPh ? (
					<TabsContent
						value="events"
						className="animate-in fade-in slide-in-from-bottom-2 mx-auto grid max-w-7xl items-center gap-10 px-4 text-base duration-300 ease-out motion-reduce:animate-none sm:px-6 lg:grid-cols-[0.9fr_1.1fr] lg:gap-16 lg:px-8"
					>
						<div>
							<p className="text-primary border-primary/20 bg-primary/10 mb-4 inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold tracking-wide uppercase">
								<HugeiconsIcon
									icon={Calendar03Icon}
									className="size-4"
									strokeWidth={2}
									aria-hidden
								/>
								Upcoming Events
							</p>
							<h2 className="text-3xl font-bold tracking-tight text-[var(--brand-navy)] sm:text-4xl dark:text-white">
								Join our upcoming events
							</h2>
							<p className="text-muted-foreground mt-5 leading-relaxed">
								Join {brand.name} webinars, online training sessions, and onsite events to learn how
								electronic notarization works, explore the platform, and connect with our team.
							</p>
							<p className="text-muted-foreground mt-3 leading-relaxed">
								Choose a session that fits your schedule. Visit the Training tab for session details
								and scan the registration QR code to reserve your place.
							</p>
						</div>
						<div className="bg-background shadow-primary/10 mx-auto w-full max-w-xl rounded-2xl border p-3 shadow-xl sm:p-5">
							{selectedEvent ? (
								<>
									<Carousel
										opts={{ loop: true }}
										setApi={setEventsApi}
										aria-label={`${brand.shortName} event posters`}
										className="@container"
									>
										<CarouselContent
											className="items-start transition-[height] duration-300 ease-out motion-reduce:transition-none"
											style={{
												height: `calc(100cqw * ${selectedEvent.height} / ${selectedEvent.width})`,
											}}
										>
											{notarioEvents.map(event => (
												<CarouselItem key={event.id}>
													<figure className="relative overflow-hidden rounded-xl">
														<Image
															src={event.src}
															alt={event.alt}
															width={event.width}
															height={event.height}
															sizes="(max-width: 640px) 90vw, 576px"
															className="h-auto w-full"
														/>
														<EventPosterAttribution landscape={event.width > event.height} />
													</figure>
												</CarouselItem>
											))}
										</CarouselContent>
										<CarouselPrevious
											className="left-1 sm:-left-12"
											aria-label="Previous event poster"
										/>
										<CarouselNext className="right-1 sm:-right-12" aria-label="Next event poster" />
									</Carousel>
									<p className="text-muted-foreground mt-3 text-center text-xs">
										Use the arrows or swipe to view all event posters.
									</p>
								</>
							) : (
								<p className="text-muted-foreground py-12 text-center text-sm">
									No upcoming events are scheduled right now.
								</p>
							)}
						</div>
					</TabsContent>
				) : null}
				<TabsContent
					value="training"
					className="animate-in fade-in slide-in-from-bottom-2 mx-auto grid max-w-7xl items-center gap-10 px-4 text-base duration-300 ease-out motion-reduce:animate-none sm:px-6 lg:grid-cols-[0.9fr_1.1fr] lg:gap-16 lg:px-8"
				>
					<div>
						<p className="text-primary border-primary/20 bg-primary/10 mb-4 inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold tracking-wide uppercase">
							<HugeiconsIcon icon={Calendar03Icon} className="size-4" strokeWidth={2} aria-hidden />
							ENP training
						</p>
						<h2 className="text-3xl font-bold tracking-tight text-[var(--brand-navy)] sm:text-4xl dark:text-white">
							{isNotarioPh ? "Trainings & Webinars" : "Training & webinars"}
						</h2>
						<p className="text-muted-foreground mt-5 leading-relaxed">
							Explore {brand.shortName}&apos;s platform walkthrough and onboarding webinar,
							enterprise online hands-on training, and enterprise onsite training.
						</p>
						<p className="text-muted-foreground mt-3 leading-relaxed">
							Scan the QR code on your preferred training poster to register.
						</p>
					</div>
					<div className="bg-background shadow-primary/10 mx-auto w-full max-w-xl rounded-2xl border p-3 shadow-xl sm:p-5">
						<Carousel
							opts={{ loop: true }}
							setApi={setTrainingApi}
							aria-label={`${brand.shortName} training and webinar posters`}
						>
							<CarouselContent>
								{trainingSlides.map(slide => (
									<CarouselItem key={slide.src}>
										<div className="bg-muted overflow-hidden rounded-xl border">
											<Image
												src={slide.src}
												alt={slide.alt}
												width={1200}
												height={1200}
												sizes="(max-width: 1024px) 90vw, 50vw"
												className="h-auto w-full"
											/>
										</div>
									</CarouselItem>
								))}
							</CarouselContent>
							<CarouselPrevious
								className="left-1 sm:-left-12"
								aria-label="Previous training poster"
							/>
							<CarouselNext className="right-1 sm:-right-12" aria-label="Next training poster" />
						</Carousel>
						<p className="text-muted-foreground mt-3 text-center text-xs">
							Use the arrows or swipe to view all three training posters.
						</p>
					</div>
				</TabsContent>
			</Tabs>
		</section>
	)
}

function CommissionAnnouncement({ autoRotate }: { autoRotate: boolean }) {
	const [api, setApi] = useState<CarouselApi>()
	usePosterCarouselRotation(api, autoRotate)
	return (
		<div aria-labelledby="ens-announcement-title">
			<div className="relative mx-auto grid max-w-7xl items-center gap-10 px-4 min-[1920px]:max-w-[112rem] min-[1920px]:px-14 min-[2560px]:max-w-[min(160rem,92vw)] min-[2560px]:px-16 sm:px-6 lg:grid-cols-[0.9fr_1.1fr] lg:gap-16 lg:px-8 xl:max-w-[88rem] 2xl:max-w-[100rem] 2xl:px-12">
				<div>
					<div className="text-primary border-primary/20 bg-primary/10 mb-4 inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold tracking-wide uppercase">
						<HugeiconsIcon icon={Calendar03Icon} className="size-4" strokeWidth={2} />
						Official ENS announcement
					</div>
					<h2
						id="ens-announcement-title"
						className="text-3xl font-bold tracking-tight text-[var(--brand-navy)] sm:text-4xl dark:text-white"
					>
						SCP is now accepting Electronic Notary Commission Applications
					</h2>
					<p className="text-muted-foreground mt-5 text-justify leading-relaxed">
						Calling all Philippine lawyers! Applications for Electronic Notary Public (ENP)
						commissions are now open through the Supreme Court&apos;s Electronic Notary Services.
						Complete the requirements, assessment, and virtual summary hearing to qualify for a
						two-year Electronic Notary Commission.
					</p>
					<p className="text-muted-foreground mt-3 text-justify leading-relaxed">
						Ready to go digital? Apply and become an Electronic Notary Public.
					</p>

					<div className="mt-7 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
						<Link
							href={"/enp-commission-application" as Route}
							className={cn(
								buttonVariants({ size: "lg" }),
								"bg-primary hover:bg-primary/90 h-11 px-6 text-white"
							)}
						>
							Apply as an ENP
						</Link>
						<a
							href={FACEBOOK_POST_HREF}
							target="_blank"
							rel="noopener noreferrer"
							className={cn(
								buttonVariants({ variant: "outline", size: "lg" }),
								"border-border bg-background h-11 px-6"
							)}
						>
							Original Facebook post
							<HugeiconsIcon icon={ExternalLink} className="size-4" strokeWidth={2} />
						</a>
					</div>

					<div className="mt-7 flex flex-wrap gap-x-5 gap-y-2 text-sm">
						{externalLinks.map(([label, href]) => (
							<a
								key={href}
								href={href}
								target="_blank"
								rel="noopener noreferrer"
								className="text-primary inline-flex items-center gap-1 font-medium hover:underline"
							>
								{label}
								<HugeiconsIcon icon={ExternalLink} className="size-3.5" strokeWidth={2} />
							</a>
						))}
					</div>
				</div>

				<div className="bg-background shadow-primary/10 mx-auto w-full max-w-xl rounded-2xl border p-3 shadow-xl sm:p-5">
					<Carousel
						opts={{ loop: true }}
						setApi={setApi}
						aria-label="Electronic Notary Services announcement graphics"
					>
						<CarouselContent>
							{slides.map(slide => (
								<CarouselItem key={slide.src}>
									<div className="bg-muted overflow-hidden rounded-xl border">
										<Image
											src={slide.src}
											alt={slide.alt}
											width={1080}
											height={1350}
											sizes="(max-width: 1024px) 90vw, 50vw"
											className="h-auto w-full"
											priority={slide.src === slides[0].src}
										/>
									</div>
								</CarouselItem>
							))}
						</CarouselContent>
						<CarouselPrevious
							className="left-1 sm:-left-12"
							aria-label="Previous announcement graphic"
						/>
						<CarouselNext className="right-1 sm:-right-12" aria-label="Next announcement graphic" />
					</Carousel>
					<p className="text-muted-foreground mt-3 text-center text-xs">
						Use the arrows or swipe to view all four official graphics.
					</p>
				</div>
			</div>
		</div>
	)
}
