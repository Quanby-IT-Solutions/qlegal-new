"use client"

import { useEffect, useRef, useState } from "react"
import type { Route } from "next"
import Image from "next/image"
import Link from "next/link"
import { Calendar03Icon, ExternalLink, PlayIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import MuxPlayer from "@mux/mux-player-react"

import { brand } from "@/core/brand/brand"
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
	const [activeTab, setActiveTab] = useState<string | null>("livestream")
	const [eventsApi, setEventsApi] = useState<CarouselApi>()
	const [selectedEventIndex, setSelectedEventIndex] = useState(0)
	const selectedEvent = notarioEvents[selectedEventIndex] ?? notarioEvents[0]!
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
			if (window.location.hash === "#notarioph-events") setActiveTab("events")
		}
		const handleAnchorClick = (event: MouseEvent) => {
			if (!(event.target instanceof Element)) return
			const anchor = event.target.closest("a[href]")
			if (!(anchor instanceof HTMLAnchorElement)) return
			if (
				["#upcoming-events", "#notarioph-events"].includes(anchor.hash) &&
				anchor.pathname === window.location.pathname
			) {
				setActiveTab(anchor.hash === "#notarioph-events" ? "events" : "announcement")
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
			aria-label={`${brand.shortName} videos, livestream, announcements, events, and training`}
			className="bg-muted/20 relative overflow-hidden border-y py-16 lg:py-24"
		>
			<span id="upcoming-events" aria-hidden className="absolute top-0 scroll-mt-24" />
			<span id="notarioph-events" aria-hidden className="absolute top-0 scroll-mt-24" />
			<div className="from-primary/8 via-background pointer-events-none absolute inset-0 bg-linear-to-br to-pink-500/8" />
			<Tabs value={activeTab} onValueChange={setActiveTab} className="relative gap-8">
				<div className="mx-auto w-[calc(100%-2rem)] max-w-2xl overflow-x-auto rounded-full p-1">
					<TabsList
						aria-label={`Explore ${brand.shortName}`}
						className="bg-background/80 h-12 w-full min-w-[32rem] rounded-full border p-1"
					>
						{["Livestream", "Video", "Announcement", "Events", "Training"].map(label => (
							<TabsTrigger
								key={label}
								value={label.toLowerCase()}
								className="data-active:bg-primary min-h-10 rounded-full px-3 py-2 text-xs font-semibold transition-colors duration-300 ease-out data-active:text-white motion-reduce:transition-none sm:px-4 sm:text-sm"
							>
								{label}
							</TabsTrigger>
						))}
					</TabsList>
				</div>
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
							Explore Announcement and Training for announcements and learning resources.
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
					value="livestream"
					className="animate-in fade-in slide-in-from-bottom-2 mx-auto max-w-6xl px-4 duration-300 ease-out motion-reduce:animate-none sm:px-6 lg:px-8"
				>
					<div className="mb-7 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
						<div className="max-w-2xl">
							<p className="mb-3 text-xs font-semibold tracking-widest text-[var(--brand-royal)] uppercase dark:text-[var(--brand-royal-soft)]">
								{brand.shortName} on YouTube
							</p>
							<h2 className="text-3xl font-bold tracking-tight text-[var(--brand-navy)] sm:text-4xl dark:text-white">
								Watch our livestream
							</h2>
							<p className="text-muted-foreground mt-3 text-base leading-relaxed">
								Follow the {brand.shortName} broadcast here, or open it on YouTube to join the
								conversation.
							</p>
						</div>
						<a
							href="https://www.youtube.com/watch?v=601uVCa4Zyc"
							target="_blank"
							rel="noopener noreferrer"
							className={cn(
								buttonVariants({ variant: "outline" }),
								"min-h-11 shrink-0 self-start rounded-full border-[var(--brand-royal)]/20 px-5 text-[var(--brand-navy)] sm:self-auto dark:text-white"
							)}
						>
							Watch on YouTube <HugeiconsIcon icon={ExternalLink} className="size-4" aria-hidden />
						</a>
					</div>
					<div className="overflow-hidden rounded-2xl border border-[var(--brand-royal)]/15 bg-[var(--brand-navy)] p-2 shadow-[var(--brand-navy)]/10 shadow-xl sm:rounded-3xl sm:p-3 dark:border-white/10">
						<LivestreamPlayer />
					</div>
					<p className="text-muted-foreground mt-4 text-sm leading-relaxed">
						Starts muted. Use player controls to turn on sound. If playback is unavailable here,
						choose Watch on YouTube to watch directly.
					</p>
				</TabsContent>
				<TabsContent
					value="announcement"
					className="animate-in fade-in slide-in-from-bottom-2 duration-300 ease-out motion-reduce:animate-none"
				>
					<CommissionAnnouncement />
				</TabsContent>
				<TabsContent
					value="events"
					className="animate-in fade-in slide-in-from-bottom-2 mx-auto grid max-w-7xl items-center gap-10 px-4 text-base duration-300 ease-out motion-reduce:animate-none sm:px-6 lg:grid-cols-[0.9fr_1.1fr] lg:gap-16 lg:px-8"
				>
					<div>
						<p className="text-primary border-primary/20 bg-primary/10 mb-4 inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold tracking-wide uppercase">
							<HugeiconsIcon icon={Calendar03Icon} className="size-4" strokeWidth={2} aria-hidden />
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
							<CarouselPrevious className="left-1 sm:-left-12" aria-label="Previous event poster" />
							<CarouselNext className="right-1 sm:-right-12" aria-label="Next event poster" />
						</Carousel>
						<p className="text-muted-foreground mt-3 text-center text-xs">
							Use the arrows or swipe to view all event posters.
						</p>
					</div>
				</TabsContent>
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
							Training &amp; webinars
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

type YouTubePlayer = { mute: () => void; playVideo: () => void; destroy: () => void }
type YouTubeApi = {
	Player: new (
		iframe: HTMLIFrameElement,
		options: {
			events: {
				onReady: (event: { target: YouTubePlayer }) => void
				onStateChange: (event: { data: number }) => void
				onError: () => void
			}
		}
	) => YouTubePlayer
}

function LivestreamPlayer() {
	const playerHostRef = useRef<HTMLDivElement>(null)
	const readyPlayerRef = useRef<YouTubePlayer | null>(null)
	const [hasPlayed, setHasPlayed] = useState(false)
	useEffect(() => {
		const youtubeWindow = window as Window & {
			YT?: YouTubeApi
			onYouTubeIframeAPIReady?: () => void
		}
		const host = playerHostRef.current
		if (!host) return
		const iframe = document.createElement("iframe")
		const source = new URL(
			"https://www.youtube.com/embed/601uVCa4Zyc?si=QJIxeDbsVf4KNOnJ&autoplay=1&mute=1&playsinline=1&enablejsapi=1"
		)
		source.searchParams.set("origin", window.location.origin)
		iframe.src = source.toString()
		iframe.title = `${brand.shortName} livestream on YouTube`
		iframe.width = "560"
		iframe.height = "315"
		iframe.setAttribute(
			"allow",
			"accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
		)
		iframe.setAttribute("referrerpolicy", "strict-origin-when-cross-origin")
		iframe.setAttribute("allowfullscreen", "")
		iframe.className = "relative aspect-video h-auto w-full border-0"
		host.appendChild(iframe)
		let disposed = false
		let player: YouTubePlayer | undefined
		const initialize = () => {
			if (disposed || player || !youtubeWindow.YT?.Player) return

			player = new youtubeWindow.YT.Player(iframe, {
				events: {
					onReady: event => {
						if (!disposed) {
							readyPlayerRef.current = event.target
							event.target.mute()
							event.target.playVideo()
						}
					},
					onStateChange: event => {
						if (!disposed && event.data === 1) setHasPlayed(true)
					},
					onError: () => {
						if (!disposed) setHasPlayed(false)
					},
				},
			})
		}
		const previousReady = youtubeWindow.onYouTubeIframeAPIReady
		const handleReady = () => {
			try {
				previousReady?.()
			} finally {
				initialize()
			}
		}
		if (youtubeWindow.YT?.Player) initialize()
		else {
			youtubeWindow.onYouTubeIframeAPIReady = handleReady
			if (!document.getElementById("youtube-iframe-api")) {
				const script = document.createElement("script")
				script.id = "youtube-iframe-api"
				script.src = "https://www.youtube.com/iframe_api"
				script.async = true
				document.head.appendChild(script)
			}
		}
		return () => {
			disposed = true
			readyPlayerRef.current = null
			player?.destroy()
			host.replaceChildren()
			if (youtubeWindow.onYouTubeIframeAPIReady === handleReady)
				youtubeWindow.onYouTubeIframeAPIReady = previousReady
		}
	}, [])
	return (
		<div className="relative aspect-video w-full overflow-hidden rounded-xl sm:rounded-2xl">
			{!hasPlayed ? (
				<div
					className="pointer-events-none absolute inset-0 z-10"
					data-testid="livestream-thumbnail"
				>
					<Image
						src="https://i.ytimg.com/vi/601uVCa4Zyc/hqdefault.jpg"
						alt=""
						fill
						unoptimized
						sizes="(max-width: 1024px) 100vw, 1100px"
						className="object-cover"
					/>
					<div className="absolute inset-0 flex items-center justify-center bg-black/20">
						<button
							type="button"
							aria-label="Play livestream"
							onClick={() => {
								readyPlayerRef.current?.mute()
								readyPlayerRef.current?.playVideo()
							}}
							className="pointer-events-auto flex size-16 items-center justify-center rounded-full border border-white/50 bg-[var(--brand-royal)] text-white shadow-xl transition-transform hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white motion-reduce:transition-none sm:size-20"
						>
							<HugeiconsIcon icon={PlayIcon} className="ml-1 size-7 sm:size-8" aria-hidden />
						</button>
					</div>
				</div>
			) : null}
			<div ref={playerHostRef} />
		</div>
	)
}

function CommissionAnnouncement() {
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
