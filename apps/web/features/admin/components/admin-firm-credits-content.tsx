"use client"

import * as React from "react"
import { toast } from "sonner"

import type { FirmCreditTopUpRequest, FirmWalletLedgerEntry, SubOrg } from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { Skeleton } from "@/core/components/ui/skeleton"
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/core/components/ui/table"
import { Textarea } from "@/core/components/ui/textarea"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { useAdminSubOrgsQuery } from "@/features/admin/api/admin.hooks"
import {
	useAdminFirmCreditTopUpRequestsQuery,
	useAdminFirmCreditsLedgerQuery,
	useAdminFirmCreditsQuery,
	useCancelFirmCreditsTopUpRequestMutation,
	useConfirmFirmCreditTopUpPaymentMutation,
	useEnsureFirmCreditsMutation,
	useFirmCreditTopUpPaymentReturnFromAltPayNet,
	useFirmCreditsMineQuery,
	useFirmCreditsMyLedgerQuery,
	useFirmCreditsMyTopUpRequestsQuery,
	useQuoteFirmCreditTopUpMutation,
	useRejectFirmCreditTopUpMutation,
	useRequestFirmCreditsTopUpMutation,
	useSubmitFirmCreditsTopUpPaymentMutation,
	useTopUpFirmCreditsMutation,
} from "@/features/admin/api/firm-credits.hooks"
import { FirmCreditTopUpPaymentPanel } from "@/features/admin/components/firm-credit-top-up-payment-panel"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"

function formatWhen(value: string | null | undefined): string {
	if (!value) return "—"
	return new Date(value).toLocaleString()
}

function formatPhp(amount: number | null | undefined): string {
	if (amount == null) return "—"
	return `₱${amount.toLocaleString()}`
}

function statusLabel(status: FirmCreditTopUpRequest["status"]): string {
	switch (status) {
		case "pending_quote":
			return "Awaiting price"
		case "awaiting_payment":
			return "Awaiting payment"
		case "payment_submitted":
			return "Payment submitted"
		case "completed":
			return "Completed"
		case "rejected":
			return "Rejected"
		case "cancelled":
			return "Cancelled"
		default:
			return status
	}
}

function entryLabel(entry: FirmWalletLedgerEntry): string {
	switch (entry.entryType) {
		case "top_up":
			return "Top-up"
		case "appointment_debit":
			return "Appointment completed"
		case "adjustment":
			return "Adjustment"
		default:
			return entry.entryType
	}
}

function CreditsBalanceCard({
	available,
	perAppointment,
	appointmentsRemaining,
	lowBalance,
	orgName,
}: {
	available: number
	perAppointment: number
	appointmentsRemaining: number
	lowBalance: boolean
	orgName?: string | null
}) {
	return (
		<Card className="border-primary/20">
			<CardHeader className="pb-2">
				<CardDescription>
					{orgName ? `${orgName} · platform credits` : "Platform credits"}
				</CardDescription>
				<CardTitle className="font-inter flex flex-wrap items-baseline gap-2 text-3xl tracking-tight">
					{available.toLocaleString()}
					<span className="text-muted-foreground text-sm font-normal">credits</span>
					{lowBalance ? <Badge variant="destructive">Low balance</Badge> : null}
				</CardTitle>
			</CardHeader>
			<CardContent className="text-muted-foreground space-y-1 text-sm">
				<p>
					≈ <span className="text-foreground font-medium">{appointmentsRemaining}</span> completed
					appointments remaining ({perAppointment} credit each)
				</p>
				<p>Gorriceta covers the platform fee; clients still pay the notarial fee to the ENP.</p>
			</CardContent>
		</Card>
	)
}

