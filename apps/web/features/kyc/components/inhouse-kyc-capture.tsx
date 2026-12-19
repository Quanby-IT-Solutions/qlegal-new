"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"

import { Button } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"
import {
	CLIENT_BLUR_ID,
	CLIENT_BLUR_SELFIE,
	estimateSharpness,
	precheckPhoto,
	toJpeg,
	type KycChannel,
	type PhotoKind,
	type PrecheckResult,
} from "@/features/kyc/lib/inhouse-kyc"
import {
	KYC_BTN,
	KYC_BTN_OUTLINE,
	KYC_BTN_GHOST,
	KYC_LINK,
	KYC_SELECT,
	KYC_UPLOAD,
} from "@/features/kyc/lib/kyc-dialog-styles"

/* ImageCapture is not in TypeScript's DOM lib yet (Chrome/Edge/Android support it; Safari/Firefox do not). */
type ImageCaptureLike = { takePhoto: (settings?: Record<string, unknown>) => Promise<Blob> }
type ImageCaptureCtor = new (track: MediaStreamTrack) => ImageCaptureLike
type FocusDistanceRange = { min?: number; max?: number; step?: number }
type FocusCapabilities = MediaTrackCapabilities & {
	focusMode?: string[]
	focusDistance?: FocusDistanceRange
}
type FocusSettings = MediaTrackSettings & {
	focusMode?: string
	focusDistance?: number
}
type FocusRange = { min: number; max: number; step: number }
type FocusState = {
	/** Webcam can be told to refocus (single-shot and/or continuous autofocus). */
	canRefocus: boolean
	continuous: boolean
	singleShot: boolean
	/** Webcam exposes manual focus with a usable focusDistance range. */
	manual: boolean
}
const NO_FOCUS: FocusState = { canRefocus: false, continuous: false, singleShot: false, manual: false }

const sleep = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms))

const CARD_ASPECT = 85.6 / 54

/**
 * Camera with the best still the device can give: highest resolution the camera supports (ideal 4K,
 * at least 1920 wide where possible), continuous autofocus where supported, a card-sized guide frame,
 * and a full-resolution still via ImageCapture.takePhoto() (falls back to a video frame grab).
 */
