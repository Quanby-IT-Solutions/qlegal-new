"use client"

import * as React from "react"
import {
	LayoutContextProvider,
	ParticipantTile,
	TrackToggle,
	useCreateLayoutContext,
	useMaybeLayoutContext,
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
	"lk-button inline-flex size-11 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/10 p-0 text-white hover:bg-white/20 focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none short-landscape:size-9 data-[lk-enabled=false]:bg-red-600/90 data-[lk-enabled=false]:border-red-500 [&_svg]:size-5"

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
			className="flex shrink-0 items-center justify-center gap-2 border-t border-white/10 bg-black px-2 pt-2 pb-2 short-landscape:py-1"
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

/**
 * `docked` is a panel with one fixed height and no expand control (Documents, Chat, People):
 * about 85% of the viewport, so a strip of the video stays visible above it.
 */
export type CompactPanelState = "closed" | "peek" | "expanded" | "docked"

/**
 * Sidebar tabs that open as the docked sheet. They share `SHEET_DOCKED_HEIGHT` and have no
 * expand button. Payment and Recordings keep the peek and expand behaviour.
 */
const COMPACT_DOCKED_PANEL_TABS: ReadonlySet<string> = new Set(["docs", "chat", "participants"])

export function isCompactDockedPanelTab(tab: string): boolean {
	return COMPACT_DOCKED_PANEL_TABS.has(tab)
}

/** Bottom edge of the sheet and its backdrop: the top of the compact tab bar. */
const SHEET_BOTTOM = "var(--compact-tabbar-inset, 4rem)"
/** Tallest sheet: the live viewport minus a 44px sliver of the blurred header and the tab bar. */
const SHEET_MAX_HEIGHT = `calc(var(--live-vvh, 100dvh) - 2.75rem - ${SHEET_BOTTOM})`
/** Docked sheet: 85% of the viewport, never taller than the expanded sheet (keyboard-safe). */
const SHEET_DOCKED_HEIGHT = `min(85dvh, ${SHEET_MAX_HEIGHT})`
const SHEET_PEEK_HEIGHT = `min(calc(var(--live-vvh, 100dvh) * 0.6), ${SHEET_MAX_HEIGHT})`
const SHEET_BACKDROP_FILTER = "blur(14px) saturate(0.9)"

/**
 * Portrait bottom sheet: fixed inside the compact shell (pinned to the visual viewport), so it
 * overlays the header, stage and call controls, stops at the tab bar and is sized from
 * `--live-vvh` (it shrinks with the iOS keyboard instead of being pushed off screen).
 */
const compactSheetClassName =
	"fixed inset-x-0 z-[60] overflow-hidden overscroll-contain rounded-t-2xl shadow-[0_-12px_24px_-12px_rgba(0,0,0,0.45)] transition-[height] duration-200 ease-out motion-reduce:transition-none"

/** Dimmed, blurred layer behind the portrait sheet; tapping it closes the sheet. */
function CompactSheetBackdrop({ onClose }: { onClose?: () => void }) {
	return (
		<div
			aria-hidden
			data-slot="meeting-compact-sheet-backdrop"
			className="fixed inset-x-0 top-0 z-[55] touch-none bg-[rgba(8,12,20,0.45)]"
			style={{
				bottom: SHEET_BOTTOM,
				WebkitBackdropFilter: SHEET_BACKDROP_FILTER,
				backdropFilter: SHEET_BACKDROP_FILTER,
			}}
			onClick={onClose}
		/>
	)
}

export function MeetingCompactStage({
	enpUserId,
	requireCamera = false,
	requireScreenShare = false,
	controlsEnd,
	panel,
	panelState = "closed",
	onPanelClose,
	actionStrip,
	onParticipantCountChange,
}: {
	enpUserId?: string | null
	requireCamera?: boolean
	requireScreenShare?: boolean
	/** Overflow menu + Leave/End, rendered at the end of the control bar. */
	controlsEnd?: React.ReactNode
	/**
	 * Docs / Chat / People panel. Portrait: a bottom sheet over the stage, header and controls
	 * (stops at the tab bar) with a blurred backdrop. Landscape: a right-side drawer. Always
	 * mounted so chat and document state survive; hidden and inert while `panelState` is "closed".
	 */
	panel?: React.ReactNode
	/** Portrait sheet: "peek" is 60% of the live viewport, "expanded" leaves a 44px sliver on top. */
	panelState?: CompactPanelState
	/** Backdrop tap on the portrait sheet. */
	onPanelClose?: () => void
	/** Contextual call-to-action shown just above the controls (sign now, low time, ENB). */
	actionStrip?: React.ReactNode
	/** Number of people in the room (one camera track or placeholder each). */
	onParticipantCountChange?: (count: number) => void
}) {
	// LiveKit layout pin, local to this viewer (same mechanism as the desktop focus toggle).
	const layoutContext = useCreateLayoutContext()
	const pinnedRef = usePinnedTracks(layoutContext)[0]
	const pinnedKey = pinnedRef ? compactTileKey(pinnedRef) : null
	const pinDispatch = layoutContext.pin.dispatch
	const [page, setPage] = React.useState(0)
	const [stageRef, size] = useElementSize<HTMLDivElement>()
	const [bodyRef, bodySize] = useElementSize<HTMLDivElement>()
	const bodyLandscape = bodySize.width > bodySize.height * 1.05
	const hasPanel = panel !== undefined && panelState !== "closed"
	// Portrait: the panel is a bottom sheet overlaying the full-size stage (no squeezed stage).
	const sheetOpen = hasPanel && !bodyLandscape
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
	const participantCount = compactTracks.filter(track => track.kind === "camera").length

	React.useEffect(() => {
		onParticipantCountChange?.(participantCount)
	}, [onParticipantCountChange, participantCount])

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
					ref={bodyRef}
					data-slot="meeting-compact-body"
					data-panel-state={panel === undefined ? undefined : panelState}
					className={cn(
						"relative flex min-h-0 min-w-0 flex-1 overflow-hidden",
						hasPanel && bodyLandscape ? "flex-row" : "flex-col"
					)}
				>
					<div
						ref={stageRef}
						data-slot="meeting-compact-stage"
						data-layout-mode={layout.mode}
						data-orientation={geometry.orientation}
						className="relative min-h-0 min-w-0 flex-1 touch-none overflow-hidden select-none"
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
					{sheetOpen ? <CompactSheetBackdrop onClose={onPanelClose} /> : null}
					{panel !== undefined ? (
						<div
							data-slot="meeting-compact-panel"
							data-panel-state={panelState}
							data-presentation={bodyLandscape ? "drawer" : "sheet"}
							aria-hidden={hasPanel ? undefined : true}
							inert={!hasPanel}
							className={cn(
								"flex min-h-0 min-w-0 flex-col",
								bodyLandscape
									? cn(
											!hasPanel && "hidden",
											hasPanel &&
												(panelState === "expanded" || panelState === "docked"
													? "h-full w-[min(30rem,62%)] shrink-0"
													: "h-full w-[min(22rem,50%)] shrink-0")
										)
									: cn(compactSheetClassName, !hasPanel && "pointer-events-none invisible")
							)}
							style={
								bodyLandscape
									? undefined
									: {
											bottom: SHEET_BOTTOM,
											height:
												panelState === "expanded"
													? SHEET_MAX_HEIGHT
													: panelState === "docked"
														? SHEET_DOCKED_HEIGHT
														: SHEET_PEEK_HEIGHT,
										}
							}
						>
							{panel}
						</div>
					) : null}
				</div>
				{actionStrip}
				<MeetingCompactControls
					requireCamera={requireCamera}
					requireScreenShare={requireScreenShare}
					end={controlsEnd}
				/>
			</div>
		</LayoutContextProvider>
	)
}

