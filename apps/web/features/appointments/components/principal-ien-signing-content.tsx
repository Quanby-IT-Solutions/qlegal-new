"use client"

import * as React from "react"

import type { ListPendingPrincipalIenQuicksignResponse } from "@repo/contracts"

import { useIsMobile } from "@/core/hooks/use-mobile"
import { cn } from "@/core/lib/utils"
import { usePendingPrincipalIenQuicksignQuery } from "@/features/appointments/api/appointments.hooks"
import { env } from "@/env"

import {
	getClientAppointmentsListClassName,
	readClientAppointmentsLayout,
	resolveCardLayout,
	writeClientAppointmentsLayout,
	type ClientAppointmentsLayout,
} from "../lib/client-appointments-layout"
import { ClientAppointmentsLayoutToggle } from "./client-appointments-layout-toggle"
import { PrincipalIenSigningCard } from "./principal-ien-signing-card"

export function PrincipalIenSigningContent() {
	const isMobile = useIsMobile()
	const [layout, setLayout] = React.useState<ClientAppointmentsLayout>("list")
	const [layoutReady, setLayoutReady] = React.useState(false)
	React.useEffect(() => {
		setLayout(readClientAppointmentsLayout())
		setLayoutReady(true)
	}, [])

	const cardLayout = isMobile ? "list" : resolveCardLayout(layout)
	const listQ = usePendingPrincipalIenQuicksignQuery()
	const items = (listQ.data as ListPendingPrincipalIenQuicksignResponse | undefined)?.items ?? []

	function handleLayoutChange(next: ClientAppointmentsLayout) {
		setLayout(next)
		writeClientAppointmentsLayout(next)
	}

	return (
		<div className="w-full space-y-6">
			<div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
				<p className="text-muted-foreground max-w-3xl text-sm leading-relaxed">
					Resume in-person QuickSign and hybrid office (IEN) signing when it is your turn. Remote
					(REN) parties on hybrid acts join the video meeting instead. You can leave and return later
					— your progress is saved on the server.
				</p>
				{layoutReady ? (
					<div className="hidden sm:block">
						<ClientAppointmentsLayoutToggle layout={layout} onChange={handleLayoutChange} />
					</div>
				) : null}
			</div>

			{listQ.isError ? (
				<p className="text-destructive text-sm">
					Could not load signing sessions. Is the API running at {env.NEXT_PUBLIC_API_BASE_URL}?
				</p>
			) : null}

			{listQ.isLoading || !layoutReady ? (
				<div className="text-muted-foreground text-sm">Loading…</div>
			) : items.length === 0 ? (
				<div className="text-muted-foreground rounded-xl border border-dashed p-10 text-center text-sm">
					No pending IEN signatures. When your notary starts a QuickSign session and it is your
					turn, it will appear here.
				</div>
			) : (
				<div className={getClientAppointmentsListClassName(cardLayout)}>
					{items.map(item => (
						<div
							key={`${item.appointmentId}:${item.documentFileId}:${item.signerRole}`}
							className={cn(
								"bg-card overflow-hidden rounded-xl border shadow-xs",
								cardLayout === "grid" && "h-full"
							)}
						>
							<PrincipalIenSigningCard item={item} layout={cardLayout} />
						</div>
					))}
				</div>
			)}
		</div>
	)
}
