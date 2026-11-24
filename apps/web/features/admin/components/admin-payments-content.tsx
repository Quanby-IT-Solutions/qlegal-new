"use client"

import * as React from "react"
import { Csv01Icon, Loading03Icon, Pdf01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import type { PaymentIntent, PaymentRefundRequest } from "@repo/contracts"

import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "@/core/components/ui/alert-dialog"
import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
import {
	Dialog,
	DialogContent,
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
import {
	useAdminPaymentsQuery,
	useAdminRefundRequestsQuery,
	useApproveRefundRequestMutation,
	useMarkPaymentPaidMutation,
	useRecordExternalQuotePaymentProofMutation,
	useRefundPaymentMutation,
	useRejectRefundRequestMutation,
} from "@/features/admin/api/admin.hooks"
import {
	downloadAdminPaymentsCsv,
	downloadAdminPaymentsPdf,
} from "@/features/admin/lib/export-admin-payments"
import { showRefundOutcomeToast } from "@/features/admin/lib/refund-outcome-toast"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"

const STATUS_BADGE: Record<string, "default" | "secondary" | "destructive"> = {
	succeeded: "default",
	pending: "secondary",
	processing: "secondary",
	failed: "destructive",
	refunded: "secondary",
	cancelled: "secondary",
}

const PAYMENT_RECORDS_PAGE_SIZE = 10

function formatDateTime(value: string | null | undefined): string {
	if (!value) return "—"
	return new Date(value).toLocaleString("en-PH", {
		year: "numeric",
		month: "numeric",
		day: "numeric",
		hour: "numeric",
		minute: "2-digit",
	})
}

function formatPhp(amount: number, currency = "PHP"): string {
	return `${currency} ${amount.toLocaleString("en-PH")}`
}

function payerLabel(p: PaymentIntent): { primary: string; secondary: string | null } {
	const name = p.userName?.trim()
	const email = p.userEmail?.trim()
	if (name) return { primary: name, secondary: email || null }
	if (email) return { primary: email, secondary: null }
	return { primary: p.userId, secondary: null }
}

export function AdminPaymentsContent() {
	const paymentsQ = useAdminPaymentsQuery()
	const refundRequestsQ = useAdminRefundRequestsQuery("pending_approval")
	const approveRefund = useApproveRefundRequestMutation()
	const rejectRefund = useRejectRefundRequestMutation()
	const refundPayment = useRefundPaymentMutation()
	const markPaid = useMarkPaymentPaidMutation()
	const recordExternalProof = useRecordExternalQuotePaymentProofMutation()
	const profileQ = useAuthProfileMeQuery()
	const isSuperAdmin = profileQ.data?.role === "super_admin"

	const payments = (paymentsQ.data ?? []) as PaymentIntent[]
	const refundRequests = (refundRequestsQ.data ?? []) as PaymentRefundRequest[]

	const [markPaidTarget, setMarkPaidTarget] = React.useState<PaymentIntent | null>(null)
	const [externalProofTarget, setExternalProofTarget] = React.useState<PaymentIntent | null>(null)
	const [externalProofReference, setExternalProofReference] = React.useState("")
	const [externalProofNote, setExternalProofNote] = React.useState("")
	const [refundTarget, setRefundTarget] = React.useState<PaymentIntent | null>(null)
	const [refundReason, setRefundReason] = React.useState("")
	const [rejectTarget, setRejectTarget] = React.useState<PaymentRefundRequest | null>(null)
	const [rejectReason, setRejectReason] = React.useState("")
	const [paymentPage, setPaymentPage] = React.useState(0)
	const [exporting, setExporting] = React.useState<"csv" | "pdf" | null>(null)

	const collected = payments
		.filter(p => p.status === "succeeded")
		.reduce((sum, p) => sum + p.amount, 0)
	const pending = payments
		.filter(p => p.status === "pending" || p.status === "processing")
		.reduce((sum, p) => sum + p.amount, 0)
	const refunded = payments
		.filter(p => p.status === "refunded")
		.reduce((sum, p) => sum + p.amount, 0)
	const paymentPageOffset = paymentPage * PAYMENT_RECORDS_PAGE_SIZE
	const visiblePayments = payments.slice(
		paymentPageOffset,
		paymentPageOffset + PAYMENT_RECORDS_PAGE_SIZE
	)
	const paymentRangeStart = payments.length > 0 ? paymentPageOffset + 1 : 0
	const paymentRangeEnd = Math.min(paymentPageOffset + visiblePayments.length, payments.length)

	React.useEffect(() => {
		if (payments.length === 0 || paymentPageOffset < payments.length) return
		setPaymentPage(Math.max(0, Math.ceil(payments.length / PAYMENT_RECORDS_PAGE_SIZE) - 1))
	}, [paymentPageOffset, payments.length])

	function handleExportCsv() {
		if (visiblePayments.length === 0) {
			toast.error("No loaded payments to export.")
			return
		}
		setExporting("csv")
		try {
			downloadAdminPaymentsCsv(visiblePayments, {
				scopeLabel: `Loaded page ${paymentPage + 1} (${visiblePayments.length} of ${payments.length} payments)`,
			})
			toast.success(
				`Exported ${visiblePayments.length} payment${visiblePayments.length === 1 ? "" : "s"} as CSV.`
			)
		} catch {
			toast.error("Could not generate CSV.")
		} finally {
			setExporting(null)
		}
	}

	async function handleExportPdf() {
		if (visiblePayments.length === 0) {
			toast.error("No loaded payments to export.")
			return
		}
		setExporting("pdf")
		try {
			await downloadAdminPaymentsPdf(visiblePayments, {
				scopeLabel: `Loaded page ${paymentPage + 1} (${visiblePayments.length} of ${payments.length} payments)`,
			})
			toast.success(
				`Exported ${visiblePayments.length} payment${visiblePayments.length === 1 ? "" : "s"} as PDF.`
			)
		} catch {
			toast.error("Could not generate PDF.")
		} finally {
			setExporting(null)
		}
	}

	return (
		<div className="min-w-0 space-y-6">
			<section className="bg-card grid overflow-hidden rounded-xl border sm:grid-cols-3">
				<div className="px-5 py-4">
					<p className="text-muted-foreground text-sm">Collected</p>
					<p className="mt-1 text-2xl font-semibold tracking-tight text-emerald-700 tabular-nums dark:text-emerald-400">
						{formatPhp(collected)}
					</p>
				</div>
				<div className="border-t px-5 py-4 sm:border-t-0 sm:border-l">
					<p className="text-muted-foreground text-sm">Pending</p>
					<p className="mt-1 text-2xl font-semibold tracking-tight text-amber-700 tabular-nums dark:text-amber-400">
						{formatPhp(pending)}
					</p>
				</div>
				<div className="border-t px-5 py-4 sm:border-t-0 sm:border-l">
					<p className="text-muted-foreground text-sm">Refunded</p>
					<p className="mt-1 text-2xl font-semibold tracking-tight tabular-nums">
						{formatPhp(refunded)}
					</p>
				</div>
			</section>

			<Card className="min-w-0">
				<CardHeader>
					<CardTitle>Refund Requests</CardTitle>
				</CardHeader>
				<CardContent className="min-w-0">
					{refundRequestsQ.isLoading ? (
						<p className="text-muted-foreground text-sm">Loading refund requests…</p>
					) : refundRequests.length === 0 ? (
						<p className="text-muted-foreground text-sm">No pending refund requests.</p>
					) : (
						<Table className="min-w-[40rem]">
							<TableHeader>
								<TableRow>
									<TableHead>Reason</TableHead>
									<TableHead>Amount</TableHead>
									<TableHead>Provider</TableHead>
									<TableHead>Requested</TableHead>
									<TableHead className="text-right">Actions</TableHead>
								</TableRow>
							</TableHeader>
							<TableBody>
								{refundRequests.map(request => (
									<TableRow key={request.id}>
										<TableCell className="max-w-xs text-sm">{request.reason}</TableCell>
										<TableCell className="text-sm">
											{formatPhp(
												request.amountPhp ?? request.paymentAmount,
												request.paymentCurrency
											)}
											{request.amountPhp !== null &&
											request.amountPhp !== undefined &&
											request.amountPhp < request.paymentAmount ? (
												<span className="text-muted-foreground ml-1 text-xs">
													of {request.paymentAmount.toLocaleString("en-PH")}
												</span>
											) : null}
										</TableCell>
										<TableCell className="text-sm capitalize">{request.paymentProvider}</TableCell>
										<TableCell className="text-muted-foreground text-sm">
											{formatDateTime(request.createdAt)}
										</TableCell>
										<TableCell className="space-x-2 text-right">
											<Button
												size="sm"
												disabled={approveRefund.isPending}
												onClick={() =>
													approveRefund.mutate(request.id, {
														onSuccess: result => {
															showRefundOutcomeToast(result)
														},
														onError: err => {
															toast.error(
																getOrpcMutationErrorMessage(err, "Could not approve refund request")
															)
														},
													})
												}
											>
												Approve
											</Button>
											<Button
												size="sm"
												variant="outline"
												onClick={() => {
													setRejectTarget(request)
													setRejectReason("")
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

			<Card className="min-w-0">
				<CardHeader className="flex min-w-0 flex-col gap-3 border-b sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
					<CardTitle>Payment Records</CardTitle>
					<div className="flex flex-wrap gap-2">
						<Button
							type="button"
							variant="outline"
							size="sm"
							disabled={exporting !== null || paymentsQ.isLoading || visiblePayments.length === 0}
							onClick={handleExportCsv}
							aria-label="Export loaded payments page as CSV"
						>
							{exporting === "csv" ? (
								<HugeiconsIcon
									icon={Loading03Icon}
									className="size-3.5 animate-spin"
									strokeWidth={2}
								/>
							) : (
								<HugeiconsIcon icon={Csv01Icon} className="size-3.5" strokeWidth={2} />
							)}
							Save as CSV
						</Button>
						<Button
							type="button"
							variant="outline"
							size="sm"
							disabled={exporting !== null || paymentsQ.isLoading || visiblePayments.length === 0}
							onClick={() => void handleExportPdf()}
							aria-label="Export loaded payments page as PDF"
						>
							{exporting === "pdf" ? (
								<HugeiconsIcon
									icon={Loading03Icon}
									className="size-3.5 animate-spin"
									strokeWidth={2}
								/>
							) : (
								<HugeiconsIcon icon={Pdf01Icon} className="size-3.5" strokeWidth={2} />
							)}
							Save as PDF
						</Button>
					</div>
				</CardHeader>
				<CardContent className="min-w-0">
					{paymentsQ.isLoading ? (
						<PaymentRecordsTableSkeleton />
					) : (
						<div className="min-w-0 space-y-4">
							<Table className="min-w-[56rem]">
								<TableHeader>
									<TableRow>
										<TableHead>User</TableHead>
										<TableHead>Description</TableHead>
										<TableHead>Amount</TableHead>
										<TableHead>Status</TableHead>
										<TableHead>Settlement</TableHead>
										<TableHead>Paid At</TableHead>
										<TableHead className="text-right">Actions</TableHead>
									</TableRow>
								</TableHeader>
								<TableBody>
									{visiblePayments.map(p => {
										const payer = payerLabel(p)
										return (
											<TableRow key={p.id}>
												<TableCell className="max-w-[14rem]">
													<p className="truncate text-sm font-medium">{payer.primary}</p>
													{payer.secondary ? (
														<p className="text-muted-foreground truncate text-xs">
															{payer.secondary}
														</p>
													) : null}
												</TableCell>
												<TableCell className="max-w-64 text-sm">
													<p className="text-muted-foreground truncate" title={p.description}>
														{p.description}
													</p>
												</TableCell>
												<TableCell className="text-sm tabular-nums">
													{formatPhp(p.amount, p.currency)}
												</TableCell>
												<TableCell>
													<div className="flex flex-wrap items-center gap-1">
														<Badge variant={STATUS_BADGE[p.status] ?? "secondary"}>
															{p.status}
														</Badge>
														{p.paidViaAdminOverride && (
															<span className="text-muted-foreground text-[0.625rem]">(admin)</span>
														)}
														{p.openRefundRequestStatus === "pending_approval" && (
															<Badge variant="secondary" className="text-[0.625rem]">
																refund pending
															</Badge>
														)}
														{p.openRefundRequestStatus === "processing" && (
															<Badge variant="secondary" className="text-[0.625rem]">
																refund processing
															</Badge>
														)}
													</div>
												</TableCell>
												<TableCell>
													{p.settlementStatus && p.settlementStatus !== "not_applicable" ? (
														<Badge
															variant={p.settlementStatus === "settled" ? "default" : "secondary"}
															className="text-[0.625rem] capitalize"
														>
															{p.settlementStatus}
														</Badge>
													) : (
														<span className="text-muted-foreground text-sm">—</span>
													)}
												</TableCell>
												<TableCell className="text-muted-foreground text-sm whitespace-nowrap">
													{formatDateTime(p.paidAt)}
												</TableCell>
												<TableCell className="text-right whitespace-nowrap">
													<div className="flex justify-end gap-2">
														{(p.status === "pending" || p.status === "failed") && (
															<Button
																variant="outline"
																size="sm"
																onClick={() => setMarkPaidTarget(p)}
															>
																Mark Paid
															</Button>
														)}
														{isSuperAdmin &&
														p.status === "pending" &&
														p.provider === "external" &&
														p.purpose === "meeting_session" ? (
															<Button
																variant="outline"
																size="sm"
																disabled={!p.appointmentId}
																onClick={() => {
																	if (!p.appointmentId) return
																	setExternalProofTarget(p)
																	setExternalProofReference("")
																	setExternalProofNote("")
																}}
															>
																Record proof received
															</Button>
														) : null}
														{p.status === "succeeded" &&
															p.provider === "tlpe" &&
															!p.paidViaAdminOverride &&
															!p.openRefundRequestStatus && (
																<Button
																	variant="outline"
																	size="sm"
																	onClick={() => {
																		setRefundTarget(p)
																		setRefundReason("")
																	}}
																>
																	Refund
																</Button>
															)}
													</div>
												</TableCell>
											</TableRow>
										)
									})}
								</TableBody>
							</Table>
							<div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
								<p className="text-muted-foreground text-xs">
									{payments.length > 0
										? `Showing ${paymentRangeStart}–${paymentRangeEnd} of ${payments.length}`
										: "No payment records"}
								</p>
								<div className="flex gap-2">
									<Button
										variant="outline"
										size="sm"
										disabled={paymentPage === 0}
										onClick={() => setPaymentPage(page => Math.max(0, page - 1))}
									>
										Previous
									</Button>
									<Button
										variant="outline"
										size="sm"
										disabled={paymentPageOffset + PAYMENT_RECORDS_PAGE_SIZE >= payments.length}
										onClick={() => setPaymentPage(page => page + 1)}
									>
										Next
									</Button>
								</div>
							</div>
						</div>
					)}
				</CardContent>
			</Card>

			<AlertDialog open={!!markPaidTarget} onOpenChange={open => !open && setMarkPaidTarget(null)}>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>Confirm Admin Override</AlertDialogTitle>
						<AlertDialogDescription>
							Mark <strong>{markPaidTarget?.description}</strong> as paid?
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel>Cancel</AlertDialogCancel>
						<AlertDialogAction
							disabled={markPaid.isPending}
							onClick={() => {
								if (markPaidTarget) {
									markPaid.mutate(markPaidTarget.id)
									setMarkPaidTarget(null)
								}
							}}
						>
							Confirm Mark Paid
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>

			<Dialog
				open={!!externalProofTarget}
				onOpenChange={open => {
					if (!open) {
						setExternalProofTarget(null)
						setExternalProofReference("")
						setExternalProofNote("")
					}
				}}
			>
				<DialogContent className="sm:max-w-lg">
					<DialogHeader>
						<DialogTitle>Record proof received outside the platform</DialogTitle>
						<p className="text-muted-foreground text-sm">
							This keeps the payment awaiting ENP confirmation. It does not mark the payment as
							paid.
						</p>
					</DialogHeader>
					<div className="space-y-4">
						<div className="space-y-2">
							<Label htmlFor="external-proof-reference">Payment reference</Label>
							<Input
								id="external-proof-reference"
								value={externalProofReference}
								onChange={event => setExternalProofReference(event.target.value)}
								placeholder="Reference number"
								maxLength={200}
							/>
						</div>
						<div className="space-y-2">
							<Label htmlFor="external-proof-note">Evidence note</Label>
							<Textarea
								id="external-proof-note"
								value={externalProofNote}
								onChange={event => setExternalProofNote(event.target.value)}
								placeholder="How was the payment proof received or verified?"
								maxLength={1000}
								rows={4}
							/>
						</div>
					</div>
					<DialogFooter>
						<Button variant="outline" onClick={() => setExternalProofTarget(null)}>
							Cancel
						</Button>
						<Button
							disabled={
								recordExternalProof.isPending ||
								externalProofReference.trim().length === 0 ||
								externalProofNote.trim().length < 3
							}
							onClick={() => {
								if (!externalProofTarget) return
								recordExternalProof.mutate(
									{
										appointmentId: externalProofTarget.appointmentId!,
										referenceNo: externalProofReference.trim(),
										reasonEvidenceNote: externalProofNote.trim(),
									},
									{
										onSuccess: () => {
											toast.success("Proof recorded; the ENP can now confirm the payment")
											setExternalProofTarget(null)
										},
										onError: error =>
											toast.error(getOrpcMutationErrorMessage(error, "Could not record the proof")),
									}
								)
							}}
						>
							{recordExternalProof.isPending ? "Recording…" : "Record proof received"}
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>

			<Dialog open={!!refundTarget} onOpenChange={open => !open && setRefundTarget(null)}>
				<DialogContent>
					<DialogHeader>
						<DialogTitle>Direct refund</DialogTitle>
					</DialogHeader>
					<div className="space-y-2">
						<p className="text-muted-foreground text-sm">{refundTarget?.description}</p>
						<Label htmlFor="refund-reason">Reason</Label>
						<Input
							id="refund-reason"
							value={refundReason}
							onChange={e => setRefundReason(e.target.value)}
							placeholder="Reason for refund"
						/>
					</div>
					<DialogFooter>
						<Button variant="outline" onClick={() => setRefundTarget(null)}>
							Cancel
						</Button>
						<Button
							disabled={refundReason.trim().length < 3 || refundPayment.isPending}
							onClick={() => {
								if (!refundTarget) return
								refundPayment.mutate(
									{ paymentIntentId: refundTarget.id, reason: refundReason.trim() },
									{
										onSuccess: result => {
											showRefundOutcomeToast(result)
											setRefundTarget(null)
										},
										onError: err => {
											toast.error(getOrpcMutationErrorMessage(err, "Could not process refund"))
										},
									}
								)
							}}
						>
							Refund via TLPE
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>

			<Dialog open={!!rejectTarget} onOpenChange={open => !open && setRejectTarget(null)}>
				<DialogContent>
					<DialogHeader>
						<DialogTitle>Reject refund request</DialogTitle>
					</DialogHeader>
					<div className="space-y-2">
						<Label htmlFor="reject-reason">Rejection reason</Label>
						<Input
							id="reject-reason"
							value={rejectReason}
							onChange={e => setRejectReason(e.target.value)}
							placeholder="Why is this refund request rejected?"
						/>
					</div>
					<DialogFooter>
						<Button variant="outline" onClick={() => setRejectTarget(null)}>
							Cancel
						</Button>
						<Button
							variant="destructive"
							disabled={rejectReason.trim().length < 3 || rejectRefund.isPending}
							onClick={() => {
								if (!rejectTarget) return
								rejectRefund.mutate(
									{ requestId: rejectTarget.id, reason: rejectReason.trim() },
									{
										onSuccess: () => {
											toast.success("Refund request rejected.")
											setRejectTarget(null)
										},
										onError: err => {
											toast.error(
												getOrpcMutationErrorMessage(err, "Could not reject refund request")
											)
										},
									}
								)
							}}
						>
							Reject request
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>
		</div>
	)
}

function PaymentRecordsTableSkeleton() {
	return (
		<Table>
			<TableHeader>
				<TableRow>
					<TableHead>User</TableHead>
					<TableHead>Description</TableHead>
					<TableHead>Amount</TableHead>
					<TableHead>Status</TableHead>
					<TableHead>Settlement</TableHead>
					<TableHead>Paid At</TableHead>
					<TableHead className="text-right">Actions</TableHead>
				</TableRow>
			</TableHeader>
			<TableBody>
				{Array.from({ length: 10 }).map((_, index) => (
					<TableRow key={index}>
						<TableCell>
							<Skeleton className="h-4 w-28 max-w-full" />
						</TableCell>
						<TableCell>
							<Skeleton className="h-4 w-48 max-w-full" />
						</TableCell>
						<TableCell>
							<Skeleton className="h-4 w-24 max-w-full" />
						</TableCell>
						<TableCell>
							<Skeleton className="h-5 w-20 rounded-full" />
						</TableCell>
						<TableCell>
							<Skeleton className="h-5 w-24 rounded-full" />
						</TableCell>
						<TableCell>
							<Skeleton className="h-4 w-24 max-w-full" />
						</TableCell>
						<TableCell>
							<div className="flex justify-end gap-2">
								<Skeleton className="h-8 w-20 rounded-md" />
								<Skeleton className="h-8 w-16 rounded-md" />
							</div>
						</TableCell>
					</TableRow>
				))}
			</TableBody>
		</Table>
	)
}
