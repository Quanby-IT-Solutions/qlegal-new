"use client"

import { MotionEffect } from "@/features/home/ui/motion-effect"
import { env } from "@/env"

/**
 * Product demo on the landing page (`#demo`).
 *
 * Streams from the backend (`/api/v1/home/demo-video/stream`), which reads
 * `HOME_DEMO_VIDEO_S3_KEY` (default `assets/Qlegal Onboarding.mp4`) using server S3 credentials.
 * Optional override: `NEXT_PUBLIC_HOME_DEMO_VIDEO_URL`. Set `YOUTUBE_DEMO_ID` for YouTube.
 */
const YOUTUBE_DEMO_ID = ""
/** Prefer `public/home/demo-poster.jpg` when you have one; this is a temporary stand-in. */
const DEMO_POSTER_SRC = "/home/onboarding/01-create-account.png"

function resolveDemoVideoSrc(): string {
	const override = env.NEXT_PUBLIC_HOME_DEMO_VIDEO_URL?.trim()
	if (override) return override
	const apiBase = env.NEXT_PUBLIC_API_BASE_URL.replace(/\/$/, "")
	return `${apiBase}/v1/home/demo-video/stream`
}

export function DemoVideo() {
	const youtubeSrc = YOUTUBE_DEMO_ID
		? `https://www.youtube.com/embed/${YOUTUBE_DEMO_ID}?rel=0`
		: null
	const demoVideoSrc = resolveDemoVideoSrc()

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
						<video
							className="aspect-video w-full bg-black object-contain"
							controls
							playsInline
							preload="metadata"
							poster={DEMO_POSTER_SRC}
							crossOrigin="anonymous"
						>
							<source src={demoVideoSrc} type="video/mp4" />
							Your browser does not support embedded video.
						</video>
					)}
				</MotionEffect>
			</div>
		</section>
	)
}
