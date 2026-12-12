"use client"

import * as React from "react"
import { useQuery } from "@tanstack/react-query"

import { Button } from "@/core/components/ui/button"
import { env } from "@/env"
import { DocumentPasswordCopy } from "@/features/appointments/components/document-password-copy"
import {
	downloadNotarizedPdfFromApiUrl,
	notifyNotarizedPdfOpenFailure,
} from "@/features/appointments/lib/open-notarized-pdf"

/** RON-151: shown on a CTC's documents before release — the preview is not the certified copy. */
export const CTC_UNCERTIFIED_PREVIEW_NOTE =
	"This preview is the uncertified source copy. The certified copy is available to download once your notary certifies and releases it."

/**
 * RON-201: before release the principal gets no preview or download of the copy at all (the
 * server refuses the file with 403); this placeholder stands in for the preview.
 */
export const CTC_PREVIEW_LOCKED_NOTE =
	"The document is available once your notary certifies and releases your Certified True Copy."

/** RON-201: the principal sees and downloads nothing of the copy until it is released. */
export function ctcLocksPrincipalDocuments(
	ctc: { stage: string } | null | undefined,
	viewerIsPrincipal: boolean
): boolean {
	return Boolean(ctc && viewerIsPrincipal && ctc.stage !== "certified_released")
}

export const CTC_CERTIFIED_COPY_LABEL = "Download certified copy"

export function ctcCertifiedPdfUrl(reviewRequestId: string, opts?: { download?: boolean }): string {
	const apiBase = env.NEXT_PUBLIC_API_BASE_URL.replace(/\/$/, "")
	const base = `${apiBase}/v1/document-review-requests/${encodeURIComponent(reviewRequestId)}/ctc-certified-pdf`
	return opts?.download ? `${base}?download=1` : base
}

/** RON-151: the password that opens the sealed certified copy, or null when it has none. */
export async function fetchCtcCertifiedCopyPassword(reviewRequestId: string): Promise<string | null> {
	const res = await fetch(`${ctcCertifiedPdfUrl(reviewRequestId)}/password`, {
		credentials: "include",
		cache: "no-store",
	})
	if (!res.ok) return null
	const body = (await res.json()) as { password?: string | null }
	return body.password?.trim() || null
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
	const passwordQ = useQuery({
		queryKey: ["ctc-certified-copy-password", reviewRequestId],
		queryFn: () => fetchCtcCertifiedCopyPassword(reviewRequestId),
		staleTime: Infinity,
	})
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
		<div className="flex flex-wrap items-center gap-2">
			<Button type="button" size={size} disabled={busy} onClick={() => void onClick()}>
				{busy ? "Downloading…" : CTC_CERTIFIED_COPY_LABEL}
			</Button>
			{/* RON-151: the sealed PDF may be password-protected; show it beside the download. */}
			<DocumentPasswordCopy password={passwordQ.data ?? null} />
		</div>
	)
}
