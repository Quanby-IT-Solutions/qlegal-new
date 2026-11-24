"use client"

import * as React from "react"
import { Loading03Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import {
	type MeetingEnbSignatureRequest,
	type NotarialAttestationActType,
	type NotarialAttestationSessionMode,
} from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { enbSignActionLabel } from "@/features/appointments/lib/labels"
import { prepareUploadedLedgerSignature } from "@/features/appointments/lib/normalize-enb-signature-image"

import { EnbSignaturePad, type EnbSignaturePadHandle } from "../enb-signature-pad"

type SignatureMethod = "draw" | "attach"

/** Same accepted types as the register signature upload (`prepareUploadedLedgerSignature`). */
const SIGNATURE_UPLOAD_ACCEPT = "image/png,image/jpeg,image/webp"

/** Shown under the Sign ENB title for pad signers (principal or witness). */
export const ENB_SIGNER_PAD_INSTRUCTION =
	"Your notary needs your signature to record your notarization in their Electronic Notarial Book (ENB). Please draw or upload your signature below and click 'Sign Entry' to continue."

export const ENB_SIGN_ENTRY_BUTTON_LABEL = "Sign Entry"

/** Book-entry confirmation — not the pre-sign act acknowledgment. */
const ENB_ACK_TEXT =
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
	onSign,
}: {
	open: boolean
	onOpenChange: (open: boolean) => void
	pending: MeetingEnbSignatureRequest[]
	signingRequestId: string | null
	attestationRequired: boolean
	notarizationType: NotarialAttestationActType
	sessionMode: NotarialAttestationSessionMode
	useDoconchainPrincipalSignature?: boolean
	onSign: (
		requestId: string,
		acknowledgment: string,
		signatureImageData: string | undefined
	) => void
}) {
	const active = pending[0]
	const padRef = React.useRef<EnbSignaturePadHandle | null>(null)
	const fileRef = React.useRef<HTMLInputElement | null>(null)
	const [signatureError, setSignatureError] = React.useState<string | null>(null)
	const [method, setMethod] = React.useState<SignatureMethod>("draw")
	const [attached, setAttached] = React.useState<string | null>(null)
	const [readingUpload, setReadingUpload] = React.useState(false)

	const recordFromDoconchain = useDoconchainPrincipalSignature
	const acknowledgmentText = ENB_ACK_TEXT
	const enbSignLabel = enbSignActionLabel(notarizationType)

	React.useEffect(() => {
		if (!open) return
		setSignatureError(null)
		setMethod("draw")
		setAttached(null)
		padRef.current?.clear()
	}, [open, active?.id])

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
						{recordFromDoconchain ? (
							coversAllDocs
								? `Confirm once — this records your Blockchain signature on all ${remainingEntries} ENB entries for documents you signed.`
								: `Confirm the ENB entry below — we will record the signature you already used on the document.`
						) : (
							<>
								{ENB_SIGNER_PAD_INSTRUCTION}
								{coversAllDocs ? (
									<span className="mt-2 block">
										Sign once — your signature applies to all {remainingEntries} ENB entries.
									</span>
								) : null}
							</>
						)}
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
							Your document signature from Blockchain will be saved on this ENB entry and
							shown in the registry.
						</p>
					</div>
				) : (
					<div className="grid gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] lg:items-start">
						<div className="space-y-4">{enbPrompt}</div>

						<div className="space-y-2 lg:sticky lg:top-0">
							<div
								role="radiogroup"
								aria-label="Signature method"
								className="bg-muted/50 grid grid-cols-2 gap-1 rounded-md border p-1"
							>
								{(
									[
										["draw", "Draw signature"],
										["attach", "Upload signature"],
									] as const
								).map(([value, label]) => (
									<Button
										key={value}
										type="button"
										role="radio"
										aria-checked={method === value}
										size="sm"
										variant={method === value ? "default" : "ghost"}
										disabled={Boolean(signingRequestId) || readingUpload}
										onClick={() => {
											setSignatureError(null)
											setMethod(value)
										}}
									>
										{label}
									</Button>
								))}
							</div>
							{method === "draw" ? (
								<EnbSignaturePad
									ref={padRef}
									layoutKey={open ? active.id : null}
									padHeight={180}
									disabled={Boolean(signingRequestId)}
								/>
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
							const signatureImageData =
								method === "attach" ? attached : padRef.current?.getSignatureDataUrl()
							if (!signatureImageData) {
								setSignatureError(
									method === "attach"
										? "Please upload an image of your signature."
										: "Please draw your signature in the pad."
								)
								return
							}
							onSign(active.id, acknowledgmentText, signatureImageData)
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
							ENB_SIGN_ENTRY_BUTTON_LABEL
						)}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	)
}