export function CameraCapture(props: {
	facing: "user" | "environment"
	guide: "card" | "face"
	onCapture: (blob: Blob) => void
	onUnavailable: () => void
}) {
	const videoRef = useRef<HTMLVideoElement | null>(null)
	const trackRef = useRef<MediaStreamTrack | null>(null)
	const [ready, setReady] = useState(false)
	const [busy, setBusy] = useState(false)
	const [info, setInfo] = useState<string>("")
	const [devices, setDevices] = useState<MediaDeviceInfo[]>([])
	const [deviceId, setDeviceId] = useState<string>("")
	const [focus, setFocus] = useState<FocusState>(NO_FOCUS)
	const [focusMode, setFocusMode] = useState<"continuous" | "manual" | "none">("none")
	const [focusRange, setFocusRange] = useState<FocusRange | null>(null)
	const [focusDistance, setFocusDistance] = useState(0)
	const [refocusing, setRefocusing] = useState(false)
	const focusRef = useRef<FocusState>(NO_FOCUS)
	const refocusTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
	// Manual slider: keep only the latest value while an applyConstraints call is in flight.
	const manualPending = useRef<number | null>(null)
	const manualRunning = useRef(false)
	const { facing, onUnavailable } = props

	useEffect(() => {
		let stream: MediaStream | null = null
		let cancelled = false
		const start = async () => {
			try {
				if (!navigator.mediaDevices?.getUserMedia) throw new Error("no camera API")
				const video: MediaTrackConstraints = {
					width: { ideal: 3840, min: 640 },
					height: { ideal: 2160 },
					...(deviceId ? { deviceId: { exact: deviceId } } : { facingMode: { ideal: facing } }),
				}
				try {
					stream = await navigator.mediaDevices.getUserMedia({ video, audio: false })
				} catch {
					// Some webcams reject the 4K ideal combined with min; retry with a plain 1080p request.
					stream = await navigator.mediaDevices.getUserMedia({
						video: deviceId
							? { deviceId: { exact: deviceId }, width: { ideal: 1920 }, height: { ideal: 1080 } }
							: { facingMode: { ideal: facing }, width: { ideal: 1920 }, height: { ideal: 1080 } },
						audio: false,
					})
				}
				if (cancelled) {
					stream.getTracks().forEach(t => t.stop())
					return
				}
				const track = stream.getVideoTracks()[0] ?? null
				trackRef.current = track
				if (track) {
					const caps = (track.getCapabilities?.() ?? {}) as FocusCapabilities
					if (caps.focusMode?.includes("continuous")) {
						await track
							.applyConstraints({ advanced: [{ focusMode: "continuous" } as MediaTrackConstraintSet] })
							.catch(() => undefined)
					}
					const st = track.getSettings() as FocusSettings
					const supportsContinuous = Boolean(caps.focusMode?.includes("continuous"))
					const supportsSingleShot = Boolean(caps.focusMode?.includes("single-shot"))
					const fd = caps.focusDistance
					const supportsManual = Boolean(
						caps.focusMode?.includes("manual") &&
							fd &&
							typeof fd.min === "number" &&
							typeof fd.max === "number" &&
							fd.max > fd.min
					)
					const next: FocusState = {
						canRefocus: supportsContinuous || supportsSingleShot,
						continuous: supportsContinuous,
						singleShot: supportsSingleShot,
						manual: supportsManual,
					}
					if (!cancelled) {
						focusRef.current = next
						setFocus(next)
						setFocusMode(
							st.focusMode === "manual" && supportsManual
								? "manual"
								: supportsContinuous
									? "continuous"
									: "none"
						)
						if (supportsManual && fd && typeof fd.min === "number" && typeof fd.max === "number") {
							const step = typeof fd.step === "number" && fd.step > 0 ? fd.step : (fd.max - fd.min) / 100
							setFocusRange({ min: fd.min, max: fd.max, step })
							const cur =
								typeof st.focusDistance === "number" && st.focusDistance >= fd.min && st.focusDistance <= fd.max
									? st.focusDistance
									: (fd.min + fd.max) / 2
							setFocusDistance(cur)
						} else {
							setFocusRange(null)
						}
					}
					const focusNote = supportsContinuous
						? " · autofocus on"
						: supportsSingleShot
							? " · autofocus (tap Refocus)"
							: supportsManual
								? " · manual focus"
								: " · fixed focus"
					setInfo((st.width && st.height ? st.width + "×" + st.height : "") + focusNote)
				}
				const el = videoRef.current
				if (el) {
					el.srcObject = stream
					await el.play().catch(() => undefined)
					setReady(true)
				}
				const all = await navigator.mediaDevices.enumerateDevices().catch(() => [])
				if (!cancelled) setDevices(all.filter(d => d.kind === "videoinput"))
			} catch {
				if (!cancelled) onUnavailable()
			}
		}
		setReady(false)
		focusRef.current = NO_FOCUS
		setFocus(NO_FOCUS)
		setFocusMode("none")
		setFocusRange(null)
		setRefocusing(false)
		manualPending.current = null
		void start()
		return () => {
			cancelled = true
			if (refocusTimer.current) clearTimeout(refocusTimer.current)
			trackRef.current = null
			stream?.getTracks().forEach(t => t.stop())
		}
	}, [facing, deviceId, onUnavailable])

	const grabFrame = useCallback((): Promise<Blob | null> => {
		const video = videoRef.current
		if (!video || !video.videoWidth) return Promise.resolve(null)
		const canvas = document.createElement("canvas")
		canvas.width = video.videoWidth
		canvas.height = video.videoHeight
		const ctx = canvas.getContext("2d")
		if (!ctx) return Promise.resolve(null)
		ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
		return new Promise(resolve => canvas.toBlob(b => resolve(b), "image/jpeg", 0.95))
	}, [])

	const applyFocus = async (constraint: Record<string, unknown>) => {
		const track = trackRef.current
		if (!track || track.readyState !== "live") return
		// Some drivers reject focus constraints; never let that break the preview.
		await track
			.applyConstraints({ advanced: [constraint as MediaTrackConstraintSet] })
			.catch(() => undefined)
	}

	const triggerRefocus = async () => {
		const f = focusRef.current
		if (!f.canRefocus || !trackRef.current) return
		setRefocusing(true)
		if (refocusTimer.current) clearTimeout(refocusTimer.current)
		refocusTimer.current = setTimeout(() => setRefocusing(false), 400)
		try {
			if (f.singleShot) {
				await applyFocus({ focusMode: "single-shot" })
				await sleep(250)
				if (f.continuous) await applyFocus({ focusMode: "continuous" })
			} else if (f.continuous) {
				await applyFocus({ focusMode: "continuous" })
			}
			if (f.continuous) setFocusMode("continuous")
		} catch {
			// ignore
		}
	}

	const flushManual = async () => {
		if (manualRunning.current) return
		manualRunning.current = true
		try {
			while (manualPending.current !== null) {
				const v = manualPending.current
				manualPending.current = null
				await applyFocus({ focusMode: "manual", focusDistance: v })
			}
		} finally {
			manualRunning.current = false
		}
	}

	const onManualFocusChange = (value: number) => {
		if (!focusRef.current.manual || !Number.isFinite(value)) return
		setFocusDistance(value)
		setFocusMode("manual")
		manualPending.current = value
		void flushManual()
	}

	const returnToAuto = async () => {
		if (!focusRef.current.continuous) return
		manualPending.current = null
		await applyFocus({ focusMode: "continuous" })
		setFocusMode("continuous")
	}

	const capture = async () => {
		setBusy(true)
		try {
			let blob: Blob | null = null
			const IC = (globalThis as unknown as { ImageCapture?: ImageCaptureCtor }).ImageCapture
			const track = trackRef.current
			if (IC && track && track.readyState === "live") {
				try {
					blob = await new IC(track).takePhoto()
				} catch {
					blob = null
				}
			}
			if (!blob) blob = await grabFrame()
			if (blob) props.onCapture(blob)
		} finally {
			setBusy(false)
		}
	}

	return (
		<div className="flex flex-col gap-2">
			<div className="bg-muted relative aspect-video w-full overflow-hidden rounded-md">
				<video
					ref={videoRef}
					playsInline
					muted
					onClick={focus.canRefocus && ready ? () => void triggerRefocus() : undefined}
					aria-label={focus.canRefocus ? "Camera preview. Tap to refocus." : undefined}
					className={cn("h-full w-full object-cover", focus.canRefocus && ready && "cursor-pointer")}
					style={facing === "user" ? { transform: "scaleX(-1)" } : undefined}
				/>
				{props.guide === "card" ? (
					<div className="pointer-events-none absolute inset-0 flex items-center justify-center">
						<div
							className="rounded-xl border-4 border-white/90 shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]"
							style={{ width: "62%", aspectRatio: String(CARD_ASPECT) }}
						/>
						<p className="absolute bottom-2 left-0 right-0 px-3 text-center text-xs font-medium text-white drop-shadow">
							Hold the card farther back (about 25–30 cm) so it fits the frame and the text is sharp
						</p>
					</div>
				) : (
					<div className="pointer-events-none absolute inset-0 flex items-center justify-center">
						<div
							className="rounded-[50%] border-4 border-white/90 shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]"
							style={{ height: "78%", aspectRatio: "3 / 4" }}
						/>
					</div>
				)}
			</div>
			<div className="text-muted-foreground flex flex-wrap items-center justify-between gap-2 text-xs">
				<span>{info ? "Camera: " + info : ""}</span>
				{devices.length > 1 && (
					<select
						aria-label="Camera"
						className={cn(KYC_SELECT, "px-1 py-0.5")}
						value={deviceId}
						onChange={e => setDeviceId(e.target.value)}
					>
						<option value="">Default camera</option>
						{devices.map((d, i) => (
							<option key={d.deviceId || i} value={d.deviceId}>
								{d.label || "Camera " + (i + 1)}
							</option>
						))}
					</select>
				)}
			</div>
			{(focus.canRefocus || (focus.manual && focusRange)) && (
				<div className="text-muted-foreground flex flex-wrap items-center gap-2 text-xs">
					{focus.canRefocus && (
						<Button
							type="button"
							variant="outline"
							size="sm"
							className={KYC_BTN_OUTLINE}
							onClick={() => void triggerRefocus()}
							disabled={!ready}
						>
							{refocusing ? "Refocusing…" : "Refocus"}
						</Button>
					)}
					{focus.manual && focusRange && (
						<div className="flex min-w-[200px] flex-1 items-center gap-2">
							<label htmlFor="kyc-manual-focus" className="whitespace-nowrap font-medium">
								Manual focus
							</label>
							<span aria-hidden="true">Near</span>
							<input
								id="kyc-manual-focus"
								type="range"
								min={focusRange.min}
								max={focusRange.max}
								step={focusRange.step}
								value={focusDistance}
								disabled={!ready}
								aria-label="Manual focus"
								className="accent-primary h-2 min-w-0 flex-1 cursor-pointer"
								onChange={e => onManualFocusChange(Number(e.target.value))}
							/>
							<span aria-hidden="true">Far</span>
							{focus.continuous && focusMode === "manual" && (
								<Button
									type="button"
									variant="outline"
									size="sm"
									className={KYC_BTN_OUTLINE}
									onClick={() => void returnToAuto()}
								>
									Auto
								</Button>
							)}
						</div>
					)}
				</div>
			)}
			<Button className={KYC_BTN} type="button" onClick={() => void capture()} disabled={!ready || busy}>
				{!ready ? "Starting camera…" : busy ? "Taking photo…" : "Take photo"}
			</Button>
		</div>
	)
}

