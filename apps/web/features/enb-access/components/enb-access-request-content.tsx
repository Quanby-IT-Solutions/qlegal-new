"use client"

import * as React from "react"

import type { EnbAccessRequest, UserProfile } from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/core/components/ui/table"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import { EnbGrantedViewDialog } from "@/features/enb-compliance/components/enb-granted-view-dialog"

import { useEnbAccessMyRequestsQuery } from "../api/enb-access.hooks"
import { EnbAccessRequestDialog } from "./enb-access-request-dialog"

function outcomeBadge(outcome: EnbAccessRequest["outcome"]) {
	if (outcome === "granted") return <Badge className="text-[10px]">Granted</Badge>
	if (outcome === "refused")
		return (
			<Badge variant="destructive" className="text-[10px]">
				Refused
			</Badge>
		)
	return (
		<Badge variant="outline" className="text-[10px]">
			Pending
		</Badge>
	)
}

/** ENA surface: submit ENB inspect/copy requests to an ENP and view outcomes. */
export function EnbAccessRequestContent() {
	const profileQ = useAuthProfileMeQuery()
	const profile = profileQ.data as UserProfile | undefined
	const myRequestsQ = useEnbAccessMyRequestsQuery(!profileQ.isPending)

	const [viewRequest, setViewRequest] = React.useState<EnbAccessRequest | null>(null)
	const [showRequestForm, setShowRequestForm] = React.useState(false)

	const virtualRequests = React.useMemo(() => {
		const rows = Array.isArray(myRequestsQ.data) ? myRequestsQ.data : []
		return rows.filter(r => !r.certifiedTrueCopy)
	}, [myRequestsQ.data])

	if (profileQ.isPending) {
		return <p className="text-muted-foreground text-sm">Loading…</p>
	}

	return (
		<div className="mx-auto w-full max-w-5xl space-y-6">
			<EnbGrantedViewDialog
				request={viewRequest}
				open={Boolean(viewRequest)}
				onOpenChange={open => {
					if (!open) setViewRequest(null)
				}}
			/>

			<EnbAccessRequestDialog
				open={showRequestForm}
				onOpenChange={setShowRequestForm}
				profile={profile}
			/>

			<div className="bg-muted/40 rounded-lg border px-4 py-3 text-sm">
				<p className="text-muted-foreground">
					As Electronic Notary Administrator, request inspection of an ENP&apos;s Electronic
					Notarial Book. The ENP grants or refuses each request. Certified true copy requests remain
					with principals on Signed.
				</p>
			</div>

			<div className="flex flex-wrap items-center justify-between gap-3">
				<div>
					<h2 className="text-base font-semibold">Your ENB access requests</h2>
					<p className="text-muted-foreground text-xs">Requests you submitted to notaries</p>
				</div>
				<Button type="button" size="sm" onClick={() => setShowRequestForm(true)}>
					Request inspection
				</Button>
			</div>

			<Card>
				<CardHeader>
					<CardTitle className="text-base">Request history</CardTitle>
				</CardHeader>
				<CardContent>
					{myRequestsQ.isLoading ? (
						<p className="text-muted-foreground text-sm">Loading your requests…</p>
					) : virtualRequests.length === 0 ? (
						<p className="text-muted-foreground text-sm">
							No inspect requests yet. Submit one to an ENP to get started.
						</p>
					) : (
						<Table>
							<TableHeader>
								<TableRow>
									<TableHead>Date</TableHead>
									<TableHead>Mode</TableHead>
									<TableHead>Type</TableHead>
									<TableHead>Entry</TableHead>
									<TableHead>Outcome</TableHead>
									<TableHead className="text-right">Action</TableHead>
								</TableRow>
							</TableHeader>
							<TableBody>
								{virtualRequests.map(row => (
									<TableRow key={row.id}>
										<TableCell className="text-xs">
											{new Date(row.requestedAt).toLocaleDateString()}
										</TableCell>
										<TableCell className="text-xs capitalize">
											{row.requestMode === "physical" ? "Physical" : "Virtual"}
										</TableCell>
										<TableCell className="text-xs capitalize">{row.requestType}</TableCell>
										<TableCell className="font-mono text-xs">
											{row.entryNumber ?? row.bookNo ?? "—"}
										</TableCell>
										<TableCell>{outcomeBadge(row.outcome)}</TableCell>
										<TableCell className="text-right">
											{row.outcome === "granted" ? (
												<Button
													type="button"
													size="sm"
													variant="outline"
													onClick={() => setViewRequest(row)}
												>
													View ENB
												</Button>
											) : row.outcome === "refused" && row.refusalReason ? (
												<span className="text-muted-foreground text-xs">{row.refusalReason}</span>
											) : (
												<span className="text-muted-foreground text-xs">Awaiting ENP</span>
											)}
										</TableCell>
									</TableRow>
								))}
							</TableBody>
						</Table>
					)}
				</CardContent>
			</Card>
		</div>
	)
}
