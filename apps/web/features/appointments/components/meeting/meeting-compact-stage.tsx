"use client"

import * as React from "react"
import {
	LayoutContextProvider,
	ParticipantTile,
	TrackToggle,
	useCreateLayoutContext,
	usePinnedTracks,
	useSpeakingParticipants,
	useTracks,
	type TrackReferenceOrPlaceholder,
} from "@livekit/components-react"
import { Track } from "livekit-client"

import { useCanShareScreen } from "@/core/hooks/use-can-share-screen"
import { useElementSize } from "@/core/hooks/use-element-size"
import { cn } from "@/core/lib/utils"
import { MeetingCameraOffWarningGuard } from "@/features/appointments/components/meeting-camera-gate"
import { MeetingScreenShareRequiredGuard } from "@/features/appointments/components/meeting-screen-share-gate"

import {
	computeCompactGeometry,
	deriveCompactLayout,
	type CompactTrack,
} from "./compact-meeting-layout"
import { participantLooksLikeEnp } from "./participant-role"

/** Stable across placeholder -> published so tiles never remount when a camera turns on. */
function compactTileKey(track: TrackReferenceOrPlaceholder): string {
	return `${track.participant.identity}:${track.source}`
}

const SWIPE_THRESHOLD_PX = 40

const compactToggleClassName =
	"lk-button inline-flex size-11 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/10 p-0 text-white hover:bg-white/20 focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none data-[lk-enabled=false]:bg-red-600/90 data-[lk-enabled=false]:border-red-500 [&_svg]:size-5"

export function MeetingCompactControls({
	requireCamera,
	requireScreenShare,
	end,
}: {
	requireCamera: boolean
	requireScreenShare: boolean
	end?: React.ReactNode
}) {
	const canShareScreen = useCanShareScreen()
	return (
		<div
			data-slot="meeting-compact-controls"
			className="flex shrink-0 items-center justify-center gap-2 border-t border-white/10 bg-black px-2 pt-2 pb-2"
		>
			<MeetingScreenShareRequiredGuard requireScreenShare={requireScreenShare}>
				<MeetingCameraOffWarningGuard requireCamera={requireCamera}>
					<TrackToggle
						source={Track.Source.Microphone}
						showIcon
						aria-label="Toggle microphone"
						title="Microphone"
						className={compactToggleClassName}
					/>
					<TrackToggle
						source={Track.Source.Camera}
						showIcon
						aria-label="Toggle camera"
						title="Camera"
						className={compactToggleClassName}
					/>
					{canShareScreen ? (
						<TrackToggle
							source={Track.Source.ScreenShare}
							showIcon
							captureOptions={{ audio: true, selfBrowserSurface: "include" }}
							aria-label="Toggle screen share"
							title="Share screen"
							className={compactToggleClassName}
						/>
					) : null}
				</MeetingCameraOffWarningGuard>
			</MeetingScreenShareRequiredGuard>
			{end}
		</div>
	)
}

