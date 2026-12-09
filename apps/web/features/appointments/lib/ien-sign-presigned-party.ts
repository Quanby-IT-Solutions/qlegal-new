/**
 * Whether the viewer of `/ien-sign` is a pre-signed party of this document: they signed the
 * uploaded PDF before the session, so they only attest (and later sign the notarial book).
 * They are never sent into the QSign ceremony, which has no fields for them.
 *
 * - A roster viewer (the server's `isViewer`).
 * - The booking client who uploaded the document and is not on the roster yet.
 * - A principal whose row the server already marked signed on a pre-signed document (rows
 *   are pre-marked signed only for the parties who signed the upload), even when the viewer
 *   flag is missing. Decided per principal: an unsigned principal on the same document has a
 *   pending row and still goes through signing.
 */
export function ienSignViewerIsPreSignedParty(args: {
	role: "principal" | "witness" | "enp"
	signingMode: string | null | undefined
	assignedSigner: { isViewer?: boolean | null; status?: string | null } | undefined
	isUnassignedPreSignedUploader: boolean
}): boolean {
	if (args.role === "enp" || args.signingMode !== "pre_signed") return false
	if (args.isUnassignedPreSignedUploader) return true
	if (!args.assignedSigner) return false
	if (args.assignedSigner.isViewer === true) return true
	return args.role === "principal" && args.assignedSigner.status === "signed"
}
