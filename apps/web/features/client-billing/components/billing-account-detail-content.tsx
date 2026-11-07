"use client"

import * as React from "react"
import Link from "next/link"
import { toast } from "sonner"

import { Button } from "@/core/components/ui/button"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/core/components/ui/dialog"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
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
import { AppointmentsListPagination } from "@/features/appointments/components/appointments-list-pagination"
import {
	useBillingAccountQuery,
	useEndBillingRetainerMutation,
	useEndFirmBillingRetainerMutation,
	useFirmBillingAccountQuery,
	useSetBillingRetainerMutation,
	useSetFirmBillingRetainerMutation,
	useUpdateBillingRetainerCoverageMutation,
	useUpdateFirmBillingRetainerCoverageMutation,
} from "@/features/client-billing/api/client-billing.hooks"

const TABLE_PAGE_SIZE = 10

function formatPhp(amount: number): string {
	return `₱${amount.toLocaleString("en-PH")}`
}

function formatWhen(iso: string | null): string {
	if (!iso) return "Ongoing"
	return new Date(iso).toLocaleDateString("en-PH", {
		day: "numeric",
		month: "short",
		year: "numeric",
		timeZone: "Asia/Manila",
	})
}

function retainerUsageSourceLabel(charge: {
	appointmentId: string | null
	documentReviewRequestId: string | null
}): string {
	if (charge.appointmentId) return "Appointment"
	if (charge.documentReviewRequestId) return "Document review"
	return "—"
}