function LedgerTable({ items, loading }: { items: FirmWalletLedgerEntry[]; loading: boolean }) {
	if (loading) {
		return (
			<div className="space-y-2">
				<Skeleton className="h-10 w-full" />
				<Skeleton className="h-10 w-full" />
				<Skeleton className="h-10 w-full" />
			</div>
		)
	}

	if (items.length === 0) {
		return <p className="text-muted-foreground text-sm">No credit movements yet.</p>
	}

	return (
		<Table>
			<TableHeader>
				<TableRow>
					<TableHead>When</TableHead>
					<TableHead>Type</TableHead>
					<TableHead className="text-right">Credits</TableHead>
					<TableHead className="text-right">Balance after</TableHead>
				</TableRow>
			</TableHeader>
			<TableBody>
				{items.map(row => (
					<TableRow key={row.id}>
						<TableCell className="text-sm whitespace-nowrap">{formatWhen(row.createdAt)}</TableCell>
						<TableCell className="text-sm">{entryLabel(row)}</TableCell>
						<TableCell className="text-right font-medium tabular-nums">
							{row.amountCredits > 0 ? `+${row.amountCredits}` : row.amountCredits}
						</TableCell>
						<TableCell className="text-right tabular-nums">{row.balanceAfterCredits}</TableCell>
					</TableRow>
				))}
			</TableBody>
		</Table>
	)
}

