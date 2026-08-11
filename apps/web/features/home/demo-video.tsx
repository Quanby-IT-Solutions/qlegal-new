"use client"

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
/** Prefer `public/home/demo-poster.jpg` when you have one; this is a temporary stand-in. */
const DEMO_POSTER_SRC = "/home/onboarding/01-create-account.png"
const MUX_ACCENT = "#8b30ec"
/** Public Mux Playback ID for the landing demo (override with NEXT_PUBLIC_HOME_DEMO_MUX_PLAYBACK_ID). */
const DEFAULT_MUX_PLAYBACK_ID = "3s00E6D52qpBKKjtP02kEGrnKeVRfYTCCVx6qQwDDJwSo"

export function DemoVideo() {
	const muxPlaybackId =
		env.NEXT_PUBLIC_HOME_DEMO_MUX_PLAYBACK_ID?.trim() || DEFAULT_MUX_PLAYBACK_ID
	const youtubeSrc = YOUTUBE_DEMO_ID
		? `https://www.youtube.com/embed/${YOUTUBE_DEMO_ID}?rel=0`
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
						See electronic notarization in action
					</h2>
					<p className="text-muted-foreground mt-4 text-lg">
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
						<MuxPlayer
							playbackId={muxPlaybackId}
							streamType="on-demand"
							poster={DEMO_POSTER_SRC}
							metadata={{ video_title: "Quanby Legal product demo" }}
							accentColor={MUX_ACCENT}
							preload="metadata"
							playsInline
							className="aspect-video w-full bg-black"
							style={{ width: "100%", aspectRatio: "16 / 9" }}
						/>
					)}
				</MotionEffect>
			</div>
		</section>
	)
}
