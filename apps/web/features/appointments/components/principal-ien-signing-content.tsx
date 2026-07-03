"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import { format, parseISO } from "date-fns"

import type {
	ListPendingPrincipalIenQuicksignResponse,
	PendingPrincipalIenQuicksign,
} from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Button, buttonVariants } from "@/core/components/ui/button"
import { Card, CardContent } from "@/core/components/ui/card"
import { cn } from "@/core/lib/utils"
import { usePendingPrincipalIenQuicksignQuery } from "@/features/appointments/api/appointments.hooks"
import { env } from "@/env"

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

export function PrincipalIenSigningContent() {
	const listQ = usePendingPrincipalIenQuicksignQuery()
	const items = (listQ.data as ListPendingPrincipalIenQuicksignResponse | undefined)?.items ?? []

	return (
		<div className="mx-auto w-full max-w-3xl space-y-3">
			<p className="text-muted-foreground text-sm leading-relaxed">
				Resume in-person QuickSign sessions when it is your turn to sign. You can leave and return
				later — your progress is saved on the server.
			</p>

			{listQ.isError ? (
				<p className="text-destructive text-sm">
					Could not load signing sessions. Is the API running at {env.NEXT_PUBLIC_API_BASE_URL}?
				</p>
			) : null}

			{listQ.isLoading ? (
				<div className="text-muted-foreground text-sm">Loading…</div>
			) : items.length === 0 ? (
				<div className="text-muted-foreground rounded-lg border border-dashed p-8 text-center text-sm">
					No pending IEN signatures. When your notary starts a QuickSign session and it is your
					turn, it will appear here.
				</div>
			) : (
				items.map(item => (
					<Card key={`${item.appointmentId}:${item.documentFileId}:${item.signerRole}`}>
						<CardContent className="space-y-3 py-4">
							<div className="flex items-start justify-between gap-3">
								<div className="min-w-0">
									<p className="text-sm font-semibold">{item.documentTitle}</p>
									<p className="text-muted-foreground text-xs">
										{item.enpName} · {roleLabel(item.signerRole)}
									</p>
								</div>
								<Badge variant={item.canSignNow ? "default" : "secondary"} className="shrink-0">
									{item.canSignNow ? "Your turn" : "Waiting"}
								</Badge>
							</div>
							<p className="text-muted-foreground text-xs">
								{format(parseISO(item.scheduledAt), "MMM d, yyyy · h:mm a")}
							</p>
							<p className="text-muted-foreground text-xs leading-snug">
								{item.canSignNow
									? "Open the signing page to complete your signature on this document."
									: "Another signer must finish first. Check back here when it is your turn."}
							</p>
							{item.canSignNow ? (
								<Link
									href={buildIenSignHref(item)}
									className={cn(buttonVariants({ size: "sm" }), "inline-flex")}
								>
									Continue signing
								</Link>
							) : (
								<Button type="button" size="sm" variant="outline" disabled>
									Continue signing
								</Button>
							)}
						</CardContent>
					</Card>
				))
			)}
		</div>
	)
}
