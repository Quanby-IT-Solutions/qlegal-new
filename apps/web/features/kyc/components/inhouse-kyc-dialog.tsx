"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { createRoot } from "react-dom/client"
import QRCode from "qrcode"

import { Button } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"
import {
	cancelPhoneHandoff,
	createPhoneHandoff,
	getPhoneHandoff,
	submitInhouseKyc,
	type HandoffInfo,
	type InhouseKycIdType,
	type InhouseKycResult,
} from "@/features/kyc/lib/inhouse-kyc"

import { PhotoStep } from "./inhouse-kyc-capture"
import {
	KYC_BTN,
	KYC_BTN_OUTLINE,
	KYC_SELECT,
} from "@/features/kyc/lib/kyc-dialog-styles"

export type InhouseKycOutcome = {
	/** HyperVerge-style status: approved | declined | needs_review | retake | user_cancelled | error */
	status: string
	result: InhouseKycResult | null
}

type Step = "id" | "back" | "selfie" | "submitting" | "result"

/** Result panel shared by the desktop dialog and the phone page. */
export function InhouseKycResultView(props: {
	result: InhouseKycResult
	onChooseDifferentId?: () => void
	onRetakeId?: () => void
	onClose?: () => void
	closeLabel?: string
}) {
	const { result } = props
	const expiredRetry =
		result.decision === "declined" && result.retryAllowed && result.nextAction === "select_different_id"
	const secondary = expiredRetry || result.decision === "retake"
	return (
		<div className="flex flex-col gap-3">
			{result.decision === "approved" && (
				<p className="text-sm font-medium text-green-600">Your identity is verified.</p>
			)}
			{result.decision === "retake" && (
				<p className="text-sm font-medium text-amber-600">
					We could not read your ID photo. It may be blurry, out of focus or have glare. Please retake the
					photo of your ID, holding the camera steady until it is sharp.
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
						? (result.userMessage ?? "This ID has expired. Please choose a different valid ID to continue.")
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
				{expiredRetry && props.onChooseDifferentId && (
					<Button type="button" className={cn("flex-1", KYC_BTN)} onClick={props.onChooseDifferentId}>
						Choose a different ID
					</Button>
				)}
				{result.decision === "retake" && props.onRetakeId && (
					<Button type="button" className={cn("flex-1", KYC_BTN)} onClick={props.onRetakeId}>
						Retake ID photo
					</Button>
				)}
				{props.onClose && (
					<Button
						type="button"
						variant={secondary ? "outline" : "default"}
						className={cn(secondary ? KYC_BTN_OUTLINE : "flex-1", !secondary && KYC_BTN)}
						onClick={props.onClose}
					>
						{props.closeLabel ?? "Close"}
					</Button>
				)}
			</div>
		</div>
	)
}

/** "Continue on your phone": QR code + short link; polls until the phone finishes, then hands back the result. */
function PhonePanel(props: { onResult: (r: InhouseKycResult) => void; onBack: () => void }) {
	const [info, setInfo] = useState<HandoffInfo | null>(null)
	const [qr, setQr] = useState<string | null>(null)
	const [state, setState] = useState<string>("creating")
	const [error, setError] = useState<string | null>(null)
	const [copied, setCopied] = useState(false)
	const idRef = useRef<string | null>(null)
	const { onResult } = props

	const start = useCallback(async () => {
		setError(null)
		setState("creating")
		try {
			const h = await createPhoneHandoff()
			idRef.current = h.handoffId
			setInfo(h)
			setQr(await QRCode.toDataURL(h.url, { margin: 1, width: 240, errorCorrectionLevel: "M" }))
			setState("waiting")
		} catch (e) {
			setError(e instanceof Error ? e.message : "Could not create the phone link.")
			setState("error")
		}
	}, [])

	useEffect(() => {
		void start()
		return () => {
			const id = idRef.current
			if (id) void cancelPhoneHandoff(id)
		}
	}, [start])

	useEffect(() => {
		if (!info) return
		let stop = false
		const tick = async () => {
			if (stop) return
			const s = await getPhoneHandoff(info.handoffId)
			if (stop) return
			if (s) {
				setState(s.status === "waiting" ? "waiting" : s.status)
				if (s.status === "done" && s.result) {
					idRef.current = null
					onResult(s.result)
					return
				}
				if (s.status === "expired" || s.status === "cancelled") return
			}
			setTimeout(() => void tick(), 2000)
		}
		const t = setTimeout(() => void tick(), 2000)
		return () => {
			stop = true
			clearTimeout(t)
		}
	}, [info, onResult])

	return (
		<div className="flex flex-col items-center gap-3 text-center">
			<h3 className="text-base font-semibold">Continue on your phone</h3>
			<p className="text-muted-foreground text-sm">
				Scan this QR code with your phone's camera. Take the photos of your ID and your selfie on the phone;
				this window updates by itself when you finish.
			</p>
			{qr && state !== "expired" && state !== "cancelled" ? (
				// eslint-disable-next-line @next/next/no-img-element
				<img src={qr} alt="QR code to continue on your phone" className="h-56 w-56 rounded-md border bg-white p-2" />
			) : (
				<div className="bg-muted h-56 w-56 rounded-md" />
			)}
			{info && (
				<div className="flex w-full flex-col gap-1">
					<code className="bg-muted break-all rounded px-2 py-1 text-xs">{info.url}</code>
					<Button className={KYC_BTN_OUTLINE}
						type="button"
						size="sm"
						variant="outline"
						onClick={() => {
							void navigator.clipboard?.writeText(info.url).then(() => setCopied(true))
						}}
					>
						{copied ? "Link copied" : "Copy link"}
					</Button>
					<p className="text-muted-foreground text-xs">
						Single-use link for your account, valid until{" "}
						{new Date(info.expiresAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}. Do not
						share it.
					</p>
				</div>
			)}
			<p className="text-sm font-medium">
				{state === "creating" && "Creating your link…"}
				{state === "waiting" && "Waiting for your phone…"}
				{state === "opened" && "Opened on your phone. Take the photos there…"}
				{state === "submitting" && "Checking your ID and selfie…"}
				{state === "expired" && "The link expired."}
				{state === "cancelled" && "The link was replaced."}
			</p>
			{error && <p className="text-destructive text-sm">{error}</p>}
			<div className="flex gap-2">
				<Button className={KYC_BTN_OUTLINE} type="button" variant="outline" onClick={props.onBack}>
					Use this computer instead
				</Button>
				{(state === "expired" || state === "cancelled" || state === "error") && (
					<Button className={KYC_BTN} type="button" onClick={() => void start()}>
						New link
					</Button>
				)}
			</div>
		</div>
	)
}

function InhouseKycDialog(props: { idTypes: InhouseKycIdType[]; onDone: (outcome: InhouseKycOutcome) => void }) {
	const [step, setStep] = useState<Step>("id")
	const [phone, setPhone] = useState(false)
	const [idType, setIdType] = useState("")
	const [idPhoto, setIdPhoto] = useState<Blob | null>(null)
	const [idBack, setIdBack] = useState<Blob | null>(null)
	const [selfie, setSelfie] = useState<Blob | null>(null)
	const [error, setError] = useState<string | null>(null)
	const [result, setResult] = useState<InhouseKycResult | null>(null)

	const selectedType = props.idTypes.find(t => t.key === idType)
	// Back side: offered for types that have one (optional), and for "detect automatically".
	const offerBack = !selectedType || selectedType.back !== false

	const submit = async (selfieBlob: Blob | null = selfie) => {
		if (!idPhoto || !selfieBlob) return
		setStep("submitting")
		setError(null)
		try {
			const res = await submitInhouseKyc({
				idImage: idPhoto,
				idBack: offerBack ? idBack : null,
				selfie: selfieBlob,
				idTypeHint: idType || undefined,
			})
			setResult(res)
			setStep("result")
		} catch (e) {
			setError(e instanceof Error ? e.message : "Verification failed. Please try again.")
			setStep("selfie")
		}
	}

	const onPhoneResult = useCallback((r: InhouseKycResult) => {
		setPhone(false)
		setResult(r)
		setStep("result")
	}, [])

	const close = () => {
		if (!result) {
			props.onDone({ status: "user_cancelled", result: null })
			return
		}
		props.onDone({ status: result.status, result })
	}

	const usePhone = () => setPhone(true)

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
					<button type="button" aria-label="Close" className="text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-ring/50 cursor-pointer rounded-md px-1.5 text-xl leading-none transition-colors focus-visible:ring-2 focus-visible:outline-none" onClick={close}>
						×
					</button>
				</div>

				{phone && step !== "result" ? (
					<PhonePanel onResult={onPhoneResult} onBack={() => setPhone(false)} />
				) : (
					<>
						{step === "id" && (
							<>
								<label className="flex flex-col gap-1 text-sm">
									<span className="font-medium">ID type</span>
									<select
										className={cn(KYC_SELECT, "px-2 py-2")}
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
									hint="Place the whole ID inside the frame, flat and well lit, with no glare."
									kind="id_front"
									facing="environment"
									photo={idPhoto}
									onPhoto={setIdPhoto}
									onUsePhone={usePhone}
								/>
								<Button className={KYC_BTN}
									type="button"
									disabled={!idPhoto}
									onClick={() => {
										if (result && selfie) {
											setResult(null)
											void submit(selfie)
										} else setStep(offerBack ? "back" : "selfie")
									}}
								>
									{result && selfie ? "Submit this ID" : offerBack ? "Next: back of the ID" : "Next: take a selfie"}
								</Button>
							</>
						)}

						{step === "back" && (
							<>
								<PhotoStep
									title="Back of your ID (optional)"
									hint="If your ID has information or a QR code on the back, take a photo of it too. This helps us verify it faster."
									kind="id_back"
									facing="environment"
									photo={idBack}
									onPhoto={setIdBack}
									onUsePhone={usePhone}
								/>
								<div className="flex gap-2">
									<Button className={KYC_BTN_OUTLINE} type="button" variant="outline" onClick={() => setStep("id")}>
										Back
									</Button>
									<Button className={KYC_BTN_OUTLINE}
										type="button"
										variant="outline"
										onClick={() => {
											setIdBack(null)
											setStep("selfie")
										}}
									>
										Skip
									</Button>
									<Button type="button" className={cn("flex-1", KYC_BTN)} disabled={!idBack} onClick={() => setStep("selfie")}>
										Next: take a selfie
									</Button>
								</div>
							</>
						)}

						{step === "selfie" && (
							<>
								<PhotoStep
									title="Selfie"
									hint="Face the camera in good light. Remove glasses, hats and masks."
									kind="selfie"
									facing="user"
									photo={selfie}
									onPhoto={setSelfie}
								/>
								{error && <p className="text-destructive text-sm">{error}</p>}
								<div className="flex gap-2">
									<Button className={KYC_BTN_OUTLINE} type="button" variant="outline" onClick={() => setStep(offerBack ? "back" : "id")}>
										Back
									</Button>
									<Button type="button" className={cn("flex-1", KYC_BTN)} disabled={!selfie} onClick={() => void submit()}>
										Submit for verification
									</Button>
								</div>
							</>
						)}

						{step === "submitting" && (
							<p className="py-8 text-center text-sm">Checking your ID and selfie… this can take up to a minute.</p>
						)}

						{step === "result" && result && (
							<InhouseKycResultView
								result={result}
								onChooseDifferentId={() => {
									setIdPhoto(null)
									setIdBack(null)
									setIdType("")
									setStep("id")
								}}
								onRetakeId={() => {
									setResult(null)
									setIdPhoto(null)
									setIdBack(null)
									setSelfie(null)
									setStep("id")
								}}
								onClose={close}
							/>
						)}
					</>
				)}
			</div>
		</div>
	)
}

/** Opens the in-house eKYC capture dialog and resolves when the user closes it. */
export function openInhouseKycDialog(idTypes: InhouseKycIdType[]): Promise<InhouseKycOutcome> {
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
