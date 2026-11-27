"use client"

import * as React from "react"
import { toast } from "sonner"

import type { NotarizedDocumentDetail, NotarizedDocumentVersion } from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Button, buttonVariants } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"
import { CopyableValue } from "@/features/document-verification/qsign/components/verification-ui"
import { formatManilaDateTime } from "@/features/document-verification/qsign/lib/format"

import { versionPdfUrl } from "../api/notarized-revisions.hooks"
import { downloadPdf, versionFilename } from "../lib/download-pdf"
import { revisionErrorMessage } from "../lib/revision-errors"
import { scUploadPhrase, shortSha256, signatureStatusLabel } from "../lib/revision-labels"
import { RetryScReuploadButton } from "./sc-upload-status"

/** Newest first. Admin view: reason and the staff publisher (parties see "Platform administrator"). */
export function VersionHistory({ detail }: { detail: NotarizedDocumentDetail }) {
	const versions = [...detail.versions].sort((a, b) => b.revisionNumber - a.revisionNumber)
	return (
		<ol className="space-y-3" aria-label="Version history">
			{versions.map(version => (
				<VersionEntry
					key={version.accessId}
					detail={detail}
					version={version}
					current={version.accessId === detail.currentAccessId}
				/>
			))}
		</ol>
	)
}

function VersionEntry({
	detail,
	version,
	current,
}: {
	detail: NotarizedDocumentDetail
	version: NotarizedDocumentVersion
	current: boolean
}) {
	const [downloading, setDownloading] = React.useState(false)
	const superseded = Boolean(version.supersededAt)
	const download = async () => {
		setDownloading(true)
		try {
			await downloadPdf(
				versionPdfUrl(detail.projectId, version.accessId, true),
				versionFilename(version.code)
			)
		} catch (error) {
			toast.error(revisionErrorMessage(error, "The PDF could not be downloaded."))
		} finally {
			setDownloading(false)
		}
	}
	return (
		<li className={cn("bg-card space-y-2 rounded-lg border p-4", superseded && "opacity-80")}>
			<div className="flex flex-wrap items-center gap-2">
				<span className="text-sm font-medium">
					<CopyableValue value={version.code} label="QS code" />
				</span>
				<Badge variant={current ? "secondary" : "outline"}>
					{version.revisionNumber === 0 ? "Original" : `Revision ${version.revisionNumber}`}
				</Badge>
				{current ? <Badge variant="outline">Current</Badge> : null}
				{superseded ? (
					<span className="text-muted-foreground text-xs">
						Superseded{version.supersededByCode ? ` by ${version.supersededByCode}` : ""} on{" "}
						{formatManilaDateTime(version.supersededAt)}
					</span>
				) : null}
			</div>
			<dl className="text-muted-foreground grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
				<div>
					<dt className="inline">Issued: </dt>
					<dd className="text-foreground inline">{formatManilaDateTime(version.sealedAt)}</dd>
				</div>
				<div>
					<dt className="inline">SHA-256: </dt>
					<dd className="text-foreground inline font-mono text-xs">
						<CopyableValue value={shortSha256(version.sha256)} label="SHA-256" />
					</dd>
				</div>
				<div>
					<dt className="inline">Signature: </dt>
					<dd className="text-foreground inline">{signatureStatusLabel(version)}</dd>
				</div>
				{version.revisionNumber > 0 ? (
					<div>
						<dt className="inline">Published by: </dt>
						<dd className="text-foreground inline">
							{version.publishedBy?.name ?? "—"}
							<span className="text-muted-foreground"> (parties see “Platform administrator”)</span>
						</dd>
					</div>
				) : null}
			</dl>
			{version.reason ? (
				<p className="text-sm">
					<span className="text-muted-foreground">Reason: </span>
					{version.reason}
				</p>
			) : null}
			{current && version.revisionNumber > 0 ? (
				<p className="text-muted-foreground text-sm">
					{scUploadPhrase(detail.scUploadStatus, detail.scStatus)}
				</p>
			) : null}
			{current && detail.scUploadStatus === "reupload_failed" && detail.scUploadError ? (
				<p className="text-sm text-red-700 dark:text-red-300">
					Last message: “{detail.scUploadError}”
				</p>
			) : null}
			<div className="flex flex-wrap gap-2">
				<Button type="button" size="sm" variant="outline" disabled={downloading} onClick={download}>
					{downloading ? "Downloading…" : "Download"}
				</Button>
				<a
					href={version.verifyUrl}
					target="_blank"
					rel="noreferrer"
					className={buttonVariants({ size: "sm", variant: "ghost" })}
				>
					Open verify page
				</a>
				{current && detail.scUploadStatus === "reupload_failed" ? (
					<RetryScReuploadButton projectId={detail.projectId} />
				) : null}
			</div>
		</li>
	)
}
