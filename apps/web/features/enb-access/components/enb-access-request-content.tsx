"use client"

import * as React from "react"
import { toast } from "sonner"

import type {
	EnbAccessRequest,
	GrantedEnbScopedEntry,
	UserProfile,
} from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
import { Label } from "@/core/components/ui/label"
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/core/components/ui/select"
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/core/components/ui/table"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { useNotaryDirectoryQuery } from "@/features/appointments/api/appointments.hooks"
import {
	EnbSignaturePad,
	type EnbSignaturePadHandle,
} from "@/features/appointments/components/meeting/enb-signature-pad"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import { isProfileKycVerified } from "@/features/kyc/lib/profile-kyc-gate"
import { subscribeQlegalEvent } from "@/services/ws/ws-client"
import { usePathname } from "next/navigation"

import {
	useEnbAccessMyRequestsQuery,
	useEnbAccessPaymentReturnFromAltPayNet,
	useSubmitVirtualEnbAccessMutation,
	useViewGrantedEnbEntryMutation,
} from "../api/enb-access.hooks"
import {
	createDefaultEnbComplianceFormState,
	toEnbCompliancePayload,
	validateEnbComplianceFormState,
	type EnbComplianceFormState,
} from "../lib/enb-compliance-form"
import { EnbComplianceRequestFields } from "./enb-compliance-request-fields"
import { EnbAccessPaymentPanel } from "./enb-access-payment-panel"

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

function defaultRequesterName(profile: UserProfile | undefined): string {
	return profile?.name?.trim() ?? ""
}

function parseEntryRequested(raw: string): { bookNo: string; entryNumber?: string } | null {
	const trimmed = raw.trim()
	if (!trimmed) return null

	// Accept: "Book 12 / Entry 103", "12 / 103", "ENB-2026-01", "Book ENB-2026-01"
	const normalized = trimmed.replace(/\s+/g, " ")
	const pieces = normalized
		.split(/\/|,|\|/g)
		.map(p => p.trim())
		.filter(Boolean)

	const first = pieces[0] ?? ""
	const second = pieces[1] ?? ""

	const bookNo = first.replace(/^book\s+/i, "").trim()
	const entry = second.replace(/^entry\s+/i, "").trim()

	if (!bookNo) return null
	if (entry) return { bookNo, entryNumber: entry }
	return { bookNo }
}

