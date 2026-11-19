"use client"

import * as React from "react"

import { Button, buttonVariants } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"
import {
	downloadNotarizedPdfFromApiUrl,
	notifyNotarizedPdfOpenFailure,
	registryNotarizedPdfFetchOptions,
	viewNotarizedPdfFromApiUrl,
} from "@/features/appointments/lib/open-notarized-pdf"
import { env } from "@/env"

import {
	isCancelledRegistryAct,
	notarizedPdfDownloadFilename,
	type RegistryAct,
} from "../lib/fixtures"
import {
	RegistryStorageStatusBadge,
	RegistryUpgradeStorageButton,
} from "./registry-storage-controls"

interface RegistryNotarizedPdfCellProps {
	act: RegistryAct
}

export function RegistryNotarizedPdfCell({ act }: RegistryNotarizedPdfCellProps) {
	const meetingDocId = act.documentFileObjectId?.trim() || ""
	const canProxyNotarizedPdf = Boolean(meetingDocId)
	const storedUrl = act.documentUrl.trim()
	const storageExpired = act.storageStatus === "expired"
	const isCancelled = isCancelledRegistryAct(act)

	const apiBase = env.NEXT_PUBLIC_API_BASE_URL.replace(/\/$/, "")
	const viewHref = `${apiBase}/v1/registry/acts/${act.id}/notarized-pdf`
	const downloadHref = `${viewHref}?download=1`
	const downloadName = notarizedPdfDownloadFilename(act)
	// The Supreme Court PDF/A copy (unencrypted, what the SC sync sends) when the seal built one.
	const scCopyHref = `${apiBase}/v1/registry/acts/${act.id}/sc-pdf?download=1`
	const scCopyName = downloadName.replace(/\.pdf$/i, "") + "-SC-PDFA.pdf"
	const showScCopy = Boolean(act.scPdfaAvailable)
	const scCopyFailed = act.scPdfaStatus === "failed"

	const [opening, setOpening] = React.useState(false)

	async function handleView() {
		setOpening(true)
		try {
			await viewNotarizedPdfFromApiUrl(viewHref, registryNotarizedPdfFetchOptions)
		} catch (e) {
			notifyNotarizedPdfOpenFailure(e)
		} finally {
			setOpening(false)
		}
	}

	async function handleScCopyDownload() {
		setOpening(true)
		try {
			await downloadNotarizedPdfFromApiUrl(scCopyHref, scCopyName, registryNotarizedPdfFetchOptions)
		} catch (e) {
			notifyNotarizedPdfOpenFailure(e)
		} finally {
			setOpening(false)
		}
	}

	async function handleDownload() {
		setOpening(true)
		try {
			await downloadNotarizedPdfFromApiUrl(
				downloadHref,
				downloadName,
				registryNotarizedPdfFetchOptions
			)
		} catch (e) {
			notifyNotarizedPdfOpenFailure(e)
		} finally {
			setOpening(false)
		}
	}

	if (isCancelled || (!canProxyNotarizedPdf && !storedUrl)) {
		return <span className="text-muted-foreground text-xs">—</span>
	}

	return (
		<div className="flex min-w-0 flex-col gap-2">
			<RegistryStorageStatusBadge act={act} />
			{storageExpired ? (
				<RegistryUpgradeStorageButton actId={act.id} />
			) : canProxyNotarizedPdf ? (
				<div className="flex flex-wrap items-center gap-2">
					<Button
						type="button"
						size="sm"
						variant="outline"
						disabled={opening}
						onClick={() => void handleView()}
					>
						{opening ? "Loading PDF…" : "View"}
					</Button>
					<Button
						type="button"
						size="sm"
						variant="secondary"
						disabled={opening}
						onClick={() => void handleDownload()}
					>
						Download
					</Button>
					{showScCopy ? (
						<Button
							type="button"
							size="sm"
							variant="ghost"
							disabled={opening}
							onClick={() => void handleScCopyDownload()}
							title="Unencrypted PDF/A copy sent to the Supreme Court"
						>
							SC copy
						</Button>
					) : null}
					{scCopyFailed ? (
						<span
							className="text-destructive text-xs"
							title="The Supreme Court PDF/A copy could not be built at seal. The SC sync uses the sealed copy when it is not encrypted."
						>
							SC copy failed
						</span>
					) : null}
				</div>
			) : (
				<div className="flex flex-wrap items-center gap-2">
					<a
						href={storedUrl}
						target="_blank"
						rel="noopener noreferrer"
						className={cn(buttonVariants({ variant: "outline", size: "sm" }), "inline-flex")}
					>
						View
					</a>
					<a
						href={storedUrl}
						download={downloadName}
						target="_blank"
						rel="noopener noreferrer"
						className={cn(buttonVariants({ variant: "secondary", size: "sm" }), "inline-flex")}
					>
						Download
					</a>
				</div>
			)}
		</div>
	)
}
