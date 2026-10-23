"use client"

import * as React from "react"
import { toast } from "sonner"

import type {
	AdminLawyerVerification,
	AdminListLawyerVerificationsInput,
} from "@repo/contracts"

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
import { Label } from "@/core/components/ui/label"
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/core/components/ui/table"
import { Tabs, TabsList, TabsTrigger } from "@/core/components/ui/tabs"
import { Textarea } from "@/core/components/ui/textarea"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { openCommissionApplicationFile } from "@/features/enp-commission-application/lib/commission-application-file-actions"
import {
	useAdminLawyerVerificationsQuery,
	useApproveLawyerVerificationMutation,
	useRejectLawyerVerificationMutation,
} from "@/features/lawyer-verification/api/lawyer-verification.hooks"

type StatusFilter = AdminListLawyerVerificationsInput["status"]

const STATUS_BADGE: Record<
	AdminLawyerVerification["status"],
	{ label: string; variant: "default" | "secondary" | "destructive" | "outline" }
> = {
	none: { label: "None", variant: "outline" },
	pending: { label: "Pending", variant: "secondary" },
	approved: { label: "Approved", variant: "default" },
	rejected: { label: "Rejected", variant: "destructive" },
}

function formatDate(value: string | null): string {
	return value ? new Date(value).toLocaleString() : "—"
}

function DocLink({
	label,
	fileObjectId,
}: {
	label: string
	fileObjectId: string | null
}) {
	if (!fileObjectId) return <span className="text-muted-foreground text-xs">—</span>
	return (
		<Button
			size="sm"
			variant="ghost"
			className="h-6 px-1.5 text-xs"
			onClick={() => {
				void openCommissionApplicationFile(fileObjectId).catch((e: unknown) =>
					toast.error(e instanceof Error ? e.message : "Could not open document")
				)
			}}
		>
			{label}
		</Button>
	)
}