export function MeetingCompactStage({
	enpUserId,
	requireCamera = false,
	requireScreenShare = false,
	controlsEnd,
}: {
	enpUserId?: string | null
	requireCamera?: boolean
	requireScreenShare?: boolean
	/** Overflow menu + Leave/End, rendered at the end of the control bar. */
	controlsEnd?: React.ReactNode
}) {
	// LiveKit layout pin, local to this viewer (same mechanism as the desktop focus toggle).
	const layoutContext = useCreateLayoutContext()
	const pinnedRef = usePinnedTracks(layoutContext)[0]
	const pinnedKey = pinnedRef ? compactTileKey(pinnedRef) : null
	const pinDispatch = layoutContext.pin.dispatch
	const [page, setPage] = React.useState(0)
	const [stageRef, size] = useElementSize<HTMLDivElement>()
	const swipeStart = React.useRef<{ x: number; y: number } | null>(null)

	const tracks = useTracks(
		[
			{ source: Track.Source.Camera, withPlaceholder: true },
			{ source: Track.Source.ScreenShare, withPlaceholder: false },
		],
		{ onlySubscribed: false }
	)
	const speaking = useSpeakingParticipants()
	const speakingIds = React.useMemo(
		() => new Set(speaking.map(participant => participant.identity)),
		[speaking]
	)

	const compactTracks: CompactTrack[] = tracks.map(track => ({
		id: compactTileKey(track),
		kind: track.source === Track.Source.ScreenShare ? "screenShare" : "camera",
		identity: track.participant.identity,
		isLocal: track.participant.isLocal,
		isEnp: participantLooksLikeEnp(track.participant, enpUserId),
		joinedAt: track.participant.joinedAt?.getTime() ?? 0,
	}))
	const layoutKey = compactTracks.map(t => `${t.id}|${t.isEnp ? 1 : 0}|${t.joinedAt}`).join(",")
	const layout = React.useMemo(
		() => deriveCompactLayout(compactTracks, pinnedKey),
		// eslint-disable-next-line react-hooks/exhaustive-deps
		[layoutKey, pinnedKey]
	)
	const geometry = computeCompactGeometry(layout, size, page)

	// The pinned participant left (or stopped sharing): clear the pin automatically.
	React.useEffect(() => {
		if (pinnedKey && !compactTracks.some(track => track.id === pinnedKey)) {
			pinDispatch?.({ msg: "clear_pin" })
		}
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [pinnedKey, layoutKey, pinDispatch])

	function togglePin(track: TrackReferenceOrPlaceholder) {
		if (pinnedKey === compactTileKey(track)) {
			pinDispatch?.({ msg: "clear_pin" })
		} else {
			pinDispatch?.({ msg: "set_pin", trackReference: track })
		}
	}

	React.useEffect(() => {
		if (page !== geometry.page) setPage(geometry.page)
	}, [page, geometry.page])

	// Stable DOM order (sorted by key): layout changes only move tiles via transforms,
	// so <video> elements are never re-parented, re-ordered or remounted.
	const orderedTracks = React.useMemo(
		() => tracks.slice().sort((a, b) => (compactTileKey(a) < compactTileKey(b) ? -1 : 1)),
		[tracks]
	)

	function goToPage(next: number) {
		if (geometry.pageCount <= 1) return
		setPage(Math.max(0, Math.min(geometry.pageCount - 1, next)))
	}

	function onPointerDown(event: React.PointerEvent<HTMLDivElement>) {
		const strip = geometry.strip
		if (!strip || geometry.pageCount <= 1) return
		const box = event.currentTarget.getBoundingClientRect()
		const x = event.clientX - box.left
		const y = event.clientY - box.top
		if (x >= strip.x && x <= strip.x + strip.width && y >= strip.y && y <= strip.y + strip.height) {
			swipeStart.current = { x: event.clientX, y: event.clientY }
		}
	}

	function onPointerUp(event: React.PointerEvent<HTMLDivElement>) {
		const start = swipeStart.current
		swipeStart.current = null
		if (!start) return
		const delta =
			geometry.orientation === "portrait" ? event.clientX - start.x : event.clientY - start.y
		if (Math.abs(delta) < SWIPE_THRESHOLD_PX) return
		goToPage(geometry.page + (delta < 0 ? 1 : -1))
	}

	const showIndicator = geometry.pageCount > 1 && geometry.strip

	return (
		<LayoutContextProvider value={layoutContext}>
			<div className="flex h-full min-h-0 w-full min-w-0 flex-1 flex-col overflow-hidden">
				<div
					ref={stageRef}
					data-slot="meeting-compact-stage"
					data-layout-mode={layout.mode}
					data-orientation={geometry.orientation}
					className="relative min-h-0 flex-1 touch-none overflow-hidden select-none"
					onPointerDown={onPointerDown}
					onPointerUp={onPointerUp}
					onPointerCancel={() => {
						swipeStart.current = null
					}}
				>
					{orderedTracks.map(track => {
						const id = compactTileKey(track)
						const rect = geometry.rects[id]
						const isShare = track.source === Track.Source.ScreenShare
						const isPrimary = layout.primaryId === id
						const isPip = layout.pipId === id
						const isSpeaking = !isShare && speakingIds.has(track.participant.identity)
						const isPinned = pinnedKey === id
						const tileLabel = isShare
							? `${track.participant.name || track.participant.identity}'s screen`
							: track.participant.name || track.participant.identity
						return (
							<div
								key={id}
								data-tile-role={isPrimary ? "primary" : isPip ? "pip" : "strip"}
								data-tile-key={id}
								aria-hidden={rect && !rect.visible ? true : undefined}
								className={cn(
									"absolute top-0 left-0 overflow-hidden rounded-lg bg-neutral-900 transition-[transform,width,height,opacity] duration-300 ease-out motion-reduce:transition-none",
									isPip && "shadow-lg ring-1 ring-white/30"
								)}
								style={
									rect
										? {
												transform: `translate3d(${rect.x}px, ${rect.y}px, 0)`,
												width: rect.width,
												height: rect.height,
												opacity: rect.visible ? 1 : 0,
												pointerEvents: rect.visible ? undefined : "none",
												zIndex: rect.zIndex,
											}
										: { width: 0, height: 0, opacity: 0, pointerEvents: "none" }
								}
							>
								<ParticipantTile
									trackRef={track}
									className={cn(
										"h-full min-h-0 w-full [&_.lk-focus-toggle-button]:hidden [&_video]:h-full [&_video]:w-full",
										isShare ? "[&_video]:object-contain" : "[&_video]:object-cover",
										!isPrimary && "[&_.lk-participant-metadata]:text-[0.625rem]"
									)}
								/>
								{isSpeaking ? (
									<div
										aria-hidden
										className="pointer-events-none absolute inset-0 rounded-lg ring-2 ring-emerald-400 ring-inset"
									/>
								) : null}
								<button
									type="button"
									data-pin-button
									aria-pressed={isPinned}
									aria-label={`${isPinned ? "Unpin" : "Pin"} ${tileLabel}`}
									title={isPinned ? "Unpin" : "Pin as main view"}
									onClick={event => {
										event.stopPropagation()
										togglePin(track)
									}}
									className="absolute top-0 right-0 z-[1] flex size-11 items-center justify-center focus-visible:outline-none [&:focus-visible>span]:ring-2 [&:focus-visible>span]:ring-white"
								>
									<span
										className={cn(
											"flex size-7 items-center justify-center rounded-full border shadow-sm",
											isPinned
												? "border-white bg-white text-black"
												: "border-white/25 bg-black/60 text-white"
										)}
									>
										<svg
											viewBox="0 0 24 24"
											width="14"
											height="14"
											fill="none"
											stroke="currentColor"
											strokeWidth="2"
											strokeLinecap="round"
											strokeLinejoin="round"
											aria-hidden
										>
											<path d="M12 17v5" />
											<path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V17h14v-1.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V6h1a2 2 0 0 0 0-4H8a2 2 0 0 0 0 4h1z" />
										</svg>
									</span>
								</button>
							</div>
						)
					})}
					{showIndicator ? (
						<div
							className={cn(
								"absolute z-[4] flex items-center gap-1.5 text-[0.625rem] text-white/80",
								geometry.orientation === "portrait"
									? "bottom-0 left-1/2 h-[18px] -translate-x-1/2"
									: "top-1/2 right-0 w-[18px] -translate-y-1/2 flex-col"
							)}
							aria-label={`Participants page ${geometry.page + 1} of ${geometry.pageCount}`}
						>
							{Array.from({ length: geometry.pageCount }, (_, index) => (
								<button
									key={index}
									type="button"
									aria-label={`Show participants page ${index + 1}`}
									aria-current={index === geometry.page ? "page" : undefined}
									onClick={() => goToPage(index)}
									className={cn(
										"size-2 rounded-full transition-colors",
										index === geometry.page ? "bg-white" : "bg-white/40"
									)}
								/>
							))}
							<span className="tabular-nums">
								{geometry.page + 1}/{geometry.pageCount}
							</span>
						</div>
					) : null}
				</div>
				<MeetingCompactControls
					requireCamera={requireCamera}
					requireScreenShare={requireScreenShare}
					end={controlsEnd}
				/>
			</div>
		</LayoutContextProvider>
	)
}
