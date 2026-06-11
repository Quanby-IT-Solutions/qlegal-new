"use client"

import * as React from "react"
import { Loading03Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import type { MeetingEnbSignatureRequest } from "@repo/contracts"
import {
	IEN_ATTESTATION_CHECKBOX_LABEL,
	notarialAttestationTextFor,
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
import { IenAttestationPrompt } from "@/features/appointments/components/ien-attestation-prompt"

import { EnbSignaturePad, type EnbSignaturePadHandle } from "../enb-signature-pad"

const ENB_ACK_TEXT =
	"I acknowledge that the foregoing entry in the Electronic Notarial Book is true and correct."

export function EnbSigningModal({
	open,
	onOpenChange,
	pending,
	signingRequestId,
	attestationRequired,
	notarizationType,
	sessionMode,
	onSign,
}: {
	open: boolean
	onOpenChange: (open: boolean) => void
	pending: MeetingEnbSignatureRequest[]
	signingRequestId: string | null
	attestationRequired: boolean
	notarizationType: NotarialAttestationActType
	sessionMode: NotarialAttestationSessionMode
	onSign: (requestId: string, acknowledgment: string, signatureImageData: string) => void
}) {
	const active = pending[0]
	const padRef = React.useRef<EnbSignaturePadHandle | null>(null)
	const [signatureError, setSignatureError] = React.useState<string | null>(null)
	const [acknowledged, setAcknowledged] = React.useState(false)

	const attestationRole = active?.signerRole === "witness" ? "witness" : "principal"

	const attestationText = React.useMemo(() => {
		if (!attestationRequired) return ENB_ACK_TEXT
		return (
			notarialAttestationTextFor({
				notarizationType,
				sessionMode,
				role: attestationRole,
			}) ?? ENB_ACK_TEXT
		)
	}, [attestationRequired, attestationRole, notarizationType, sessionMode])

	const acknowledgmentText = attestationRequired ? IEN_ATTESTATION_CHECKBOX_LABEL : ENB_ACK_TEXT

	React.useEffect(() => {
		if (!open) return
		setSignatureError(null)
		setAcknowledged(false)
		padRef.current?.clear()
	}, [open, active?.id])

	if (!active) return null

	const roleLabel = active.signerRole === "witness" ? "Witness" : "Principal"
	const canSign = !attestationRequired || acknowledged

	return (
		<Dialog
			open={open}
			disablePointerDismissal
			onOpenChange={next => {
				// Only explicit "Later" may dismiss — not backdrop click or Escape.
				if (next) onOpenChange(true)
			}}
		>
			<DialogContent className="z-[200] max-w-lg" showCloseButton={false}>
				<DialogHeader>
					<DialogTitle className="text-sm">Sign notarial book entry</DialogTitle>
					<DialogDescription className="text-xs leading-relaxed">
						Rule §4 requires each {roleLabel.toLowerCase()} to electronically sign the ENB entry
						before the session ends. Read the acknowledgment below, then draw your signature.
					</DialogDescription>
				</DialogHeader>
				<div className="space-y-3 text-xs">
					<div className="bg-muted/50 rounded-md border px-3 py-2">
						<p>
							<span className="text-muted-foreground">Entry no.:</span>{" "}
							<span className="font-medium">{active.entryNumber}</span>
						</p>
						<p className="mt-1">
							<span className="text-muted-foreground">Document:</span>{" "}
							<span className="font-medium">{active.documentTitle}</span>
						</p>
						<p className="mt-1">
							<span className="text-muted-foreground">Signer ({roleLabel}):</span>{" "}
							<span className="font-medium">{active.signerName}</span>
						</p>
					</div>
					{pending.length > 1 ? (
						<p className="text-muted-foreground">
							{pending.length} entries remaining — you will be prompted for each.
						</p>
					) : null}

					{attestationRequired ? (
						<IenAttestationPrompt
							role={attestationRole}
							attestationText={attestationText}
							documentTitle={active.documentTitle}
							acknowledged={acknowledged}
							onAcknowledgedChange={setAcknowledged}
							disabled={Boolean(signingRequestId)}
						/>
					) : (
						<div className="space-y-1.5">
							<p className="text-muted-foreground">Acknowledgment</p>
							<div className="bg-muted/40 rounded-md border px-3 py-2">
								<p className="text-xs leading-relaxed">{ENB_ACK_TEXT}</p>
							</div>
						</div>
					)}

					<EnbSignaturePad ref={padRef} disabled={Boolean(signingRequestId) || !canSign} />
					{signatureError ? (
						<p className="text-destructive text-xs" role="alert">
							{signatureError}
						</p>
					) : null}
				</div>
				<DialogFooter className="gap-2 sm:justify-end">
					<Button
						type="button"
						variant="outline"
						size="sm"
						className="text-xs"
						disabled={Boolean(signingRequestId)}
						onClick={() => onOpenChange(false)}
					>
						Later
					</Button>
					<Button
						type="button"
						size="sm"
						className="text-xs"
						disabled={Boolean(signingRequestId) || !canSign}
						onClick={() => {
							setSignatureError(null)
							const signatureImageData = padRef.current?.getSignatureDataUrl()
							if (!signatureImageData) {
								setSignatureError("Please draw your signature in the pad above.")
								return
							}
							onSign(active.id, acknowledgmentText, signatureImageData)
						}}
					>
						{signingRequestId === active.id ? (
							<>
								<HugeiconsIcon
									icon={Loading03Icon}
									className="mr-1.5 size-4 animate-spin"
									strokeWidth={2}
								/>
								Signing…
							</>
						) : (
							"Sign entry"
						)}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	)
}
