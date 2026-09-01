"use client"

import { useCallback, useEffect, useRef, useState, type ComponentRef } from "react"
import { VolumeHighIcon, VolumeMute01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import MuxPlayer from "@mux/mux-player-react"

import { cn } from "@/core/lib/utils"
import {
	MUX_ACCENT,
	resolveMuxPlaybackId,
	resolveMuxPosterSrc,
	resolveYoutubeDemoSrc,
} from "@/features/home/lib/home-demo-video-config"

export function HomeDemoMuxPlayer({
	loop = false,
	onEnded,
	className,
	playerClassName,
	autoPlay = "muted",
	showMuteToggle = true,
}: {
	loop?: boolean
	onEnded?: () => void
	className?: string
	playerClassName?: string
	autoPlay?: "muted" | boolean
	showMuteToggle?: boolean
}) {
	const playerRef = useRef<ComponentRef<typeof MuxPlayer>>(null)
	const [isMuted, setIsMuted] = useState(true)
	const [isVideoReady, setIsVideoReady] = useState(false)
	const muxPlaybackId = resolveMuxPlaybackId()
	const muxPosterSrc = resolveMuxPosterSrc(muxPlaybackId)
	const youtubeSrc = resolveYoutubeDemoSrc(loop)

	useEffect(() => {
		const player = playerRef.current
		if (!player) return

		const markReady = () => setIsVideoReady(true)
		player.addEventListener("loadeddata", markReady)
		player.addEventListener("canplay", markReady)
		player.addEventListener("playing", markReady)

		if (player.readyState >= 2) markReady()

		return () => {
			player.removeEventListener("loadeddata", markReady)
			player.removeEventListener("canplay", markReady)
			player.removeEventListener("playing", markReady)
		}
	}, [])

	useEffect(() => {
		const player = playerRef.current
		if (!player) return

		const syncMuted = () => setIsMuted(player.muted)
		syncMuted()
		player.addEventListener("volumechange", syncMuted)
		return () => player.removeEventListener("volumechange", syncMuted)
	}, [])

	useEffect(() => {
		const player = playerRef.current
		if (!player || !onEnded) return

		const handleEnded = () => onEnded()
		player.addEventListener("ended", handleEnded)
		return () => player.removeEventListener("ended", handleEnded)
	}, [onEnded])

	const toggleMuted = useCallback(() => {
		const player = playerRef.current
		if (!player) return

		const nextMuted = !player.muted
		if (!nextMuted && player.volume === 0) player.volume = 1
		player.muted = nextMuted
		setIsMuted(nextMuted)
	}, [])

	if (youtubeSrc) {
		return (
			<div className={cn("relative aspect-video w-full overflow-hidden", className)}>
				<iframe
					className="absolute inset-0 size-full"
					src={youtubeSrc}
					title="Quanby Legal product demo"
					allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
					allowFullScreen
					loading="eager"
					referrerPolicy="strict-origin-when-cross-origin"
				/>
			</div>
		)
	}

	return (
		<div
			className={cn("group relative aspect-video w-full overflow-hidden bg-[#21002f]", className)}
		>
			<div
				className="absolute inset-0 bg-cover bg-center"
				style={{ backgroundImage: `url(${muxPosterSrc})` }}
				aria-hidden
			/>
			<div
				className={cn(
					"absolute inset-0 z-[2] bg-[linear-gradient(110deg,rgba(255,255,255,0)_0%,rgba(255,255,255,0.78)_45%,rgba(255,255,255,0)_90%)] bg-size-[220%_100%] opacity-100 transition-opacity duration-300 motion-safe:animate-[shimmer_1.25s_ease-in-out_infinite]",
					isVideoReady && "pointer-events-none opacity-0"
				)}
				aria-hidden
			/>
			<MuxPlayer
				ref={playerRef}
				playbackId={muxPlaybackId}
				streamType="on-demand"
				poster={muxPosterSrc}
				metadata={{ video_title: "Quanby Legal product demo" }}
				accentColor={MUX_ACCENT}
				preload="auto"
				minResolution="720p"
				renditionOrder="desc"
				playsInline
				autoPlay={autoPlay}
				muted
				loop={loop}
				nohotkeys
				className={cn("relative z-[1] size-full bg-transparent", playerClassName)}
				style={{
					"width": "100%",
					"aspectRatio": "16 / 9",
					"--controls": "none",
					"pointerEvents": "none",
				}}
			/>
			{showMuteToggle ? (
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
			) : null}
		</div>
	)
}
