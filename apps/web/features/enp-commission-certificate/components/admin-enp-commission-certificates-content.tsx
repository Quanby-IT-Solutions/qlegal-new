"use client"

import * as React from "react"
import { toast } from "sonner"

import type {
	AdminEnpCommissionCertificate,
	AdminListEnpCommissionCertificatesInput,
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
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import {
	Pagination,
	PaginationContent,
	PaginationItem,
	PaginationNext,
	PaginationPrevious,
} from "@/core/components/ui/pagination"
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
	useAdminEnpCommissionCertificatesQuery,
	useApproveEnpCommissionCertificateMutation,
	useRejectEnpCommissionCertificateMutation,
} from "@/features/enp-commission-certificate/api/enp-commission-certificate.hooks"

type StatusFilter = AdminListEnpCommissionCertificatesInput["status"]

const STATUS_BADGE: Record<
	AdminEnpCommissionCertificate["status"],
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

export function AdminEnpCommissionCertificatesContent() {
	const [filter, setFilter] = React.useState<StatusFilter>("pending")
	const [searchInput, setSearchInput] = React.useState("")
	const [search, setSearch] = React.useState<string | undefined>()
	const [page, setPage] = React.useState(1)
	const [rejecting, setRejecting] = React.useState<AdminEnpCommissionCertificate | null>(null)
	const [reason, setReason] = React.useState("")

	React.useEffect(() => {
		const timer = window.setTimeout(() => {
			const trimmed = searchInput.trim()
			setSearch(trimmed.length >= 2 ? trimmed : undefined)
			setPage(1)
		}, 250)
		return () => window.clearTimeout(timer)
	}, [searchInput])

	const listQ = useAdminEnpCommissionCertificatesQuery({
		status: filter,
		search,
		page,
		pageSize: 10,
	})
	const approve = useApproveEnpCommissionCertificateMutation()
	const reject = useRejectEnpCommissionCertificateMutation()

	const view = (fileObjectId: string | null) => {
		if (!fileObjectId) return
		void openCommissionApplicationFile(fileObjectId).catch((e: unknown) =>
			toast.error(e instanceof Error ? e.message : "Could not open certificate")
		)
	}

	const onApprove = (row: AdminEnpCommissionCertificate) => {
		if (
			!window.confirm(
				`Approve ${row.fullName}? They will skip the certification course and become an ENP immediately.`
			)
		) {
			return
		}
		approve.mutate(
			{ userId: row.userId },
			{
				onSuccess: () => toast.success(`${row.fullName} is now an ENP`),
				onError: e => toast.error(getOrpcMutationErrorMessage(e, "Could not approve certificate")),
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
					toast.success("Certificate rejected")
					setRejecting(null)
					setReason("")
				},
				onError: e => toast.error(getOrpcMutationErrorMessage(e, "Could not reject certificate")),
			}
		)
	}

	const rows = listQ.data?.items ?? []
	const total = listQ.data?.total ?? 0
	const totalPages = Math.max(1, Math.ceil(total / 10))
	const busy = approve.isPending || reject.isPending

	React.useEffect(() => {
		// Only clamp after we have a real total. While the next page is loading,
		// `total` can briefly look like 0 and would otherwise snap back to page 1.
		if (!listQ.isFetched || listQ.isPlaceholderData) return
		if (page > totalPages) setPage(totalPages)
	}, [page, totalPages, listQ.isFetched, listQ.isPlaceholderData])

	return (
		<Card>
			<CardHeader>
				<div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
					<div className="space-y-1.5">
						<CardTitle>Commission certificates</CardTitle>
						<CardDescription>
							Review the commission certificate for every ENP. An approved certificate is required
							for ENP status and notarization; ENPs without one can be identified in the All tab.
						</CardDescription>
					</div>
					<Tabs
						value={filter}
						onValueChange={value => {
							setFilter(value as StatusFilter)
							setPage(1)
						}}
					>
						<TabsList>
							<TabsTrigger value="pending">Pending</TabsTrigger>
							<TabsTrigger value="approved">Approved</TabsTrigger>
							<TabsTrigger value="rejected">Rejected</TabsTrigger>
							<TabsTrigger value="all">All ENPs</TabsTrigger>
						</TabsList>
					</Tabs>
				</div>
				<div className="max-w-md">
					<Input
						value={searchInput}
						onChange={event => setSearchInput(event.target.value)}
						placeholder="Search by name, email, or phone"
						aria-label="Search commission certificates"
					/>
					<p className="text-muted-foreground mt-1 text-xs">Search starts after 2 characters.</p>
				</div>
			</CardHeader>
			<CardContent>
				{listQ.isPending ? (
					<p className="text-muted-foreground text-sm">Loading certificates…</p>
				) : listQ.isError ? (
					<p className="text-destructive text-sm">
						{listQ.error instanceof Error ? listQ.error.message : "Could not load certificates"}
					</p>
				) : rows.length === 0 ? (
					<p className="text-muted-foreground text-sm">No certificates in this list.</p>
				) : (
					<Table>
						<TableHeader>
							<TableRow>
								<TableHead>ENP</TableHead>
								<TableHead>Status</TableHead>
								<TableHead>Submitted</TableHead>
								<TableHead>Reviewed</TableHead>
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
									</TableCell>
									<TableCell className="text-muted-foreground text-sm">
										{formatDate(row.reviewedAt)}
										{row.reviewedByEmail ? (
											<div className="text-xs">by {row.reviewedByEmail}</div>
										) : null}
									</TableCell>
									<TableCell>
										<div className="flex justify-end gap-2">
											<Button
												size="sm"
												variant="outline"
												disabled={!row.fileObjectId}
												onClick={() => view(row.fileObjectId)}
											>
												View
											</Button>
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
				{totalPages > 1 ? (
					<div className="mt-4 flex flex-col items-center gap-2 border-t pt-4 sm:flex-row sm:justify-between">
						<p className="text-muted-foreground text-xs">
							Page {page} of {totalPages} · {total.toLocaleString("en-PH")} certificates
						</p>
						<Pagination className="mx-0 w-auto">
							<PaginationContent>
								<PaginationItem>
									<PaginationPrevious
										href="#"
										text="Previous"
										className={
											page <= 1 || listQ.isFetching ? "pointer-events-none opacity-50" : undefined
										}
										onClick={event => {
											event.preventDefault()
											if (page > 1 && !listQ.isFetching) setPage(page - 1)
										}}
									/>
								</PaginationItem>
								<PaginationItem>
									<PaginationNext
										href="#"
										text="Next"
										className={
											page >= totalPages || listQ.isFetching
												? "pointer-events-none opacity-50"
												: undefined
										}
										onClick={event => {
											event.preventDefault()
											if (page < totalPages && !listQ.isFetching) setPage(page + 1)
										}}
									/>
								</PaginationItem>
							</PaginationContent>
						</Pagination>
					</div>
				) : null}
			</CardContent>

			<Dialog
				open={rejecting !== null}
				onOpenChange={open => {
					if (!open) setRejecting(null)
				}}
			>
				<DialogContent>
					<DialogHeader>
						<DialogTitle>Reject certificate</DialogTitle>
						<DialogDescription>
							{rejecting?.fullName} will see this reason and can upload a corrected certificate.
						</DialogDescription>
					</DialogHeader>
					<div className="space-y-2">
						<Label htmlFor="reject-reason">Reason</Label>
						<Textarea
							id="reject-reason"
							value={reason}
							maxLength={500}
							placeholder="e.g. Certificate is blurry or expired"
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
