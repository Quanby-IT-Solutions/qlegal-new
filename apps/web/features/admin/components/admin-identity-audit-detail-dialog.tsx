"use client"

import type { AdminIdentityAuditDetail } from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { Skeleton } from "@/core/components/ui/skeleton"
import { useAdminIdentityAuditQuery } from "@/features/admin/api/admin.hooks"

function formatWhen(value: string | null): string {
	if (!value) return "—"
	return new Date(value).toLocaleString()
}

function ImageFrame({ label, url }: { label: string; url: string | null }) {
	return (
		<figure className="space-y-2">
			<figcaption className="text-muted-foreground text-xs font-medium">{label}</figcaption>
			{url ? (
				<a href={url} target="_blank" rel="noreferrer" className="block">
					{/* Signed private URLs expire in minutes and are not a Next image host. */}
					{/* eslint-disable-next-line @next/next/no-img-element */}
					<img
						src={url}
						alt={label}
						className="bg-muted max-h-48 w-full rounded-md object-contain"
					/>
				</a>
			) : (
				<div className="text-muted-foreground bg-muted flex h-28 items-center justify-center rounded-md text-xs">
					Not stored
				</div>
			)}
		</figure>
	)
}

function DetailBody({ detail }: { detail: AdminIdentityAuditDetail }) {
	const retention = detail.retentionUntil
		? `Keep until ${formatWhen(detail.retentionUntil)}`
		: "No retention period set"
	return (
		<div className="space-y-6">
			<dl className="grid gap-3 text-sm sm:grid-cols-2">
				<div>
					<dt className="text-muted-foreground">ID type</dt>
					<dd>{detail.idType ?? detail.documentType}</dd>
				</div>
				<div>
					<dt className="text-muted-foreground">Status</dt>
					<dd className="capitalize">{detail.status.replaceAll("_", " ")}</dd>
				</div>
				<div>
					<dt className="text-muted-foreground">Face match</dt>
					<dd>{detail.faceMatchScore ?? "—"}</dd>
				</div>
				<div>
					<dt className="text-muted-foreground">Liveness</dt>
					<dd>{detail.livenessScore ?? "—"}</dd>
				</div>
				<div className="sm:col-span-2">
					<dt className="text-muted-foreground">Decision reason</dt>
					<dd>{detail.decisionReason ?? "—"}</dd>
				</div>
				<div>
					<dt className="text-muted-foreground">Retention</dt>
					<dd>
						{retention}
						{detail.retentionDaysConfigured ? ` (${detail.retentionDaysConfigured} days)` : ""}
					</dd>
				</div>
				<div>
					<dt className="text-muted-foreground">Record stored</dt>
					<dd>{formatWhen(detail.kycAuditRecordedAt)}</dd>
				</div>
			</dl>
			{detail.kycArtifactsMissing ? <Badge variant="outline">Incomplete record</Badge> : null}
			<div className="grid gap-4 sm:grid-cols-3">
				<ImageFrame label="ID front" url={detail.images.frontUrl} />
				<ImageFrame label="ID back" url={detail.images.backUrl} />
				<ImageFrame label="Selfie" url={detail.images.selfieUrl} />
			</div>
			<p className="text-muted-foreground text-xs">
				Image links expire in about two minutes. Opening this case is written to the audit log.
			</p>
			<div className="space-y-3">
				<h3 className="text-sm font-medium">HyperVerge results ({detail.results.length})</h3>
				{detail.results.length === 0 ? (
					<p className="text-muted-foreground text-sm">No raw result has been stored yet.</p>
				) : (
					detail.results.map(result => (
						<details key={result.id} className="rounded-md border p-3">
							<summary className="cursor-pointer text-sm">
								{result.applicationStatus ?? "Result"} · {formatWhen(result.recordedAt)}
							</summary>
							<pre className="mt-3 max-h-80 overflow-auto whitespace-pre-wrap text-xs">
								{JSON.stringify(result.rawResultJson, null, 2)}
							</pre>
						</details>
					))
				)}
			</div>
		</div>
	)
}

export function AdminIdentityAuditDetailDialog({
	auditId,
	userName,
	onOpenChange,
}: {
	auditId: string | null
	userName: string | null
	onOpenChange: (open: boolean) => void
}) {
	const detailQ = useAdminIdentityAuditQuery(auditId)
	return (
		<Dialog open={Boolean(auditId)} onOpenChange={onOpenChange}>
			<DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-3xl">
				<DialogHeader>
					<DialogTitle>{userName ?? "KYC record"}</DialogTitle>
					<DialogDescription>
						Stored ID images, selfie, scores, and each HyperVerge result for this decision.
					</DialogDescription>
				</DialogHeader>
				{detailQ.isLoading ? (
					<div className="space-y-2">
						<Skeleton className="h-8 w-full" />
						<Skeleton className="h-32 w-full" />
					</div>
				) : detailQ.isError ? (
					<p className="text-destructive text-sm">Could not load this KYC record.</p>
				) : detailQ.data ? (
					<DetailBody detail={detailQ.data} />
				) : null}
			</DialogContent>
		</Dialog>
	)
}
