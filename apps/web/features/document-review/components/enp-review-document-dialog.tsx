"use client"

import * as React from "react"

import { toast } from "sonner"

import { Button } from "@/core/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { Spinner } from "@/core/components/ui/spinner"
import { cn } from "@/core/lib/utils"

import { useDocumentReviewClientKycIdQuery } from "../api/document-review.hooks"
import { downloadReviewFile, fetchReviewFileBlob } from "../lib/review-file-actions"

export type EnpReviewDocumentTarget = {
	fileObjectId: string
	displayName: string | null
}

type EnpReviewDocumentDialogProps = {
	open: boolean
	onOpenChange: (open: boolean) => void
	reviewRequestId: string
	clientName: string
	target: EnpReviewDocumentTarget | null
	/** When false, skip the KYC panel query (e.g. principal viewing their own upload). */
	showClientKyc?: boolean
}

export function EnpReviewDocumentDialog({
	open,
	onOpenChange,
	reviewRequestId,
	clientName,
	target,
	showClientKyc = true,
}: EnpReviewDocumentDialogProps) {
	const [pdfUrl, setPdfUrl] = React.useState<string | null>(null)
	const [pdfLoading, setPdfLoading] = React.useState(false)
	const [pdfError, setPdfError] = React.useState<string | null>(null)

	const fileObjectId = target?.fileObjectId
	const displayName = target?.displayName?.trim() || "Document"

	const kycQ = useDocumentReviewClientKycIdQuery(reviewRequestId, {
		enabled: open && showClientKyc && Boolean(reviewRequestId),
	})

	React.useEffect(() => {
		if (!open || !fileObjectId) {
			setPdfUrl(prev => {
				if (prev?.startsWith("blob:")) URL.revokeObjectURL(prev)
				return null
			})
			setPdfError(null)
			setPdfLoading(false)
			return
		}

		let cancelled = false
		let createdBlobUrl: string | null = null
		setPdfLoading(true)
		setPdfError(null)

		void fetchReviewFileBlob(fileObjectId)
			.then(blob => {
				const url = URL.createObjectURL(blob)
				if (cancelled) {
					URL.revokeObjectURL(url)
					return
				}
				createdBlobUrl = url
				setPdfUrl(prev => {
					if (prev?.startsWith("blob:")) URL.revokeObjectURL(prev)
					return url
				})
			})
			.catch((e: unknown) => {
				if (cancelled) return
				setPdfError(e instanceof Error ? e.message : "Could not load document")
			})
			.finally(() => {
				if (!cancelled) setPdfLoading(false)
			})

		return () => {
			cancelled = true
			if (createdBlobUrl) URL.revokeObjectURL(createdBlobUrl)
		}
	}, [open, fileObjectId])

	const kyc = kycQ.data
	const kycClientName = kyc?.clientName?.trim() || clientName
	const governmentIdType = kyc?.governmentIdType?.trim() || null
	const hasKycImages = Boolean(kyc?.front?.url || kyc?.back?.url)

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="flex h-[min(92vh,900px)] w-[min(96vw,80rem)] max-w-[min(96vw,80rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-none">
				<DialogHeader className="border-border shrink-0 border-b px-5 py-4 pr-14">
					<DialogTitle className="truncate pr-2">{displayName}</DialogTitle>
					<DialogDescription>
						Review the uploaded document
						{showClientKyc ? " alongside the client’s government ID" : ""}.
					</DialogDescription>
				</DialogHeader>

				<div
					className={cn(
						"grid min-h-0 flex-1 overflow-hidden",
						showClientKyc ? "lg:grid-cols-[minmax(0,1.4fr)_minmax(16rem,22rem)]" : "grid-cols-1"
					)}
				>
					<div className="bg-muted/30 min-h-0 overflow-hidden border-b lg:border-r lg:border-b-0">
						{pdfLoading ? (
							<div className="flex h-full min-h-[50vh] items-center justify-center">
								<Spinner className="size-8" />
							</div>
						) : pdfError ? (
							<div className="text-muted-foreground flex h-full min-h-[50vh] items-center justify-center px-6 text-center text-sm">
								{pdfError}
							</div>
						) : pdfUrl ? (
							<iframe
								title={`Document preview: ${displayName}`}
								src={pdfUrl}
								className="size-full min-h-[50vh] border-0"
							/>
						) : null}
					</div>

					{showClientKyc ? (
						<aside className="bg-background flex min-h-0 flex-col overflow-hidden">
							<div className="border-border shrink-0 space-y-1 border-b px-4 py-3">
								<p className="text-sm font-medium">{kycClientName}</p>
								<p className="text-muted-foreground text-xs">
									{governmentIdType ?? "Government ID on file"}
								</p>
							</div>
							<div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
								{kycQ.isLoading ? (
									<div className="flex min-h-40 items-center justify-center">
										<Spinner className="size-6" />
									</div>
								) : kycQ.isError ? (
									<p className="text-muted-foreground text-sm">
										Could not load the client’s KYC ID for this review.
									</p>
								) : !hasKycImages ? (
									<p className="text-muted-foreground text-sm">
										No KYC ID image is on file for this client yet.
									</p>
								) : (
									<>
										{kyc?.front?.url ? (
											<figure className="space-y-2">
												<figcaption className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
													Front
												</figcaption>
												{/* eslint-disable-next-line @next/next/no-img-element -- short-lived signed S3 URL */}
												<img
													src={kyc.front.url}
													alt={`${kycClientName} government ID front`}
													className="border-border bg-muted/40 w-full rounded-md border object-contain"
												/>
											</figure>
										) : null}
										{kyc?.back?.url ? (
											<figure className="space-y-2">
												<figcaption className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
													Back
												</figcaption>
												{/* eslint-disable-next-line @next/next/no-img-element -- short-lived signed S3 URL */}
												<img
													src={kyc.back.url}
													alt={`${kycClientName} government ID back`}
													className="border-border bg-muted/40 w-full rounded-md border object-contain"
												/>
											</figure>
										) : null}
									</>
								)}
							</div>
							{fileObjectId ? (
								<div className="border-border shrink-0 border-t px-4 py-3">
									<Button
										type="button"
										variant="outline"
										size="sm"
										className="w-full"
										disabled={pdfLoading || Boolean(pdfError)}
										onClick={() => {
											void downloadReviewFile(fileObjectId, displayName).catch((e: unknown) => {
												toast.error(e instanceof Error ? e.message : "Could not download document")
											})
										}}
									>
										Download PDF
									</Button>
								</div>
							) : null}
						</aside>
					) : null}
				</div>
			</DialogContent>
		</Dialog>
	)
}
