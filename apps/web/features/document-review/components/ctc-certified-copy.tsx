"use client"

import * as React from "react"

import { Button } from "@/core/components/ui/button"
import { env } from "@/env"
import {
	downloadNotarizedPdfFromApiUrl,
	notifyNotarizedPdfOpenFailure,
} from "@/features/appointments/lib/open-notarized-pdf"

/** RON-151: shown on a CTC's documents before release — the preview is not the certified copy. */
export const CTC_UNCERTIFIED_PREVIEW_NOTE =
	"This preview is the uncertified source copy. The certified copy is available to download once your notary certifies and releases it."

export const CTC_CERTIFIED_COPY_LABEL = "Download certified copy"

export function ctcCertifiedPdfUrl(reviewRequestId: string, opts?: { download?: boolean }): string {
	const apiBase = env.NEXT_PUBLIC_API_BASE_URL.replace(/\/$/, "")
	const base = `${apiBase}/v1/document-review-requests/${encodeURIComponent(reviewRequestId)}/ctc-certified-pdf`
	return opts?.download ? `${base}?download=1` : base
}

export function ctcCertifiedCopyFilename(referenceNo: string | null | undefined): string {
	const ref = (referenceNo ?? "").trim().replace(/[^A-Za-z0-9._-]+/g, "-")
	return ref ? `certified-true-copy-${ref}.pdf` : "certified-true-copy.pdf"
}

/** RON-151: download the sealed certified copy of a released Certified True Copy. */
export function CtcCertifiedCopyButton({
	reviewRequestId,
	referenceNo,
	size = "sm",
}: {
	reviewRequestId: string
	referenceNo?: string | null
	size?: "sm" | "default"
}) {
	const [busy, setBusy] = React.useState(false)
	const onClick = React.useCallback(async () => {
		setBusy(true)
		try {
			await downloadNotarizedPdfFromApiUrl(
				ctcCertifiedPdfUrl(reviewRequestId, { download: true }),
				ctcCertifiedCopyFilename(referenceNo)
			)
		} catch (error) {
			notifyNotarizedPdfOpenFailure(error)
		} finally {
			setBusy(false)
		}
	}, [referenceNo, reviewRequestId])
	return (
		<Button type="button" size={size} disabled={busy} onClick={() => void onClick()}>
			{busy ? "Downloading…" : CTC_CERTIFIED_COPY_LABEL}
		</Button>
	)
}
