export const CLIENT_SIGNING_STATUS_INSTRUCTIONS_TITLE = "Client Signing Status – Instructions"

/** Exact client-facing copy (QUA-305). Shown on the Client side only, not on ENP Send quote. */
export const CLIENT_SIGNING_STATUS_INSTRUCTIONS = [
	"The Electronic Notary Public (ENP) will review your signing status and verify whether the selected document type is correct. If a correction is needed, the ENP will update the document type accordingly.",
	"Once your payment is confirmed, the ENP may upload the corrected document for your review and signature. After signing, the document can proceed to notarization.",
] as const

export function ClientSigningStatusInstructions() {
	return (
		<div
			data-testid="client-signing-status-instructions"
			className="bg-muted/40 space-y-1.5 rounded-lg border px-3 py-2.5"
		>
			<p className="text-sm font-medium">{CLIENT_SIGNING_STATUS_INSTRUCTIONS_TITLE}</p>
			{CLIENT_SIGNING_STATUS_INSTRUCTIONS.map(paragraph => (
				<p key={paragraph.slice(0, 32)} className="text-muted-foreground text-xs leading-relaxed">
					{paragraph}
				</p>
			))}
		</div>
	)
}
