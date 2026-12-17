"use client"

import { useEffect, useState } from "react"

import { Button } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"
import {
	openPhoneLink,
	submitInhouseKyc,
	type InhouseKycIdType,
	type InhouseKycResult,
	type KycChannel,
} from "@/features/kyc/lib/inhouse-kyc"

import { PhotoStep } from "./inhouse-kyc-capture"
import { InhouseKycResultView } from "./inhouse-kyc-dialog"
import {
	KYC_BTN,
	KYC_BTN_OUTLINE,
	KYC_SELECT,
} from "@/features/kyc/lib/kyc-dialog-styles"

type Step = "id" | "back" | "selfie" | "submitting" | "result"

/**
 * Phone side of "Continue on your phone". Opened from the QR code / link shown on the desktop. No login:
 * the single-use link plus a device secret (kept in this tab's sessionStorage) identify the session.
 * Uses the phone's native camera (rear for the ID, front for the selfie) through the file input.
 */
export function InhouseKycPhone(props: { token: string }) {
	const { token } = props
	const storeKey = "qkyc-phone-" + token.slice(0, 12)
	const [channel, setChannel] = useState<KycChannel | null>(null)
	const [idTypes, setIdTypes] = useState<InhouseKycIdType[]>([])
	const [fatal, setFatal] = useState<string | null>(null)
	const [step, setStep] = useState<Step>("id")
	const [idType, setIdType] = useState("")
	const [idPhoto, setIdPhoto] = useState<Blob | null>(null)
	const [idBack, setIdBack] = useState<Blob | null>(null)
	const [selfie, setSelfie] = useState<Blob | null>(null)
	const [error, setError] = useState<string | null>(null)
	const [result, setResult] = useState<InhouseKycResult | null>(null)

	useEffect(() => {
		let stored: string | null = null
		try {
			stored = sessionStorage.getItem(storeKey)
		} catch {
			stored = null
		}
		openPhoneLink(token, stored)
			.then(r => {
				const device = r.deviceSecret ?? stored
				if (!device) throw new Error("Open the link again from the QR code on your computer.")
				if (r.deviceSecret) {
					try {
						sessionStorage.setItem(storeKey, r.deviceSecret)
					} catch {
						/* private mode: keep it in memory only */
					}
				}
				setIdTypes(r.idTypes)
				setChannel({ kind: "phone", token, device })
			})
			.catch(e => setFatal(e instanceof Error ? e.message : "This link cannot be used."))
	}, [token, storeKey])

	const selectedType = idTypes.find(t => t.key === idType)
	const offerBack = !selectedType || selectedType.back !== false

	const submit = async () => {
		if (!channel || !idPhoto || !selfie) return
		setStep("submitting")
		setError(null)
		try {
			const r = await submitInhouseKyc(
				{ idImage: idPhoto, idBack: offerBack ? idBack : null, selfie, idTypeHint: idType || undefined },
				channel
			)
			setResult(r)
			setStep("result")
		} catch (e) {
			setError(e instanceof Error ? e.message : "Verification failed. Please try again.")
			setStep("selfie")
		}
	}

	return (
		<main className="mx-auto flex min-h-screen w-full max-w-md flex-col gap-4 p-4">
			<div>
				<h1 className="text-lg font-semibold">Verify your identity</h1>
				<p className="text-muted-foreground text-xs">Notario.PH · Quanby eKYC (staging test)</p>
			</div>
			{fatal ? (
				<p className="text-destructive text-sm">{fatal}</p>
			) : !channel ? (
				<p className="text-sm">Opening…</p>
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
									{idTypes.map(t => (
										<option key={t.key} value={t.key}>
											{t.label}
										</option>
									))}
								</select>
							</label>
							<PhotoStep
								title="Front of your government ID"
								hint="Use your phone's back camera. Lay the ID flat in good light, fill the screen with it and tap to focus."
								kind="id_front"
								facing="environment"
								photo={idPhoto}
								onPhoto={setIdPhoto}
								channel={channel}
								preferNativeCamera
							/>
							<Button className={KYC_BTN} type="button" disabled={!idPhoto} onClick={() => setStep(offerBack ? "back" : "selfie")}>
								{offerBack ? "Next: back of the ID" : "Next: take a selfie"}
							</Button>
						</>
					)}
					{step === "back" && (
						<>
							<PhotoStep
								title="Back of your ID (optional)"
								hint="If your ID has information or a QR code on the back, take a photo of it too."
								kind="id_back"
								facing="environment"
								photo={idBack}
								onPhoto={setIdBack}
								channel={channel}
								preferNativeCamera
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
									Next
								</Button>
							</div>
						</>
					)}
					{step === "selfie" && (
						<>
							<PhotoStep
								title="Selfie"
								hint="Use your phone's front camera. Face the camera in good light; remove glasses, hats and masks."
								kind="selfie"
								facing="user"
								photo={selfie}
								onPhoto={setSelfie}
								channel={channel}
								preferNativeCamera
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
						<>
							<InhouseKycResultView
								result={result}
								onRetakeId={() => {
									setResult(null)
									setIdPhoto(null)
									setIdBack(null)
									setSelfie(null)
									setStep("id")
								}}
							/>
							{result.decision !== "retake" && (
								<p className="text-muted-foreground text-sm">
									You're done on this phone. Your computer screen shows the same result; you can close this page.
								</p>
							)}
						</>
					)}
				</>
			)}
		</main>
	)
}
