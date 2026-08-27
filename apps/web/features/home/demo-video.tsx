"use client"

import { useCallback, useEffect, useRef, useState, type ComponentRef } from "react"
import { VolumeHighIcon, VolumeMute01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import MuxPlayer from "@mux/mux-player-react"

import { MotionEffect } from "@/features/home/ui/motion-effect"
import { env } from "@/env"

/**
 * Product demo on the landing page (`#demo`).
 *
 * Streams via Mux adaptive HLS (`NEXT_PUBLIC_HOME_DEMO_MUX_PLAYBACK_ID`, with a
 * built-in default). Optional YouTube override: set `YOUTUBE_DEMO_ID`.
 */
const YOUTUBE_DEMO_ID = ""
const MUX_ACCENT = "#8b30ec"
/** Public Mux Playback ID for the landing demo (override with NEXT_PUBLIC_HOME_DEMO_MUX_PLAYBACK_ID). */
const DEFAULT_MUX_PLAYBACK_ID = "3s00E6D52qpBKKjtP02kEGrnKeVRfYTCCVx6qQwDDJwSo"

export function DemoVideo() {
	const playerRef = useRef<ComponentRef<typeof MuxPlayer>>(null)
	const [isMuted, setIsMuted] = useState(true)

	// Keeps the button label in sync when the element mutes itself (autoplay fallback, iOS
	// silent switch) rather than trusting local state to be the only source of truth.
	useEffect(() => {
		const player = playerRef.current
		if (!player) return

		const syncMuted = () => setIsMuted(player.muted)
		syncMuted()
		player.addEventListener("volumechange", syncMuted)
		return () => player.removeEventListener("volumechange", syncMuted)
	}, [])

	const toggleMuted = useCallback(() => {
		const player = playerRef.current
		if (!player) return

		const nextMuted = !player.muted
		// A muted autoplay can carry volume 0; unmuting without this stays silent.
		if (!nextMuted && player.volume === 0) player.volume = 1
		player.muted = nextMuted
		setIsMuted(nextMuted)
	}, [])

	const muxPlaybackId = env.NEXT_PUBLIC_HOME_DEMO_MUX_PLAYBACK_ID?.trim() || DEFAULT_MUX_PLAYBACK_ID
	// First video frame at full width, so the poster matches what autoplay paints a moment later.
	const muxPosterSrc = `https://image.mux.com/${muxPlaybackId}/thumbnail.webp?width=1920&time=0`
	// `mute=1` is required for autoplay, and YouTube needs `playlist=<id>` to honour `loop=1`.
	const youtubeSrc = YOUTUBE_DEMO_ID
		? `https://www.youtube.com/embed/${YOUTUBE_DEMO_ID}?rel=0&autoplay=1&mute=1&loop=1&playlist=${YOUTUBE_DEMO_ID}&controls=0&modestbranding=1&playsinline=1`
		: null

	return (
		<section id="demo" className="relative scroll-mt-24 overflow-hidden py-20 lg:py-28">
			<div className="from-background via-primary/5 absolute inset-0 bg-linear-to-br to-pink-500/5" />
			<div className="relative z-10 mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
				<MotionEffect
					inView
					fade
					slide={{ direction: "up", offset: 24 }}
					transition={{ duration: 0.5 }}
					className="mx-auto mb-10 max-w-3xl text-center"
				>
					<p className="text-primary text-sm font-semibold tracking-[0.18em] uppercase">
						Product demo
					</p>
					<h2 className="mt-3 text-3xl font-bold tracking-tight lg:text-5xl">
						See Electronic Notarization in Action
					</h2>
					<p className="text-muted-foreground mt-4 text-justify text-lg">
						A short walkthrough of uploading a document, verifying identity, and completing a
						session with a commissioned Electronic Notary Public.
					</p>
				</MotionEffect>

				<MotionEffect
					inView
					fade
					slide={{ direction: "up", offset: 20 }}
					delay={0.08}
					transition={{ duration: 0.5 }}
					className="border-border/80 bg-card overflow-hidden rounded-2xl border shadow-lg"
				>
					{youtubeSrc ? (
						<div className="relative aspect-video w-full">
							<iframe
								className="absolute inset-0 size-full"
								src={youtubeSrc}
								title="Quanby Legal product demo"
								allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
								allowFullScreen
								loading="lazy"
								referrerPolicy="strict-origin-when-cross-origin"
							/>
						</div>
					) : (
						<div className="group relative">
							<MuxPlayer
								ref={playerRef}
								playbackId={muxPlaybackId}
								streamType="on-demand"
								poster={muxPosterSrc}
								metadata={{ video_title: "Quanby Legal product demo" }}
								accentColor={MUX_ACCENT}
								preload="auto"
								// `desc` starts on the top rendition instead of ramping up from 270p, and the
								// 720p floor keeps the demo sharp on slow links without forcing 1080p on phones.
								minResolution="720p"
								renditionOrder="desc"
								playsInline
								// Browsers only allow unattended playback when muted; `autoPlay="muted"`
								// makes Mux mute the element before attempting play instead of failing.
								autoPlay="muted"
								muted
								loop
								nohotkeys
								className="aspect-video w-full bg-black"
								style={{
									"width": "100%",
									"aspectRatio": "16 / 9",
									// Mux hides every control layer (top/center/bottom bars) when this is `none`.
									"--controls": "none",
									// No controls means clicks/hover would only ever pause with no way back.
									"pointerEvents": "none",
								}}
							/>
							<button
								type="button"
								onClick={toggleMuted}
								aria-pressed={!isMuted}
								aria-label={isMuted ? "Unmute demo video" : "Mute demo video"}
								className="focus-visible:ring-primary absolute right-4 bottom-4 z-10 flex size-11 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-sm transition hover:bg-black/75 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none"
							>
								<HugeiconsIcon
									icon={isMuted ? VolumeMute01Icon : VolumeHighIcon}
									strokeWidth={2}
									className="size-5"
									aria-hidden
								/>
							</button>
						</div>
					)}
				</MotionEffect>
			</div>
		</section>
	)
}
