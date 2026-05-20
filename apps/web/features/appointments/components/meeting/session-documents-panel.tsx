"use client"

import type { Route } from "next"
import Link from "next/link"
import * as React from "react"

import type { AppointmentAttachment } from "@repo/contracts"

import { buttonVariants } from "@/core/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/core/components/ui/card"
import { cn } from "@/core/lib/utils"
import { env } from "@/env"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"

import { useAppointmentAttachmentsQuery } from "../../api/meeting.hooks"

function fallbackFileLabel(att: AppointmentAttachment, index: number): string {
	if (att.mimeType.includes("pdf")) return `Document ${index + 1}.pdf`
	if (att.mimeType.startsWith("image/")) return `Image ${index + 1}`
	return `Attachment ${index + 1}`
}

function formatBytes(bytes: number | undefined): string {
	if (!bytes || bytes <= 0) return "Unknown size"
	if (bytes < 1024) return `${bytes} B`
	if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
	return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

function DocumentInstrumentCard({
	attachment,
	index,
	apiBaseWithoutSlash,
}: {
	attachment: AppointmentAttachment
	index: number
	apiBaseWithoutSlash: string
}) {
	const href = `${apiBaseWithoutSlash}/v1/files/${attachment.fileObjectId}`
	const docName =
		attachment.documentName?.trim() || fallbackFileLabel(attachment, index)
	const sizeText = formatBytes(attachment.sizeBytes)

	return (
		<Card className="flex min-h-0 flex-col overflow-visible shadow-sm">
			<CardHeader className="space-y-2 px-3 pb-3 pt-4">
				<CardTitle className="flex flex-col gap-2 text-sm font-semibold leading-snug sm:flex-row sm:items-start">
					<div className="flex shrink-0 items-start gap-2">
						<span className="text-muted-foreground mt-0.5 text-xs">≡</span>
						<span className="bg-muted inline-flex size-7 shrink-0 items-center justify-center rounded-md text-sm">
							📄
						</span>
					</div>
					<div className="min-w-0 flex-1 space-y-1.5">
						<p className="break-words text-sm font-medium leading-snug">{docName}</p>
					</div>
				</CardTitle>
				<CardDescription className="text-muted-foreground text-xs leading-relaxed">
					View or download the instrument attached to this appointment. In-meeting DocOnChain signing has been
					removed — use QuickSign or add documents before the session.
				</CardDescription>
			</CardHeader>
			<CardContent className="flex flex-1 flex-col gap-3 px-3 pb-4 pt-0">
				<p className="text-muted-foreground text-xs">{sizeText} • PDF</p>
				<div className="flex flex-wrap gap-2">
					<a
						href={href}
						target="_blank"
						rel="noopener noreferrer"
						title="Requires sign-in cookies"
						className={cn(buttonVariants({ variant: "outline", size: "sm" }), "inline-flex")}
					>
						View
					</a>
					<a
						href={href}
						download={docName.toLowerCase().endsWith(".pdf") ? docName : `${docName}.pdf`}
						title="Requires sign-in cookies"
						className={cn(buttonVariants({ variant: "outline", size: "sm" }), "inline-flex")}
					>
						Download
					</a>
				</div>
			</CardContent>
		</Card>
	)
}

export function SessionDocumentsPanel({ appointmentId }: { appointmentId: string }) {
	const q = useAppointmentAttachmentsQuery(appointmentId)
	const items = React.useMemo(() => {
		const raw = (q.data as AppointmentAttachment[] | undefined) ?? []
		return [...raw].sort((a, b) => new Date(b.linkedAt).getTime() - new Date(a.linkedAt).getTime())
	}, [q.data])
	const profileQ = useAuthProfileMeQuery()
	const profile = profileQ.data as { role?: string } | undefined
	const myRole = profile?.role ?? "none"
	const base = env.NEXT_PUBLIC_API_BASE_URL.replace(/\/$/, "")
	const quicksignHref = `/quicksign?appointmentId=${appointmentId}` as Route

	return (
		<div className="space-y-4 pb-1">
			<div className="space-y-2">
				<h3 className="text-sm font-semibold tracking-tight">Instruments</h3>
				<p className="text-muted-foreground max-w-prose text-xs leading-relaxed">
					Documents linked to this appointment. Upload and notarization run outside the live meeting (QuickSign or
					pre-session attachments).
				</p>
				{myRole === "enp" ? (
					<Link
						href={quicksignHref}
						className={cn(
							buttonVariants({ variant: "outline", size: "sm" }),
							"inline-flex w-full justify-center sm:w-auto"
						)}
					>
						Open QuickSign workspace
					</Link>
				) : null}
			</div>

			{q.isError ? (
				<p className="text-destructive text-xs leading-relaxed" role="alert">
					Could not load instruments ({q.error instanceof Error ? q.error.message : "request failed"}).
				</p>
			) : null}
			{q.isLoading ? <p className="text-muted-foreground text-xs">Loading attachments…</p> : null}
			{!q.isLoading && items.length === 0 ? (
				<Card className="shadow-sm">
					<CardContent className="text-muted-foreground px-3 py-6 text-xs leading-relaxed">
						No documents are linked to this appointment yet.
						{myRole === "enp" ? " Use QuickSign or attach files before starting the session." : null}
					</CardContent>
				</Card>
			) : null}
			<div className="flex flex-col gap-4">
				{items.map((att, idx) => (
					<DocumentInstrumentCard
						key={att.id}
						attachment={att}
						index={idx}
						apiBaseWithoutSlash={base}
					/>
				))}
			</div>
		</div>
	)
}