export function EnbAccessRequestContent() {
	const profileQ = useAuthProfileMeQuery()
	const profile = profileQ.data as UserProfile | undefined
	const kycVerified = isProfileKycVerified(profile?.identityStatus)
	const isClient = profile?.role === "client"

	const pathname = usePathname()
	const directoryQ = useNotaryDirectoryQuery({})
	const { confirmingRequestId, clearConfirmingRequestId } = useEnbAccessPaymentReturnFromAltPayNet()
	const myRequestsQ = useEnbAccessMyRequestsQuery(!profileQ.isPending, Boolean(confirmingRequestId))
	const submitMutation = useSubmitVirtualEnbAccessMutation()
	const viewGrantedMutation = useViewGrantedEnbEntryMutation()

	const refetchMyRequests = React.useCallback(() => {
		void myRequestsQ.refetch()
	}, [myRequestsQ])

	React.useEffect(() => {
		const off = subscribeQlegalEvent("enb-access:payment-updated", refetchMyRequests)
		return () => off()
	}, [refetchMyRequests])

	const padRef = React.useRef<EnbSignaturePadHandle | null>(null)
	const [requestMode, setRequestMode] = React.useState<"physical" | "virtual">("virtual")
	const [enpUserId, setEnpUserId] = React.useState("")
	const [compliance, setCompliance] = React.useState<EnbComplianceFormState>(() =>
		createDefaultEnbComplianceFormState()
	)
	const [formError, setFormError] = React.useState<string | null>(null)

	React.useEffect(() => {
		if (!profile) return
		setCompliance(prev => ({
			...prev,
			requesterName: defaultRequesterName(profile),
		}))
	}, [profile])

	React.useEffect(() => {
		if (requestMode === "physical") {
			setCompliance(prev => ({ ...prev, paymentMethod: "cash" }))
		}
	}, [requestMode])

	const notaries = React.useMemo(() => directoryQ.data ?? [], [directoryQ.data])
	const selectedNotaryLabel = React.useMemo(() => {
		const match = notaries.find(n => n.id === enpUserId)
		if (!match) return ""
		const cityPart = match.city ? ` · ${match.city}` : ""
		return `${match.firstName} ${match.lastName}${cityPart}`.trim()
	}, [notaries, enpUserId])
	const myRequests = React.useMemo(
		() => (Array.isArray(myRequestsQ.data) ? myRequestsQ.data : []),
		[myRequestsQ.data]
	)
	const virtualRequests = myRequests.filter(r => !r.certifiedTrueCopy)
	const [payTarget, setPayTarget] = React.useState<EnbAccessRequest | null>(null)
	const [viewTarget, setViewTarget] = React.useState<GrantedEnbScopedEntry | null>(null)

	React.useEffect(() => {
		if (!pathname.includes("/enb-access")) return
		void myRequestsQ.refetch()
		// Refetch when navigating back to ENB Access (in-app module switch).
		// eslint-disable-next-line react-hooks/exhaustive-deps -- pathname-only
	}, [pathname])

	const paymentCompleteToastedRef = React.useRef<string | null>(null)
	const notifyPaymentComplete = React.useCallback(
		(requestId: string) => {
			if (paymentCompleteToastedRef.current === requestId) return
			paymentCompleteToastedRef.current = requestId
			clearConfirmingRequestId()
			toast.success("Payment complete.")
		},
		[clearConfirmingRequestId]
	)

	React.useEffect(() => {
		if (!confirmingRequestId) return
		const row = myRequests.find(r => r.id === confirmingRequestId && !r.certifiedTrueCopy)
		if (row?.ctcPaymentStatus === "succeeded") {
			notifyPaymentComplete(confirmingRequestId)
		}
	}, [confirmingRequestId, myRequests, notifyPaymentComplete])

	const handlePaymentComplete = React.useCallback(() => {
		setPayTarget(null)
		toast.success("Payment complete.")
	}, [])

	React.useEffect(() => {
		if (!payTarget) return
		const fresh = virtualRequests.find(row => row.id === payTarget.id)
		if (fresh?.ctcPaymentStatus === "succeeded") {
			setPayTarget(null)
		}
	}, [payTarget, virtualRequests])

	async function handleSubmit() {
		setFormError(null)
		if (!enpUserId.trim()) {
			setFormError("Select a notary (ENP).")
			return
		}

		const parsedEntry = parseEntryRequested(compliance.entryRequested)
		if (!parsedEntry) {
			setFormError("Entry requested is required (book no. with optional entry no.).")
			return
		}
		const complianceError = validateEnbComplianceFormState(compliance)
		if (complianceError) {
			setFormError(complianceError)
			return
		}
		const signatureImageData = padRef.current?.getSignatureDataUrl()
		if (!signatureImageData) {
			setFormError("Draw your e-signature in the pad above.")
			return
		}

		try {
			await submitMutation.mutateAsync({
				enpUserId: enpUserId.trim(),
				bookNo: parsedEntry.bookNo,
				entryNumber: parsedEntry.entryNumber,
				// ENB Access form (template) does not capture request type; default to inspect.
				requestType: "inspect",
				requestMode,
				requesterName: compliance.requesterName.trim(),
				requesterAddress: "—",
				lawfulPurpose: compliance.purposeOfRequest.trim(),
				enbCompliance: toEnbCompliancePayload(compliance),
				signatureImageData,
			})
			toast.success(
				requestMode === "virtual"
					? "Virtual ENB access request sent to the notary."
					: "Physical ENB access request sent to the notary."
			)
			setCompliance(() => ({
				...createDefaultEnbComplianceFormState(defaultRequesterName(profile)),
			}))
			padRef.current?.clear()
		} catch (e) {
			setFormError(getOrpcMutationErrorMessage(e, "Could not submit your request."))
		}
	}

	if (profileQ.isPending) {
		return <p className="text-muted-foreground text-sm">Loading…</p>
	}

	return (
		<div className="mx-auto w-full max-w-5xl space-y-6">
			<div className="bg-muted/40 rounded-lg border px-4 py-3 text-sm">
				<p className="text-muted-foreground">
					Under ENB Rule (c), you may{" "}
					<strong className="text-foreground font-medium">
						{requestMode === "virtual" ? "virtually request" : "physically request"}
					</strong>{" "}
					to inspect or copy entries in an Electronic Notarial Book
					{requestMode === "virtual"
						? " through the ENF. Your notary reviews and grants or refuses the request — the same workflow as appearing in person."
						: ". Submit this form before or when you appear in person; your notary will review and record the outcome."}
				</p>
			</div>

			{isClient && !kycVerified ? (
				<p className="text-destructive text-sm" role="alert">
					Complete identity verification on your Profile before submitting an ENB access request.
				</p>
			) : null}

			<Card>
				<CardHeader>
					<CardTitle className="text-base">Submit ENB access request</CardTitle>
				</CardHeader>
				<CardContent className="space-y-6">
					<div className="grid gap-5 md:grid-cols-2">
						<div className="space-y-2 md:col-span-2">
							<Label htmlFor="enb-request-mode">Request mode</Label>
							<Select
								value={requestMode}
								onValueChange={v => setRequestMode((v ?? "virtual") as "physical" | "virtual")}
							>
								<SelectTrigger id="enb-request-mode" className="w-full">
									<SelectValue />
								</SelectTrigger>
								<SelectContent>
									<SelectItem value="virtual">Virtually inspect or request</SelectItem>
									<SelectItem value="physical">Physically inspect or request</SelectItem>
								</SelectContent>
							</Select>
						</div>
						<div className="space-y-2 md:col-span-2">
							<Label htmlFor="enb-notary">Notary (ENP)</Label>
							<Select value={enpUserId} onValueChange={v => setEnpUserId(v ?? "")}>
								<SelectTrigger id="enb-notary" className="w-full">
									<span className="flex-1 text-left">
										{selectedNotaryLabel || "Select a notary"}
									</span>
								</SelectTrigger>
								<SelectContent>
									{notaries.map(n => (
										<SelectItem key={n.id} value={n.id}>
											{n.firstName} {n.lastName}
											{n.city ? ` · ${n.city}` : ""}
										</SelectItem>
									))}
								</SelectContent>
							</Select>
						</div>
					</div>

					<EnbComplianceRequestFields
						idPrefix="enb"
						values={compliance}
						onChange={patch => setCompliance(prev => ({ ...prev, ...patch }))}
						disabled={submitMutation.isPending || (isClient && !kycVerified)}
						lockPaymentToCash={requestMode === "physical"}
					/>

					<EnbSignaturePad
						ref={padRef}
						disabled={submitMutation.isPending || (isClient && !kycVerified)}
					/>

					{formError ? (
						<p className="text-destructive text-xs" role="alert">
							{formError}
						</p>
					) : null}

					<Button
						type="button"
						disabled={submitMutation.isPending || (isClient && !kycVerified)}
						onClick={() => void handleSubmit()}
					>
						{submitMutation.isPending
							? "Submitting…"
							: requestMode === "virtual"
								? "Submit virtual request"
								: "Submit physical request"}
					</Button>
				</CardContent>
			</Card>

			<Card>
				<CardHeader>
					<CardTitle className="text-base">Your ENB access requests</CardTitle>
				</CardHeader>
				<CardContent>
					{myRequestsQ.isLoading ? (
						<p className="text-muted-foreground text-sm">Loading your requests…</p>
					) : virtualRequests.length === 0 ? (
						<p className="text-muted-foreground text-sm">
							No virtual inspect or copy requests yet. Certified true copy requests from Signed
							documents appear on your notary&apos;s registry separately.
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
									<TableHead />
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
												) : confirmingRequestId === row.id ? (
													<span className="text-muted-foreground">Confirming…</span>
												) : (
													<Button
														size="sm"
														variant="secondary"
														onClick={() => setPayTarget(row)}
													>
														Pay
													</Button>
												)
											) : (
												<span className="text-muted-foreground">Cash</span>
											)}
										</TableCell>
										<TableCell>{outcomeBadge(row.outcome)}</TableCell>
										<TableCell>
											{row.outcome === "granted" &&
											(row.requesterPaymentMethod !== "online" ||
												row.ctcPaymentStatus === "succeeded") ? (
												<Button
													size="sm"
													variant="outline"
													disabled={viewGrantedMutation.isPending}
													onClick={() => {
														void viewGrantedMutation
															.mutateAsync(row.id)
															.then(setViewTarget)
															.catch(err =>
																toast.error(
																	getOrpcMutationErrorMessage(
																		err,
																		"Could not load granted entry"
																	)
																)
															)
													}}
												>
													View entry
												</Button>
											) : null}
										</TableCell>
									</TableRow>
								))}
							</TableBody>
						</Table>
					)}
				</CardContent>
			</Card>

			{payTarget ? (
				<Card>
					<CardHeader>
						<CardTitle className="text-base">Pay ENB access request</CardTitle>
					</CardHeader>
					<CardContent className="space-y-3">
						<EnbAccessPaymentPanel requestId={payTarget.id} onPaid={handlePaymentComplete} />
						<Button variant="outline" onClick={() => setPayTarget(null)}>
							Close
						</Button>
					</CardContent>
				</Card>
			) : null}

			{viewTarget ? (
				<Card>
					<CardHeader>
						<CardTitle className="text-base">Granted ENB entry access</CardTitle>
					</CardHeader>
					<CardContent className="space-y-3">
						<p className="text-muted-foreground text-xs">
							Scoped to your approved {viewTarget.requestType} request
							{viewTarget.bookNo ? ` · Book ${viewTarget.bookNo}` : ""}.
						</p>
						<div className="space-y-2">
							{viewTarget.entries.map(entry => (
								<div key={entry.registryActId} className="rounded-md border px-3 py-2 text-xs">
									<p className="font-mono font-medium">
										{entry.entryNumber ?? entry.registryActId}
										{entry.pageNo ? ` · p. ${entry.pageNo}` : ""}
									</p>
									<p className="font-medium">{entry.title}</p>
									<p className="text-muted-foreground capitalize">{entry.actType}</p>
									<p className="text-muted-foreground">
										{new Date(entry.executedAt).toLocaleString()}
									</p>
								</div>
							))}
						</div>
						<Button variant="outline" onClick={() => setViewTarget(null)}>
							Close
						</Button>
					</CardContent>
				</Card>
			) : null}
		</div>
	)
}
