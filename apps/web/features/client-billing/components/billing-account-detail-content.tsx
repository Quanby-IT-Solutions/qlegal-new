"use client"

import * as React from "react"
import Link from "next/link"
import { toast } from "sonner"

import type { ClientBillingRetainer } from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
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
import {
	useBillingAccountQuery,
	useEndBillingRetainerMutation,
	useSetBillingRetainerMutation,
	useUpdateBillingAccountMutation,
} from "@/features/client-billing/api/client-billing.hooks"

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

function RetainerSummary({
	retainer,
	showPool = false,
}: {
	retainer: ClientBillingRetainer
	showPool?: boolean
}) {
	return (
		<div className="space-y-1 text-sm">
			<p className="font-medium">{formatPhp(retainer.monthlyAmountPhp)} / month</p>
			{showPool ? (
				<p className="text-sm">
					{formatPhp(retainer.remainingPhp)} of {formatPhp(retainer.monthlyAmountPhp)} left this
					month
					{retainer.usedPhp > 0
						? ` · ${formatPhp(retainer.usedPhp)} used`
						: ""}
				</p>
			) : null}
			<p>{retainer.coverage}</p>
			<p className="text-muted-foreground text-xs">
				{formatWhen(retainer.startsAt)} – {formatWhen(retainer.endsAt)}
			</p>
		</div>
	)
}

export function BillingAccountDetailContent({ accountId }: { accountId: string }) {
	const accountQ = useBillingAccountQuery(accountId)
	const setRetainer = useSetBillingRetainerMutation()
	const endRetainer = useEndBillingRetainerMutation()
	const updateAccount = useUpdateBillingAccountMutation()
	const [monthlyAmountPhp, setMonthlyAmountPhp] = React.useState("")
	const [coverage, setCoverage] = React.useState("")
	const [startsOn, setStartsOn] = React.useState("")
	const [companyName, setCompanyName] = React.useState("")
	const detail = accountQ.data
	const active = detail?.account.activeRetainer ?? null
	const history = (detail?.retainers ?? []).filter(retainer => retainer.status === "ended")

	React.useEffect(() => {
		const name = detail?.account.companyName
		if (typeof name === "string") {
			setCompanyName(name)
		}
	}, [detail?.account.companyName])

	function saveCompany() {
		updateAccount.mutate(
			{ accountId, companyName: companyName.trim() || null },
			{
				onSuccess: () => toast.success("Company saved."),
				onError: error =>
					toast.error(getOrpcMutationErrorMessage(error, "Could not save the company.")),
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
		detail.account.companyName?.trim() ||
		detail.account.clientName?.trim() ||
		"Billing company"

	return (
		<div className="space-y-6">
			<div>
				<Link href="/billing-accounts" className="text-muted-foreground text-sm hover:underline">
					Billing companies
				</Link>
				<h1 className="mt-2 text-2xl font-semibold tracking-tight">{title}</h1>
				{detail.account.clientName ? (
					<p className="text-muted-foreground text-sm">
						Legacy client account · {detail.account.clientName}
					</p>
				) : null}
				<p className="text-muted-foreground text-sm">
					Due on the platform: {formatPhp(detail.account.platformDuePhp)}. Arrangement fees are paid
					outside.
				</p>
				{active ? (
					<p className="text-sm">
						Retainer pool: {formatPhp(active.remainingPhp)} of {formatPhp(active.monthlyAmountPhp)}{" "}
						left this month
					</p>
				) : null}
			</div>

			<section className="space-y-3 rounded-lg border p-4">
				<h2 className="text-sm font-medium">Company</h2>
				<div className="flex flex-wrap items-end gap-3">
					<div className="min-w-[12rem] flex-1 space-y-1">
						<Label htmlFor="billing-company">Company name</Label>
						<Input
							id="billing-company"
							maxLength={200}
							placeholder="e.g. Acme Holdings Inc."
							value={companyName}
							onChange={event => setCompanyName(event.target.value)}
						/>
					</div>
					<Button
						type="button"
						variant="outline"
						disabled={updateAccount.isPending}
						onClick={saveCompany}
					>
						Save company
					</Button>
				</div>
			</section>

			<section className="space-y-3 rounded-lg border p-4">
				<h2 className="text-sm font-medium">Retainer</h2>
				<p className="text-muted-foreground text-xs">
					Monthly amount is a credit pool for the current Manila month. Document fees on retainer
					quotes deduct from the remaining balance; the client still pays ₱0 on the platform. The
					flat monthly retainer line still posts on the statement.
				</p>
				{active ? (
					<RetainerSummary retainer={active} showPool />
				) : (
					<p className="text-muted-foreground text-sm">No active retainer.</p>
				)}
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
									toast.error(getOrpcMutationErrorMessage(error, "Could not end the retainer.")),
							})
						}
					>
						End retainer
					</Button>
				) : null}
				{detail.account.status === "active" ? (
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
						<div>
							<Button type="button" disabled={setRetainer.isPending} onClick={saveRetainer}>
								{active ? "Replace retainer" : "Set retainer"}
							</Button>
						</div>
					</div>
				) : (
					<p className="text-muted-foreground text-sm">
						Reactivate this account before setting a retainer.
					</p>
				)}
				{history.length > 0 ? (
					<div className="space-y-2">
						<h3 className="text-muted-foreground text-xs font-medium">Earlier agreements</h3>
						<ul className="space-y-2">
							{history.map(retainer => (
								<li key={retainer.id} className="rounded-md border px-3 py-2">
									<RetainerSummary retainer={retainer} />
								</li>
							))}
						</ul>
					</div>
				) : null}
			</section>

			<section className="space-y-2">
				<h2 className="text-sm font-medium">Retainer usage</h2>
				{(detail.retainerUsage ?? []).length === 0 ? (
					<p className="text-muted-foreground text-sm">No draws from this company yet.</p>
				) : (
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
								{(detail.retainerUsage ?? []).map(charge => (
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
				)}
			</section>

			<section className="space-y-2">
				<h2 className="text-sm font-medium">Not yet on a statement</h2>
				{detail.unbilledCharges.length === 0 ? (
					<p className="text-muted-foreground text-sm">None.</p>
				) : (
					<ul className="space-y-2">
						{detail.unbilledCharges.map(charge => (
							<li key={charge.id} className="flex justify-between rounded-md border px-3 py-2 text-sm">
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
									className="flex justify-between rounded-md border px-3 py-2 text-sm hover:bg-muted/40"
								>
									<span>{statement.periodLabel}</span>
									<span className="tabular-nums">
										{formatPhp(statement.arrangementPhp)} outside · {formatPhp(statement.platformDuePhp)}{" "}
										due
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
