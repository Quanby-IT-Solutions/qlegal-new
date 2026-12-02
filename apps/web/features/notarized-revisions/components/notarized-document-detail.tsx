"use client"

import * as React from "react"
import type { Route } from "next"
import { useRouter } from "next/navigation"
import { Alert02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import type { NotarizedDocumentDetail } from "@repo/contracts"

import { PageHeader } from "@/core/components/page-header"
import { Button, buttonVariants } from "@/core/components/ui/button"
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
import { Skeleton } from "@/core/components/ui/skeleton"
import { CopyableValue } from "@/features/document-verification/qsign/components/verification-ui"
import {
	formatManilaDate,
	formatManilaDateTime,
} from "@/features/document-verification/qsign/lib/format"

import { useCreateRevisionDraft, useNotarizedDocumentQuery } from "../api/notarized-revisions.hooks"
import { revisionErrorMessage } from "../lib/revision-errors"
import { scUploadPhrase, shortSha256, signatureStatusLabel } from "../lib/revision-labels"
import { RetryScReuploadButton, ScRecordDiffersBadge } from "./sc-upload-status"
import { VersionHistory } from "./version-history"

export function NotarizedDocumentDetailView({ projectId }: { projectId: string }) {
	const router = useRouter()
	const query = useNotarizedDocumentQuery(projectId)
	const createDraft = useCreateRevisionDraft()
	const detail = query.data

	if (query.isPending) {
		return (
			<div className="space-y-4" aria-busy="true">
				<Skeleton className="h-10 w-2/3" />
				<Skeleton className="h-40 w-full" />
				<Skeleton className="h-64 w-full" />
			</div>
		)
	}
	if (query.isError || !detail) {
		return (
			<div
				role="alert"
				className="bg-destructive/10 dark:bg-destructive/20 rounded-lg px-4 py-3 text-sm text-red-700 dark:text-red-300"
			>
				{revisionErrorMessage(query.error, "This document could not be loaded.")}
			</div>
		)
	}

	const current = detail.versions.find(version => version.accessId === detail.currentAccessId)
	const openEditor = () =>
		createDraft.mutate(
			{ projectId },
			{
				onSuccess: () =>
					router.push(`/admin/notarized-documents/${encodeURIComponent(projectId)}/edit` as Route),
				onError: error => toast.error(revisionErrorMessage(error)),
			}
		)

	return (
		<div className="space-y-6">
			<PageHeader
				title={detail.title}
				description={[
					detail.currentCode,
					detail.enpName,
					detail.enbEntryNumber ? `ENB ${detail.enbEntryNumber}` : null,
				]
					.filter(Boolean)
					.join(" · ")}
				actions={
					<div className="flex flex-wrap gap-2">
						{current ? (
							<a
								href={current.verifyUrl}
								target="_blank"
								rel="noreferrer"
								className={buttonVariants({ variant: "outline" })}
							>
								Open verify page
							</a>
						) : null}
						<Button
							type="button"
							onClick={openEditor}
							disabled={detail.entryVoided || createDraft.isPending}
						>
							{detail.draft ? "Resume draft" : "Issue corrected copy"}
						</Button>
					</div>
				}
			/>

			{detail.entryVoided ? (
				<div
					role="status"
					className="bg-destructive/10 dark:bg-destructive/20 flex items-start gap-2 rounded-lg px-4 py-3 text-sm text-red-700 dark:text-red-300"
				>
					<HugeiconsIcon
						icon={Alert02Icon}
						strokeWidth={2}
						className="text-destructive mt-0.5 size-4 shrink-0"
						aria-hidden
					/>
					This notarial book entry has been voided, so a corrected copy cannot be issued.
				</div>
			) : null}

			{detail.scUploadStatus === "reupload_failed" ? (
				<div
					role="status"
					className="bg-destructive/10 dark:bg-destructive/20 flex flex-wrap items-start justify-between gap-3 rounded-lg px-4 py-3 text-sm text-red-700 dark:text-red-300"
				>
					<div className="space-y-1">
						<p className="font-medium">Supreme Court re-upload failed.</p>
						<p>
							The corrected PDF could not be sent to the Supreme Court
							{detail.notarialRegistryId ? ` for NRN ${detail.notarialRegistryId}` : ""}. The
							monthly notarial book is not blocked.
							{detail.scUploadError ? ` Last message: “${detail.scUploadError}”.` : ""}
						</p>
					</div>
					<RetryScReuploadButton projectId={detail.projectId} />
				</div>
			) : null}

			{detail.scRecordDiffers &&
			detail.scUploadStatus !== "reupload_failed" &&
			detail.scUploadStatus !== "reupload_pending" ? (
				<ScRecordDiffersBanner
					differs={detail.scRecordDiffers}
					notarialRegistryId={detail.notarialRegistryId}
					reuploadedAt={current?.sealedAt ?? null}
				/>
			) : null}

			{detail.linkedProjectCount > 0 ? (
				<p className="text-muted-foreground text-sm">
					This package is also linked to {detail.linkedProjectCount} other project
					{detail.linkedProjectCount === 1 ? "" : "s"}. They will all point at the new copy.
				</p>
			) : null}

			{current ? (
				<Card>
					<CardHeader>
						<CardTitle>Current version</CardTitle>
						<CardDescription>
							{current.revisionNumber > 0
								? `Corrected copy · revision ${current.revisionNumber} of ${detail.originalCode}`
								: "Original"}
						</CardDescription>
					</CardHeader>
					<CardContent>
						<dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
							<Row label="QS code">
								<CopyableValue value={current.code} label="QS code" />
							</Row>
							<Row label="Issued">{formatManilaDateTime(current.sealedAt)}</Row>
							<Row label="SHA-256">
								<span className="font-mono text-xs">
									<CopyableValue value={shortSha256(current.sha256)} label="SHA-256" />
								</span>
							</Row>
							<Row label="Signature">{signatureStatusLabel(current)}</Row>
							<Row label="Date of notarization">{formatManilaDate(detail.notarizedAt)}</Row>
							<Row label="Supreme Court">
								<span className="inline-flex flex-wrap items-center gap-2">
									{scUploadPhrase(detail.scUploadStatus, detail.scStatus)}
									{detail.scRecordDiffers &&
									detail.scUploadStatus !== "reupload_failed" &&
									detail.scUploadStatus !== "reupload_pending" ? (
										<ScRecordDiffersBadge />
									) : null}
								</span>
							</Row>
						</dl>
					</CardContent>
				</Card>
			) : null}

			<section className="space-y-3">
				<h2 className="text-lg font-semibold">Version history</h2>
				<VersionHistory detail={detail} />
			</section>
		</div>
	)
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
	return (
		<div className="flex flex-col gap-0.5">
			<dt className="text-muted-foreground">{label}</dt>
			<dd>{children}</dd>
		</div>
	)
}

/** T-015b design §8: why the Supreme Court's record no longer matches this copy. */
function ScRecordDiffersBanner({
	differs,
	notarialRegistryId,
	reuploadedAt,
}: {
	differs: NonNullable<NotarizedDocumentDetail["scRecordDiffers"]>
	notarialRegistryId: string | null
	reuploadedAt: string | Date | null
}) {
	const copyWording = differs.clauseCustom ? "custom wording" : "standard wording"
	return (
		<div
			role="status"
			className="flex items-start gap-2 rounded-lg bg-amber-500/12 px-4 py-3 text-sm"
		>
			<HugeiconsIcon
				icon={Alert02Icon}
				strokeWidth={2}
				className="text-foreground mt-0.5 size-4 shrink-0"
				aria-hidden
			/>
			<div className="space-y-1">
				<p className="text-foreground font-medium">Supreme Court record differs from this copy.</p>
				<p className="text-muted-foreground">
					The corrected PDF was re-uploaded automatically
					{notarialRegistryId ? ` to NRN ${notarialRegistryId}` : ""}
					{reuploadedAt ? ` on ${formatManilaDateTime(String(reuploadedAt))}` : ""} (same NRN as the
					original). The Supreme Court&apos;s own record is not changed, and still lists: Act type{" "}
					{differs.recordActType}; standard wording.
				</p>
				<p className="text-muted-foreground">
					This copy shows: Act type {differs.copyActType}; {copyWording}.
				</p>
				<p className="text-muted-foreground">
					This indicator appears only when act type or clause wording changes. It stays until the
					Supreme Court updates its own record. It does not block the monthly Notarial Book.
				</p>
			</div>
		</div>
	)
}
