"use client"

import * as React from "react"
import { usePathname } from "next/navigation"
import { toast } from "sonner"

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
import { subscribeQlegalEvent } from "@/services/ws/ws-client"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import { isProfileKycVerified } from "@/features/kyc/lib/profile-kyc-gate"

import {
	useEnbAccessMyRequestsQuery,
	useEnbAccessPaymentReturnFromAltPayNet,
} from "../api/enb-access.hooks"
import { EnbAccessPaymentDialog } from "./enb-access-payment-dialog"
import { EnbAccessRequestDialog } from "./enb-access-request-dialog"
import { EnbGrantedViewDialog } from "./enb-granted-view-dialog"

function outcomeBadge(outcome: EnbAccessRequest["outcome"]) {
	if (outcome === "granted") return <Badge className="text-[0.625rem]">Granted</Badge>
	if (outcome === "refused")
		return (
			<Badge variant="destructive" className="text-[0.625rem]">
				Refused
			</Badge>
		)
	return (
		<Badge variant="outline" className="text-[0.625rem]">
			Pending
		</Badge>
	)
}

export function EnbAccessRequestContent() {
	const profileQ = useAuthProfileMeQuery()
	const profile = profileQ.data as UserProfile | undefined
	const kycVerified = isProfileKycVerified(profile?.identityStatus)
	const isClient = profile?.role === "client"

	const pathname = usePathname()
	const paymentReturnPath = pathname.startsWith("/admin/") ? "/admin/enb-access" : "/enb-access"
	const paymentCompleteToastedRef = React.useRef<string | null>(null)
	const myRequestsQ = useEnbAccessMyRequestsQuery(!profileQ.isPending)

	const refetchMyRequests = React.useCallback(() => {
		void myRequestsQ.refetch()
	}, [myRequestsQ])

	React.useEffect(() => {
		const off = subscribeQlegalEvent("enb-access:payment-updated", refetchMyRequests)
		return () => off()
	}, [refetchMyRequests])

	const [viewRequest, setViewRequest] = React.useState<EnbAccessRequest | null>(null)
	const [showRequestForm, setShowRequestForm] = React.useState(false)
	const [payTarget, setPayTarget] = React.useState<EnbAccessRequest | null>(null)
	const [paymentOpen, setPaymentOpen] = React.useState(false)

	const myRequests = React.useMemo(
		() => (Array.isArray(myRequestsQ.data) ? (myRequestsQ.data as EnbAccessRequest[]) : []),
		[myRequestsQ.data]
	)
	const virtualRequests = myRequests.filter(r => !r.certifiedTrueCopy)

	const { returnRequestId } = useEnbAccessPaymentReturnFromAltPayNet(undefined, paymentReturnPath)

	function openPaymentFor(row: EnbAccessRequest) {
		setPayTarget(row)
		setPaymentOpen(true)
	}

	React.useEffect(() => {
		if (!returnRequestId) return
		const match = virtualRequests.find(row => row.id === returnRequestId)
		if (!match) return
		if (match.ctcPaymentStatus === "succeeded") {
			setPaymentOpen(false)
			setPayTarget(null)
			if (paymentCompleteToastedRef.current !== returnRequestId) {
				paymentCompleteToastedRef.current = returnRequestId
				toast.success("Payment complete.")
			}
			return
		}
		setPayTarget(match)
		setPaymentOpen(true)
	}, [returnRequestId, virtualRequests])

	React.useEffect(() => {
		if (!pathname.includes("/enb-access")) return
		void myRequestsQ.refetch()
		// Refetch when navigating back to ENB Access (in-app module switch).
		// eslint-disable-next-line react-hooks/exhaustive-deps -- pathname-only
	}, [pathname])

	const handlePaymentComplete = React.useCallback(() => {
		setPaymentOpen(false)
		setPayTarget(null)
	}, [])

	React.useEffect(() => {
		if (!payTarget) return
		const fresh = virtualRequests.find(row => row.id === payTarget.id)
		if (fresh?.ctcPaymentStatus === "succeeded") {
			setPaymentOpen(false)
			setPayTarget(null)
		}
	}, [payTarget, virtualRequests])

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
				kycVerified={kycVerified}
				isClient={isClient}
			/>

			<div className="bg-muted/40 rounded-lg border px-4 py-3 text-sm">
				<p className="text-muted-foreground">
					{pathname.startsWith("/admin/") ? (
						<>
							As Electronic Notary Administrator, you may virtually or physically request to inspect
							or copy entries in an Electronic Notarial Book. The assigned notary reviews and grants
							or refuses each request.
						</>
					) : (
						<>
							Under ENB Rule (c), you may virtually or physically request to inspect or copy entries
							in an Electronic Notarial Book. Your notary reviews and grants or refuses each
							request. Certified true copy requests from Signed documents are handled separately on
							your notary&apos;s registry.
						</>
					)}
				</p>
			</div>

			{isClient && !kycVerified ? (
				<p className="text-destructive text-sm" role="alert">
					Complete identity verification on your Profile before submitting an ENB access request.
				</p>
			) : null}

			<Card>
				<CardHeader>
					<CardTitle className="text-base">Your ENB access requests</CardTitle>
				</CardHeader>
				<CardContent>
					{myRequestsQ.isLoading ? (
						<p className="text-muted-foreground text-sm">Loading your requests…</p>
					) : virtualRequests.length === 0 ? (
						<p className="text-muted-foreground text-sm">
							No virtual inspect or copy requests yet.
						</p>
					) : (
						<Table>
							<TableHeader>
								<TableRow>
									<TableHead>Date</TableHead>
									<TableHead>Mode</TableHead>
									<TableHead>Type</TableHead>
									<TableHead>Entry</TableHead>
									<TableHead>Payment</TableHead>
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
										<TableCell className="text-xs">
											{row.requesterPaymentMethod === "online" ? (
												row.ctcPaymentStatus === "succeeded" ? (
													<span className="text-emerald-600">Paid</span>
												) : returnRequestId === row.id ? (
													<span className="text-muted-foreground">Confirming…</span>
												) : (
													<Button size="sm" onClick={() => openPaymentFor(row)}>
														Pay now
													</Button>
												)
											) : (
												<span className="text-muted-foreground">Cash</span>
											)}
										</TableCell>
										<TableCell>
											<div className="space-y-1">
												{outcomeBadge(row.outcome)}
												{row.outcome === "refused" && row.refusalReason ? (
													<p className="text-muted-foreground text-[0.625rem] leading-snug">
														{row.refusalReason}
													</p>
												) : null}
											</div>
										</TableCell>
										<TableCell className="text-right">
											{row.outcome === "granted" &&
											(row.requesterPaymentMethod !== "online" ||
												row.ctcPaymentStatus === "succeeded") ? (
												<Button
													type="button"
													variant="secondary"
													size="sm"
													className="h-7 text-xs"
													onClick={() => setViewRequest(row)}
												>
													View entries
												</Button>
											) : row.outcome === "pending" ? (
												<span className="text-muted-foreground text-[0.625rem]">
													Awaiting notary
												</span>
											) : (
												<span className="text-muted-foreground text-[0.625rem]">—</span>
											)}
										</TableCell>
									</TableRow>
								))}
							</TableBody>
						</Table>
					)}
				</CardContent>
			</Card>

			<Button
				type="button"
				disabled={isClient && !kycVerified}
				onClick={() => setShowRequestForm(true)}
			>
				Request inspect access
			</Button>

			<EnbAccessPaymentDialog
				request={payTarget}
				open={paymentOpen}
				onOpenChange={open => {
					setPaymentOpen(open)
					if (!open) setPayTarget(null)
				}}
				onPaid={handlePaymentComplete}
			/>
		</div>
	)
}
