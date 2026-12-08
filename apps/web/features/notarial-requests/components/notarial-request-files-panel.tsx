"use client"

import { toast } from "sonner"

import {
	NOTARIAL_REQUEST_DOCUMENT_LABELS,
	type NotarialRequestDetail,
	type NotarialRequestDocumentKind,
} from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"

import { downloadNotarialRequestDocument } from "../api/notarial-requests.hooks"
import {
	notarialRequestReleasedCopyUrl,
	notarialRequestUploadUrl,
	openProtectedFile,
	registryActNotarizedPdfUrl,
	type NotarialRequestUploadSlot,
} from "../lib/notarial-request-files"

async function run(task: () => Promise<void>, fallback: string) {
	try {
		await task()
	} catch (e) {
		toast.error(getOrpcMutationErrorMessage(e, fallback))
	}
}

/** Letters, the client's uploads, the sealed document (ENP/admin) and the released copy. */
export function NotarialRequestFilesPanel({ request }: { request: NotarialRequestDetail }) {
	const uploads: Array<{ slot: NotarialRequestUploadSlot; label: string; present: boolean }> = [
		{ slot: "valid_id", label: "Valid ID", present: Boolean(request.files.validIdFileObjectId) },
		{
			slot: "authority",
			label: "Proof of authority",
			present: Boolean(request.files.authorityFileObjectId),
		},
		{
			slot: "notarized_document",
			label: "Client's copy of the document",
			present: Boolean(request.files.notarizedDocumentFileObjectId),
		},
		{
			slot: "payment_proof",
			label: "Proof of payment",
			present: Boolean(request.payment.proofFileObjectId) && request.viewerRole !== "enp",
		},
	]
	const sealedUrl =
		request.viewerRole === "enp" && request.enbEntry
			? registryActNotarizedPdfUrl(request.enbEntry.registryActId)
			: request.viewerRole === "admin"
				? notarialRequestReleasedCopyUrl(request.id)
				: null

	return (
		<section className="space-y-4 rounded-lg border p-4">
			<div className="space-y-2">
				<p className="text-sm font-semibold">Letters</p>
				<div className="flex flex-wrap gap-2">
					{request.availableDocuments.map((kind: NotarialRequestDocumentKind) => (
						<Button
							key={kind}
							type="button"
							variant="outline"
							size="sm"
							onClick={() =>
								void run(
									() => downloadNotarialRequestDocument(request.id, kind),
									"Could not download"
								)
							}
						>
							{NOTARIAL_REQUEST_DOCUMENT_LABELS[kind]} (PDF)
						</Button>
					))}
				</div>
			</div>
			<div className="space-y-2">
				<p className="text-sm font-semibold">Attachments</p>
				<div className="flex flex-wrap gap-2">
					{uploads
						.filter(u => u.present)
						.map(u => (
							<Button
								key={u.slot}
								type="button"
								variant="outline"
								size="sm"
								onClick={() =>
									void run(
										() => openProtectedFile(notarialRequestUploadUrl(request.id, u.slot)),
										"Could not open the file"
									)
								}
							>
								{u.label}
							</Button>
						))}
					{sealedUrl ? (
						<Button
							type="button"
							variant="outline"
							size="sm"
							onClick={() =>
								void run(() => openProtectedFile(sealedUrl), "Could not open the sealed document")
							}
						>
							Sealed notarized document
						</Button>
					) : null}
				</div>
			</div>
			{request.viewerRole === "client" && request.releasedCopyAvailable ? (
				<div className="space-y-2 rounded-md border border-green-600/40 bg-green-50 p-3 dark:bg-green-950/30">
					<p className="text-sm font-semibold">
						Approved CTC (Approval letter + attached records)
					</p>
					<p className="text-muted-foreground text-xs">
						One PDF: the signed Notice of Approval first, then the approved records attached after
						it.
					</p>
					<div className="flex flex-wrap gap-2">
						<Button
							type="button"
							size="sm"
							onClick={() =>
								void run(
									() => openProtectedFile(notarialRequestReleasedCopyUrl(request.id)),
									"Could not open the copy"
								)
							}
						>
							View approved CTC
						</Button>
						<Button
							type="button"
							size="sm"
							variant="outline"
							onClick={() =>
								void run(
									() => openProtectedFile(notarialRequestReleasedCopyUrl(request.id, true)),
									"Could not download the copy"
								)
							}
						>
							Download approved CTC
						</Button>
					</div>
				</div>
			) : null}
		</section>
	)
}
