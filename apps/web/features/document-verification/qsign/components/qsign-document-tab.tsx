"use client"

import * as React from "react"
import { Download01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import type { DocumentAccessSummary } from "@repo/contracts"

import { Alert, AlertDescription } from "@/core/components/ui/alert"
import { Button } from "@/core/components/ui/button"
import { Skeleton } from "@/core/components/ui/skeleton"
import { Spinner } from "@/core/components/ui/spinner"

import {
	fetchDocumentPdf,
	saveBlob,
	type DocumentAccessChannel,
} from "../lib/document-access-client"
import { documentFileStem } from "../lib/format"

interface QsignDocumentTabProps {
	code: string
	token: string
	channel: DocumentAccessChannel
	summary: DocumentAccessSummary
	onAccessError: (error: unknown) => string
}

/** Inline viewer for the sealed PDF, fetched with the unlock token into an object URL. */
export function QsignDocumentTab({
	code,
	token,
	channel,
	summary,
	onAccessError,
}: QsignDocumentTabProps) {
	const [objectUrl, setObjectUrl] = React.useState<string | null>(null)
	const [error, setError] = React.useState<string | null>(null)
	const [downloading, setDownloading] = React.useState(false)

	React.useEffect(() => {
		let cancelled = false
		let created: string | null = null
		void (async () => {
			try {
				const blob = await fetchDocumentPdf(code, token, channel)
				if (cancelled) return
				created = URL.createObjectURL(
					blob.type === "application/pdf" ? blob : new Blob([blob], { type: "application/pdf" })
				)
				setObjectUrl(created)
			} catch (e) {
				if (!cancelled) setError(onAccessError(e))
			}
		})()
		return () => {
			cancelled = true
			if (created) URL.revokeObjectURL(created)
		}
		// One fetch (and one "opened" audit event) per token.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [code, token])

	async function handleDownload() {
		setDownloading(true)
		try {
			const blob = await fetchDocumentPdf(code, token, channel, { download: true })
			saveBlob(blob, `${documentFileStem(summary.title, summary.verificationCode)}.pdf`)
		} catch (e) {
			setError(onAccessError(e))
		} finally {
			setDownloading(false)
		}
	}

	return (
		<div className="flex flex-col gap-3">
			<div className="flex flex-wrap items-center justify-between gap-2">
				<p className="text-muted-foreground text-xs">
					The sealed copy exactly as notarized. It is not modified for viewing.
				</p>
				<Button
					type="button"
					variant="outline"
					size="sm"
					onClick={() => void handleDownload()}
					disabled={downloading || !objectUrl}
				>
					{downloading ? <Spinner /> : <HugeiconsIcon icon={Download01Icon} strokeWidth={2} />}
					Download PDF
				</Button>
			</div>
			{error ? (
				<Alert variant="destructive">
					<AlertDescription>{error}</AlertDescription>
				</Alert>
			) : objectUrl ? (
				<iframe
					title={`Sealed document ${summary.verificationCode}`}
					src={objectUrl}
					className="bg-muted h-[75vh] min-h-[28rem] w-full rounded-xl border"
				/>
			) : (
				<Skeleton className="h-[75vh] min-h-[28rem] w-full rounded-xl" />
			)}
		</div>
	)
}
