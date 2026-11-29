"use client"

import * as React from "react"

import type { DocumentReviewRequest } from "@repo/contracts"

import { Alert, AlertDescription } from "@/core/components/ui/alert"
import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
import { cn } from "@/core/lib/utils"

import { formatBytes } from "../lib/constants"
import { EnpReviewDocumentDialog, type EnpReviewDocumentTarget } from "./enp-review-document-dialog"
import {
	DOCUMENT_REVIEW_REPLACE_ADVISORY,
	ReplaceReviewFileVersionButton,
} from "./replace-review-file-version-button"
import {
	canUploadReviewFileVersion,
	CTC_SOURCE_COPY_LOCKED_NOTE,
	UploadReviewFileVersionButton,
} from "./upload-review-file-version-button"

function formatPhp(amount: number): string {
	return `₱${amount.toLocaleString("en-PH")}`
}

/**
 * Shared document list for the client and the assigned ENP. New versions stay open
 * after the quote is paid and until signing has started.
 */
export function ReviewDocumentVersionsCard({
	request,
	viewer,
	uploadClosedReason,
}: {
	request: DocumentReviewRequest
	viewer: "client" | "assigned-enp" | "other"
	/** Set when the latest file can no longer be replaced. */
	uploadClosedReason?: string | null
}) {
	const [viewTarget, setViewTarget] = React.useState<EnpReviewDocumentTarget | null>(null)
	const canUploadVersions = canUploadReviewFileVersion(request, viewer)

	return (
		<>
			<EnpReviewDocumentDialog
				open={viewTarget !== null}
				onOpenChange={open => !open && setViewTarget(null)}
				reviewRequestId={request.id}
				clientName={request.clientName}
				target={viewTarget}
				showClientKyc={false}
			/>
			<Card className="min-w-0">
				<CardHeader className="flex min-w-0 flex-col items-stretch gap-3 sm:flex-row sm:items-start sm:justify-between">
					<div className="min-w-0 space-y-1.5">
						<CardTitle>Documents</CardTitle>
						<CardDescription>
							{request.ctc
								? CTC_SOURCE_COPY_LOCKED_NOTE
								: viewer === "other"
								? "Files attached to this upload."
								: canUploadVersions
									? "The ENP and the client can upload new versions. Only the highlighted latest version is signed."
									: "The ENP and the client can upload new versions after the client has paid the quote."}
						</CardDescription>
					</div>
					{viewer !== "other" && !request.ctc ? (
						<UploadReviewFileVersionButton
							request={request}
							documents={request.files.map(file => ({
								documentKey: file.documentKey ?? file.fileObjectId,
								displayName: file.displayName,
							}))}
							viewer={viewer}
							disabledReason={
								canUploadVersions
									? (uploadClosedReason ?? undefined)
									: "Available after the client has paid the quote"
							}
							className="shrink-0"
						/>
					) : null}
				</CardHeader>
				<CardContent className="space-y-3">
					{viewer !== "other" ? (
						<Alert>
							<AlertDescription>{DOCUMENT_REVIEW_REPLACE_ADVISORY}</AlertDescription>
						</Alert>
					) : null}
					<ul className="grid min-w-0 gap-2">
						{request.files.flatMap(file => {
							const documentKey = file.documentKey ?? file.fileObjectId
							const rows =
								(file.versions?.length ?? 0) > 0
									? (file.versions ?? []).map(version => ({
											fileObjectId: version.fileObjectId,
											displayName: version.displayName,
											latest: version.fileObjectId === file.fileObjectId,
										}))
									: [
											{
												fileObjectId: file.fileObjectId,
												displayName: file.displayName,
												latest: true,
											},
										]
							return rows.map(row => (
								<li
									key={row.fileObjectId}
									className={cn(
										"flex min-w-0 flex-col gap-3 rounded-lg border p-3 text-sm sm:flex-row sm:items-start",
										row.latest
											? "border-primary bg-primary/10 ring-primary/40 ring-1"
											: "bg-muted/30 opacity-70"
									)}
								>
									<div className="bg-primary/10 text-primary flex size-9 shrink-0 items-center justify-center rounded-lg text-xs font-semibold">
										PDF
									</div>
									{/* Name on its own line so it truncates instead of pushing the price and View button out. */}
									<div className="min-w-0 flex-1 space-y-1">
										<p
											className="max-w-full min-w-0 truncate font-medium"
											title={row.displayName ?? undefined}
										>
											{row.displayName ?? "Document"}
										</p>
										{row.latest ? (
											<div className="flex flex-wrap items-center gap-x-2 gap-y-1">
												<Badge>Used for signing</Badge>
												<span className="text-muted-foreground text-xs">
													{formatBytes(file.sizeBytes)} · Latest version
												</span>
											</div>
										) : null}
									</div>
									<div className="flex w-full shrink-0 flex-wrap items-center justify-end gap-1.5 sm:w-auto sm:flex-col sm:items-end">
										{row.latest && typeof file.feePhp === "number" && file.feePhp > 0 ? (
											<p className="font-semibold tabular-nums">{formatPhp(file.feePhp)}</p>
										) : null}
										<div className="flex items-center gap-1.5">
											{row.latest && viewer !== "other" && !request.ctc ? (
												<ReplaceReviewFileVersionButton
													request={request}
													documentKey={documentKey}
													displayName={row.displayName}
													viewer={viewer}
													disabled={!canUploadVersions}
													disabledReason={
														canUploadVersions
															? (uploadClosedReason ?? undefined)
															: "Available after the client has paid the quote"
													}
												/>
											) : null}
											<Button
												type="button"
												size="sm"
												variant="outline"
												className="h-7 px-2.5 text-xs"
												onClick={() =>
													setViewTarget({
														fileObjectId: row.fileObjectId,
														displayName: row.displayName,
													})
												}
											>
												View
											</Button>
										</div>
									</div>
								</li>
							))
						})}
					</ul>
				</CardContent>
			</Card>
		</>
	)
}
