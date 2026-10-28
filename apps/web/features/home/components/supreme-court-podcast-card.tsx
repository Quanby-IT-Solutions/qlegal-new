"use client"

import * as React from "react"
import Image from "next/image"
import Link from "next/link"
import { ArrowRight01Icon, PlayIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { cn } from "@/core/lib/utils"
import {
	SUPREME_COURT_PODCAST,
	supremeCourtPodcastEmbedUrl,
	supremeCourtPodcastThumbnailUrl,
} from "@/features/home/lib/supreme-court-podcast-config"

function PodcastWaveform({ active }: { active: boolean }) {
	const heights = [0.35, 0.55, 0.85, 0.45, 0.7, 0.4, 0.9, 0.5, 0.65, 0.35]

	return (
		<div className="flex h-5 items-end gap-0.5" aria-hidden>
			{heights.map((height, index) => (
				<span
					key={index}
					className={cn("bg-primary-foreground/90 w-0.5 rounded-full", active && "animate-pulse")}
					style={{ height: `${height * 100}%`, animationDelay: `${index * 70}ms` }}
				/>
			))}
		</div>
	)
}

export function SupremeCourtPodcastCard({ className }: { className?: string }) {
	const [isPlaying, setIsPlaying] = React.useState(false)
	const thumbnailUrl = supremeCourtPodcastThumbnailUrl()

	return (
		<article
			className={cn(
				"flex flex-col overflow-hidden rounded-3xl bg-neutral-950 p-4 text-white shadow-xl sm:p-5",
				className
			)}
			aria-label={`${SUPREME_COURT_PODCAST.episodeTitle} podcast episode`}
		>
			<div className="relative aspect-video overflow-hidden rounded-2xl bg-neutral-900">
				{isPlaying ? (
					<iframe
						className="absolute inset-0 size-full"
						src={supremeCourtPodcastEmbedUrl(SUPREME_COURT_PODCAST.youtubeId, { autoplay: true })}
						title={SUPREME_COURT_PODCAST.episodeTitle}
						allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
						allowFullScreen
						referrerPolicy="strict-origin-when-cross-origin"
					/>
				) : (
					<Image
						src={thumbnailUrl}
						alt=""
						fill
						className="object-cover"
						sizes="(min-width: 1024px) 768px, 100vw"
						unoptimized
					/>
				)}
			</div>

			<div className="mt-4 flex flex-col items-center gap-3 sm:flex-row sm:items-center sm:justify-between">
				<div className="min-w-0 text-center sm:text-left">
					<h3 className="text-lg leading-snug font-bold tracking-tight sm:text-xl">
						{SUPREME_COURT_PODCAST.episodeTitle}
					</h3>

					<Link
						href={SUPREME_COURT_PODCAST.channelUrl}
						target="_blank"
						rel="noopener noreferrer"
						className="text-primary-foreground/80 hover:text-primary-foreground mt-2 inline-flex items-center justify-center gap-2 text-sm font-medium transition sm:justify-start"
					>
						<span className="bg-primary-foreground/15 flex size-7 shrink-0 items-center justify-center rounded-full text-[0.625rem] font-bold">
							SC
						</span>
						<span>{SUPREME_COURT_PODCAST.channelName}</span>
						<HugeiconsIcon icon={ArrowRight01Icon} className="size-4" strokeWidth={2} aria-hidden />
					</Link>
				</div>

				<button
					type="button"
					className="bg-primary text-primary-foreground hover:bg-primary/90 flex shrink-0 items-center justify-between gap-3 rounded-full px-4 py-3 transition sm:min-w-44"
					aria-label={
						isPlaying ? "Podcast is playing" : `Play ${SUPREME_COURT_PODCAST.episodeTitle}`
					}
					onClick={() => setIsPlaying(true)}
				>
					<HugeiconsIcon icon={PlayIcon} className="size-5 shrink-0" strokeWidth={2} aria-hidden />
					<PodcastWaveform active={isPlaying} />
				</button>
			</div>
		</article>
	)
}
