"use client"

import * as React from "react"
import {
	Loading03Icon,
	PencilEdit02Icon,
	SignatureIcon,
	TextFontIcon,
	Upload04Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import {
	type MeetingEnbSignatureRequest,
	type NotarialAttestationActType,
	type NotarialAttestationSessionMode,
} from "@repo/contracts"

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
import { enbSignActionLabel } from "@/features/appointments/lib/labels"
import { prepareUploadedLedgerSignature } from "@/features/appointments/lib/normalize-enb-signature-image"
import { renderTypedSignatureImage } from "@/features/appointments/lib/render-typed-signature-image"
import {
	savedPadImage,
	savedTypedText,
	useSavedSignaturesQuery,
	useSaveSavedSignatureMutation,
} from "@/features/qsign-signing/api/saved-signature.hooks"

import { EnbSignaturePad, type EnbSignaturePadHandle } from "../enb-signature-pad"

type SignatureMethod = "saved" | "draw" | "attach" | "type"

const METHOD_COPY: Record<
	SignatureMethod,
	{ short: string; full: string; icon: typeof SignatureIcon }
> = {
	saved: { short: "Saved", full: "Use saved signature", icon: SignatureIcon },
	draw: { short: "Draw", full: "Draw signature", icon: PencilEdit02Icon },
	attach: { short: "Upload", full: "Upload signature", icon: Upload04Icon },
	type: { short: "Type", full: "Type signature", icon: TextFontIcon },
}

/** Same accepted types as the register signature upload (`prepareUploadedLedgerSignature`). */
const SIGNATURE_UPLOAD_ACCEPT = "image/png,image/jpeg,image/webp"

/** Book-entry confirmation — not the pre-sign act acknowledgment. */
export const ENB_ACK_TEXT =
	"I acknowledge that the foregoing entry in the Electronic Notarial Book is true and correct, and I electronically sign this entry through the Electronic Notarization Facility (ENF)."

/**
 * Same visual language as the pre-sign gate (`IenAttestationPrompt` banner): compact card with a
 * short scroll body. Signing the entry is the acknowledgment — there is no separate checkbox.
 */
function EnbBookAckPrompt({
	roleLabel,
	documentTitle,
}: {
	roleLabel: string
	documentTitle: string
}) {
	return (
		<div className="bg-card border-border space-y-2.5 rounded-xl border p-3 shadow-xs">
			<div className="space-y-0.5">
				<p className="text-sm font-medium">ENB entry ({roleLabel})</p>
				<p className="text-muted-foreground text-xs">
					Document: <span className="text-foreground font-medium">{documentTitle}</span>
				</p>
			</div>

			<div className="bg-muted/40 max-h-20 overflow-y-auto rounded-lg border px-3 py-2">
				<p className="text-muted-foreground text-xs leading-relaxed whitespace-pre-wrap">
					{ENB_ACK_TEXT}
				</p>
			</div>
		</div>
	)
}

function SavedSignaturePreview({
	image,
	typedText,
}: {
	image: string | null
	typedText: string | null
}) {
	if (image) {
		return (
			<div className="flex h-[180px] items-center justify-center rounded-md border bg-white p-3">
				{/* eslint-disable-next-line @next/next/no-img-element -- data URL */}
				<img
					src={image}
					alt="Saved signature preview"
					className="max-h-full max-w-full object-contain"
				/>
			</div>
		)
	}
	if (typedText) {
		return (
			<div
				className="flex h-[180px] items-center justify-center rounded-md border bg-white p-3"
				data-testid="enb-saved-typed-preview"
			>
				<p className="text-foreground font-serif text-2xl font-semibold">{typedText}</p>
			</div>
		)
	}
	return null
}

export function EnbSigningModal({
	open,
	onOpenChange,
	pending,
	signingRequestId,
	/** Kept for call-site compatibility; ENB no longer reuses act attestation template. */
	attestationRequired: _attestationRequired,
	notarizationType,
	sessionMode: _sessionMode,
	/** IEN/REN live meeting: record the party's DocOnChain document signature (no pad). */
	useDoconchainPrincipalSignature = false,
	/** For pre-signed IEN principals, record a saved profile signature without asking for another click. */
	autoSignSavedSignature = false,
	onSign,
	renderTypedSignature = renderTypedSignatureImage,
}: {
	open: boolean
	onOpenChange: (open: boolean) => void
	pending: MeetingEnbSignatureRequest[]
	signingRequestId: string | null
	attestationRequired: boolean
	notarizationType: NotarialAttestationActType
	sessionMode: NotarialAttestationSessionMode
	useDoconchainPrincipalSignature?: boolean
	autoSignSavedSignature?: boolean
	onSign: (
		requestId: string,
		acknowledgment: string,
		signatureImageData: string | undefined
	) => void
	/** Test seam for typed-name rasterization. Defaults to a serif PNG. */
	renderTypedSignature?: (text: string) => string | null
}) {
	const active = pending[0]
	const padRef = React.useRef<EnbSignaturePadHandle | null>(null)
	const fileRef = React.useRef<HTMLInputElement | null>(null)
	const prefilledForOpenRef = React.useRef<string | null>(null)
	const [signatureError, setSignatureError] = React.useState<string | null>(null)
	const [method, setMethod] = React.useState<SignatureMethod>("draw")
	const [attached, setAttached] = React.useState<string | null>(null)
	const [typedName, setTypedName] = React.useState("")
	const [saveToProfile, setSaveToProfile] = React.useState(false)
	const [readingUpload, setReadingUpload] = React.useState(false)

	const recordFromDoconchain = useDoconchainPrincipalSignature
	const acknowledgmentText = ENB_ACK_TEXT
	const enbSignLabel = enbSignActionLabel(notarizationType)
	const preSignedForSigner =
		Boolean(active && "preSignedForSigner" in active && active.preSignedForSigner) &&
		!recordFromDoconchain

	const savedQuery = useSavedSignaturesQuery({
		enabled: open && preSignedForSigner,
	})
	const saveSaved = useSaveSavedSignatureMutation()
	const savedImage = preSignedForSigner ? savedPadImage(savedQuery.data?.signature) : null
	const savedText = preSignedForSigner ? savedTypedText(savedQuery.data?.signature) : null
	const hasSaved = Boolean(savedImage || savedText)
	const autoSignedRequestRef = React.useRef<string | null>(null)

	React.useEffect(() => {
		if (!open) {
			prefilledForOpenRef.current = null
			return
		}
		setSignatureError(null)
		setAttached(null)
		setTypedName("")
		setSaveToProfile(false)
		padRef.current?.clear()
		prefilledForOpenRef.current = null
	}, [open, active?.id])

	React.useEffect(() => {
		if (!open || !active) return
		if (prefilledForOpenRef.current === active.id) return
		if (!preSignedForSigner) {
			setMethod("draw")
			prefilledForOpenRef.current = active.id
			return
		}
		if (savedQuery.isLoading) return
		setMethod(hasSaved ? "saved" : "draw")
		prefilledForOpenRef.current = active.id
	}, [open, active, preSignedForSigner, savedQuery.isLoading, hasSaved])

	// Already saved to profile: keep "Save this signature to my profile" checked.
	React.useEffect(() => {
		if (!open || !preSignedForSigner || !hasSaved) return
		setSaveToProfile(true)
	}, [open, active?.id, preSignedForSigner, hasSaved])

	React.useEffect(() => {
		if (
			!open ||
			!autoSignSavedSignature ||
			!active ||
			!preSignedForSigner ||
			savedQuery.isLoading ||
			!hasSaved ||
			autoSignedRequestRef.current === active.id
		)
			return
		const signatureImageData = savedImage ?? (savedText ? renderTypedSignature(savedText) : null)
		if (!signatureImageData) return
		autoSignedRequestRef.current = active.id
		onSign(active.id, acknowledgmentText, signatureImageData)
	}, [
		acknowledgmentText,
		active,
		autoSignSavedSignature,
		hasSaved,
		onSign,
		open,
		preSignedForSigner,
		renderTypedSignature,
		savedImage,
		savedQuery.isLoading,
		savedText,
	])

	const handleAttach = async (file: File | undefined) => {
		if (!file) return
		setSignatureError(null)
		setReadingUpload(true)
		try {
			setAttached(await prepareUploadedLedgerSignature(file))
		} catch (e) {
			setSignatureError(e instanceof Error ? e.message : "Could not read that signature image.")
		} finally {
			setReadingUpload(false)
			if (fileRef.current) fileRef.current.value = ""
		}
	}

	if (!active) return null

	const roleLabel = active.signerRole === "witness" ? "Witness" : "Principal"
	const signing = signingRequestId === active.id
	const remainingEntries = pending.length
	const coversAllDocs = remainingEntries > 1
	const showTypeTab = preSignedForSigner && hasSaved
	const methodOptions: SignatureMethod[] = [
		...(hasSaved ? (["saved"] as const) : []),
		"draw",
		"attach",
		...(showTypeTab ? (["type"] as const) : []),
	]
	const methodGridClass =
		methodOptions.length <= 2
			? "grid-cols-2"
			: methodOptions.length === 3
				? "grid-cols-3"
				: "grid-cols-4"

	const currentSignatureImage = (): string | null => {
		if (method === "saved") {
			if (savedImage) return savedImage
			if (savedText) return renderTypedSignature(savedText)
			return null
		}
		if (method === "attach") return attached
		if (method === "type") return renderTypedSignature(typedName)
		return padRef.current?.getSignatureDataUrl() ?? null
	}

	const rememberMark = (image: string) => {
		if (!saveToProfile || method === "saved") return
		const signatureType = method === "attach" ? "uploaded" : method === "type" ? "typed" : "drawn"
		const value = method === "type" ? typedName.trim() : image
		if (!value) return
		void saveSaved
			.mutateAsync({ kind: "signature", signatureType, value })
			.then(() => toast.success("Your signature is saved to your profile."))
			.catch(error =>
				toast.error(getOrpcMutationErrorMessage(error, "Could not save your signature."))
			)
	}

	const enbPrompt = <EnbBookAckPrompt roleLabel={roleLabel} documentTitle={active.documentTitle} />

	return (
		<Dialog
			open={open}
			disablePointerDismissal
			onOpenChange={next => {
				if (next) onOpenChange(true)
			}}
		>
			<DialogContent
				className="z-[200] flex max-h-[92vh] max-w-[min(100vw-1.5rem,56rem)] flex-col gap-5 overflow-y-auto p-6 sm:max-w-[min(100vw-2rem,56rem)] sm:p-8"
				showCloseButton={false}
			>
				<DialogHeader className="text-left">
					<DialogTitle>{recordFromDoconchain ? "Confirm notarial book" : enbSignLabel}</DialogTitle>
					<DialogDescription className="text-sm leading-relaxed">
						{recordFromDoconchain
							? coversAllDocs
								? `Confirm once — this records your Blockchain signature on all ${remainingEntries} ENB entries for documents you signed.`
								: `Confirm the ENB entry below — we will record the signature you already used on the document.`
							: coversAllDocs
								? `Sign once — your signature applies to all ${remainingEntries} ENB entries.`
								: hasSaved
									? `Review your Electronic Notarial Book (ENB) entry, then use your saved signature, draw, upload, or type to sign it.`
									: `Review your Electronic Notarial Book (ENB) entry, then draw or upload your signature to sign it.`}
					</DialogDescription>
				</DialogHeader>

				<div className="bg-muted/50 grid gap-3 rounded-md border px-4 py-3 text-sm sm:grid-cols-3">
					<p>
						<span className="text-muted-foreground block text-xs">Entry no.</span>
						<span className="font-mono font-medium">{active.entryNumber}</span>
					</p>
					<p>
						<span className="text-muted-foreground block text-xs">Document</span>
						<span className="font-medium">{active.documentTitle}</span>
					</p>
					<p>
						<span className="text-muted-foreground block text-xs">Signer ({roleLabel})</span>
						<span className="font-medium">{active.signerName}</span>
					</p>
				</div>

				{pending.length > 1 ? (
					<p className="text-muted-foreground text-sm">
						{pending.length} entries remaining — you will be prompted for each.
					</p>
				) : null}

				{recordFromDoconchain ? (
					<div className="space-y-4">
						{enbPrompt}
						<p className="text-muted-foreground text-xs leading-relaxed">
							Your document signature from Blockchain will be saved on this ENB entry and shown in
							the registry.
						</p>
					</div>
				) : (
					<div className="grid gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] lg:items-start">
						<div className="space-y-4">{enbPrompt}</div>

						<div className="space-y-2 lg:sticky lg:top-0">
							<div
								role="radiogroup"
								aria-label="Signature method"
								className={`bg-muted/50 grid w-full min-w-0 ${methodGridClass} gap-1 rounded-md border p-1`}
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
											disabled={Boolean(signingRequestId) || readingUpload}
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
							{preSignedForSigner && savedQuery.isLoading ? (
								<p className="text-muted-foreground text-sm">Loading saved signature…</p>
							) : null}
							{method === "saved" ? (
								<SavedSignaturePreview image={savedImage} typedText={savedText} />
							) : method === "draw" ? (
								<EnbSignaturePad
									ref={padRef}
									layoutKey={open ? active.id : null}
									padHeight={180}
									disabled={Boolean(signingRequestId)}
								/>
							) : method === "type" ? (
								<div className="space-y-2">
									<p className="text-muted-foreground text-sm">Type your name as your signature.</p>
									<Input
										value={typedName}
										onChange={event => setTypedName(event.target.value)}
										placeholder="Your full name"
										aria-label="Typed signature name"
										disabled={Boolean(signingRequestId)}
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
							) : (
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
										<div className="text-muted-foreground flex h-[180px] items-center justify-center rounded-md border border-dashed text-sm">
											No signature image uploaded
										</div>
									)}
									<div className="flex justify-end gap-2">
										{attached ? (
											<Button
												type="button"
												variant="ghost"
												size="sm"
												disabled={Boolean(signingRequestId) || readingUpload}
												onClick={() => setAttached(null)}
											>
												Remove
											</Button>
										) : null}
										<Button
											type="button"
											variant="outline"
											size="sm"
											disabled={Boolean(signingRequestId) || readingUpload}
											onClick={() => fileRef.current?.click()}
										>
											{readingUpload ? "Reading…" : attached ? "Replace image" : "Choose image"}
										</Button>
										<input
											ref={fileRef}
											type="file"
											accept={SIGNATURE_UPLOAD_ACCEPT}
											className="hidden"
											data-testid="enb-signature-file-input"
											onChange={event => void handleAttach(event.target.files?.[0])}
										/>
									</div>
								</div>
							)}
							{preSignedForSigner && method !== "saved" ? (
								<div className="flex items-center gap-2">
									<Checkbox
										id="enb-save-signature"
										checked={saveToProfile}
										disabled={Boolean(signingRequestId)}
										onCheckedChange={value => setSaveToProfile(value === true)}
									/>
									<Label htmlFor="enb-save-signature" className="text-sm font-normal">
										Save this signature to my profile
									</Label>
								</div>
							) : null}
							{signatureError ? (
								<p className="text-destructive text-sm" role="alert">
									{signatureError}
								</p>
							) : null}
						</div>
					</div>
				)}

				{recordFromDoconchain && signatureError ? (
					<p className="text-destructive text-sm" role="alert">
						{signatureError}
					</p>
				) : null}

				<DialogFooter className="gap-2 sm:justify-end">
					<Button
						type="button"
						variant="outline"
						disabled={Boolean(signingRequestId)}
						onClick={() => onOpenChange(false)}
					>
						Later
					</Button>
					<Button
						type="button"
						disabled={Boolean(signingRequestId) || readingUpload}
						onClick={() => {
							if (signing) return
							setSignatureError(null)
							if (recordFromDoconchain) {
								onSign(active.id, acknowledgmentText, undefined)
								return
							}
							const signatureImageData = currentSignatureImage()
							if (!signatureImageData) {
								setSignatureError(
									method === "attach"
										? "Please upload an image of your signature."
										: method === "type"
											? "Please type your name to sign."
											: method === "saved"
												? "Your saved signature could not be loaded."
												: "Please draw your signature in the pad."
								)
								return
							}
							onSign(active.id, acknowledgmentText, signatureImageData)
							rememberMark(signatureImageData)
						}}
					>
						{signing ? (
							<>
								<HugeiconsIcon
									icon={Loading03Icon}
									className="mr-1.5 size-4 animate-spin"
									strokeWidth={2}
								/>
								{recordFromDoconchain ? "Recording…" : "Signing…"}
							</>
						) : recordFromDoconchain ? (
							"Confirm & record signature"
						) : (
							"Sign entry"
						)}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	)
}
