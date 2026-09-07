"use client"

import * as React from "react"
import { Loading03Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import {
	IEN_ATTESTATION_CHECKBOX_LABEL,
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
import { Label } from "@/core/components/ui/label"
import { cn } from "@/core/lib/utils"
import { enbSignActionLabel } from "@/features/appointments/lib/labels"

import { EnbSignaturePad, type EnbSignaturePadHandle } from "../enb-signature-pad"

/** Book-entry confirmation — not the pre-sign act acknowledgment. */
const ENB_ACK_TEXT =
	"I acknowledge that the foregoing entry in the Electronic Notarial Book is true and correct, and I electronically sign this entry through the Electronic Notarization Facility (ENF)."

/**
 * Same visual language as the pre-sign gate (`IenAttestationPrompt` banner):
 * compact card, short scroll body, purple checkbox strip.
 */
function EnbBookAckPrompt({
	roleLabel,
	documentTitle,
	acknowledged,
	onAcknowledgedChange,
	disabled,
}: {
	roleLabel: string
	documentTitle: string
	acknowledged: boolean
	onAcknowledgedChange: (checked: boolean) => void
	disabled?: boolean
}) {
	return (
		<div className="bg-card border-border space-y-2.5 rounded-xl border p-3 shadow-xs">
			<div className="space-y-0.5">
				<p className="text-sm font-medium">Notarial book entry ({roleLabel})</p>
				<p className="text-muted-foreground text-xs">
					Document: <span className="text-foreground font-medium">{documentTitle}</span>
				</p>
			</div>

			<div className="bg-muted/40 max-h-20 overflow-y-auto rounded-lg border px-3 py-2">
				<p className="text-muted-foreground text-xs leading-relaxed whitespace-pre-wrap">
					{ENB_ACK_TEXT}
				</p>
			</div>

			<div className="border-primary/40 bg-primary/5 flex items-start gap-2.5 rounded-lg border p-2.5">
				<Checkbox
					id="enb-book-ack"
					checked={acknowledged}
					disabled={disabled}
					onCheckedChange={value => onAcknowledgedChange(value === true)}
					className="border-primary/80 bg-background dark:border-primary dark:bg-card data-checked:border-primary data-checked:bg-primary mt-0.5 size-5 shrink-0 border-2 shadow-sm"
				/>
				<Label
					htmlFor="enb-book-ack"
					className={cn(
						"cursor-pointer text-sm leading-snug font-medium peer-disabled:cursor-not-allowed peer-disabled:opacity-70"
					)}
				>
					{IEN_ATTESTATION_CHECKBOX_LABEL}
				</Label>
			</div>
		</div>
	)
}

export function EnbSigningModal({
	open,
	onOpenChange,
	pending,
	signingRequestId,
	/** Kept for call-site compatibility; ENB no longer reuses act attestation text. */
	attestationRequired: _attestationRequired,
	notarizationType,
	sessionMode: _sessionMode,
	/**
	 * When true: checkbox confirm only — server records the party's DocOnChain
	 * profile/document signature (no pad). Used for pre-signed ENB and optional live paths.
	 */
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
	const [signatureError, setSignatureError] = React.useState<string | null>(null)
	const [acknowledged, setAcknowledged] = React.useState(false)

	const recordFromDoconchain = useDoconchainPrincipalSignature
	const acknowledgmentText = ENB_ACK_TEXT
	const enbSignLabel = enbSignActionLabel(notarizationType)

	React.useEffect(() => {
		if (!open) return
		setSignatureError(null)
		setAcknowledged(false)
		padRef.current?.clear()
	}, [open, active?.id])

	if (!active) return null

	const roleLabel = active.signerRole === "witness" ? "Witness" : "Principal"
	const canSign = acknowledged
	const signing = signingRequestId === active.id
	const remainingEntries = pending.length
	const coversAllDocs = remainingEntries > 1

	const enbPrompt = (
		<EnbBookAckPrompt
			roleLabel={roleLabel}
			documentTitle={active.documentTitle}
			acknowledged={acknowledged}
			onAcknowledgedChange={setAcknowledged}
			disabled={Boolean(signingRequestId)}
		/>
	)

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
								? `Confirm once — this records your DocOnChain profile signature on all ${remainingEntries} notarial book entries.`
								: `Confirm the notarial book entry below — we will record your DocOnChain profile signature.`
							: coversAllDocs
								? `Sign once — your signature applies to all ${remainingEntries} notarial book entries.`
								: `Confirm the notarial book entry, then draw your signature.`}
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
							Your DocOnChain profile signature will be saved on this notarial book entry and shown
							in the registry. Set it up under Profile → Signature if you have not already.
						</p>
					</div>
				) : (
					<div className="grid gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] lg:items-start">
						<div className="space-y-4">{enbPrompt}</div>

						<div className="space-y-2 lg:sticky lg:top-0">
							<EnbSignaturePad
								ref={padRef}
								layoutKey={open ? active.id : null}
								padHeight={180}
								disabled={Boolean(signingRequestId) || !canSign}
							/>
							{signatureError ? (
								<p className="text-destructive text-sm" role="alert">
									{signatureError}
								</p>
							) : null}
							{!canSign ? (
								<p className="text-muted-foreground text-xs">
									Confirm the notarial book entry to enable the signature pad.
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
						disabled={Boolean(signingRequestId) || !canSign}
						onClick={() => {
							setSignatureError(null)
							if (recordFromDoconchain) {
								onSign(active.id, acknowledgmentText, undefined)
								return
							}
							const signatureImageData = padRef.current?.getSignatureDataUrl()
							if (!signatureImageData) {
								setSignatureError("Please draw your signature in the pad.")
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
							"Sign entry"
						)}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	)
}
