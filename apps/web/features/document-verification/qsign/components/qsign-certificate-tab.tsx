"use client"

import * as React from "react"
import { Certificate01Icon, Download01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import type { DocumentAccessSummary } from "@repo/contracts"

import { Alert, AlertDescription } from "@/core/components/ui/alert"
import { Button } from "@/core/components/ui/button"
import { Spinner } from "@/core/components/ui/spinner"

import {
	fetchCertificateOfCompletion,
	saveBlob,
	type DocumentAccessChannel,
} from "../lib/document-access-client"
import { documentFileStem, formatManilaDateTime } from "../lib/format"

interface QsignCertificateTabProps {
	code: string
	token: string | null
	channel: DocumentAccessChannel
	summary: DocumentAccessSummary
	onAccessError: (error: unknown) => string
}

/** Downloadable Certificate of Completion, generated on request from the sealed record. */
export function QsignCertificateTab({
	code,
	token,
	channel,
	summary,
	onAccessError,
}: QsignCertificateTabProps) {
	const [downloading, setDownloading] = React.useState(false)
	const [error, setError] = React.useState<string | null>(null)

	async function handleDownload() {
		setDownloading(true)
		setError(null)
		try {
			const blob = await fetchCertificateOfCompletion(code, token, channel)
			saveBlob(
				blob,
				`Certificate-of-Completion-${documentFileStem(summary.title, summary.verificationCode)}.pdf`
			)
		} catch (e) {
			setError(onAccessError(e))
		} finally {
			setDownloading(false)
		}
	}

	return (
		<div className="bg-card flex flex-col gap-4 rounded-xl border p-6 sm:flex-row sm:items-center">
			<div className="bg-primary/10 text-primary flex size-12 shrink-0 items-center justify-center rounded-lg">
				<HugeiconsIcon icon={Certificate01Icon} strokeWidth={2} className="size-6" />
			</div>
			<div className="min-w-0 flex-1">
				<h3 className="font-medium">Certificate of Completion</h3>
				<p className="text-muted-foreground mt-1 text-sm">
					A one-page summary of this notarization: the document and its SHA-256 fingerprint, the
					notary, every signer with the time they signed, and the sealing record of{" "}
					{formatManilaDateTime(summary.sealedAt)}. It carries a QR code back to this page.
				</p>
				{error ? (
					<Alert variant="destructive" className="mt-3">
						<AlertDescription>{error}</AlertDescription>
					</Alert>
				) : null}
			</div>
			<Button type="button" onClick={() => void handleDownload()} disabled={downloading}>
				{downloading ? <Spinner /> : <HugeiconsIcon icon={Download01Icon} strokeWidth={2} />}
				Download certificate
			</Button>
		</div>
	)
}