/**
 * Compact People list (docked panel). Lists everyone in the room and lets this viewer pin any
 * of them as the main view, using the same local LiveKit layout pin as the tile buttons.
 * Must render inside `MeetingCompactStage` (its layout context).
 */
export function CompactPeopleList({
	enpUserId,
	selfDisplayName,
}: {
	enpUserId?: string | null
	selfDisplayName?: string
}) {
	const layoutContext = useMaybeLayoutContext()
	const pinnedRef = usePinnedTracks(layoutContext)[0]
	const pinnedKey = pinnedRef ? compactTileKey(pinnedRef) : null
	const tracks = useTracks([{ source: Track.Source.Camera, withPlaceholder: true }], {
		onlySubscribed: false,
	})
	const people = tracks.slice().sort((a, b) => {
		const aEnp = participantLooksLikeEnp(a.participant, enpUserId)
		const bEnp = participantLooksLikeEnp(b.participant, enpUserId)
		if (aEnp !== bEnp) return aEnp ? -1 : 1
		if (a.participant.isLocal !== b.participant.isLocal) return a.participant.isLocal ? -1 : 1
		return (a.participant.joinedAt?.getTime() ?? 0) - (b.participant.joinedAt?.getTime() ?? 0)
	})

	if (people.length === 0) {
		return <p className="text-muted-foreground px-1 py-2 text-xs">Waiting for others to join…</p>
	}

	return (
		<div className="flex flex-col">
			<p className="text-muted-foreground px-1 pb-1 text-[0.6875rem]">
				Pin someone to keep them as your main view. Only you see this.
			</p>
			<ul className="divide-border/60 divide-y" data-slot="compact-people-list">
				{people.map(track => {
					const key = compactTileKey(track)
					const name = track.participant.name?.trim() || track.participant.identity
					const isYou =
						track.participant.isLocal || (selfDisplayName ? name === selfDisplayName : false)
					const isEnp = participantLooksLikeEnp(track.participant, enpUserId)
					const isPinned = pinnedKey === key
					return (
						<li key={key} className="flex min-h-12 items-center gap-2.5 px-1">
							<span
								aria-hidden
								className="bg-primary/10 text-primary flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold"
							>
								{name.slice(0, 1).toUpperCase()}
							</span>
							<span className="min-w-0 flex-1">
								<span className="block truncate text-sm">
									{name}
									{isYou ? " (you)" : ""}
								</span>
								<span className="text-muted-foreground block text-[0.6875rem]">
									{isEnp ? "ENP · Notary" : isYou ? "You" : "Connected"}
								</span>
							</span>
							<button
								type="button"
								data-people-pin={key}
								aria-pressed={isPinned}
								aria-label={`${isPinned ? "Unpin" : "Pin"} ${name}`}
								title={isPinned ? "Unpin" : "Pin as main view"}
								onClick={() =>
									layoutContext?.pin.dispatch?.(
										isPinned ? { msg: "clear_pin" } : { msg: "set_pin", trackReference: track }
									)
								}
								className={cn(
									"flex size-11 shrink-0 items-center justify-center rounded-full border transition-colors focus-visible:ring-2 focus-visible:outline-none",
									isPinned
										? "border-primary bg-primary text-primary-foreground"
										: "border-border text-muted-foreground hover:bg-muted"
								)}
							>
								<svg
									viewBox="0 0 24 24"
									width="16"
									height="16"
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
							</button>
						</li>
					)
				})}
			</ul>
		</div>
	)
}
