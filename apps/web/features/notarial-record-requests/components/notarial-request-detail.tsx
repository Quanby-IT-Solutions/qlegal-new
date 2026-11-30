"use client"

import * as React from "react"
import Link from "next/link"
import { toast } from "sonner"

import {
	buildInspectionRequestLetter,
	buildReproductionRequestLetter,
	NOTARIAL_RECORD_REQUEST_STATUS_LABELS,
	type DeepPartial,
	type InspectionRequestLetterFields,
	type NotarialRecordDocumentKind,
	type ReproductionRequestLetterFields,
} from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { Card, CardContent } from "@/core/components/ui/card"
import { Spinner } from "@/core/components/ui/spinner"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"

import {
	downloadNotarialRecordDocument,
	useNotarialRecordRequestQuery,
} from "../api/notarial-record-requests.hooks"
import { notarialNextStep } from "../lib/notarial-review-steps"
import { NotarialEnpReviewPanel } from "./notarial-enp-review-panel"
import { NotarialLetterPreview } from "./notarial-letter-preview"
import { NotarialPrincipalPanel } from "./notarial-principal-panel"

const DOCUMENT_LABELS: Record<NotarialRecordDocumentKind, string> = {
	inspection_request: "Inspection request (PDF)",
	reproduction_request: "Reproduction request (PDF)",
	inspection_approval: "Notice of Approval (PDF)",
	inspection_denial: "Notice of Denial (PDF)",
	reproduction_acknowledgment: "Acknowledgment (PDF)",
	reproduction_approval: "Notice of Approval (PDF)",
	reproduction_unable_to_verify: "Notice of Unable to Verify (PDF)",
}

const KIND_TITLE = {
	inspection: "Inspection request",
	reproduction: "Reproduction request",
} as const

function formatWhen(iso: string): string {
	const d = new Date(iso)
	return Number.isNaN(d.getTime()) ? iso : d.toLocaleString("en-PH", { timeZone: "Asia/Manila" })
}

/** RON-144: one Inspection / Reproduction request — status, history, the signed letter, PDFs. */
export function NotarialRequestDetail({
	id,
	secretaryCanAct = false,
}: {
	id: string
	/** RON-160: opened from the secretary console by an ENP Secretary. */
	secretaryCanAct?: boolean
}) {
	const q = useNotarialRecordRequestQuery(id)
	const [downloading, setDownloading] = React.useState<NotarialRecordDocumentKind | null>(null)
	const request = q.data

	const letterDoc = React.useMemo(() => {
		if (!request) return null
		return request.kind === "inspection"
			? buildInspectionRequestLetter(
					request.letterFields as DeepPartial<InspectionRequestLetterFields>
				)
			: buildReproductionRequestLetter(
					request.letterFields as DeepPartial<ReproductionRequestLetterFields>
				)
	}, [request])

	async function download(document: NotarialRecordDocumentKind) {
		setDownloading(document)
		try {
			await downloadNotarialRecordDocument(id, document)
		} catch (e) {
			toast.error(getOrpcMutationErrorMessage(e, "Could not open the PDF."))
		} finally {
			setDownloading(null)
		}
	}

	const nextStep = request
		? notarialNextStep(
				request.kind,
				request.status,
				request.viewerRole,
				Boolean(request.review.fee?.paymentSubmittedAt),
				request.review.fulfilment
			)
		: null

	if (q.isPending) {
		return (
			<div className="flex items-center gap-2 text-sm">
				<Spinner className="size-4" /> Loading the request…
			</div>
		)
	}
	if (q.isError || !request) {
		return (
			<p className="text-destructive text-sm" role="alert">
				{getOrpcMutationErrorMessage(q.error, "This request could not be found.")}
			</p>
		)
	}

	return (
		<div className="space-y-4">
			<Card>
				<CardContent className="space-y-3 py-4 text-sm">
					<div className="flex flex-wrap items-center gap-2">
						<span className="font-semibold">{KIND_TITLE[request.kind]}</span>
						<span className="text-muted-foreground font-mono text-xs">{request.referenceNo}</span>
						<Badge variant="outline">{NOTARIAL_RECORD_REQUEST_STATUS_LABELS[request.status]}</Badge>
					</div>
					{nextStep ? (
						<p className="bg-muted/50 rounded-lg px-3 py-2 text-xs" role="status">
							<span className="font-medium">Next: </span>
							{nextStep}
						</p>
					) : null}
					<p>
						<span className="text-muted-foreground">Document: </span>
						{request.documentTitle}
					</p>
					<p>
						<span className="text-muted-foreground">Requested by: </span>
						{request.requesterName || "—"} · {formatWhen(request.createdAt)}
					</p>
					<div className="flex flex-wrap gap-2">
						{request.availableDocuments.map(document => (
							<Button
								key={document}
								type="button"
								size="sm"
								variant="outline"
								disabled={downloading !== null}
								onClick={() => void download(document)}
							>
								{downloading === document ? "Opening…" : DOCUMENT_LABELS[document]}
							</Button>
						))}
						{request.viewerRole === "principal" ? (
							<Button
								size="sm"
								variant="ghost"
								nativeButton={false}
								render={<Link href="/notarized" />}
							>
								Back to Notarized
							</Button>
						) : null}
					</div>
					{request.history.length > 0 ? (
						<ol className="text-muted-foreground space-y-1 text-xs">
							{request.history.map((entry, index) => (
								<li key={`${entry.at}-${index}`}>
									{formatWhen(entry.at)} —{" "}
									{NOTARIAL_RECORD_REQUEST_STATUS_LABELS[
										entry.status as keyof typeof NOTARIAL_RECORD_REQUEST_STATUS_LABELS
									] ?? entry.status}
									{entry.note ? `: ${entry.note}` : ""}
								</li>
							))}
						</ol>
					) : null}
				</CardContent>
			</Card>
			{request.viewerRole === "principal" ? (
				<NotarialPrincipalPanel key={request.status} request={request} />
			) : (
				<Card>
					<CardContent className="py-4">
						<NotarialEnpReviewPanel
							key={request.status}
							request={request}
							secretaryCanAct={secretaryCanAct}
						/>
					</CardContent>
				</Card>
			)}
			{letterDoc ? (
				<div className="bg-muted/40 dark:bg-muted/20 overflow-auto rounded-2xl p-4">
					<NotarialLetterPreview document={letterDoc} />
				</div>
			) : null}
		</div>
	)
}
