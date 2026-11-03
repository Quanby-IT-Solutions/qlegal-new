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
	useAdminMonthlyBookSubmissionsQuery,
} from "@/features/admin/api/admin-enp-notarial-books.hooks"
import { displayDocNo, type RegistryAct } from "@/features/registry/lib/fixtures"
import { mapApiRegistryActToRow } from "@/features/registry/lib/map-api-registry-act"
import {
	buildNotarialRegisterHtml,
	openNotarialRegisterPrintWindow,
} from "@/features/registry/lib/notarial-register-export"
import {
	bookYearKey,
	buildBookFilterOptions,
	currentBookYearKey,
	labelForBookYearKey,
	shiftBookYearKey,
	type BookYearKey,
} from "@/features/registry/lib/notarial-book-filters"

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

function buildRecentBookMonthOptions(count = 18): { value: BookYearKey; label: string }[] {
	const current = currentBookYearKey()
	const options: { value: BookYearKey; label: string }[] = []
	for (let i = 0; i < count; i += 1) {
		const value = shiftBookYearKey(current, -i)
		options.push({ value, label: labelForBookYearKey(value) })
	}
	return options
}

function formatSubmissionWhen(iso: string | null): string {
	if (!iso) return "—"
	const d = new Date(iso)
	if (Number.isNaN(d.getTime())) return "—"
	return d.toLocaleString("en-PH", {
		dateStyle: "medium",
		timeStyle: "short",
		timeZone: "Asia/Manila",
	})
}

function scpStatusLabel(status: "submitted" | "failed" | "skipped" | null): string {
	if (status === "submitted") return "Uploaded"
	if (status === "failed") return "Failed"
	if (status === "skipped") return "Not uploaded"
	return "—"
}

