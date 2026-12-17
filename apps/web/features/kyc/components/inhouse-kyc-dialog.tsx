"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { createRoot } from "react-dom/client"

import { Button } from "@/core/components/ui/button"
import { submitInhouseKyc, toJpeg, type InhouseKycResult } from "@/features/kyc/lib/inhouse-kyc"

export type InhouseKycOutcome = {
	/** HyperVerge-style status: approved | declined | needs_review | user_cancelled | error */
	status: string
	result: InhouseKycResult | null
}

type Step = "id" | "selfie" | "submitting" | "result"

function CameraCapture(props: {
	facing: "user" | "environment"
	onCapture: (blob: Blob) => void
	onUnavailable: () => void
}) {
	const videoRef = useRef<HTMLVideoElement | null>(null)
	const [ready, setReady] = useState(false)
	const { facing, onUnavailable } = props

	useEffect(() => {
		let stream: MediaStream | null = null
		let cancelled = false
		const start = async () => {
			try {
				if (!navigator.mediaDevices?.getUserMedia) throw new Error("no camera API")
				stream = await navigator.mediaDevices.getUserMedia({
					video: { facingMode: facing, width: { ideal: 1920 }, height: { ideal: 1080 } },
					audio: false,
				})
				if (cancelled) {
					stream.getTracks().forEach(t => t.stop())
					return
				}
				const video = videoRef.current
				if (video) {
					video.srcObject = stream
					await video.play().catch(() => undefined)
					setReady(true)
				}
			} catch {
				if (!cancelled) onUnavailable()
			}
		}
		void start()
		return () => {
			cancelled = true
			stream?.getTracks().forEach(t => t.stop())
		}
	}, [facing, onUnavailable])

	const capture = () => {
		const video = videoRef.current
		if (!video || !video.videoWidth) return
		const canvas = document.createElement("canvas")
		canvas.width = video.videoWidth
		canvas.height = video.videoHeight
		const ctx = canvas.getContext("2d")
		if (!ctx) return
		ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
		canvas.toBlob(b => b && props.onCapture(b), "image/jpeg", 0.92)
	}

	return (
		<div className="flex flex-col gap-3">
			<video
				ref={videoRef}
				playsInline
				muted
				className="bg-muted aspect-video w-full rounded-md object-cover"
				style={facing === "user" ? { transform: "scaleX(-1)" } : undefined}
			/>
			<Button type="button" onClick={capture} disabled={!ready}>
				{ready ? "Take photo" : "Starting camera…"}
			</Button>
		</div>
	)
}

function PhotoStep(props: {
	title: string
	hint: string
	facing: "user" | "environment"
	photo: Blob | null
	onPhoto: (blob: Blob | null) => void
}) {
	const [mode, setMode] = useState<"camera" | "upload">("camera")
	const { photo } = props
	const preview = useMemo(() => (photo ? URL.createObjectURL(photo) : null), [photo])
	useEffect(
		() => () => {
			if (preview) URL.revokeObjectURL(preview)
		},
		[preview]
	)
	const toUpload = useCallback(() => setMode("upload"), [])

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
					<Button type="button" variant="outline" onClick={() => props.onPhoto(null)}>
						Retake
					</Button>
				</div>
			) : mode === "camera" ? (
				<>
					<CameraCapture
						facing={props.facing}
						onCapture={b => props.onPhoto(b)}
						onUnavailable={toUpload}
					/>
					<button
						type="button"
						className="text-muted-foreground text-left text-xs underline"
						onClick={toUpload}
					>
						Upload a photo instead
					</button>
				</>
			) : (
				<div className="flex flex-col gap-2">
					<input
						type="file"
						accept="image/jpeg,image/png,image/webp"
						capture={props.facing}
						className="text-sm"
						onChange={e => {
							const f = e.target.files?.[0]
							if (f) props.onPhoto(f)
						}}
					/>
					<button
						type="button"
						className="text-muted-foreground text-left text-xs underline"
						onClick={() => setMode("camera")}
					>
						Use the camera instead
					</button>
				</div>
			)}
		</div>
	)
}

