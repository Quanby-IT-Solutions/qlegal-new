"use client"

import type { ListPendingPrincipalIenQuicksignResponse } from "@repo/contracts"

import { cn } from "@/core/lib/utils"
import { usePendingPrincipalIenQuicksignQuery } from "@/features/appointments/api/appointments.hooks"
import { env } from "@/env"

import {
	getClientAppointmentsListClassName,
	type ClientAppointmentsLayout,
} from "../lib/client-appointments-layout"
import { PrincipalIenSigningCard } from "./principal-ien-signing-card"

export function PrincipalIenSigningContent({
	layout = "list",
}: {
	layout?: ClientAppointmentsLayout
}) {
	const listQ = usePendingPrincipalIenQuicksignQuery()
	const items = (listQ.data as ListPendingPrincipalIenQuicksignResponse | undefined)?.items ?? []

	return (
		<div className="w-full space-y-6">
			<p className="text-muted-foreground max-w-3xl text-sm leading-relaxed">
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
				<div className="text-muted-foreground rounded-xl border border-dashed p-10 text-center text-sm">
					No pending IEN signatures. When your notary starts a QuickSign session and it is your
					turn, it will appear here.
				</div>
			) : (
				<div className={getClientAppointmentsListClassName(layout)}>
					{items.map(item => (
						<div
							key={`${item.appointmentId}:${item.documentFileId}:${item.signerRole}`}
							className={cn(
								"bg-card overflow-hidden rounded-xl border shadow-xs",
								layout === "grid" && "h-full"
							)}
						>
							<PrincipalIenSigningCard item={item} layout={layout} />
						</div>
					))}
				</div>
			)}
		</div>
	)
}
