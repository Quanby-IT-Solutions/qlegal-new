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

import { notarizedPdfDownloadFilename, type RegistryAct } from "../lib/fixtures"
import {
	RegistryStorageStatusBadge,
	RegistryUpgradeStorageButton,
} from "./registry-storage-controls"

function qsignVerifyHref(code: string): string {
	return `/verify/document/${encodeURIComponent(code)}?via=enb`
}

interface RegistryNotarizedPdfCellProps {
	act: RegistryAct
}

export function RegistryNotarizedPdfCell({ act }: RegistryNotarizedPdfCellProps) {
	const meetingDocId = act.documentFileObjectId?.trim() || ""
	const canProxyNotarizedPdf = Boolean(meetingDocId)
	const storedUrl = act.documentUrl.trim()
	const storageExpired = act.storageStatus === "expired"

	const apiBase = env.NEXT_PUBLIC_API_BASE_URL.replace(/\/$/, "")
	const viewHref = `${apiBase}/v1/registry/acts/${act.id}/notarized-pdf`
	const downloadHref = `${viewHref}?download=1`
	const downloadName = notarizedPdfDownloadFilename(act)

	const qsignCode = act.qsignVerificationCode?.trim() || null

	const [opening, setOpening] = React.useState(false)

	async function handleView() {
		if (qsignCode) {
			// QuickSign seals open our own password gate and verification page; the raw
			// PDF stream stays for DocOnChain acts and for Download.
			window.open(qsignVerifyHref(qsignCode), "_blank", "noopener,noreferrer")
			return
		}
		setOpening(true)
		try {
			await viewNotarizedPdfFromApiUrl(viewHref, registryNotarizedPdfFetchOptions)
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

	if (!canProxyNotarizedPdf && !storedUrl) {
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
