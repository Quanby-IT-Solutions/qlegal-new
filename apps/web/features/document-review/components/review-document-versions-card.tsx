"use client"

import * as React from "react"

import type { DocumentReviewRequest } from "@repo/contracts"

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
	canUploadReviewFileVersion,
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
			<Card>
				<CardHeader className="flex flex-row items-start justify-between gap-3">
					<div className="space-y-1.5">
						<CardTitle>Documents</CardTitle>
						<CardDescription>
							{viewer === "other"
								? "Files attached to this upload."
								: canUploadVersions
									? "The ENP and the client can upload new versions. Only the highlighted latest version is signed."
									: "The ENP and the client can upload new versions after the client has paid the quote."}
						</CardDescription>
					</div>
					{viewer !== "other" ? (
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
					<ul className="grid gap-2">
						{request.files.flatMap(file => {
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
										"flex items-center justify-between gap-3 rounded-lg border px-3 py-2 text-sm",
										row.latest
											? "border-primary bg-primary/10 ring-primary/40 ring-1"
											: "bg-muted/30 opacity-70"
									)}
								>
									<div className="bg-primary/10 text-primary flex size-9 shrink-0 items-center justify-center rounded-lg text-xs font-semibold">
										PDF
									</div>
									<div className="min-w-0 flex-1">
										<div className="flex flex-wrap items-center gap-2">
											<p className="truncate font-medium">{row.displayName ?? "Document"}</p>
											{row.latest ? <Badge>Used for signing</Badge> : null}
										</div>
										{row.latest ? (
											<p className="text-muted-foreground text-xs">
												{formatBytes(file.sizeBytes)} · Latest version
											</p>
										) : null}
									</div>
									{row.latest && typeof file.feePhp === "number" && file.feePhp > 0 ? (
										<p className="shrink-0 font-medium">{formatPhp(file.feePhp)}</p>
									) : null}
									<Button
										type="button"
										size="sm"
										variant="outline"
										className="h-7 shrink-0 px-2.5 text-xs"
										onClick={() =>
											setViewTarget({
												fileObjectId: row.fileObjectId,
												displayName: row.displayName,
											})
										}
									>
										View
									</Button>
								</li>
							))
						})}
					</ul>
				</CardContent>
			</Card>
		</>
	)
}
