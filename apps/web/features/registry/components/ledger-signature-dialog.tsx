"use client"

import * as React from "react"
import {
	PencilEdit02Icon,
	SignatureIcon,
	TextFontIcon,
	Upload04Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import { Button } from "@/core/components/ui/button"
import { Checkbox } from "@/core/components/ui/checkbox"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import {
	EnbSignaturePad,
	type EnbSignaturePadHandle,
} from "@/features/appointments/components/meeting/enb-signature-pad"
import { prepareUploadedLedgerSignature } from "@/features/appointments/lib/normalize-enb-signature-image"
import { renderTypedSignatureImage } from "@/features/appointments/lib/render-typed-signature-image"
import {
	savedPadImage,
	savedTypedText,
	useSaveSavedSignatureMutation,
	useSavedSignaturesQuery,
} from "@/features/qsign-signing/api/saved-signature.hooks"

import { useLedgerSignatureQuery, useSaveLedgerSignatureMutation } from "../api/registry.hooks"

type SignatureMethod = "saved" | "draw" | "attach" | "type"
type SavedPreviewSource = "ledger" | "profile"

const METHOD_COPY: Record<
	SignatureMethod,
	{ short: string; full: string; icon: typeof SignatureIcon }
> = {
	saved: { short: "Saved", full: "Use saved signature", icon: SignatureIcon },
	draw: { short: "Draw", full: "Draw signature", icon: PencilEdit02Icon },
	attach: { short: "Upload", full: "Upload signature", icon: Upload04Icon },
	type: { short: "Type", full: "Type signature", icon: TextFontIcon },
}

const SIGNATURE_UPLOAD_ACCEPT = "image/png,image/jpeg,image/webp"

interface LedgerSignatureDialogProps {
	open: boolean
	onOpenChange: (open: boolean) => void
}

function SignaturePreview({
	image,
	typedText,
	label,
}: {
	image: string | null
	typedText: string | null
	label: string
}) {
	if (image) {
		return (
			<div className="flex h-[180px] items-center justify-center rounded-md border bg-white p-3">
				{/* eslint-disable-next-line @next/next/no-img-element -- data URL */}
				<img src={image} alt={label} className="max-h-full max-w-full object-contain" />
			</div>
		)
	}
	if (typedText) {
		return (
			<div
				className="flex h-[180px] items-center justify-center rounded-md border bg-white p-3"
				data-testid="ledger-saved-typed-preview"
			>
				<p className="text-foreground font-serif text-2xl font-semibold">{typedText}</p>
			</div>
		)
	}
	return (
		<div className="flex h-[180px] items-center justify-center rounded-md border bg-white p-3">
			<p className="text-muted-foreground text-sm">No saved signature yet.</p>
		</div>
	)
}

/** ENP sets the mark printed in the register ENP Digital Signature box. */
export function LedgerSignatureDialog({ open, onOpenChange }: LedgerSignatureDialogProps) {
	const padRef = React.useRef<EnbSignaturePadHandle | null>(null)
	const fileRef = React.useRef<HTMLInputElement | null>(null)
	const initializedForOpenRef = React.useRef(false)
	const ledgerQ = useLedgerSignatureQuery(open)
	const savedQ = useSavedSignaturesQuery({ enabled: open })
	const saveLedger = useSaveLedgerSignatureMutation()
	const saveProfile = useSaveSavedSignatureMutation()

	const ledgerImage = ledgerQ.data?.imageData ?? null
	const profileImage = savedPadImage(savedQ.data?.signature)
	const profileText = savedTypedText(savedQ.data?.signature)
	const hasLedger = Boolean(ledgerImage)
	const hasProfile = Boolean(profileImage || profileText)

	const [method, setMethod] = React.useState<SignatureMethod>("draw")
	const [savedSource, setSavedSource] = React.useState<SavedPreviewSource>("ledger")
	const [attached, setAttached] = React.useState<string | null>(null)
	const [typedName, setTypedName] = React.useState("")
	const [alsoUpdateProfile, setAlsoUpdateProfile] = React.useState(false)
	const [readingUpload, setReadingUpload] = React.useState(false)
	const [signatureError, setSignatureError] = React.useState<string | null>(null)

	React.useEffect(() => {
		if (!open) {
			initializedForOpenRef.current = false
			return
		}
		setAttached(null)
		setTypedName("")
		setAlsoUpdateProfile(false)
		setSignatureError(null)
		padRef.current?.clear()
		initializedForOpenRef.current = false
	}, [open])

	React.useEffect(() => {
		if (!open || initializedForOpenRef.current) return
		if (ledgerQ.isLoading || savedQ.isLoading) return
		const startOnSaved = hasLedger || hasProfile
		setMethod(startOnSaved ? "saved" : "draw")
		setSavedSource(hasLedger ? "ledger" : "profile")
		initializedForOpenRef.current = true
	}, [open, ledgerQ.isLoading, savedQ.isLoading, hasLedger, hasProfile])

	const methodOptions: SignatureMethod[] = ["saved", "draw", "attach", "type"]
	const showingLedger = method === "saved" && savedSource === "ledger" && hasLedger
	const showingProfile = method === "saved" && savedSource === "profile" && hasProfile
	const busy = saveLedger.isPending || saveProfile.isPending || readingUpload

	const handleUpload = async (file: File | undefined) => {
		if (!file) return
		setReadingUpload(true)
		setSignatureError(null)
		try {
			setAttached(await prepareUploadedLedgerSignature(file))
		} catch (error) {
			const message =
				error instanceof Error ? error.message : "Could not read that signature image."
			setSignatureError(message)
			toast.error(message)
		} finally {
			setReadingUpload(false)
			if (fileRef.current) fileRef.current.value = ""
		}
	}

	const rememberProfile = (image: string, signatureType: "drawn" | "typed" | "uploaded") => {
		if (!alsoUpdateProfile) return
		const value = signatureType === "typed" ? typedName.trim() : image
		if (!value) return
		void saveProfile
			.mutateAsync({ kind: "signature", signatureType, value })
			.then(() => toast.success("Your profile signature was also updated."))
			.catch(error =>
				toast.error(getOrpcMutationErrorMessage(error, "Could not update your profile signature."))
			)
	}

	const persistLedger = async (image: string, profileType?: "drawn" | "typed" | "uploaded") => {
		await saveLedger.mutateAsync(image)
		if (profileType) rememberProfile(image, profileType)
		toast.success("Signature saved. It will appear on every notarial register export.")
		onOpenChange(false)
	}

	const handleSave = async () => {
		setSignatureError(null)
		try {
			if (method === "saved") {
				if (showingLedger) {
					onOpenChange(false)
					return
				}
				if (showingProfile) {
					const image = profileImage ?? (profileText ? renderTypedSignatureImage(profileText) : null)
					if (!image) {
						setSignatureError("No profile signature is available to use.")
						return
					}
					await persistLedger(image)
					return
				}
				setSignatureError("Choose a saved signature, or draw, upload, or type a new one.")
				return
			}
			if (method === "attach") {
				if (!attached) {
					setSignatureError("Upload an image of your signature first.")
					return
				}
				await persistLedger(attached, "uploaded")
				return
			}
			if (method === "type") {
				const name = typedName.trim()
				if (!name) {
					setSignatureError("Type your signature first.")
					return
				}
				const image = renderTypedSignatureImage(name)
				if (!image) {
					setSignatureError("Could not render that typed signature.")
					return
				}
				await persistLedger(image, "typed")
				return
			}
			const drawn = padRef.current?.getSignatureDataUrl() ?? null
			if (!drawn) {
				setSignatureError("Draw your signature first.")
				toast.error("Draw your signature first.")
				return
			}
			await persistLedger(drawn, "drawn")
		} catch (error) {
			const message =
				error instanceof Error
					? error.message
					: getOrpcMutationErrorMessage(error, "Could not save the signature.")
			setSignatureError(message)
			toast.error(message)
		}
	}

	const handleRemove = async () => {
		setSignatureError(null)
		try {
			await saveLedger.mutateAsync(null)
			toast.success("Register signature removed.")
			setSavedSource(hasProfile ? "profile" : "ledger")
			setMethod(hasProfile ? "saved" : "draw")
		} catch (error) {
			toast.error(
				error instanceof Error
					? error.message
					: getOrpcMutationErrorMessage(error, "Could not remove the signature.")
			)
		}
	}

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="flex max-h-[92vh] w-full min-w-0 max-w-[min(100vw-1.5rem,36rem)] flex-col gap-4 overflow-y-auto sm:max-w-xl">
				<DialogHeader className="min-w-0 text-left">
					<DialogTitle>ENP signature for the notarial register</DialogTitle>
					<DialogDescription>
						Printed in the &ldquo;ENP Digital Signature&rdquo; box of every exported notarial
						register and the monthly book submitted to the Supreme Court. If you have not saved a
						register signature yet, your profile signature is used.
					</DialogDescription>
				</DialogHeader>

				{ledgerQ.isLoading || savedQ.isLoading ? (
					<p className="text-muted-foreground text-sm">Loading saved signature{"\u2026"}</p>
				) : (
					<div className="min-w-0 space-y-3">
						<div
							role="radiogroup"
							aria-label="Signature method"
							className="bg-muted/50 grid w-full min-w-0 grid-cols-4 gap-1 rounded-md border p-1"
						>
							{methodOptions.map(value => {
								const copy = METHOD_COPY[value]
								return (
									<Button
										key={value}
										type="button"
										role="radio"
										aria-label={copy.full}
										title={copy.full}
										aria-checked={method === value}
										size="sm"
										variant={method === value ? "default" : "ghost"}
										disabled={busy}
										onClick={() => {
											setSignatureError(null)
											setMethod(value)
										}}
										className="h-8 w-full min-w-0 shrink justify-center gap-1 overflow-hidden px-1.5 text-xs"
									>
										<HugeiconsIcon
											icon={copy.icon}
											className="size-3 shrink-0"
											strokeWidth={2}
											aria-hidden
										/>
										<span className="truncate whitespace-nowrap">{copy.short}</span>
									</Button>
								)
							})}
						</div>

						{method === "saved" ? (
							<div className="space-y-2">
								<SignaturePreview
									image={
										showingLedger ? ledgerImage : showingProfile ? profileImage : null
									}
									typedText={showingLedger ? null : showingProfile ? profileText : null}
									label={
										showingLedger
											? "Saved register signature"
											: showingProfile
												? "Profile signature"
												: "Saved signature preview"
									}
								/>
								{showingLedger && signatureQUpdatedAt(ledgerQ.data?.updatedAt) ? (
									<p className="text-muted-foreground text-xs">
										Last updated {signatureQUpdatedAt(ledgerQ.data?.updatedAt)}
									</p>
								) : null}
								{showingProfile ? (
									<p className="text-muted-foreground text-xs">From your profile signature</p>
								) : null}
								{hasLedger && hasProfile ? (
									<Button
										type="button"
										variant="outline"
										size="sm"
										disabled={busy}
										onClick={() =>
											setSavedSource(savedSource === "ledger" ? "profile" : "ledger")
										}
									>
										{savedSource === "ledger"
											? "Use profile signature"
											: "Use register signature"}
									</Button>
								) : null}
							</div>
						) : null}

						{method === "draw" ? (
							<EnbSignaturePad
								ref={padRef}
								variant="light"
								disabled={busy}
								layoutKey={open}
								padHeight={180}
							/>
						) : null}

						{method === "type" ? (
							<div className="space-y-2">
								<Input
									value={typedName}
									onChange={event => setTypedName(event.target.value)}
									placeholder="Your full name"
									aria-label="Typed signature name"
									disabled={busy}
									className="font-serif"
								/>
								<div className="flex h-[180px] items-center justify-center rounded-md border bg-white p-3">
									{typedName.trim() ? (
										<p className="text-foreground font-serif text-2xl font-semibold">
											{typedName.trim()}
										</p>
									) : (
										<p className="text-muted-foreground text-sm">Signature preview</p>
									)}
								</div>
							</div>
						) : null}

						{method === "attach" ? (
							<div className="space-y-2">
								<p className="text-muted-foreground text-sm">
									Upload an image of your signature (PNG, JPEG, or WebP)
								</p>
								{attached ? (
									<div className="flex h-[180px] items-center justify-center rounded-md border bg-white p-3">
										{/* eslint-disable-next-line @next/next/no-img-element -- data URL */}
										<img
											src={attached}
											alt="Uploaded signature preview"
											className="max-h-full max-w-full object-contain"
										/>
									</div>
								) : (
									<div className="flex h-[180px] items-center justify-center rounded-md border bg-white p-3">
										<p className="text-muted-foreground text-sm">No image selected yet</p>
									</div>
								)}
								<div className="flex justify-end">
									<Button
										type="button"
										variant="outline"
										size="sm"
										disabled={busy}
										onClick={() => fileRef.current?.click()}
									>
										{readingUpload ? "Reading\u2026" : attached ? "Replace image" : "Upload signature"}
									</Button>
									<input
										ref={fileRef}
										type="file"
										accept={SIGNATURE_UPLOAD_ACCEPT}
										className="hidden"
										onChange={event => void handleUpload(event.target.files?.[0])}
									/>
								</div>
							</div>
						) : null}

						{method !== "saved" ? (
							<div className="flex items-start gap-2">
								<Checkbox
									id="ledger-update-profile-signature"
									checked={alsoUpdateProfile}
									disabled={busy}
									onCheckedChange={value => setAlsoUpdateProfile(value === true)}
								/>
								<Label
									htmlFor="ledger-update-profile-signature"
									className="text-sm leading-5 font-normal"
								>
									Also update my profile signature
								</Label>
							</div>
						) : null}

						{signatureError ? (
							<p className="text-destructive text-sm" role="alert">
								{signatureError}
							</p>
						) : null}
					</div>
				)}

				<DialogFooter className="gap-2 sm:justify-between">
					{hasLedger ? (
						<Button variant="ghost" onClick={() => void handleRemove()} disabled={busy}>
							Remove
						</Button>
					) : (
						<span />
					)}
					<Button onClick={() => void handleSave()} disabled={busy || ledgerQ.isLoading}>
						{saveLedger.isPending ? "Saving\u2026" : "Save signature"}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	)
}

function signatureQUpdatedAt(updatedAt: string | null | undefined): string | null {
	if (!updatedAt) return null
	const date = new Date(updatedAt)
	if (Number.isNaN(date.getTime())) return null
	return date.toLocaleString("en-PH")
}