export function AdminLawyerVerificationsContent() {
	const [filter, setFilter] = React.useState<StatusFilter>("pending")
	const [rejecting, setRejecting] = React.useState<AdminLawyerVerification | null>(null)
	const [reason, setReason] = React.useState("")

	const listQ = useAdminLawyerVerificationsQuery(filter)
	const approve = useApproveLawyerVerificationMutation()
	const reject = useRejectLawyerVerificationMutation()

	const onApprove = (row: AdminLawyerVerification) => {
		if (
			!window.confirm(
				`Approve ${row.fullName} as a verified lawyer? They will be able to offer legal consultations.`
			)
		) {
			return
		}
		approve.mutate(
			{ userId: row.userId },
			{
				onSuccess: () => toast.success(`${row.fullName} is now a verified lawyer`),
				onError: e =>
					toast.error(getOrpcMutationErrorMessage(e, "Could not approve verification")),
			}
		)
	}

	const onConfirmReject = () => {
		if (!rejecting) return
		const trimmed = reason.trim()
		if (!trimmed) {
			toast.error("Add a reason so the applicant knows what to fix")
			return
		}
		reject.mutate(
			{ userId: rejecting.userId, reason: trimmed },
			{
				onSuccess: () => {
					toast.success("Verification rejected")
					setRejecting(null)
					setReason("")
				},
				onError: e =>
					toast.error(getOrpcMutationErrorMessage(e, "Could not reject verification")),
			}
		)
	}

	const rows = listQ.data ?? []
	const busy = approve.isPending || reject.isPending

	return (
		<Card>
			<CardHeader>
				<div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
					<div className="space-y-1.5">
						<CardTitle>Lawyer verifications</CardTitle>
						<CardDescription>
							Review uploaded IBP cards, MCLE certificates, and PTR receipts. Approving
							verifies the applicant as a lawyer.
						</CardDescription>
					</div>
					<Tabs value={filter} onValueChange={value => setFilter(value as StatusFilter)}>
						<TabsList>
							<TabsTrigger value="pending">Pending</TabsTrigger>
							<TabsTrigger value="approved">Approved</TabsTrigger>
							<TabsTrigger value="rejected">Rejected</TabsTrigger>
							<TabsTrigger value="all">All</TabsTrigger>
						</TabsList>
					</Tabs>
				</div>
			</CardHeader>
			<CardContent>
				{listQ.isPending ? (
					<p className="text-muted-foreground text-sm">Loading verifications…</p>
				) : listQ.isError ? (
					<p className="text-destructive text-sm">
						{listQ.error instanceof Error
							? listQ.error.message
							: "Could not load verifications"}
					</p>
				) : rows.length === 0 ? (
					<p className="text-muted-foreground text-sm">No verifications in this list.</p>
				) : (
					<Table>
						<TableHeader>
							<TableRow>
								<TableHead>Applicant</TableHead>
								<TableHead>Credentials</TableHead>
								<TableHead>Documents</TableHead>
								<TableHead>Status</TableHead>
								<TableHead>Submitted</TableHead>
								<TableHead className="text-right">Actions</TableHead>
							</TableRow>
						</TableHeader>
						<TableBody>
							{rows.map(row => (
								<TableRow key={row.userId}>
									<TableCell>
										<div className="font-medium">{row.fullName}</div>
										<div className="text-muted-foreground text-xs">{row.email}</div>
										{row.phone ? (
											<div className="text-muted-foreground text-xs">{row.phone}</div>
										) : null}
									</TableCell>
									<TableCell>
										<div className="space-y-0.5 text-xs">
											{row.rollNo ? <div>Roll: {row.rollNo}</div> : null}
											{row.ibpNo ? <div>IBP: {row.ibpNo}</div> : null}
											{row.mcleNo ? <div>MCLE: {row.mcleNo}</div> : null}
											{row.ptrNo ? <div>PTR: {row.ptrNo}</div> : null}
										</div>
									</TableCell>
									<TableCell>
										<div className="flex flex-col gap-0.5">
											<DocLink label="IBP Card" fileObjectId={row.ibpCardFileObjectId} />
											<DocLink label="MCLE Cert" fileObjectId={row.mcleCardFileObjectId} />
											<DocLink label="PTR Receipt" fileObjectId={row.ptrReceiptFileObjectId} />
										</div>
									</TableCell>
									<TableCell>
										<Badge variant={STATUS_BADGE[row.status].variant}>
											{STATUS_BADGE[row.status].label}
										</Badge>
										{row.status === "rejected" && row.rejectionReason ? (
											<div className="text-muted-foreground mt-1 max-w-56 text-xs">
												{row.rejectionReason}
											</div>
										) : null}
									</TableCell>
									<TableCell className="text-muted-foreground text-sm">
										{formatDate(row.submittedAt)}
										{row.reviewedAt ? (
											<div className="text-xs">
												Reviewed: {formatDate(row.reviewedAt)}
												{row.reviewedByEmail ? ` by ${row.reviewedByEmail}` : ""}
											</div>
										) : null}
									</TableCell>
									<TableCell>
										<div className="flex justify-end gap-2">
											{row.status === "pending" || row.status === "rejected" ? (
												<Button size="sm" disabled={busy} onClick={() => onApprove(row)}>
													Approve
												</Button>
											) : null}
											{row.status === "pending" ? (
												<Button
													size="sm"
													variant="destructive"
													disabled={busy}
													onClick={() => {
														setReason("")
														setRejecting(row)
													}}
												>
													Reject
												</Button>
											) : null}
										</div>
									</TableCell>
								</TableRow>
							))}
						</TableBody>
					</Table>
				)}
			</CardContent>

			<Dialog
				open={rejecting !== null}
				onOpenChange={open => {
					if (!open) setRejecting(null)
				}}
			>
				<DialogContent>
					<DialogHeader>
						<DialogTitle>Reject lawyer verification</DialogTitle>
						<DialogDescription>
							{rejecting?.fullName} will see this reason and can upload corrected documents.
						</DialogDescription>
					</DialogHeader>
					<div className="space-y-2">
						<Label htmlFor="reject-reason">Reason</Label>
						<Textarea
							id="reject-reason"
							value={reason}
							maxLength={500}
							placeholder="e.g. IBP card is expired or unreadable"
							onChange={e => setReason(e.target.value)}
						/>
					</div>
					<DialogFooter>
						<Button variant="outline" onClick={() => setRejecting(null)}>
							Cancel
						</Button>
						<Button variant="destructive" disabled={reject.isPending} onClick={onConfirmReject}>
							{reject.isPending ? "Rejecting…" : "Reject"}
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>
		</Card>
	)
}
