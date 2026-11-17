"use client"

import * as React from "react"
import { Download01Icon, ViewIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import type { ProfessionalDocumentSlot, ProfessionalDossier } from "@repo/contracts"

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
import { useProfessionalDocumentAccessMutation } from "@/features/admin/professionals/api/professionals.hooks"
import {
	DOCUMENT_SLOT_LABEL,
	formatManilaDate,
} from "@/features/admin/professionals/lib/professionals-view"
import { readOrpcErrorInfo } from "@/features/enp-commission-certificate/lib/orpc-error-info"

type DocumentFile = ProfessionalDossier["documents"][number]["files"][number]
type Disposition = "inline" | "attachment"

export type DocumentErrorKind = "access" | "gone" | "rate_limited"

const DEFAULT_RETRY_SECONDS = 60

/** Maps a getDocumentAccess failure to the card's error state (design §9). */
export function documentErrorFrom(error: unknown): { kind: DocumentErrorKind; retryAfter: number } {
	const { code, data } = readOrpcErrorInfo(error)
	if (code === "GONE" || code === "NOT_FOUND") return { kind: "gone", retryAfter: 0 }
	if (code === "TOO_MANY_REQUESTS") {
		const seconds = Number(data?.retryAfterSeconds)
		return {
			kind: "rate_limited",
			retryAfter:
				Number.isFinite(seconds) && seconds > 0 ? Math.ceil(seconds) : DEFAULT_RETRY_SECONDS,
		}
	}
	return { kind: "access", retryAfter: 0 }
}

/** Opens the URL immediately and never renders it as text. */
function startDownload(url: string) {
	const anchor = document.createElement("a")
	anchor.href = url
	anchor.rel = "noopener noreferrer"
	anchor.style.display = "none"
	document.body.appendChild(anchor)
	anchor.click()
	anchor.remove()
}

export function ProfessionalDocumentCard({
	userId,
	slot,
	files,
}: {
	userId: string
	slot: ProfessionalDocumentSlot
	files: DocumentFile[]
}) {
	const label = DOCUMENT_SLOT_LABEL[slot]
	if (files.length === 0) {
		return (
			<div className="border-border rounded-xl border border-dashed p-4">
				<p className="text-foreground text-sm font-medium">{label}</p>
				<p className="text-muted-foreground mt-1 text-sm">Not on file</p>
			</div>
		)
	}
	return (
		<div className="border-border bg-card space-y-3 rounded-xl border p-4">
			<p className="text-foreground text-sm font-medium">{label}</p>
			{files.map(file => (
				<DocumentFileRow key={file.index} userId={userId} slot={slot} file={file} />
			))}
		</div>
	)
}

function DocumentFileRow({
	userId,
	slot,
	file,
}: {
	userId: string
	slot: ProfessionalDocumentSlot
	file: DocumentFile
}) {
	const access = useProfessionalDocumentAccessMutation()
	const [error, setError] = React.useState<{ kind: DocumentErrorKind; retryAfter: number } | null>(
		file.available ? null : { kind: "gone", retryAfter: 0 }
	)
	const [countdown, setCountdown] = React.useState(0)
	const [viewer, setViewer] = React.useState<{ url: string; expiresAt: string } | null>(null)
	const [expiredNotice, setExpiredNotice] = React.useState(false)
	const retriedRef = React.useRef(false)
	const lastDisposition = React.useRef<Disposition>("inline")

	React.useEffect(() => {
		if (countdown <= 0) return
		const timer = window.setTimeout(() => setCountdown(c => c - 1), 1000)
		return () => window.clearTimeout(timer)
	}, [countdown])

	const request = React.useCallback(
		(disposition: Disposition, fromViewer = false) => {
			lastDisposition.current = disposition
			if (!fromViewer) setError(null)
			access.mutate(
				{ userId, slot, index: file.index, disposition },
				{
					onSuccess: result => {
						setError(null)
						if (disposition === "attachment") startDownload(result.url)
						else setViewer(result)
					},
					onError: err => {
						const next = documentErrorFrom(err)
						setViewer(null)
						setExpiredNotice(false)
						setError(next)
						if (next.kind === "rate_limited") setCountdown(next.retryAfter)
					},
				}
			)
		},
		[access, file.index, slot, userId]
	)

	const onViewerError = () => {
		// Design §9 "Link expired": re-request once automatically, then show the access error.
		if (!viewer) return
		if (!retriedRef.current && Date.now() >= new Date(viewer.expiresAt).getTime()) {
			retriedRef.current = true
			setExpiredNotice(true)
			request("inline", true)
			return
		}
		setViewer(null)
		setExpiredNotice(false)
		setError({ kind: "access", retryAfter: 0 })
	}

	const opening = access.isPending
	const gone = error?.kind === "gone"
	const blocked = error?.kind === "rate_limited" && countdown > 0
	const uploaded = formatManilaDate(file.uploadedAt)

	return (
		<div className="space-y-2">
			<div className="min-w-0">
				<p className="truncate text-sm" title={file.fileName}>
					{file.fileName}
				</p>
				{uploaded ? <p className="text-muted-foreground text-xs">Uploaded {uploaded}</p> : null}
			</div>
			{gone ? (
				<p className="text-muted-foreground text-xs">
					File unavailable. It was removed or can&apos;t be found in storage.
				</p>
			) : (
				<div className="flex flex-wrap items-center gap-2">
					<Button
						type="button"
						size="sm"
						variant="outline"
						disabled={opening || blocked}
						onClick={() => {
							retriedRef.current = false
							request("inline")
						}}
						aria-label={`View ${file.fileName}`}
					>
						<HugeiconsIcon icon={ViewIcon} strokeWidth={2} aria-hidden />
						View
					</Button>
					<Button
						type="button"
						size="sm"
						variant="outline"
						disabled={opening || blocked}
						onClick={() => request("attachment")}
						aria-label={`Download ${file.fileName}`}
					>
						<HugeiconsIcon icon={Download01Icon} strokeWidth={2} aria-hidden />
						Download
					</Button>
					{opening ? (
						<span className="text-muted-foreground inline-flex items-center gap-1.5 text-xs">
							<Spinner className="size-3.5" />
							Opening…
						</span>
					) : null}
				</div>
			)}
			{expiredNotice ? (
				<p role="status" className="text-xs text-amber-800 dark:text-amber-300">
					Link expired — opening again
				</p>
			) : null}
			{error && error.kind !== "gone" ? (
				<div
					role="alert"
					className="space-y-2 rounded-lg border border-red-500/30 bg-red-500/5 p-2 text-xs text-red-700 dark:text-red-300"
				>
					<p>
						{error.kind === "rate_limited"
							? `Too many requests. Try again in ${Math.max(countdown, 0)} seconds.`
							: "Couldn't open this file. You may not have access any more."}
					</p>
					<Button
						type="button"
						size="sm"
						variant="outline"
						disabled={opening || blocked}
						onClick={() => {
							retriedRef.current = false
							request(lastDisposition.current)
						}}
					>
						Try again
					</Button>
				</div>
			) : null}
			<Dialog
				open={viewer !== null}
				onOpenChange={open => {
					if (!open) {
						setViewer(null)
						setExpiredNotice(false)
					}
				}}
			>
				<DialogContent className="sm:max-w-4xl">
					<DialogHeader>
						<DialogTitle>{file.fileName}</DialogTitle>
						<DialogDescription>
							This link works for 60 seconds. Opening it again records another view.
						</DialogDescription>
					</DialogHeader>
					{viewer ? (
						file.mime.startsWith("image/") ? (
							// eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL
							<img
								src={viewer.url}
								alt={file.fileName}
								className={cn("mx-auto max-h-[70vh] w-auto rounded-lg object-contain")}
								onError={onViewerError}
							/>
						) : (
							<iframe
								src={viewer.url}
								title={file.fileName}
								className="h-[70vh] w-full rounded-lg border"
								onError={onViewerError}
							/>
						)
					) : null}
				</DialogContent>
			</Dialog>
		</div>
	)
}
