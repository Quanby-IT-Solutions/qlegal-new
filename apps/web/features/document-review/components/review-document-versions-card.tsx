"use client"

import * as React from "react"
import { Alert02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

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
import { MobileDocumentPreviewCard } from "./mobile/mobile-document-preview-card"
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

/** Shorter phone copy of {@link DOCUMENT_REVIEW_REPLACE_ADVISORY}. */
export const MOBILE_REVIEW_REPLACE_ADVISORY =
	"Review the uploaded document. If changes are needed, tap Replace to upload a new version."

/**
 * Shared document list for the client and the assigned ENP. New versions stay open
 * after the quote is paid and until signing has started.
 */
export function ReviewDocumentVersionsCard({
	request,
	viewer,
	uploadClosedReason,
	layout = "default",
	hideUploadButton = false,
	hidePreviewCard = false,
}: {
	request: DocumentReviewRequest
	viewer: "client" | "assigned-enp" | "other"
	/** Set when the latest file can no longer be replaced. */
	uploadClosedReason?: string | null
	/**
	 * `mobile`: the phone layout — Upload beside the title, a short review callout, larger
	 * Replace / View buttons under the price, and a "Preview document" card after the list
	 * that opens the latest version full screen.
	 */
	layout?: "default" | "mobile"
	/** Hide the header Upload button (desktop ENP appointment page). Replace stays. */
	hideUploadButton?: boolean
	/** Hide the "Preview document" card (desktop ENP appointment page). View stays. */
	hidePreviewCard?: boolean
}) {
	const [viewTarget, setViewTarget] = React.useState<EnpReviewDocumentTarget | null>(null)
	const canUploadVersions = canUploadReviewFileVersion(request, viewer)
	const mobile = layout === "mobile"
	const previewFile = mobile ? request.files.find(file => !file.removedReason?.trim()) : undefined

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
				<CardHeader
					className={cn(
						"flex min-w-0 flex-col items-stretch gap-3 sm:flex-row sm:items-start sm:justify-between",
						mobile && "flex-row items-start justify-between"
					)}
				>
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
					{viewer !== "other" && !request.ctc && !hideUploadButton ? (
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
							className={mobile ? "h-11 shrink-0 px-4 text-sm" : "shrink-0"}
						/>
					) : null}
				</CardHeader>
				<CardContent className="space-y-3">
					{viewer !== "other" && mobile ? (
						<div
							role="note"
							className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-50 px-3 py-2.5 text-sm leading-relaxed text-amber-900 dark:bg-amber-500/10 dark:text-amber-200"
						>
							<HugeiconsIcon
								icon={Alert02Icon}
								strokeWidth={1.8}
								className="mt-0.5 size-4 shrink-0"
								aria-hidden
							/>
							<p>{MOBILE_REVIEW_REPLACE_ADVISORY}</p>
						</div>
					) : viewer !== "other" ? (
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
											: "bg-muted/30 opacity-70",
										mobile && "flex-row flex-wrap items-start rounded-xl sm:flex-row"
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
									<div
										className={cn(
											"flex w-full shrink-0 flex-wrap items-center justify-end gap-1.5 sm:w-auto sm:flex-col sm:items-end",
											mobile && "justify-between gap-2 pl-12 sm:w-full sm:flex-row sm:items-center"
										)}
									>
										{row.latest && typeof file.feePhp === "number" && file.feePhp > 0 ? (
											<p
												className={cn("font-semibold tabular-nums", mobile && "text-lg")}
											>
												{formatPhp(file.feePhp)}
											</p>
										) : null}
										<div className={cn("flex items-center gap-1.5", mobile && "ml-auto gap-2")}>
											{row.latest && viewer !== "other" && !request.ctc ? (
												<ReplaceReviewFileVersionButton
													request={request}
													documentKey={documentKey}
													displayName={row.displayName}
													viewer={viewer}
													className={mobile ? "h-11 px-4 text-sm" : undefined}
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
												className={mobile ? "h-11 px-4 text-sm" : "h-7 px-2.5 text-xs"}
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
			{previewFile && !hidePreviewCard ? (
				<MobileDocumentPreviewCard
					key={previewFile.fileObjectId}
					fileObjectId={previewFile.fileObjectId}
					displayName={previewFile.displayName ?? "Document"}
				/>
			) : null}
		</>
	)
}
