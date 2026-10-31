"use client"

import * as React from "react"
import { toast } from "sonner"

import { formatFeesCharged, type UserProfile } from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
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
import {
	useAdminEnpNotarialBookQuery,
	useAdminEnpNotarialBooksQuery,
} from "@/features/admin/api/admin-enp-notarial-books.hooks"
import { displayDocNo, type RegistryAct } from "@/features/registry/lib/fixtures"
import { mapApiRegistryActToRow } from "@/features/registry/lib/map-api-registry-act"
import {
	buildNotarialRegisterHtml,
	openNotarialRegisterPrintWindow,
} from "@/features/registry/lib/notarial-register-export"

function bookStatus(act: RegistryAct): string {
	if (act.completionStatus === "void") return "void"
	if (act.completionStatus === "completed") return "notarized"
	if (act.appointmentStatus === "cancelled") return "cancelled"
	if (act.completionStatus === "incomplete") return "not completed"
	return "notarized"
}

function formatFee(act: RegistryAct): string {
	return formatFeesCharged({
		feePhp: act.quotedFeePhp === undefined ? act.fee : act.quotedFeePhp,
		edstAmountPhp: act.edstAmountPhp,
		positiveFeeLabel: act.fee.toLocaleString("en-PH", { style: "currency", currency: "PHP" }),
	})
}

export function AdminEnpNotarialBooksContent() {
	const booksQ = useAdminEnpNotarialBooksQuery()
	const [enpUserId, setEnpUserId] = React.useState("")
	const bookQ = useAdminEnpNotarialBookQuery(enpUserId)

	const books = booksQ.data ?? []
	const rows = React.useMemo(() => {
		const acts = bookQ.data?.acts ?? []
		return acts.map(mapApiRegistryActToRow).sort((a, b) => a.registryNo.localeCompare(b.registryNo))
	}, [bookQ.data?.acts])

	const handleExport = React.useCallback(() => {
		const book = bookQ.data
		if (!book || rows.length === 0) return
		try {
			const html = buildNotarialRegisterHtml(rows, {
				profile: {
					name: book.profile.name,
					namePrefix: book.profile.namePrefix,
					rollNumber: book.profile.rollNumber,
					commissionNumber: book.profile.commissionNumber,
					rollDate: book.profile.rollDate,
					commissionExpiry: book.profile.commissionExpiry,
					officeAddress: book.profile.officeAddress,
				} as UserProfile,
				assetOrigin: window.location.origin,
				enpSignatureImageData: book.ledgerSignatureImageData,
				enfAccreditationNo: book.enfAccreditationNo ?? undefined,
			})
			openNotarialRegisterPrintWindow(html)
			if (!book.ledgerSignatureImageData) {
				toast.info("This ENP has no ledger signature on file. The certification box will be blank.")
			}
		} catch (error) {
			const message = error instanceof Error ? error.message : "Could not open the ledger"
			toast.error(message)
		}
	}, [bookQ.data, rows])

	return (
		<div className="space-y-4">
			<div className="flex flex-wrap items-end justify-between gap-3">
				<div className="grid w-full max-w-md gap-1.5">
					<label className="text-sm font-medium" htmlFor="enp-book-select">
						Electronic notary
					</label>
					<Select
						value={enpUserId || null}
						onValueChange={value => setEnpUserId(value ?? "")}
						disabled={booksQ.isLoading || books.length === 0}
					>
						<SelectTrigger id="enp-book-select" className="w-full">
							<SelectValue>
								{(value: string | null) => {
									const book = books.find(item => item.enpUserId === value)
									if (!book) {
										return booksQ.isLoading ? "Loading notaries…" : "Select an ENP"
									}
									return `${book.name}${book.commissionNumber ? ` · ${book.commissionNumber}` : ""} (${book.actCount})`
								}}
							</SelectValue>
						</SelectTrigger>
						<SelectContent>
							{books.map(book => (
								<SelectItem key={book.enpUserId} value={book.enpUserId}>
									{book.name}
									{book.commissionNumber ? ` · ${book.commissionNumber}` : ""} ({book.actCount})
								</SelectItem>
							))}
						</SelectContent>
					</Select>
				</div>
				<Button type="button" onClick={handleExport} disabled={!bookQ.data || rows.length === 0}>
					Export ledger
				</Button>
			</div>

			{booksQ.isError ? (
				<p className="text-destructive text-sm">
					Could not load the ENP list.
					{booksQ.error instanceof Error && booksQ.error.message ? ` ${booksQ.error.message}` : ""}
				</p>
			) : null}
			{booksQ.isSuccess && books.length === 0 ? (
				<p className="text-muted-foreground text-sm">No ENP notarial books yet.</p>
			) : null}
			{bookQ.isLoading ? <p className="text-muted-foreground text-sm">Loading the book…</p> : null}
			{bookQ.isError ? (
				<p className="text-destructive text-sm">Could not load this notarial book.</p>
			) : null}

			{bookQ.data ? (
				<div className="space-y-2">
					<p className="text-muted-foreground text-sm">
						{rows.length} {rows.length === 1 ? "entry" : "entries"} in {bookQ.data.profile.name}
						&apos;s book. Pending reservations stay out of this list and out of the export.
					</p>
					<div className="overflow-x-auto rounded-lg border">
						<Table>
							<TableHeader>
								<TableRow>
									<TableHead>Doc No.</TableHead>
									<TableHead>Date</TableHead>
									<TableHead>Document</TableHead>
									<TableHead>Principal</TableHead>
									<TableHead>Fee</TableHead>
									<TableHead>Status</TableHead>
								</TableRow>
							</TableHeader>
							<TableBody>
								{rows.length === 0 ? (
									<TableRow>
										<TableCell colSpan={6} className="text-muted-foreground">
											This book has no entries to export.
										</TableCell>
									</TableRow>
								) : (
									rows.map(act => (
										<TableRow key={act.id}>
											<TableCell>{displayDocNo(act)}</TableCell>
											<TableCell>{act.date}</TableCell>
											<TableCell>{act.documentTitle}</TableCell>
											<TableCell>
												{act.principals.map(principal => principal.name).join(", ") || "—"}
											</TableCell>
											<TableCell>{formatFee(act)}</TableCell>
											<TableCell>{bookStatus(act)}</TableCell>
										</TableRow>
									))
								)}
							</TableBody>
						</Table>
					</div>
				</div>
			) : null}
		</div>
	)
}