type CheckState =
	| { phase: "idle" }
	| { phase: "checking" }
	| { phase: "ok"; warnings: string[] }
	| { phase: "retake"; messages: string[]; suggestPhone: boolean }

/**
 * One capture step (ID front, ID back or selfie): camera or upload (both clearly offered), then the
 * quality gate: a quick on-device focus check plus the qkyc pre-check. A bad photo is rejected right
 * away with the reason and a retake (and, for blurry ID photos, the phone option).
 */
export function PhotoStep(props: {
	title: string
	hint: string
	kind: PhotoKind
	facing: "user" | "environment"
	photo: Blob | null
	onPhoto: (blob: Blob | null) => void
	channel?: KycChannel
	precheck?: boolean
	onUsePhone?: () => void
	/** Phones: prefer the native camera app via the file input (sharper stills, real autofocus). */
	preferNativeCamera?: boolean
}) {
	const [mode, setMode] = useState<"camera" | "upload">(props.preferNativeCamera ? "upload" : "camera")
	const [check, setCheck] = useState<CheckState>({ phase: "idle" })
	const [failures, setFailures] = useState(0)
	const [candidate, setCandidate] = useState<Blob | null>(null)
	const { photo, onPhoto, kind, channel, precheck } = props
	const shown = photo ?? candidate
	const preview = useMemo(() => (shown ? URL.createObjectURL(shown) : null), [shown])
	useEffect(
		() => () => {
			if (preview) URL.revokeObjectURL(preview)
		},
		[preview]
	)
	const toUpload = useCallback(() => setMode("upload"), [])

	const evaluate = async (raw: Blob) => {
		setCandidate(raw)
		onPhoto(null)
		setCheck({ phase: "checking" })
		const blob = await toJpeg(raw, kind === "selfie" ? 1600 : 2400).catch(() => raw)
		const messages: string[] = []
		let suggestPhone = false
		const sharp = await estimateSharpness(blob)
		if (sharp && sharp.lapVar < (kind === "selfie" ? CLIENT_BLUR_SELFIE : CLIENT_BLUR_ID)) {
			messages.push(
				kind === "selfie"
					? "The selfie is blurry. Hold still and retake it."
					: "The photo is blurry or out of focus. Hold the card farther back and steady, then retake. If your webcam cannot focus on the card, continue on your phone or upload a photo instead."
			)
			suggestPhone = kind !== "selfie"
		}
		let server: PrecheckResult | null = null
		if (precheck !== false) server = await precheckPhoto(blob, kind, channel)
		if (server?.retake) {
			for (const m of server.messages.slice(0, server.issues.length)) if (!messages.includes(m)) messages.push(m)
			suggestPhone = suggestPhone || server.suggest_phone
		}
		if (messages.length) {
			setFailures(f => f + 1)
			setCheck({ phase: "retake", messages, suggestPhone })
			return
		}
		setCheck({ phase: "ok", warnings: server ? server.messages.slice(server.issues.length) : [] })
		setCandidate(null)
		onPhoto(blob)
	}

	const reset = () => {
		setCandidate(null)
		onPhoto(null)
		setCheck({ phase: "idle" })
	}

	return (
		<div className="flex flex-col gap-3">
			<div>
				<h3 className="text-base font-semibold">{props.title}</h3>
				<p className="text-muted-foreground text-sm">{props.hint}</p>
			</div>
			{preview ? (
				<div className="flex flex-col gap-2">
					{/* eslint-disable-next-line @next/next/no-img-element */}
					<img src={preview} alt="Captured" className="max-h-72 w-full rounded-md object-contain" />
					{check.phase === "checking" && <p className="text-sm">Checking the photo…</p>}
					{check.phase === "retake" && (
						<div className="flex flex-col gap-2 rounded-md border border-amber-500 bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-100">
							<p className="font-medium">Please retake this photo</p>
							<ul className="list-disc pl-5">
								{check.messages.map(m => (
									<li key={m}>{m}</li>
								))}
							</ul>
							<div className="flex flex-wrap gap-2">
								<Button className={KYC_BTN} type="button" size="sm" onClick={reset}>
									Retake
								</Button>
								{check.suggestPhone && props.onUsePhone && (
									<Button className={KYC_BTN_OUTLINE} type="button" size="sm" variant="outline" onClick={props.onUsePhone}>
										Continue on your phone
									</Button>
								)}
								{failures >= 2 && candidate && (
									<Button className={KYC_BTN_GHOST}
										type="button"
										size="sm"
										variant="ghost"
										onClick={() => {
											onPhoto(candidate)
											setCandidate(null)
											setCheck({ phase: "ok", warnings: [] })
										}}
									>
										Use this photo anyway
									</Button>
								)}
							</div>
						</div>
					)}
					{check.phase === "ok" && check.warnings.length > 0 && (
						<ul className="text-muted-foreground list-disc pl-5 text-xs">
							{check.warnings.map(w => (
								<li key={w}>{w}</li>
							))}
						</ul>
					)}
					{photo && (
						<Button className={KYC_BTN_OUTLINE} type="button" variant="outline" onClick={reset}>
							Retake
						</Button>
					)}
				</div>
			) : (
				<>
					<div className="grid grid-cols-2 gap-2" role="tablist">
						<Button className={mode === "camera" ? KYC_BTN : KYC_BTN_OUTLINE}
							type="button"
							variant={mode === "camera" ? "default" : "outline"}
							onClick={() => setMode("camera")}
						>
							Use camera
						</Button>
						<Button className={mode === "upload" ? KYC_BTN : KYC_BTN_OUTLINE}
							type="button"
							variant={mode === "upload" ? "default" : "outline"}
							onClick={() => setMode("upload")}
						>
							{props.preferNativeCamera ? "Take or choose photo" : "Upload a photo"}
						</Button>
					</div>
					{mode === "camera" ? (
						<CameraCapture
							facing={props.facing}
							guide={kind === "selfie" ? "face" : "card"}
							onCapture={b => void evaluate(b)}
							onUnavailable={toUpload}
						/>
					) : (
						<label className={KYC_UPLOAD}>
							<span className="font-medium">
								{props.preferNativeCamera ? "Tap to take a photo" : "Choose a photo from your device"}
							</span>
							<span className="text-muted-foreground text-xs">JPEG, PNG or WebP, sharp and well lit</span>
							<input
								type="file"
								accept="image/jpeg,image/png,image/webp"
								capture={props.preferNativeCamera ? props.facing : undefined}
								className="sr-only"
								onChange={e => {
									const f = e.target.files?.[0]
									e.target.value = ""
									if (f) void evaluate(f)
								}}
							/>
						</label>
					)}
					{props.onUsePhone && (
						<button
							type="button"
							className={cn(KYC_LINK, "text-sm")}
							onClick={props.onUsePhone}
						>
							Webcam can't focus on your ID? Continue on your phone
						</button>
					)}
				</>
			)}
		</div>
	)
}
