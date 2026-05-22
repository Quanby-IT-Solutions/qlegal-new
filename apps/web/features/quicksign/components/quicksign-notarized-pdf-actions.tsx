"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import { toast } from "sonner"

import { buttonVariants } from "@/core/components/ui/button"
import { Button } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"
import {
	downloadNotarizedPdfFromApiUrl,
	notarizedPdfOpenErrorMessage,
	openNotarizedPdfFromApiUrl,
	prefetchNotarizedPdfBlob,
} from "@/features/appointments/lib/open-notarized-pdf"
import { env } from "@/env"

interface QuicksignNotarizedPdfActionsProps {
	appointmentId: string
	documentFileId: string
	documentTitle: string
	registrySynced: boolean
	/** When false, prefetch is skipped (signatures still syncing in our DB / DocOnChain). */
	canAccessNotarized: boolean
}

export function QuicksignNotarizedPdfActions({
	appointmentId,
	documentFileId,
	documentTitle,
	registrySynced,
	canAccessNotarized,
}: QuicksignNotarizedPdfActionsProps) {
	const apiBase = env.NEXT_PUBLIC_API_BASE_URL.replace(/\/$/, "")
	const notarizedPdfBase = `${apiBase}/v1/sessions/meetings/${appointmentId}/documents/${documentFileId}/notarized-pdf`
	const notarizedViewHref = notarizedPdfBase
	const notarizedDownloadHref = `${notarizedPdfBase}?download=1`
	const docName = documentTitle.trim() || "document.pdf"
	const downloadName = docName.toLowerCase().endsWith(".pdf") ? docName : `${docName}.pdf`
	const notarizedDownloadName = `${downloadName.replace(/\.pdf$/i, "")}-notarized.pdf`

	const cachedNotarizedBlobUrlRef = React.useRef<string | null>(null)
	const [notarizedPdfOpening, setNotarizedPdfOpening] = React.useState(false)
	const [notarizedPdfPrefetching, setNotarizedPdfPrefetching] = React.useState(true)
	const [notarizedPdfReady, setNotarizedPdfReady] = React.useState(false)

	React.useEffect(() => {
		if (!canAccessNotarized) {
			setNotarizedPdfPrefetching(false)
			setNotarizedPdfReady(false)
			return
		}

		setNotarizedPdfPrefetching(true)
		setNotarizedPdfReady(false)
		const cancel = prefetchNotarizedPdfBlob(
			notarizedViewHref,
			blobUrl => {
				if (cachedNotarizedBlobUrlRef.current) {
					URL.revokeObjectURL(cachedNotarizedBlobUrlRef.current)
				}
				cachedNotarizedBlobUrlRef.current = blobUrl
				setNotarizedPdfReady(true)
				setNotarizedPdfPrefetching(false)
			},
			err => {
				setNotarizedPdfReady(false)
				setNotarizedPdfPrefetching(false)
				toast.error(notarizedPdfOpenErrorMessage(err))
			}
		)

		return () => {
			cancel()
			if (cachedNotarizedBlobUrlRef.current) {
				URL.revokeObjectURL(cachedNotarizedBlobUrlRef.current)
				cachedNotarizedBlobUrlRef.current = null
			}
		}
	}, [canAccessNotarized, notarizedViewHref])

	async function handleViewNotarizedPdf() {
		setNotarizedPdfOpening(true)
		try {
			await openNotarizedPdfFromApiUrl(notarizedViewHref, {
				cachedBlobUrl: cachedNotarizedBlobUrlRef.current,
			})
		} catch (e) {
			toast.error(notarizedPdfOpenErrorMessage(e))
		} finally {
			setNotarizedPdfOpening(false)
		}
	}

	async function handleDownloadNotarizedPdf() {
		setNotarizedPdfOpening(true)
		try {
			await downloadNotarizedPdfFromApiUrl(notarizedDownloadHref, notarizedDownloadName)
		} catch (e) {
			toast.error(notarizedPdfOpenErrorMessage(e))
		} finally {
			setNotarizedPdfOpening(false)
		}
	}

	return (
		<div className="space-y-2">
			<p className="text-xs font-medium text-green-600 dark:text-green-500">
				{!canAccessNotarized
					? "Syncing signature status from DocOnChain…"
					: notarizedPdfOpening || notarizedPdfPrefetching
						? "Preparing sealed notarized PDF…"
						: notarizedPdfReady
							? "Notarized PDF ready"
							: "All signatures complete — use View or Download for the notarized PDF"}
			</p>
			<div className="flex flex-wrap gap-2">
				<Button
					type="button"
					size="sm"
					title="Sealed notarized PDF from DocOnChain"
					disabled={notarizedPdfOpening}
					onClick={() => void handleViewNotarizedPdf()}
				>
					{notarizedPdfOpening
						? "Loading PDF…"
						: notarizedPdfPrefetching
							? "Preparing…"
							: "View"}
				</Button>
				<Button
					type="button"
					variant="outline"
					size="sm"
					title="Sealed notarized PDF from DocOnChain"
					disabled={notarizedPdfOpening}
					onClick={() => void handleDownloadNotarizedPdf()}
				>
					Download
				</Button>
				{registrySynced ? (
					<Link
						href={"/registry" as Route}
						className={cn(buttonVariants({ variant: "outline", size: "sm" }), "inline-flex")}
					>
						Open registry
					</Link>
				) : null}
			</div>
		</div>
	)
}
