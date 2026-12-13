"use client"

import * as React from "react"
import { Download01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import type { DocumentAccessSummary } from "@repo/contracts"

import { Alert, AlertDescription } from "@/core/components/ui/alert"
import { Button } from "@/core/components/ui/button"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { Skeleton } from "@/core/components/ui/skeleton"
import { Spinner } from "@/core/components/ui/spinner"
import { PasswordUnlockedPdfPreview } from "@/features/appointments/components/meeting/password-unlocked-pdf-preview"

import {
	fetchDocumentPdf,
	saveBlob,
	type DocumentAccessChannel,
} from "../lib/document-access-client"
import { documentFileStem } from "../lib/format"

interface QsignDocumentTabProps {
	code: string
	token: string | null
	/** The password typed at the gate, if this page load went through it (memory only). */
	password?: string
	channel: DocumentAccessChannel
	/** Only the title and code are used (file name and frame title). */
	summary: Pick<DocumentAccessSummary, "title" | "verificationCode" | "revision">
	onAccessError: (error: unknown) => string
	/**
	 * Tier 2 verifier: view-only. No Download button and no password prompt; the pages are
	 * drawn with pdf.js (no browser PDF toolbar). Encrypted packages arrive already
	 * decrypted from the server for this token.
	 */
	viewOnly?: boolean
}

/** A standard-security `/Encrypt` entry: the package was sealed with a PDF open password. */
async function blobLooksEncrypted(blob: Blob): Promise<boolean> {
	const bytes = new Uint8Array(await blob.arrayBuffer())
	return new TextDecoder("latin1").decode(bytes).includes("/Encrypt")
}

/**
 * Inline viewer for the sealed PDF, fetched with the unlock token.
 *
 * An unencrypted package (every package sealed before QSIGN_ENCRYPT_NOTARIZED_PDF) shows in
 * the browser's own viewer through an object URL. A password-protected one is rendered
 * with pdf.js using the password typed at the gate; the bytes are never re-saved, so
 * Download still returns the signed, encrypted file.
 */
export function QsignDocumentTab({
	code,
	token,
	password,
	channel,
	summary,
	onAccessError,
	viewOnly = false,
}: QsignDocumentTabProps) {
	const [objectUrl, setObjectUrl] = React.useState<string | null>(null)
	const [pdfBlob, setPdfBlob] = React.useState<Blob | null>(null)
	const [encrypted, setEncrypted] = React.useState(false)
	const [previewPassword, setPreviewPassword] = React.useState(password?.trim() ?? "")
	const [passwordDraft, setPasswordDraft] = React.useState("")
	const [error, setError] = React.useState<string | null>(null)
	const [downloading, setDownloading] = React.useState(false)
	const passwordInputId = React.useId()

	React.useEffect(() => {
		let cancelled = false
		let created: string | null = null
		void (async () => {
			try {
				const fetched = await fetchDocumentPdf(code, token, channel)
				const blob =
					fetched.type === "application/pdf"
						? fetched
						: new Blob([fetched], { type: "application/pdf" })
				const isEncrypted = await blobLooksEncrypted(blob)
				if (cancelled) return
				created = URL.createObjectURL(blob)
				setPdfBlob(blob)
				setEncrypted(isEncrypted)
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
					{viewOnly
						? "View-only copy of the sealed document. Downloading is reserved for the parties."
						: "The sealed copy exactly as notarized. It is not modified for viewing."}
				</p>
				{viewOnly ? null : (
					<Button
						type="button"
						variant="outline"
						size="sm"
						onClick={() => void handleDownload()}
						disabled={downloading || !objectUrl}
					>
						{downloading ? <Spinner /> : <HugeiconsIcon icon={Download01Icon} strokeWidth={2} />}
						{summary.revision?.supersededAt ? "Download superseded copy" : "Download PDF"}
					</Button>
				)}
			</div>
			{error ? (
				<Alert variant="destructive">
					<AlertDescription>{error}</AlertDescription>
				</Alert>
			) : viewOnly && pdfBlob ? (
				<div
					className="bg-muted h-[75vh] min-h-[28rem] w-full overflow-auto rounded-xl border select-none"
					onContextMenu={event => event.preventDefault()}
				>
					<PasswordUnlockedPdfPreview
						blob={pdfBlob}
						password=""
						title={`Sealed document ${summary.verificationCode}`}
						className="h-full"
					/>
				</div>
			) : objectUrl && encrypted && pdfBlob ? (
				previewPassword ? (
					<div className="bg-muted h-[75vh] min-h-[28rem] w-full overflow-hidden rounded-xl border">
						<PasswordUnlockedPdfPreview
							blob={pdfBlob}
							password={previewPassword}
							title={`Sealed document ${summary.verificationCode}`}
							className="h-full"
						/>
					</div>
				) : (
					<form
						className="bg-muted/40 flex flex-col gap-2 rounded-xl border p-4"
						onSubmit={event => {
							event.preventDefault()
							setPreviewPassword(passwordDraft.trim())
						}}
					>
						<Label htmlFor={passwordInputId}>Document password</Label>
						<p className="text-muted-foreground text-xs">
							This sealed PDF is password-protected. Enter its password again to preview it
							here.
						</p>
						<div className="flex gap-2">
							<Input
								id={passwordInputId}
								type="password"
								autoComplete="off"
								value={passwordDraft}
								onChange={event => setPasswordDraft(event.target.value)}
							/>
							<Button type="submit" variant="outline" disabled={!passwordDraft.trim()}>
								Preview
							</Button>
						</div>
					</form>
				)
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
