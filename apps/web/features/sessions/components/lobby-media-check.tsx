"use client"

import * as React from "react"
import { Cancel01Icon, CameraMicrophone01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { Button } from "@/core/components/ui/button"
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
import { cn } from "@/core/lib/utils"

import {
	lobbyMediaIssue,
	lobbyMediaIssueMessage,
	requestLobbyCameraAndMicrophone,
	type LobbyMediaIssue,
} from "../lib/lobby-media-access"
import { BrowserCameraEnable } from "./browser-permission-controls"
import { LobbyCheckRow, LOBBY_CHECK_ROW_INSET } from "./lobby-check-row"

function stopStream(stream: MediaStream | null) {
	stream?.getTracks().forEach(track => track.stop())
}

function attachMicMeter(stream: MediaStream, level: HTMLDivElement | null) {
	const AudioCtx =
		window.AudioContext ??
		(window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
	if (!AudioCtx || !level) return () => {}

	const context = new AudioCtx()
	const source = context.createMediaStreamSource(stream)
	const analyser = context.createAnalyser()
	analyser.fftSize = 256
	source.connect(analyser)
	const samples = new Uint8Array(analyser.fftSize)
	let frame = 0
	let stopped = false

	const tick = () => {
		if (stopped) return
		analyser.getByteTimeDomainData(samples)
		let sum = 0
		for (const sample of samples) {
			const centered = (sample - 128) / 128
			sum += centered * centered
		}
		const next = Math.min(1, Math.sqrt(sum / samples.length) * 4)
		level.style.transform = `scaleX(${Math.max(0.04, next)})`
		frame = window.requestAnimationFrame(tick)
	}

	void context.resume().then(() => {
		if (!stopped) frame = window.requestAnimationFrame(tick)
	})

	return () => {
		stopped = true
		window.cancelAnimationFrame(frame)
		source.disconnect()
		void context.close().catch(() => {})
	}
}

export function LobbyMediaCheck({
	className,
	onReadyChange,
	release = false,
	compact = false,
	layout = "card",
}: {
	className?: string
	onReadyChange?: (ready: boolean) => void
	/** Stop the preview while the meeting is opening so the camera is free for the call. */
	release?: boolean
	/** Denser card chrome when the check sits beside the acknowledgment — preview stays large. */
	compact?: boolean
	/**
	 * `row`: one line of the compact lobby checks card — 44px preview, mic meter and the
	 * same button on one line. Same permission flow and copy as the card.
	 */
	layout?: "card" | "row"
}) {
	const videoRef = React.useRef<HTMLVideoElement>(null)
	const levelRef = React.useRef<HTMLDivElement>(null)
	const streamRef = React.useRef<MediaStream | null>(null)
	const generationRef = React.useRef(0)
	const onReadyChangeRef = React.useRef(onReadyChange)
	const [ready, setReady] = React.useState(false)
	const [requesting, setRequesting] = React.useState(true)
	const [issue, setIssue] = React.useState<LobbyMediaIssue | null>(null)
	/**
	 * The stream the mic meter reads, as state rather than `streamRef`: a re-request
	 * (visibility/permission change, "Test again") nulls the ref while `ready` is still
	 * true, so the meter effect would hand `createMediaStreamSource` a null and crash
	 * the whole page to Next's built-in error screen (QLEGAL-WEB-2).
	 */
	const [meterStream, setMeterStream] = React.useState<MediaStream | null>(null)

	React.useEffect(() => {
		onReadyChangeRef.current = onReadyChange
	}, [onReadyChange])

	const publishReady = React.useCallback((next: boolean) => {
		setReady(next)
		onReadyChangeRef.current?.(next)
	}, [])

	const adoptStream = React.useCallback(
		(stream: MediaStream, generation: number) => {
			if (generation !== generationRef.current) {
				stopStream(stream)
				return false
			}
			const liveVideo = stream.getVideoTracks().some(track => track.readyState === "live")
			const liveAudio = stream.getAudioTracks().some(track => track.readyState === "live")
			if (!liveVideo || !liveAudio) {
				stopStream(stream)
				publishReady(false)
				setIssue("missing")
				setRequesting(false)
				return false
			}
			if (streamRef.current && streamRef.current !== stream) stopStream(streamRef.current)
			streamRef.current = stream
			setMeterStream(stream)
			const video = videoRef.current
			if (video) {
				try {
					video.srcObject = stream
					void video.play()?.catch(() => {})
				} catch {
					// The permission is what unblocks the meeting. Preview is extra.
				}
			}
			setIssue(null)
			publishReady(true)
			setRequesting(false)
			return true
		},
		[publishReady]
	)

	const requestAccess = React.useCallback(async () => {
		const generation = ++generationRef.current
		setRequesting(true)
		setIssue(null)
		stopStream(streamRef.current)
		streamRef.current = null
		setMeterStream(null)

		if (typeof navigator === "undefined" || !window.isSecureContext) {
			publishReady(false)
			setIssue("insecure")
			setRequesting(false)
			return
		}
		if (!navigator.mediaDevices?.getUserMedia) {
			publishReady(false)
			setIssue("unsupported")
			setRequesting(false)
			return
		}

		try {
			const stream = await requestLobbyCameraAndMicrophone(constraints =>
				navigator.mediaDevices.getUserMedia(constraints)
			)
			adoptStream(stream, generation)
		} catch (error) {
			if (generation !== generationRef.current) return
			publishReady(false)
			setIssue(lobbyMediaIssue(error))
		} finally {
			if (generation === generationRef.current) setRequesting(false)
		}
	}, [adoptStream, publishReady])

	React.useEffect(() => {
		if (release) {
			generationRef.current += 1
			stopStream(streamRef.current)
			streamRef.current = null
			setMeterStream(null)
			setRequesting(false)
			return
		}

		void requestAccess()

		const onVisible = () => {
			if (document.visibilityState === "visible" && !streamRef.current) {
				void requestAccess()
			}
		}
		document.addEventListener("visibilitychange", onVisible)

		const cleanups: Array<() => void> = []
		if (navigator.permissions?.query) {
			for (const name of ["camera", "microphone"] as PermissionName[]) {
				void navigator.permissions
					.query({ name })
					.then(status => {
						const onChange = () => {
							if (status.state === "granted" && streamRef.current) return
							void requestAccess()
						}
						status.addEventListener("change", onChange)
						cleanups.push(() => status.removeEventListener("change", onChange))
					})
					.catch(() => {})
			}
		}

		return () => {
			generationRef.current += 1
			document.removeEventListener("visibilitychange", onVisible)
			cleanups.forEach(cleanup => cleanup())
			stopStream(streamRef.current)
			streamRef.current = null
		}
	}, [release, requestAccess])

	// `layout` is a dependency: switching card <-> row mounts a new meter bar to drive.
	React.useEffect(() => {
		if (!ready || release || !meterStream) return
		return attachMicMeter(meterStream, levelRef.current)
	}, [ready, release, meterStream, layout])

	// Switching card <-> row mounts a new <video>. Give it the stream that is already live.
	React.useEffect(() => {
		const video = videoRef.current
		if (!video || !meterStream || video.srcObject === meterStream) return
		try {
			video.srcObject = meterStream
			void video.play()?.catch(() => {})
		} catch {
			// The preview is extra. The permission is what unblocks the meeting.
		}
	}, [layout, meterStream])

	const status = release
		? "Camera and microphone are allowed. Opening the meeting releases the preview."
		: requesting
			? "Your browser is asking for camera and microphone access. Choose Allow."
			: ready
				? "Camera and microphone are on. Speak to confirm the meter moves."
				: issue
					? lobbyMediaIssueMessage(issue)
					: "Allow the camera and microphone before entering the session."

	if (layout === "row") {
		const denied = issue === "denied" && !ready && !release
		return (
			<LobbyCheckRow
				testId="lobby-media-row"
				className={className}
				state={ready || release ? "done" : requesting ? "spin" : issue ? "failed" : "wait"}
				title="Camera and microphone"
				status={
					<span className={cn("text-xs", issue && !ready ? "text-destructive" : undefined)}>
						{status}
					</span>
				}
				autoExpand={denied}
				details={
					<div className="space-y-2">
						{/* Denied: the status line already carries the browser guidance, as in the mockup. */}
						{denied ? null : (
							<p className="text-muted-foreground text-xs leading-snug">
								This check asks the browser for both devices before you enter, so the meeting does
								not fail on a permission error.
							</p>
						)}
						{denied ? (
							<BrowserCameraEnable
								touchSize
								onStream={stream => adoptStream(stream, generationRef.current)}
							>
								<Button
									type="button"
									className="h-12 w-full rounded-xl text-base font-semibold"
									onClick={() => void requestAccess()}
								>
									Allow camera and microphone
								</Button>
							</BrowserCameraEnable>
						) : null}
					</div>
				}
			>
				<div className={cn(LOBBY_CHECK_ROW_INSET, "mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-2")}>
					<div className="bg-muted relative size-11 shrink-0 overflow-hidden rounded-lg">
						<video
							ref={videoRef}
							className={cn("size-full object-cover", ready && !release ? "block" : "hidden")}
							autoPlay
							muted
							playsInline
							aria-label="Camera preview"
						/>
						{ready && !release ? null : (
							<div
								className={cn(
									"absolute inset-0 grid place-items-center",
									denied ? "text-destructive" : "text-muted-foreground"
								)}
							>
								<HugeiconsIcon
									icon={denied ? Cancel01Icon : CameraMicrophone01Icon}
									className="size-5"
									strokeWidth={denied ? 2.2 : 1.75}
								/>
							</div>
						)}
					</div>
					<div className="min-w-[72px] flex-1">
						<p className="text-xs leading-tight font-semibold">
							<span className="block">Microphone</span>
							<span
								className={cn("block", ready ? "text-emerald-600" : "text-muted-foreground")}
							>
								{ready ? "Receiving audio" : "Waiting for access"}
							</span>
						</p>
						<div className="bg-muted mt-1.5 h-1.5 overflow-hidden rounded-full">
							<div ref={levelRef} className="bg-primary h-full w-full origin-left scale-x-[0.04]" />
						</div>
					</div>
					{denied ? null : (
						<Button
							type="button"
							variant={ready ? "outline" : "default"}
							disabled={requesting || release}
							// The long idle label takes its own full-width line, so the meter keeps its width at 360-390px.
							className={cn(
								"h-11 rounded-xl px-3 text-sm font-semibold",
								requesting || ready ? "shrink-0" : "w-full"
							)}
							onClick={() => void requestAccess()}
						>
							{requesting
								? "Requesting access…"
								: ready
									? "Test again"
									: "Allow camera and microphone"}
						</Button>
					)}
				</div>
			</LobbyCheckRow>
		)
	}

	return (
		<Card className={cn("flex h-full flex-col overflow-visible", className)}>
			<CardHeader className={compact ? "gap-1 px-4 py-3 pb-2" : undefined}>
				<CardTitle className={compact ? "text-sm" : "text-base"}>Camera and microphone</CardTitle>
				{compact ? null : (
					<CardDescription>
						This check asks the browser for both devices before you enter, so the meeting does not
						fail on a permission error.
					</CardDescription>
				)}
			</CardHeader>
			<CardContent className={cn("space-y-3", compact && "px-4 pt-0 pb-3")}>
				{/* Compact densifies chrome only — keep a full video frame beside attestation. */}
				<div className="bg-muted relative aspect-video min-h-44 overflow-hidden rounded-lg">
					<video
						ref={videoRef}
						className={cn("size-full object-cover", ready && !release ? "block" : "hidden")}
						autoPlay
						muted
						playsInline
						aria-label="Camera preview"
					/>
					{ready && !release ? null : (
						<div className="text-muted-foreground absolute inset-0 grid place-items-center">
							<HugeiconsIcon icon={CameraMicrophone01Icon} className="size-8" strokeWidth={1.75} />
						</div>
					)}
				</div>

				<div className="space-y-1.5">
					<div className="flex items-center justify-between gap-3 text-xs">
						<span className="font-medium">Microphone</span>
						<span className={ready ? "text-emerald-600" : "text-muted-foreground"}>
							{ready ? "Receiving audio" : "Waiting for access"}
						</span>
					</div>
					<div className="bg-muted h-1.5 overflow-hidden rounded-full">
						<div ref={levelRef} className="bg-primary h-full w-full origin-left scale-x-[0.04]" />
					</div>
				</div>

				<p
					className={cn("text-sm", issue && !ready ? "text-destructive" : "text-muted-foreground")}
				>
					{status}
				</p>

				{issue === "denied" && !ready && !release ? (
					<BrowserCameraEnable onStream={stream => adoptStream(stream, generationRef.current)}>
						<Button type="button" onClick={() => void requestAccess()}>
							Allow camera and microphone
						</Button>
					</BrowserCameraEnable>
				) : (
					<Button
						type="button"
						variant={ready ? "outline" : "default"}
						disabled={requesting || release}
						onClick={() => void requestAccess()}
					>
						{requesting
							? "Requesting access…"
							: ready
								? "Test again"
								: "Allow camera and microphone"}
					</Button>
				)}
			</CardContent>
		</Card>
	)
}