export function BillingAccountDetailContent({
	accountId,
	variant = "enp",
	readOnly = false,
	firmBasePath = "/admin/billing-accounts",
}: {
	accountId: string
	/** Firm admin/secretary uses firm-scoped APIs and list links. */
	variant?: "enp" | "firm"
	/** Firm ENPs can view but not edit retainers. */
	readOnly?: boolean
	/** List path when variant is firm (admin or secretary shell). */
	firmBasePath?: "/admin/billing-accounts" | "/secretary/billing-accounts"
}) {
	const isFirm = variant === "firm"
	const enpAccountQ = useBillingAccountQuery(accountId, !isFirm)
	const firmAccountQ = useFirmBillingAccountQuery(accountId, isFirm)
	const accountQ = isFirm ? firmAccountQ : enpAccountQ
	const setEnpRetainer = useSetBillingRetainerMutation()
	const setFirmRetainer = useSetFirmBillingRetainerMutation()
	const endEnpRetainer = useEndBillingRetainerMutation()
	const endFirmRetainer = useEndFirmBillingRetainerMutation()
	const updateEnpCoverage = useUpdateBillingRetainerCoverageMutation()
	const updateFirmCoverage = useUpdateFirmBillingRetainerCoverageMutation()
	const setRetainer = isFirm ? setFirmRetainer : setEnpRetainer
	const endRetainer = isFirm ? endFirmRetainer : endEnpRetainer
	const updateCoverage = isFirm ? updateFirmCoverage : updateEnpCoverage
	const listHref = isFirm ? firmBasePath : "/billing-accounts"
	const listLabel = isFirm ? "Billing arrangements" : "Billing accounts"
	const canManage = !readOnly
	const [monthlyAmountPhp, setMonthlyAmountPhp] = React.useState("")
	const [coverage, setCoverage] = React.useState("")
	const [startsOn, setStartsOn] = React.useState("")
	const [companyName, setCompanyName] = React.useState("")
	const [activeCoverage, setActiveCoverage] = React.useState("")
	const [retainerDialogOpen, setRetainerDialogOpen] = React.useState(false)
	const [agreementsPage, setAgreementsPage] = React.useState(1)
	const [usagePage, setUsagePage] = React.useState(1)
	const detail = accountQ.data
	const active = detail?.account.activeRetainer ?? null
	const history = (detail?.retainers ?? []).filter(retainer => retainer.status === "ended")
	const usage = detail?.retainerUsage ?? []
	const retainerActionLabel = active ? "Replace retainer" : "Set retainer"
	const coverageDirty = Boolean(active) && activeCoverage.trim() !== (active?.coverage ?? "").trim()
	const agreementsTotalPages = Math.max(1, Math.ceil(history.length / TABLE_PAGE_SIZE))
	const usageTotalPages = Math.max(1, Math.ceil(usage.length / TABLE_PAGE_SIZE))
	const safeAgreementsPage = Math.min(agreementsPage, agreementsTotalPages)
	const safeUsagePage = Math.min(usagePage, usageTotalPages)

	React.useEffect(() => {
		const name = detail?.account.companyName
		if (typeof name === "string") {
			setCompanyName(name)
		}
	}, [detail?.account.companyName])

	React.useEffect(() => {
		setActiveCoverage(active?.coverage ?? "")
	}, [active?.id, active?.coverage])

	React.useEffect(() => {
		if (agreementsPage !== safeAgreementsPage) setAgreementsPage(safeAgreementsPage)
	}, [agreementsPage, safeAgreementsPage])

	React.useEffect(() => {
		if (usagePage !== safeUsagePage) setUsagePage(safeUsagePage)
	}, [usagePage, safeUsagePage])

	function saveActiveCoverage() {
		const next = activeCoverage.trim()
		if (next.length === 0) {
			toast.error("Describe what the retainer covers.")
			return
		}
		updateCoverage.mutate(
			{ accountId, coverage: next },
			{
				onSuccess: () => toast.success("Coverage updated."),
				onError: error =>
					toast.error(getOrpcMutationErrorMessage(error, "Could not update coverage.")),
			}
		)
	}

	function saveRetainer() {
		const amount = Number.parseInt(monthlyAmountPhp, 10)
		if (!Number.isInteger(amount) || amount < 1) {
			toast.error("Enter the monthly retainer amount.")
			return
		}
		if (coverage.trim().length === 0) {
			toast.error("Describe what the retainer covers.")
			return
		}
		if (!/^\d{4}-\d{2}-\d{2}$/.test(startsOn)) {
			toast.error("Choose the date the retainer starts.")
			return
		}
		setRetainer.mutate(
			{
				accountId,
				monthlyAmountPhp: amount,
				coverage: coverage.trim(),
				startsOn,
				...(companyName.trim() ? { companyName: companyName.trim() } : {}),
			},
			{
				onSuccess: () => {
					setMonthlyAmountPhp("")
					setCoverage("")
					setStartsOn("")
					setRetainerDialogOpen(false)
					toast.success("Retainer saved.")
				},
				onError: error =>
					toast.error(getOrpcMutationErrorMessage(error, "Could not save the retainer.")),
			}
		)
	}

	if (accountQ.isLoading) return <p className="text-muted-foreground text-sm">Loading company…</p>
	if (!detail) return <p className="text-destructive text-sm">Billing company not found.</p>

	const title =
		detail.account.companyName?.trim() || detail.account.clientName?.trim() || "Billing company"
	const pagedHistory = history.slice(
		(safeAgreementsPage - 1) * TABLE_PAGE_SIZE,
		safeAgreementsPage * TABLE_PAGE_SIZE
	)
	const pagedUsage = usage.slice(
		(safeUsagePage - 1) * TABLE_PAGE_SIZE,
		safeUsagePage * TABLE_PAGE_SIZE
	)

	return (
		<div className="space-y-6">
			<div>
				<Link href={listHref} className="text-muted-foreground text-sm hover:underline">
					{listLabel}
				</Link>
				<h1 className="mt-2 text-2xl font-semibold tracking-tight">{title}</h1>
				{detail.account.clientName ? (
					<p className="text-muted-foreground text-sm">
						Legacy client account · {detail.account.clientName}
					</p>
				) : null}
				{readOnly ? (
					<p className="text-muted-foreground mt-1 text-sm">
						Your firm admin manages retainers. You can use this company when quoting.
					</p>
				) : null}
			</div>

			<section className="space-y-3 rounded-lg border p-4">
				<h2 className="text-sm font-medium">Retainer</h2>
				{active ? (
					<div className="grid gap-3 sm:grid-cols-2">
						<div className="space-y-1">
							<Label htmlFor="active-retainer-amount">Monthly amount</Label>
							<Input
								id="active-retainer-amount"
								readOnly
								value={`${formatPhp(active.monthlyAmountPhp)} / month`}
							/>
						</div>
						<div className="space-y-1">
							<Label htmlFor="active-retainer-remaining">Remaining this month</Label>
							<Input
								id="active-retainer-remaining"
								readOnly
								value={
									active.usedPhp > 0
										? `${formatPhp(active.remainingPhp)} of ${formatPhp(active.monthlyAmountPhp)} · ${formatPhp(active.usedPhp)} used`
										: `${formatPhp(active.remainingPhp)} of ${formatPhp(active.monthlyAmountPhp)}`
								}
							/>
						</div>
						<div className="space-y-1 sm:col-span-2">
							<Label htmlFor="active-retainer-period">Period</Label>
							<Input
								id="active-retainer-period"
								readOnly
								value={`${formatWhen(active.startsAt)} – ${formatWhen(active.endsAt)}`}
							/>
						</div>
						<div className="space-y-1 sm:col-span-2">
							<Label htmlFor="active-retainer-coverage">What it covers</Label>
							<Textarea
								id="active-retainer-coverage"
								rows={2}
								maxLength={500}
								value={activeCoverage}
								readOnly={!canManage}
								onChange={event => setActiveCoverage(event.target.value)}
							/>
						</div>
						{canManage && coverageDirty ? (
							<div className="sm:col-span-2">
								<Button
									type="button"
									size="sm"
									disabled={updateCoverage.isPending}
									onClick={saveActiveCoverage}
								>
									Save coverage
								</Button>
							</div>
						) : null}
					</div>
				) : (
					<p className="text-muted-foreground text-sm">No active retainer.</p>
				)}
				{canManage ? (
					<div className="flex flex-wrap gap-2">
						{active ? (
							<Button
								type="button"
								variant="outline"
								size="sm"
								disabled={endRetainer.isPending}
								onClick={() =>
									endRetainer.mutate(accountId, {
										onSuccess: () => toast.success("Retainer ended."),
										onError: error =>
											toast.error(
												getOrpcMutationErrorMessage(error, "Could not end the retainer.")
											),
									})
								}
							>
								End retainer
							</Button>
						) : null}
						{detail.account.status === "active" ? (
							<Button type="button" onClick={() => setRetainerDialogOpen(true)}>
								{retainerActionLabel}
							</Button>
						) : (
							<p className="text-muted-foreground text-sm">
								Reactivate this account before setting a retainer.
							</p>
						)}
					</div>
				) : null}
			</section>

			{history.length > 0 ? (
				<section className="space-y-2">
					<h2 className="text-sm font-medium">Earlier agreements</h2>
					<div className="overflow-x-auto rounded-lg border">
						<Table>
							<TableHeader>
								<TableRow>
									<TableHead>Monthly amount</TableHead>
									<TableHead>What it covers</TableHead>
									<TableHead>Starts</TableHead>
									<TableHead>Ends</TableHead>
								</TableRow>
							</TableHeader>
							<TableBody>
								{pagedHistory.map(retainer => (
									<TableRow key={retainer.id}>
										<TableCell className="whitespace-nowrap tabular-nums">
											{formatPhp(retainer.monthlyAmountPhp)} / month
										</TableCell>
										<TableCell>{retainer.coverage}</TableCell>
										<TableCell className="whitespace-nowrap">
											{formatWhen(retainer.startsAt)}
										</TableCell>
										<TableCell className="whitespace-nowrap">
											{formatWhen(retainer.endsAt)}
										</TableCell>
									</TableRow>
								))}
							</TableBody>
						</Table>
					</div>
					<AppointmentsListPagination
						page={safeAgreementsPage}
						limit={TABLE_PAGE_SIZE}
						totalPages={agreementsTotalPages}
						total={history.length}
						onPageChange={setAgreementsPage}
					/>
				</section>
			) : null}

			<Dialog open={retainerDialogOpen} onOpenChange={setRetainerDialogOpen}>
				<DialogContent>
					<DialogHeader>
						<DialogTitle>{retainerActionLabel}</DialogTitle>
					</DialogHeader>
					<div className="grid gap-3 sm:grid-cols-2">
						<div className="space-y-1 sm:col-span-2">
							<Label htmlFor="retainer-company">Company</Label>
							<Input
								id="retainer-company"
								maxLength={200}
								placeholder="e.g. Acme Holdings Inc."
								value={companyName}
								onChange={event => setCompanyName(event.target.value)}
							/>
						</div>
						<div className="space-y-1">
							<Label htmlFor="retainer-amount">Monthly amount (PHP)</Label>
							<Input
								id="retainer-amount"
								type="number"
								min={1}
								step={1}
								inputMode="numeric"
								placeholder="e.g. 20000"
								value={monthlyAmountPhp}
								onChange={event => setMonthlyAmountPhp(event.target.value)}
							/>
						</div>
						<div className="space-y-1">
							<Label htmlFor="retainer-start">Starts</Label>
							<Input
								id="retainer-start"
								type="date"
								value={startsOn}
								onChange={event => setStartsOn(event.target.value)}
							/>
						</div>
						<div className="space-y-1 sm:col-span-2">
							<Label htmlFor="retainer-coverage">What it covers</Label>
							<Textarea
								id="retainer-coverage"
								rows={2}
								maxLength={500}
								placeholder="Secretary’s certificates, board resolutions, bank signature cards"
								value={coverage}
								onChange={event => setCoverage(event.target.value)}
							/>
						</div>
						<div className="sm:col-span-2">
							<Button type="button" disabled={setRetainer.isPending} onClick={saveRetainer}>
								{retainerActionLabel}
							</Button>
						</div>
					</div>
				</DialogContent>
			</Dialog>

			<section className="space-y-2">
				<h2 className="text-sm font-medium">Retainer usage</h2>
				{usage.length === 0 ? (
					<p className="text-muted-foreground text-sm">No draws from this company yet.</p>
				) : (
					<>
						<div className="overflow-x-auto rounded-lg border">
							<Table>
								<TableHeader>
									<TableRow>
										<TableHead>Date</TableHead>
										<TableHead>Client</TableHead>
										<TableHead>Description</TableHead>
										<TableHead>Source</TableHead>
										<TableHead>Statement</TableHead>
										<TableHead className="text-right">Amount</TableHead>
									</TableRow>
								</TableHeader>
								<TableBody>
									{pagedUsage.map(charge => (
										<TableRow key={charge.id}>
											<TableCell className="whitespace-nowrap">
												{formatWhen(charge.chargedAt)}
											</TableCell>
											<TableCell>{charge.usedByClientName?.trim() || "Client"}</TableCell>
											<TableCell>{charge.description}</TableCell>
											<TableCell>{retainerUsageSourceLabel(charge)}</TableCell>
											<TableCell>{charge.statementId ? "On statement" : "Unbilled"}</TableCell>
											<TableCell className="text-right tabular-nums">
												{formatPhp(charge.amountPhp)}
											</TableCell>
										</TableRow>
									))}
								</TableBody>
							</Table>
						</div>
						<AppointmentsListPagination
							page={safeUsagePage}
							limit={TABLE_PAGE_SIZE}
							totalPages={usageTotalPages}
							total={usage.length}
							onPageChange={setUsagePage}
						/>
					</>
				)}
			</section>

			<section className="space-y-2">
				<h2 className="text-sm font-medium">Not yet on a statement</h2>
				{detail.unbilledCharges.length === 0 ? (
					<p className="text-muted-foreground text-sm">None.</p>
				) : (
					<ul className="space-y-2">
						{detail.unbilledCharges.map(charge => (
							<li
								key={charge.id}
								className="flex justify-between rounded-md border px-3 py-2 text-sm"
							>
								<span>{charge.description}</span>
								<span className="tabular-nums">{formatPhp(charge.amountPhp)}</span>
							</li>
						))}
					</ul>
				)}
			</section>

			<section className="space-y-2">
				<h2 className="text-sm font-medium">Statements</h2>
				{detail.statements.length === 0 ? (
					<p className="text-muted-foreground text-sm">No statement issued yet.</p>
				) : (
					<ul className="space-y-2">
						{detail.statements.map(statement => (
							<li key={statement.id}>
								<Link
									href={`/billing-statements/${statement.id}`}
									className="hover:bg-muted/40 flex justify-between rounded-md border px-3 py-2 text-sm"
								>
									<span>{statement.periodLabel}</span>
									<span className="tabular-nums">
										{formatPhp(statement.arrangementPhp)} outside ·{" "}
										{formatPhp(statement.platformDuePhp)} due
									</span>
								</Link>
							</li>
						))}
					</ul>
				)}
			</section>
		</div>
	)
}