function InhouseKycDialog(props: {
	idTypes: { key: string; label: string }[]
	onDone: (outcome: InhouseKycOutcome) => void
}) {
	const [step, setStep] = useState<Step>("id")
	const [idType, setIdType] = useState("")
	const [idPhoto, setIdPhoto] = useState<Blob | null>(null)
	const [selfie, setSelfie] = useState<Blob | null>(null)
	const [error, setError] = useState<string | null>(null)
	const [result, setResult] = useState<InhouseKycResult | null>(null)

	const submit = async (selfieBlob: Blob | null = selfie) => {
		if (!idPhoto || !selfieBlob) return
		setStep("submitting")
		setError(null)
		try {
			const [idJpeg, selfieJpeg] = await Promise.all([toJpeg(idPhoto), toJpeg(selfieBlob, 1280)])
			const res = await submitInhouseKyc({
				idImage: idJpeg,
				selfie: selfieJpeg,
				idTypeHint: idType || undefined,
			})
			setResult(res)
			setStep("result")
		} catch (e) {
			setError(e instanceof Error ? e.message : "Verification failed. Please try again.")
			setStep("selfie")
		}
	}

	const expiredRetry =
		result?.decision === "declined" &&
		result.retryAllowed &&
		result.nextAction === "select_different_id"

	const close = () => {
		if (!result) {
			props.onDone({ status: "user_cancelled", result: null })
			return
		}
		props.onDone({ status: result.status, result })
	}

	return (
		<div className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/60 p-4">
			<div
				role="dialog"
				aria-modal="true"
				className="bg-background text-foreground flex max-h-[92vh] w-full max-w-lg flex-col gap-4 overflow-y-auto rounded-lg border p-5 shadow-xl"
			>
				<div className="flex items-start justify-between gap-2">
					<div>
						<h2 className="text-lg font-semibold">Verify your identity</h2>
						<p className="text-muted-foreground text-xs">Quanby eKYC (staging test)</p>
					</div>
					<button
						type="button"
						aria-label="Close"
						className="text-muted-foreground text-xl leading-none"
						onClick={close}
					>
						×
					</button>
				</div>

				{step === "id" && (
					<>
						<label className="flex flex-col gap-1 text-sm">
							<span className="font-medium">ID type</span>
							<select
								className="bg-background rounded-md border px-2 py-2"
								value={idType}
								onChange={e => setIdType(e.target.value)}
							>
								<option value="">Detect automatically</option>
								{props.idTypes.map(t => (
									<option key={t.key} value={t.key}>
										{t.label}
									</option>
								))}
							</select>
						</label>
						<PhotoStep
							title="Front of your government ID"
							hint="Place the whole ID in the frame, flat and well lit, with no glare."
							facing="environment"
							photo={idPhoto}
							onPhoto={setIdPhoto}
						/>
						<Button
							type="button"
							disabled={!idPhoto}
							onClick={() => {
								if (result && selfie) {
									setResult(null)
									void submit(selfie)
								} else setStep("selfie")
							}}
						>
							{result && selfie ? "Submit this ID" : "Next: take a selfie"}
						</Button>
					</>
				)}

				{step === "selfie" && (
					<>
						<PhotoStep
							title="Selfie"
							hint="Face the camera in good light. Remove glasses, hats and masks."
							facing="user"
							photo={selfie}
							onPhoto={setSelfie}
						/>
						{error && <p className="text-destructive text-sm">{error}</p>}
						<div className="flex gap-2">
							<Button type="button" variant="outline" onClick={() => setStep("id")}>
								Back
							</Button>
							<Button
								type="button"
								className="flex-1"
								disabled={!selfie}
								onClick={() => void submit()}
							>
								Submit for verification
							</Button>
						</div>
					</>
				)}

				{step === "submitting" && (
					<p className="py-8 text-center text-sm">
						Checking your ID and selfie… this can take up to a minute.
					</p>
				)}

				{step === "result" && result && (
					<div className="flex flex-col gap-3">
						{result.decision === "approved" && (
							<p className="text-sm font-medium text-green-600">Your identity is verified.</p>
						)}
						{result.decision === "retake" && (
							<p className="text-sm font-medium text-amber-600">
								We could not read your ID photo. It may be blurry, out of focus or have glare.
								Please retake the photo of your ID, holding the camera steady until it is sharp.
							</p>
						)}
						{result.decision === "review" && (
							<p className="text-sm font-medium">
								Your verification is under review. We will update your profile once it is checked.
							</p>
						)}
						{result.decision === "declined" && (
							<p className="text-destructive text-sm font-medium">
								{expiredRetry
									? (result.userMessage ??
										"This ID has expired. Please choose a different valid ID to continue.")
									: "Verification was declined."}
							</p>
						)}
						{result.reasons.length > 0 && (
							<ul className="text-muted-foreground list-disc pl-5 text-xs">
								{result.reasons.map(r => (
									<li key={r}>{r}</li>
								))}
							</ul>
						)}
						<div className="flex gap-2">
							{expiredRetry && (
								<Button
									type="button"
									className="flex-1"
									onClick={() => {
										setIdPhoto(null)
										setIdType("")
										setStep("id")
									}}
								>
									Choose a different ID
								</Button>
							)}
							{result.decision === "retake" && (
								<Button
									type="button"
									className="flex-1"
									onClick={() => {
										setResult(null)
										setIdPhoto(null)
										setSelfie(null)
										setStep("id")
									}}
								>
									Retake ID photo
								</Button>
							)}
							<Button
								type="button"
								variant={expiredRetry || result.decision === "retake" ? "outline" : "default"}
								className={expiredRetry || result.decision === "retake" ? "" : "flex-1"}
								onClick={close}
							>
								Close
							</Button>
						</div>
					</div>
				)}
			</div>
		</div>
	)
}

/** Opens the in-house eKYC capture dialog and resolves when the user closes it. */
export function openInhouseKycDialog(
	idTypes: { key: string; label: string }[]
): Promise<InhouseKycOutcome> {
	return new Promise(resolve => {
		const host = document.createElement("div")
		document.body.appendChild(host)
		const root = createRoot(host)
		const done = (outcome: InhouseKycOutcome) => {
			root.unmount()
			host.remove()
			resolve(outcome)
		}
		root.render(<InhouseKycDialog idTypes={idTypes} onDone={done} />)
	})
}
