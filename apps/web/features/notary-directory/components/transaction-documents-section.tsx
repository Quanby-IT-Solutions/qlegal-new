"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import { Download04FreeIcons, File01Icon, Pdf01Icon, ViewIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import type { AppointmentAttachment } from "@repo/contracts"

import { Button, buttonVariants } from "@/core/components/ui/button"
import { Skeleton } from "@/core/components/ui/skeleton"
import { cn } from "@/core/lib/utils"
import {
	downloadReviewFile,
	openReviewFile,
} from "@/features/document-review/lib/review-file-actions"
import {
	NOTARIZED_DOCUMENT_LINK_LABEL,
	NOTARIZED_DOCUMENT_UNAVAILABLE_COPY,
	type NotarizedDocumentLinkState,
} from "@/features/notary-directory/lib/notarized-document-link"

function formatSize(bytes: number | undefined): string | null {
	if (bytes === undefined) return null
	if (bytes < 1024) return `${bytes} B`
	if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
	return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export function TransactionDocumentsSection({
	attachments,
	attachmentsLoading,
	attachmentsError,
	notarizedLink,
}: {
	attachments: AppointmentAttachment[]
	attachmentsLoading: boolean
	attachmentsError: boolean
	notarizedLink: NotarizedDocumentLinkState
}) {
	const showOriginals = notarizedLink.kind === "originals"

	return (
		<section aria-labelledby="transaction-documents-heading" className="space-y-3">
			<h3 id="transaction-documents-heading" className="text-sm font-semibold">
				Documents
				{showOriginals && attachments.length > 0 ? (
					<span className="text-muted-foreground font-normal"> · {attachments.length}</span>
				) : null}
			</h3>
			{notarizedLink.kind === "ready" ? (
				<NotarizedDocumentLinkRow href={notarizedLink.href} />
			) : notarizedLink.kind === "unavailable" ? (
				<NotarizedDocumentPendingRow />
			) : attachmentsLoading ? (
				<div className="space-y-2">
					<Skeleton className="h-16 w-full rounded-xl" />
					<Skeleton className="h-16 w-full rounded-xl" />
				</div>
			) : attachmentsError ? (
				<p className="text-destructive text-sm">Could not load the documents. Try again.</p>
			) : attachments.length === 0 ? (
				<p className="text-muted-foreground rounded-xl border border-dashed p-6 text-center text-sm">
					No documents attached.
				</p>
			) : (
				<ul className="space-y-2">
					{attachments.map(file => (
						<li key={file.id}>
							<TransactionDocumentRow file={file} />
						</li>
					))}
				</ul>
			)}
		</section>
	)
}

export function NotarizedDocumentLinkRow({ href }: { href: string }) {
	return (
		<div className="border-border flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border p-3">
			<span
				className="bg-primary/10 text-primary flex size-10 shrink-0 items-center justify-center rounded-lg"
				aria-hidden
			>
				<HugeiconsIcon icon={File01Icon} className="size-5" />
			</span>
			<div className="min-w-0 flex-1 basis-40">
				<p className="text-sm font-medium">Notarized document</p>
				<p className="text-muted-foreground text-xs">Opens this booking on your Notarized page</p>
			</div>
			<Link
				href={href as Route}
				className={cn(
					buttonVariants({ variant: "outline", size: "sm" }),
					"w-full shrink-0 gap-1.5 sm:w-auto"
				)}
			>
				<HugeiconsIcon icon={ViewIcon} className="size-4" aria-hidden />
				{NOTARIZED_DOCUMENT_LINK_LABEL}
			</Link>
		</div>
	)
}

export function NotarizedDocumentPendingRow() {
	return (
		<p className="text-muted-foreground rounded-xl border border-dashed p-4 text-sm">
			{NOTARIZED_DOCUMENT_UNAVAILABLE_COPY}
		</p>
	)
}

function TransactionDocumentRow({ file }: { file: AppointmentAttachment }) {
	const [busy, setBusy] = React.useState<"view" | "download" | null>(null)
	const name = file.documentName ?? file.documentType ?? "Document"
	const meta = [
		file.documentType && file.documentType !== name ? file.documentType : null,
		formatSize(file.sizeBytes),
	]
		.filter(Boolean)
		.join(" · ")

	async function run(action: "view" | "download") {
		setBusy(action)
		try {
			if (action === "view") await openReviewFile(file.fileObjectId)
			else await downloadReviewFile(file.fileObjectId, name)
		} catch (error) {
			toast.error(error instanceof Error ? error.message : "Could not open the document")
		} finally {
			setBusy(null)
		}
	}

	return (
		<div className="border-border flex items-center gap-3 rounded-xl border p-3">
			<span
				className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-red-50 text-red-600 dark:bg-red-500/10 dark:text-red-400"
				aria-hidden
			>
				<HugeiconsIcon icon={Pdf01Icon} className="size-5" />
			</span>
			<div className="min-w-0 flex-1">
				<p className="truncate text-sm font-medium" title={name}>
					{name}
				</p>
				{meta ? <p className="text-muted-foreground truncate text-xs">{meta}</p> : null}
			</div>
			<Button
				variant="outline"
				size="sm"
				className="gap-1.5"
				disabled={busy !== null}
				onClick={() => void run("view")}
			>
				<HugeiconsIcon icon={ViewIcon} className="size-4" aria-hidden />
				{busy === "view" ? "Opening…" : "View"}
			</Button>
			<Button
				variant="ghost"
				size="icon-sm"
				aria-label={`Download ${name}`}
				disabled={busy !== null}
				onClick={() => void run("download")}
			>
				<HugeiconsIcon icon={Download04FreeIcons} className="size-4" />
			</Button>
		</div>
	)
}
