"use client"

import * as React from "react"

import {
	notarialActRequiresUnsigned,
	replacementChangesSessionSignersMessage,
	replacementPartyNeedsStatus,
	type DocumentReviewRequestFile,
	type ReplacementSignerStatus,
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
import { isFutureDateKey } from "@/core/lib/manila-date-bounds"

import {
	SignerSigningStatusFields,
	type SignerSigningStatusValue,
} from "./upload-document-details-card"

type ReplacementFile = Pick<
	DocumentReviewRequestFile,
	| "clientSigningDetails"
	| "notarizationType"
	| "phDocumentType"
	| "documentType"
	| "documentTypeOther"
	| "clientDocumentType"
>

export type ReplacementSigner = { partyIndex: number; name: string }

/**
 * QUA-266: the signers whose status must be confirmed again for a replaced document.
 * A requester-only party 0 ("I'm not a signer") is left out; the real principal keeps its
 * stored partyIndex (so the confirm payload maps correctly) and shows as Signer 1.
 */
export function replacementSigners(file: ReplacementFile | null | undefined): ReplacementSigner[] {
	return (file?.clientSigningDetails?.parties ?? [])
		.filter((party, index) => replacementPartyNeedsStatus(party, index))
		.map(party => ({
			partyIndex: party.partyIndex,
			name: party.name?.trim() || `Signer ${party.partyIndex + 1}`,
		}))
}

export function replacementRequiresUnsigned(file: ReplacementFile | null | undefined): boolean {
	if (!file) return false
	return notarialActRequiresUnsigned(file.notarizationType)
}

const EMPTY: SignerSigningStatusValue = { signingType: null, signedAt: "", signedLocation: "" }

function answerComplete(value: SignerSigningStatusValue): boolean {
	if (value.signingType === "to_sign") return true
	return (
		value.signingType === "pre_signed" &&
		value.signedAt.trim() !== "" &&
		!isFutureDateKey(value.signedAt) &&
		value.signedLocation.trim() !== ""
	)
}

/**
 * QUA-266: after a replacement file is picked, every signer is asked again whether they
 * already signed it. Nothing is carried over from the old version and nothing is preselected;
 * Confirm stays disabled until each signer has an answer (with date and place when pre-signed).
 */
export function ReplaceSignerStatusDialog({
	open,
	fileName,
	signers,
	viewer,
	unsignedOnly,
	busy,
	postPayment,
	onCancel,
	onConfirm,
}: {
	open: boolean
	fileName: string
	signers: readonly ReplacementSigner[]
	/** The client is signer 1; an ENP answers for everyone. */
	viewer: "client" | "assigned-enp"
	unsignedOnly: boolean
	busy?: boolean
	/** After payment the quoted session signers are fixed, so a different mode needs a new quote. */
	postPayment?: boolean
	onCancel: () => void
	onConfirm: (statuses: ReplacementSignerStatus[]) => void
}) {
	const [answers, setAnswers] = React.useState<Record<number, SignerSigningStatusValue>>({})
	// Reset only when the dialog opens, so a parent re-render never wipes typed answers.
	const wasOpen = React.useRef(false)
	React.useEffect(() => {
		if (open && !wasOpen.current) {
			setAnswers(
				Object.fromEntries(
					signers.map(s => [
						s.partyIndex,
						unsignedOnly ? { ...EMPTY, signingType: "to_sign" as const } : EMPTY,
					])
				)
			)
		}
		wasOpen.current = open
	}, [open, signers, unsignedOnly])

	const complete = signers.every(
		s => answers[s.partyIndex] && answerComplete(answers[s.partyIndex]!)
	)

	function confirm() {
		if (!complete) return
		onConfirm(
			signers.map(s => {
				const a = answers[s.partyIndex]!
				return a.signingType === "pre_signed"
					? {
							partyIndex: s.partyIndex,
							signingStatus: "pre_signed",
							signedAt: a.signedAt.trim(),
							signedLocation: a.signedLocation.trim(),
						}
					: { partyIndex: s.partyIndex, signingStatus: "to_sign" }
			})
		)
	}

	return (
		<Dialog open={open} onOpenChange={next => (!next && !busy ? onCancel() : undefined)}>
			<DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
				<DialogHeader>
					<DialogTitle>Confirm signing status</DialogTitle>
					<DialogDescription>
						{fileName} replaces the current document. Confirm whether each signer has already signed
						this new file.
					</DialogDescription>
				</DialogHeader>
				{unsignedOnly ? (
					<p className="text-muted-foreground text-sm">
						This document type is signed during the session, so every signer is Unsigned.
					</p>
				) : null}
				{postPayment ? (
					<p className="text-muted-foreground text-sm">
						Your quote is already paid. Keep each signer as quoted.{" "}
						{replacementChangesSessionSignersMessage(viewer)}
					</p>
				) : null}
				<div className="space-y-4">
					{signers.map((signer, index) => {
						const isUploader = viewer === "client" && signer.partyIndex === 0
						return (
							<section
								key={signer.partyIndex}
								aria-label={signer.name}
								className="space-y-3 rounded-lg border p-3"
							>
								<p className="text-sm font-semibold">
									{isUploader ? `You (${signer.name})` : signer.name}
									<span className="text-muted-foreground font-normal"> · Signer {index + 1}</span>
								</p>
								<SignerSigningStatusFields
									idPrefix={`replace-signer-${signer.partyIndex}-`}
									isUploader={isUploader}
									value={answers[signer.partyIndex] ?? EMPTY}
									unsignedOnly={unsignedOnly}
									disabled={busy}
									onChange={patch =>
										setAnswers(prev => ({
											...prev,
											[signer.partyIndex]: { ...(prev[signer.partyIndex] ?? EMPTY), ...patch },
										}))
									}
								/>
							</section>
						)
					})}
				</div>
				<DialogFooter>
					<Button type="button" variant="outline" onClick={onCancel} disabled={busy}>
						Cancel
					</Button>
					<Button type="button" onClick={confirm} disabled={!complete || busy}>
						{busy ? "Replacing…" : "Confirm and replace"}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	)
}