export function AdminEnpNotarialBooksContent() {
	const booksQ = useAdminEnpNotarialBooksQuery()
	const [enpUserId, setEnpUserId] = React.useState("")
	const bookQ = useAdminEnpNotarialBookQuery(enpUserId)

	const monthOptions = React.useMemo(() => buildRecentBookMonthOptions(), [])
	const defaultMonth = React.useMemo(() => {
		// Prefer the previous completed calendar month — that is when books are normally submitted.
		return shiftBookYearKey(currentBookYearKey(), -1)
	}, [])
	const [submissionMonth, setSubmissionMonth] = React.useState<BookYearKey>(defaultMonth)
	const submissionsQ = useAdminMonthlyBookSubmissionsQuery(submissionMonth)

	const books = booksQ.data ?? []
	const submissions = submissionsQ.data ?? []

	const mappedActs = React.useMemo(() => {
		const acts = bookQ.data?.acts ?? []
		return acts.map(mapApiRegistryActToRow)
	}, [bookQ.data?.acts])

	const ledgerBookOptions = React.useMemo(
		() => buildBookFilterOptions(mappedActs, { recentMonthCount: 24 }),
		[mappedActs]
	)

	const [ledgerBookKey, setLedgerBookKey] = React.useState<BookYearKey | null>(null)
	const selectedEnpForBookRef = React.useRef("")

	React.useEffect(() => {
		if (!enpUserId) {
			selectedEnpForBookRef.current = ""
			setLedgerBookKey(null)
			return
		}
		const enpChanged = selectedEnpForBookRef.current !== enpUserId
		if (enpChanged) selectedEnpForBookRef.current = enpUserId

		setLedgerBookKey(prev => {
			if (!enpChanged && prev && ledgerBookOptions.some(option => option.value === prev)) {
				return prev
			}
			const withEntries = ledgerBookOptions.filter(option => option.entryCount > 0)
			return withEntries[0]?.value ?? defaultMonth
		})
	}, [enpUserId, ledgerBookOptions, defaultMonth])

	const rows = React.useMemo(() => {
		const filtered = ledgerBookKey
			? mappedActs.filter(act => bookYearKey(act) === ledgerBookKey)
			: mappedActs
		return filtered.sort((a, b) => a.registryNo.localeCompare(b.registryNo))
	}, [mappedActs, ledgerBookKey])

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
				bookYearKey: ledgerBookKey,
			})
			openNotarialRegisterPrintWindow(html)
			if (!book.ledgerSignatureImageData) {
				toast.info("This ENP has no ledger signature on file. The certification box will be blank.")
			}
		} catch (error) {
			const message = error instanceof Error ? error.message : "Could not open the ledger"
			toast.error(message)
		}
	}, [bookQ.data, rows, ledgerBookKey])

	return (
		<div className="space-y-8">
			<section className="space-y-3">
				<div className="flex flex-wrap items-end justify-between gap-3">
					<div>
						<h2 className="text-base font-semibold">Monthly book submissions</h2>
						<p className="text-muted-foreground text-sm">
							ENPs who already emailed ENF accreditation or uploaded this month&apos;s book to the
							Supreme Court.
						</p>
					</div>
					<div className="grid w-full max-w-xs gap-1.5">
						<label className="text-sm font-medium" htmlFor="submission-month-select">
							Book month
						</label>
						<Select
							value={submissionMonth}
							onValueChange={value => {
								if (value) setSubmissionMonth(value as BookYearKey)
							}}
						>
							<SelectTrigger id="submission-month-select" className="w-full">
								<SelectValue>
									{(value: string | null) =>
										value ? labelForBookYearKey(value as BookYearKey) : "Select month"
									}
								</SelectValue>
							</SelectTrigger>
							<SelectContent>
								{monthOptions.map(option => (
									<SelectItem key={option.value} value={option.value}>
										{option.label}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
					</div>
				</div>

				{submissionsQ.isLoading ? (
					<p className="text-muted-foreground text-sm">Loading submissions…</p>
				) : null}
				{submissionsQ.isError ? (
					<p className="text-destructive text-sm">
						Could not load submissions.
						{submissionsQ.error instanceof Error && submissionsQ.error.message
							? ` ${submissionsQ.error.message}`
							: ""}
					</p>
				) : null}
				{submissionsQ.isSuccess ? (
					<div className="space-y-2">
						<p className="text-muted-foreground text-sm">
							{submissions.length}{" "}
							{submissions.length === 1 ? "ENP has" : "ENPs have"} submitted{" "}
							{labelForBookYearKey(submissionMonth)}.
						</p>
						<div className="overflow-x-auto rounded-lg border">
							<Table>
								<TableHeader>
									<TableRow>
										<TableHead>ENP</TableHead>
										<TableHead>Commission</TableHead>
										<TableHead>Entries</TableHead>
										<TableHead>Emailed ENF</TableHead>
										<TableHead>Supreme Court</TableHead>
									</TableRow>
								</TableHeader>
								<TableBody>
									{submissions.length === 0 ? (
										<TableRow>
											<TableCell colSpan={5} className="text-muted-foreground">
												No ENPs have submitted this monthly book yet.
											</TableCell>
										</TableRow>
									) : (
										submissions.map(row => (
											<TableRow key={row.enpUserId}>
												<TableCell>
													<div className="font-medium">{row.name}</div>
													{row.email ? (
														<div className="text-muted-foreground text-xs">{row.email}</div>
													) : null}
												</TableCell>
												<TableCell>{row.commissionNumber ?? "—"}</TableCell>
												<TableCell>{row.entryCount}</TableCell>
												<TableCell>{formatSubmissionWhen(row.emailedAt)}</TableCell>
												<TableCell>
													<div>{scpStatusLabel(row.scpStatus)}</div>
													{row.scpSubmittedAt ? (
														<div className="text-muted-foreground text-xs">
															{formatSubmissionWhen(row.scpSubmittedAt)}
														</div>
													) : null}
												</TableCell>
											</TableRow>
										))
									)}
								</TableBody>
							</Table>
						</div>
					</div>
				) : null}
			</section>

			<section className="space-y-4">
				<div>
					<h2 className="text-base font-semibold">Open a notarial book</h2>
					<p className="text-muted-foreground text-sm">
						Inspect an ENP&apos;s ledger and export the same register they print.
					</p>
				</div>
				<div className="flex flex-wrap items-end justify-between gap-3">
					<div className="flex w-full max-w-3xl flex-wrap items-end gap-3">
						<div className="grid min-w-[16rem] flex-1 gap-1.5">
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
						<div className="grid min-w-[14rem] flex-1 gap-1.5">
							<label className="text-sm font-medium" htmlFor="enp-ledger-book-select">
								Book (1–12)
							</label>
							<Select
								value={ledgerBookKey}
								onValueChange={value => {
									if (value) setLedgerBookKey(value as BookYearKey)
								}}
								disabled={!bookQ.data}
							>
								<SelectTrigger id="enp-ledger-book-select" className="w-full">
									<SelectValue>
										{(value: string | null) => {
											if (!value) return bookQ.data ? "Select a monthly book" : "Select an ENP first"
											const option = ledgerBookOptions.find(item => item.value === value)
											return option?.label ?? labelForBookYearKey(value as BookYearKey)
										}}
									</SelectValue>
								</SelectTrigger>
								<SelectContent>
									{ledgerBookOptions.map(option => (
										<SelectItem key={option.value} value={option.value}>
											{option.label}
										</SelectItem>
									))}
								</SelectContent>
							</Select>
						</div>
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
							&apos;s {ledgerBookKey ? labelForBookYearKey(ledgerBookKey) : "book"}. Pending
							reservations stay out of this list and out of the export.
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
			</section>
		</div>
	)
}