function FirmSelfServeCredits() {
	const mineQ = useFirmCreditsMineQuery()
	const ledgerQ = useFirmCreditsMyLedgerQuery(50)
	const requestsQ = useFirmCreditsMyTopUpRequestsQuery(50)
	const requestTopUp = useRequestFirmCreditsTopUpMutation()
	const submitPayment = useSubmitFirmCreditsTopUpPaymentMutation()
	const cancelRequest = useCancelFirmCreditsTopUpRequestMutation()

	const [open, setOpen] = React.useState(false)
	const [credits, setCredits] = React.useState("100")
	const [note, setNote] = React.useState("")
	const [payOpen, setPayOpen] = React.useState(false)
	const [payRequest, setPayRequest] = React.useState<FirmCreditTopUpRequest | null>(null)
	const [paymentReference, setPaymentReference] = React.useState("")
	const [checkoutOpen, setCheckoutOpen] = React.useState(false)
	const [checkoutRequestId, setCheckoutRequestId] = React.useState<string | null>(null)

	useFirmCreditTopUpPaymentReturnFromAltPayNet(requestId => {
		setCheckoutRequestId(requestId)
		setCheckoutOpen(true)
	})

	const mine = mineQ.data
	const wallet = mine?.wallet ?? null
	const items = ledgerQ.data?.items ?? []
	const requests = requestsQ.data?.items ?? []

	async function submitRequest() {
		const amount = Math.floor(Number(credits))
		if (!Number.isFinite(amount) || amount <= 0) {
			toast.error("Enter a positive credit amount")
			return
		}
		try {
			await requestTopUp.mutateAsync({
				credits: amount,
				note: note.trim() || undefined,
			})
			toast.success("Request sent to Quanby. They will set the price next.")
			setOpen(false)
			setNote("")
		} catch (e) {
			toast.error(getOrpcMutationErrorMessage(e) ?? "Could not submit top-up request")
		}
	}

	async function onSubmitPaymentRef() {
		if (!payRequest) return
		const ref = paymentReference.trim()
		if (!ref) {
			toast.error("Enter a payment reference")
			return
		}
		try {
			await submitPayment.mutateAsync({
				requestId: payRequest.id,
				paymentReference: ref,
			})
			toast.success("Payment submitted. Quanby will confirm and apply credits.")
			setPayOpen(false)
			setPayRequest(null)
			setPaymentReference("")
		} catch (e) {
			toast.error(getOrpcMutationErrorMessage(e) ?? "Could not submit payment")
		}
	}

	if (mineQ.isLoading) {
		return <Skeleton className="h-40 w-full" />
	}

	if (!wallet || !mine?.subOrgId) {
		return (
			<Card>
				<CardHeader>
					<CardTitle>Platform credits</CardTitle>
					<CardDescription>
						No firm credit wallet is linked to your organization yet. Ask Quanby ops to enable
						enterprise billing for your firm sub-org.
					</CardDescription>
				</CardHeader>
			</Card>
		)
	}

	return (
		<div className="space-y-6">
			<div className="flex flex-wrap items-start justify-between gap-3">
				<CreditsBalanceCard
					available={wallet.availableCredits}
					perAppointment={wallet.creditsPerAppointment}
					appointmentsRemaining={mine.appointmentsRemaining}
					lowBalance={mine.lowBalance}
					orgName={mine.subOrgName}
				/>
				<Button type="button" onClick={() => setOpen(true)}>
					Request top-up
				</Button>
			</div>

			<Card>
				<CardHeader>
					<CardTitle className="text-base">Top-up requests</CardTitle>
					<CardDescription>
						Quanby sets the PHP price, then you pay online (AltPayNet) or with a payment reference.
						Credits appear after payment is confirmed.
					</CardDescription>
				</CardHeader>
				<CardContent>
					{requestsQ.isLoading ? (
						<Skeleton className="h-24 w-full" />
					) : requests.length === 0 ? (
						<p className="text-muted-foreground text-sm">No top-up requests yet.</p>
					) : (
						<Table>
							<TableHeader>
								<TableRow>
									<TableHead>When</TableHead>
									<TableHead>Credits</TableHead>
									<TableHead>Price</TableHead>
									<TableHead>Status</TableHead>
									<TableHead className="text-right">Actions</TableHead>
								</TableRow>
							</TableHeader>
							<TableBody>
								{requests.map(row => (
									<TableRow key={row.id}>
										<TableCell className="text-sm whitespace-nowrap">
											{formatWhen(row.createdAt)}
										</TableCell>
										<TableCell className="tabular-nums">
											{(row.quotedCredits ?? row.requestedCredits).toLocaleString()}
										</TableCell>
										<TableCell className="tabular-nums">{formatPhp(row.amountPhp)}</TableCell>
										<TableCell>
											<Badge variant="secondary">{statusLabel(row.status)}</Badge>
										</TableCell>
										<TableCell className="space-x-2 text-right">
											{row.status === "awaiting_payment" || row.status === "payment_submitted" ? (
												<>
													<Button
														type="button"
														size="sm"
														onClick={() => {
															setCheckoutRequestId(row.id)
															setCheckoutOpen(true)
														}}
													>
														Pay online
													</Button>
													<Button
														type="button"
														size="sm"
														variant="outline"
														onClick={() => {
															setPayRequest(row)
															setPaymentReference(row.paymentReference ?? "")
															setPayOpen(true)
														}}
													>
														Submit reference
													</Button>
												</>
											) : null}
											{row.status === "pending_quote" || row.status === "awaiting_payment" ? (
												<Button
													type="button"
													size="sm"
													variant="ghost"
													onClick={() =>
														void cancelRequest.mutateAsync(row.id).then(
															() => toast.success("Request cancelled"),
															e =>
																toast.error(
																	getOrpcMutationErrorMessage(e) ?? "Could not cancel"
																)
														)
													}
													disabled={cancelRequest.isPending}
												>
													Cancel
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

			<Card>
				<CardHeader>
					<CardTitle className="text-base">Usage ledger</CardTitle>
					<CardDescription>Top-ups and per-appointment platform credit debits.</CardDescription>
				</CardHeader>
				<CardContent>
					<LedgerTable items={items} loading={ledgerQ.isLoading} />
				</CardContent>
			</Card>

			<Dialog open={open} onOpenChange={setOpen}>
				<DialogContent>
					<DialogHeader>
						<DialogTitle>Request credit top-up</DialogTitle>
						<DialogDescription>
							Quanby superadmin will set the PHP price. After you pay, credits are applied to this
							wallet.
						</DialogDescription>
					</DialogHeader>
					<div className="space-y-3 py-2">
						<div className="space-y-1.5">
							<Label htmlFor="firm-topup-credits">Credits requested</Label>
							<Input
								id="firm-topup-credits"
								type="number"
								min={1}
								value={credits}
								onChange={e => setCredits(e.target.value)}
							/>
						</div>
						<div className="space-y-1.5">
							<Label htmlFor="firm-topup-note">Note (optional)</Label>
							<Textarea
								id="firm-topup-note"
								value={note}
								onChange={e => setNote(e.target.value)}
								placeholder="PO number, billing contact, etc."
								rows={3}
							/>
						</div>
					</div>
					<DialogFooter>
						<Button type="button" variant="outline" onClick={() => setOpen(false)}>
							Cancel
						</Button>
						<Button
							type="button"
							onClick={() => void submitRequest()}
							disabled={requestTopUp.isPending}
						>
							{requestTopUp.isPending ? "Sending…" : "Submit request"}
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>

			<Dialog
				open={checkoutOpen}
				onOpenChange={openState => {
					setCheckoutOpen(openState)
					if (!openState) setCheckoutRequestId(null)
				}}
			>
				<DialogContent className="sm:max-w-md">
					<DialogHeader>
						<DialogTitle>Pay for platform credits</DialogTitle>
						<DialogDescription>
							Choose an AltPayNet payment method. Status updates automatically after checkout.
						</DialogDescription>
					</DialogHeader>
					{checkoutRequestId ? (
						<FirmCreditTopUpPaymentPanel
							requestId={checkoutRequestId}
							onPaid={() => {
								toast.success("Payment complete. Credits applied.")
								void requestsQ.refetch()
								void mineQ.refetch()
								void ledgerQ.refetch()
							}}
						/>
					) : null}
				</DialogContent>
			</Dialog>

			<Dialog open={payOpen} onOpenChange={setPayOpen}>
				<DialogContent>
					<DialogHeader>
						<DialogTitle>Submit payment reference</DialogTitle>
						<DialogDescription>
							{payRequest
								? `Pay ${formatPhp(payRequest.amountPhp)} for ${(payRequest.quotedCredits ?? payRequest.requestedCredits).toLocaleString()} credits, then enter your bank/transfer reference.`
								: "Enter your payment reference."}
						</DialogDescription>
					</DialogHeader>
					<div className="space-y-1.5 py-2">
						<Label htmlFor="firm-pay-ref">Payment reference</Label>
						<Input
							id="firm-pay-ref"
							value={paymentReference}
							onChange={e => setPaymentReference(e.target.value)}
							placeholder="Bank ref / deposit slip no."
						/>
					</div>
					<DialogFooter>
						<Button type="button" variant="outline" onClick={() => setPayOpen(false)}>
							Cancel
						</Button>
						<Button
							type="button"
							onClick={() => void onSubmitPaymentRef()}
							disabled={submitPayment.isPending}
						>
							{submitPayment.isPending ? "Sending…" : "Submit"}
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>
		</div>
	)
}

function PlatformAdminFirmCredits() {
	const subOrgsQ = useAdminSubOrgsQuery()
	const orgs = ((subOrgsQ.data ?? []) as SubOrg[]).filter(o => o.kind === "firm")
	const [subOrgId, setSubOrgId] = React.useState<string>("")
	const selectedId = subOrgId || orgs[0]?.id || null

	React.useEffect(() => {
		if (!subOrgId && orgs[0]?.id) setSubOrgId(orgs[0].id)
	}, [orgs, subOrgId])

	const walletQ = useAdminFirmCreditsQuery(selectedId)
	const ledgerQ = useAdminFirmCreditsLedgerQuery(selectedId, 50)
	const requestsQ = useAdminFirmCreditTopUpRequestsQuery("open")
	const ensure = useEnsureFirmCreditsMutation()
	const topUp = useTopUpFirmCreditsMutation()
	const quote = useQuoteFirmCreditTopUpMutation()
	const confirmPay = useConfirmFirmCreditTopUpPaymentMutation()
	const reject = useRejectFirmCreditTopUpMutation()

	const [topUpOpen, setTopUpOpen] = React.useState(false)
	const [credits, setCredits] = React.useState("100")
	const [note, setNote] = React.useState("")

	const [quoteOpen, setQuoteOpen] = React.useState(false)
	const [quoteRequest, setQuoteRequest] = React.useState<FirmCreditTopUpRequest | null>(null)
	const [amountPhp, setAmountPhp] = React.useState("")
	const [quotedCredits, setQuotedCredits] = React.useState("")
	const [quoteNote, setQuoteNote] = React.useState("")

	const [rejectOpen, setRejectOpen] = React.useState(false)
	const [rejectRequest, setRejectRequest] = React.useState<FirmCreditTopUpRequest | null>(null)
	const [rejectReason, setRejectReason] = React.useState("")

	const wallet = walletQ.data
	const selectedOrg = orgs.find(o => o.id === selectedId)
	const per = wallet?.creditsPerAppointment ?? 1
	const available = wallet?.availableCredits ?? 0
	const remaining = wallet ? Math.max(0, Math.floor(available / per)) : 0
	const openRequests = requestsQ.data?.items ?? []

	async function onEnsure() {
		if (!selectedId) return
		try {
			await ensure.mutateAsync(selectedId)
			toast.success("Firm credit wallet ready")
		} catch (e) {
			toast.error(getOrpcMutationErrorMessage(e) ?? "Could not create wallet")
		}
	}

	async function onTopUp() {
		if (!selectedId) return
		const amount = Math.floor(Number(credits))
		if (!Number.isFinite(amount) || amount <= 0) {
			toast.error("Enter a positive credit amount")
			return
		}
		try {
			await topUp.mutateAsync({
				subOrgId: selectedId,
				credits: amount,
				note: note.trim() || undefined,
			})
			toast.success(`Added ${amount.toLocaleString()} credits`)
			setTopUpOpen(false)
			setNote("")
		} catch (e) {
			toast.error(getOrpcMutationErrorMessage(e) ?? "Top-up failed")
		}
	}

	function openQuote(row: FirmCreditTopUpRequest) {
		setQuoteRequest(row)
		setAmountPhp(row.amountPhp != null ? String(row.amountPhp) : "")
		setQuotedCredits(String(row.quotedCredits ?? row.requestedCredits))
		setQuoteNote(row.note ?? "")
		setQuoteOpen(true)
	}

	async function onQuote() {
		if (!quoteRequest) return
		const php = Math.floor(Number(amountPhp))
		const creditAmt = Math.floor(Number(quotedCredits))
		if (!Number.isFinite(php) || php <= 0) {
			toast.error("Enter a positive PHP price")
			return
		}
		if (!Number.isFinite(creditAmt) || creditAmt <= 0) {
			toast.error("Enter a positive credit amount")
			return
		}
		try {
			await quote.mutateAsync({
				requestId: quoteRequest.id,
				amountPhp: php,
				quotedCredits: creditAmt,
				note: quoteNote.trim() || undefined,
			})
			toast.success("Price set. Firm can pay now.")
			setQuoteOpen(false)
			setQuoteRequest(null)
		} catch (e) {
			toast.error(getOrpcMutationErrorMessage(e) ?? "Could not set price")
		}
	}

	async function onConfirm(row: FirmCreditTopUpRequest) {
		try {
			await confirmPay.mutateAsync(row.id)
			toast.success("Payment confirmed. Credits applied.")
		} catch (e) {
			toast.error(getOrpcMutationErrorMessage(e) ?? "Could not confirm payment")
		}
	}

	async function onReject() {
		if (!rejectRequest) return
		const reason = rejectReason.trim()
		if (!reason) {
			toast.error("Enter a rejection reason")
			return
		}
		try {
			await reject.mutateAsync({ requestId: rejectRequest.id, reason })
			toast.success("Request rejected")
			setRejectOpen(false)
			setRejectRequest(null)
			setRejectReason("")
		} catch (e) {
			toast.error(getOrpcMutationErrorMessage(e) ?? "Could not reject")
		}
	}

	return (
		<div className="space-y-6">
			<Card>
				<CardHeader>
					<CardTitle className="text-base">Top-up requests</CardTitle>
					<CardDescription>
						Set the PHP price for firm requests. After the firm pays (online or with a payment
						reference), confirm to apply credits.
					</CardDescription>
				</CardHeader>
				<CardContent>
					{requestsQ.isLoading ? (
						<Skeleton className="h-24 w-full" />
					) : requestsQ.isError ? (
						<p className="text-destructive text-sm">
							Could not load top-up requests.{" "}
							{getOrpcMutationErrorMessage(requestsQ.error) ?? "Refresh and try again."}
						</p>
					) : openRequests.length === 0 ? (
						<p className="text-muted-foreground text-sm">No open top-up requests.</p>
					) : (
						<Table>
							<TableHeader>
								<TableRow>
									<TableHead>When</TableHead>
									<TableHead>Firm</TableHead>
									<TableHead>Requester</TableHead>
									<TableHead>Credits</TableHead>
									<TableHead>Price</TableHead>
									<TableHead>Status</TableHead>
									<TableHead className="text-right">Actions</TableHead>
								</TableRow>
							</TableHeader>
							<TableBody>
								{openRequests.map(row => (
									<TableRow key={row.id}>
										<TableCell className="text-sm whitespace-nowrap">
											{formatWhen(row.createdAt)}
										</TableCell>
										<TableCell className="text-sm">{row.subOrgName ?? row.subOrgId}</TableCell>
										<TableCell className="text-sm">
											{row.requestedByName ?? row.requestedByEmail ?? "—"}
										</TableCell>
										<TableCell className="tabular-nums">
											{(row.quotedCredits ?? row.requestedCredits).toLocaleString()}
										</TableCell>
										<TableCell className="text-sm">
											<div className="tabular-nums">{formatPhp(row.amountPhp)}</div>
											{row.paymentReference ? (
												<div className="text-muted-foreground text-xs">
													Ref: {row.paymentReference}
												</div>
											) : null}
										</TableCell>
										<TableCell>
											<Badge variant="secondary">{statusLabel(row.status)}</Badge>
										</TableCell>
										<TableCell className="space-x-2 text-right">
											{row.status === "pending_quote" || row.status === "awaiting_payment" ? (
												<Button type="button" size="sm" onClick={() => openQuote(row)}>
													{row.status === "pending_quote" ? "Set price" : "Edit price"}
												</Button>
											) : null}
											{row.status === "awaiting_payment" ||
											row.status === "payment_submitted" ? (
												<Button
													type="button"
													size="sm"
													onClick={() => void onConfirm(row)}
													disabled={confirmPay.isPending}
												>
													Confirm paid
												</Button>
											) : null}
											<Button
												type="button"
												size="sm"
												variant="ghost"
												onClick={() => {
													setRejectRequest(row)
													setRejectReason("")
													setRejectOpen(true)
												}}
											>
												Reject
											</Button>
										</TableCell>
									</TableRow>
								))}
							</TableBody>
						</Table>
					)}
				</CardContent>
			</Card>

			<Card>
				<CardHeader>
					<CardTitle className="text-base">Firm organization</CardTitle>
					<CardDescription>
						Select the Gorriceta firm. When an ENP who is a Gorriceta member finishes a REN/IEN
						appointment, this wallet loses 1 credit (not per document). Keep ENPs on this firm via
						Sub-organizations → DC members.
					</CardDescription>
				</CardHeader>
				<CardContent className="flex flex-wrap items-end gap-3">
					<div className="min-w-[16rem] flex-1 space-y-1.5">
						<Label htmlFor="firm-credits-org">Firm sub-org</Label>
						<select
							id="firm-credits-org"
							className="border-input bg-background h-9 w-full rounded-md border px-3 text-sm"
							value={selectedId ?? ""}
							onChange={e => setSubOrgId(e.target.value)}
							disabled={subOrgsQ.isLoading || orgs.length === 0}
						>
							{orgs.length === 0 ? <option value="">No firm sub-orgs</option> : null}
							{orgs.map(o => (
								<option key={o.id} value={o.id}>
									{o.name}
								</option>
							))}
						</select>
					</div>
					{selectedId && !wallet ? (
						<Button type="button" onClick={() => void onEnsure()} disabled={ensure.isPending}>
							{ensure.isPending ? "Creating…" : "Enable wallet"}
						</Button>
					) : null}
					{selectedId && wallet ? (
						<Button type="button" variant="outline" onClick={() => setTopUpOpen(true)}>
							Manual top-up
						</Button>
					) : null}
				</CardContent>
			</Card>

			{walletQ.isLoading ? <Skeleton className="h-40 w-full" /> : null}

			{wallet ? (
				<>
					<CreditsBalanceCard
						available={available}
						perAppointment={per}
						appointmentsRemaining={remaining}
						lowBalance={available < per}
						orgName={selectedOrg?.name}
					/>
					<Card>
						<CardHeader>
							<CardTitle className="text-base">Usage ledger</CardTitle>
						</CardHeader>
						<CardContent>
							<LedgerTable items={ledgerQ.data?.items ?? []} loading={ledgerQ.isLoading} />
						</CardContent>
					</Card>
				</>
			) : selectedId && !walletQ.isLoading ? (
				<p className="text-muted-foreground text-sm">
					This firm has no credit wallet yet. Click <strong>Enable wallet</strong>, then top up.
				</p>
			) : null}

			<Dialog open={topUpOpen} onOpenChange={setTopUpOpen}>
				<DialogContent>
					<DialogHeader>
						<DialogTitle>Manual top-up</DialogTitle>
						<DialogDescription>
							Bypass the request flow only when credits should be applied immediately (e.g.
							already settled offline outside this queue).
						</DialogDescription>
					</DialogHeader>
					<div className="space-y-3 py-2">
						<div className="space-y-1.5">
							<Label htmlFor="admin-topup-credits">Credits to add</Label>
							<Input
								id="admin-topup-credits"
								type="number"
								min={1}
								value={credits}
								onChange={e => setCredits(e.target.value)}
							/>
						</div>
						<div className="space-y-1.5">
							<Label htmlFor="admin-topup-note">Note (optional)</Label>
							<Textarea
								id="admin-topup-note"
								value={note}
								onChange={e => setNote(e.target.value)}
								rows={3}
							/>
						</div>
					</div>
					<DialogFooter>
						<Button type="button" variant="outline" onClick={() => setTopUpOpen(false)}>
							Cancel
						</Button>
						<Button type="button" onClick={() => void onTopUp()} disabled={topUp.isPending}>
							{topUp.isPending ? "Saving…" : "Apply top-up"}
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>

			<Dialog open={quoteOpen} onOpenChange={setQuoteOpen}>
				<DialogContent>
					<DialogHeader>
						<DialogTitle>Set top-up price</DialogTitle>
						<DialogDescription>
							{quoteRequest
								? `${quoteRequest.subOrgName ?? "Firm"} requested ${quoteRequest.requestedCredits.toLocaleString()} credits.`
								: "Set the commercial PHP price."}
						</DialogDescription>
					</DialogHeader>
					<div className="space-y-3 py-2">
						<div className="space-y-1.5">
							<Label htmlFor="quote-amount">Price (PHP)</Label>
							<Input
								id="quote-amount"
								type="number"
								min={1}
								value={amountPhp}
								onChange={e => setAmountPhp(e.target.value)}
							/>
						</div>
						<div className="space-y-1.5">
							<Label htmlFor="quote-credits">Credits after payment</Label>
							<Input
								id="quote-credits"
								type="number"
								min={1}
								value={quotedCredits}
								onChange={e => setQuotedCredits(e.target.value)}
							/>
						</div>
						<div className="space-y-1.5">
							<Label htmlFor="quote-note">Note (optional)</Label>
							<Textarea
								id="quote-note"
								value={quoteNote}
								onChange={e => setQuoteNote(e.target.value)}
								rows={2}
							/>
						</div>
					</div>
					<DialogFooter>
						<Button type="button" variant="outline" onClick={() => setQuoteOpen(false)}>
							Cancel
						</Button>
						<Button type="button" onClick={() => void onQuote()} disabled={quote.isPending}>
							{quote.isPending ? "Saving…" : "Send price to firm"}
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>

			<Dialog open={rejectOpen} onOpenChange={setRejectOpen}>
				<DialogContent>
					<DialogHeader>
						<DialogTitle>Reject top-up request</DialogTitle>
						<DialogDescription>The firm will see this request as rejected.</DialogDescription>
					</DialogHeader>
					<div className="space-y-1.5 py-2">
						<Label htmlFor="reject-reason">Reason</Label>
						<Textarea
							id="reject-reason"
							value={rejectReason}
							onChange={e => setRejectReason(e.target.value)}
							rows={3}
						/>
					</div>
					<DialogFooter>
						<Button type="button" variant="outline" onClick={() => setRejectOpen(false)}>
							Cancel
						</Button>
						<Button type="button" onClick={() => void onReject()} disabled={reject.isPending}>
							{reject.isPending ? "Rejecting…" : "Reject"}
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>
		</div>
	)
}

export function AdminFirmCreditsContent() {
	const profileQ = useAuthProfileMeQuery()
	const role = profileQ.data?.role

	if (profileQ.isLoading) {
		return <Skeleton className="h-40 w-full" />
	}

	if (role === "sub_org_admin" || role === "admin") {
		return <FirmSelfServeCredits />
	}

	return <PlatformAdminFirmCredits />
}
