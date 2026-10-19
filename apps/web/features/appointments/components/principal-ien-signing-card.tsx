"use client"

import type { Route } from "next"
import Link from "next/link"
import { format, parseISO } from "date-fns"

import type { PendingPrincipalIenQuicksign } from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Button, buttonVariants } from "@/core/components/ui/button"
import { HIDE_SCHEDULE_TIMES } from "@/core/lib/schedule-visibility"
import { cn } from "@/core/lib/utils"

import type { ClientAppointmentsLayout } from "../lib/client-appointments-layout"

function buildIenSignHref(item: PendingPrincipalIenQuicksign): Route {
	const params = new URLSearchParams({
		documentFileId: item.documentFileId,
		role: item.signerRole,
	})
	return `/appointments/${item.appointmentId}/ien-sign?${params.toString()}` as Route
}

function roleLabel(role: PendingPrincipalIenQuicksign["signerRole"]): string {
	return role === "witness" ? "Witness" : "Principal"
}

export function PrincipalIenSigningCard({
	item,
	layout = "list",
}: {
	item: PendingPrincipalIenQuicksign
	layout?: ClientAppointmentsLayout
}) {
	const isGrid = layout === "grid"
	const isWaitingForEno = !item.signingLinksSent
	const waitingForSchedule = Boolean(item.availableAt) && !item.canSignNow
	const canContinueSigning = item.signingLinksSent && item.canSignNow
	const hint = isWaitingForEno
		? "The notary has not sent the signing link yet. Check back here after the ENO sends it."
		: waitingForSchedule && item.availableAt
			? `Available at ${format(parseISO(item.availableAt), "MMM d, yyyy · h:mm a")}`
			: item.canSignNow
				? "Open the signing page to complete your signature on this document."
				: "Another signer must finish first. Check back here when it is your turn."

	const statusBadge = (
		<Badge variant={canContinueSigning ? "default" : "secondary"} className="shrink-0">
			{canContinueSigning
				? "Your turn"
				: isWaitingForEno
					? "Waiting for ENO"
					: waitingForSchedule
						? "Scheduled"
						: "Waiting"}
		</Badge>
	)

	const signAction = canContinueSigning ? (
		<Link
			href={buildIenSignHref(item)}
			target="_blank"
			rel="noopener noreferrer"
			className={cn(
				buttonVariants({ size: "sm" }),
				"inline-flex",
				isGrid && "w-full justify-center"
			)}
		>
			Continue signing
		</Link>
	) : (
		<Button
			type="button"
			size="sm"
			variant="outline"
			disabled
			className={isGrid ? "w-full" : undefined}
		>
			Continue signing
		</Button>
	)

	const details = (
		<div className="min-w-0 flex-1 space-y-2">
			<p className={cn("text-sm font-semibold", isGrid ? "line-clamp-2" : "truncate")}>
				{item.documentTitle}
			</p>
			<p className="text-muted-foreground text-sm">
				{item.enpName} · {roleLabel(item.signerRole)}
			</p>
			{HIDE_SCHEDULE_TIMES ? null : (
				<p className="text-muted-foreground text-sm">
					{format(parseISO(item.scheduledAt), "MMM d, yyyy · h:mm a")}
				</p>
			)}
			<p
				className={cn(
					"text-muted-foreground pt-1 text-sm leading-relaxed",
					isGrid ? "line-clamp-3" : "max-w-2xl"
				)}
			>
				{hint}
			</p>
		</div>
	)

	return (
		<article className={cn("px-5 py-5 sm:px-6 sm:py-6", isGrid && "flex h-full flex-col")}>
			{isGrid ? (
				<div className="flex flex-1 flex-col gap-4">
					{statusBadge}
					{details}
					<div className="mt-auto pt-1">{signAction}</div>
				</div>
			) : (
				<div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between sm:gap-8">
					{details}
					<div className="flex shrink-0 flex-wrap items-center gap-2.5 sm:justify-end">
						{statusBadge}
						{signAction}
					</div>
				</div>
			)}
		</article>
	)
}
