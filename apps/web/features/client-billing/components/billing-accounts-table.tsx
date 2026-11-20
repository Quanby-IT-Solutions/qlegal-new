"use client"

import * as React from "react"
import Link from "next/link"

import { Button } from "@/core/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "@/core/components/ui/dropdown-menu"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/core/components/ui/select"
import { DocumentReviewPagination } from "@/features/document-review/components/document-review-pagination"

type Account = {
	id: string
	companyName: string | null
	clientName: string | null
	clientEmail?: string | null
	status: string
	arrangementUnbilledPhp: number
	activeRetainer?: { remainingPhp: number; monthlyAmountPhp: number } | null
}
const money = (value: number) =>
	new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP" }).format(value)
const title = (account: Account) =>
	account.companyName?.trim() || account.clientName?.trim() || "Billing account"

export function BillingAccountsTable({
	items,
	basePath,
	readOnly = false,
	pending = false,
	onStatusChange,
}: {
	items: Account[]
	basePath: "/billing-accounts" | "/admin/billing-accounts" | "/secretary/billing-accounts"
	readOnly?: boolean
	pending?: boolean
	onStatusChange: (accountId: string, status: "active" | "suspended") => void
}) {
	const [search, setSearch] = React.useState("")
	const [status, setStatus] = React.useState("all")
	const [retainer, setRetainer] = React.useState("all")
	const [sort, setSort] = React.useState("default")
	const [page, setPage] = React.useState(1)
	const [filtersOpen, setFiltersOpen] = React.useState(false)
	const pageSize = 10
	const filtered = items.filter(
		account =>
			(status === "all" || account.status === status) &&
			(retainer === "all" || Boolean(account.activeRetainer) === (retainer === "with")) &&
			[title(account), account.clientName, account.clientEmail]
				.filter(Boolean)
				.join(" ")
				.toLowerCase()
				.includes(search.trim().toLowerCase())
	)
	if (sort === "name") filtered.sort((a, b) => title(a).localeCompare(title(b)))
	if (sort === "unbilled")
		filtered.sort((a, b) => b.arrangementUnbilledPhp - a.arrangementUnbilledPhp)
	const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize))
	const currentPage = Math.min(page, totalPages)
	React.useEffect(() => setPage(previous => Math.min(previous, totalPages)), [totalPages])
	const rows = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize)
	const filterCount =
		Number(status !== "all") + Number(retainer !== "all") + Number(sort !== "default")
	const badge = (account: Account) => (
		<span
			className={
				account.status === "active"
					? "rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-medium text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200"
					: "bg-muted text-muted-foreground rounded-full px-2.5 py-1 text-xs font-medium capitalize"
			}
		>
			{account.status}
		</span>
	)
	const actions = (account: Account) => (
		<DropdownMenu>
			<DropdownMenuTrigger
				render={
					<Button
						type="button"
						variant="outline"
						size="icon"
						className="size-9"
						aria-label={`Actions for ${title(account)}`}
					>
						⋯
					</Button>
				}
			/>
			<DropdownMenuContent align="end">
				<DropdownMenuItem render={<Link href={`${basePath}/${account.id}`} />}>
					View account
				</DropdownMenuItem>
				{!readOnly && (
					<DropdownMenuItem
						disabled={pending}
						onClick={() =>
							onStatusChange(account.id, account.status === "active" ? "suspended" : "active")
						}
					>
						{account.status === "active" ? "Suspend" : "Reactivate"}
					</DropdownMenuItem>
				)}
			</DropdownMenuContent>
		</DropdownMenu>
	)
	const filters = [
		{
			id: "status",
			label: "Status",
			value: status,
			set: setStatus,
			options: [
				["all", "All statuses"],
				...Array.from(new Set(items.map(account => account.status)))
					.sort()
					.map(value => [value, value]),
			],
		},
		{
			id: "retainer",
			label: "Retainer",
			value: retainer,
			set: setRetainer,
			options: [
				["all", "All accounts"],
				["with", "With active retainer"],
				["without", "Without active retainer"],
			],
		},
		{
			id: "sort",
			label: "Sort by",
			value: sort,
			set: setSort,
			options: [
				["default", "Default order"],
				["name", "Company name"],
				["unbilled", "Highest unbilled fees"],
			],
		},
	]
	return (
		<div className="space-y-4">
			<div className="flex items-center gap-3">
				<Button
					type="button"
					variant="outline"
					className="h-10"
					onClick={() => setFiltersOpen(true)}
				>
					Filters{filterCount > 0 ? ` (${filterCount})` : ""}
				</Button>
				<Input
					aria-label="Search billing accounts"
					placeholder="Search company, client or email…"
					value={search}
					onChange={event => {
						setSearch(event.target.value)
						setPage(1)
					}}
					className="h-10 min-w-0 sm:max-w-md"
				/>
			</div>
			<Dialog open={filtersOpen} onOpenChange={setFiltersOpen}>
				<DialogContent>
					<DialogHeader>
						<DialogTitle>Filter billing accounts</DialogTitle>
						<DialogDescription>Find accounts by status and retainer.</DialogDescription>
					</DialogHeader>
					<div className="space-y-4">
						{filters.map(filter => (
							<div key={filter.id} className="space-y-2">
								<Label htmlFor={`billing-filter-${filter.id}`}>{filter.label}</Label>
								<Select
									value={filter.value}
									onValueChange={value => {
										if (value) {
											filter.set(value)
											setPage(1)
										}
									}}
								>
									<SelectTrigger id={`billing-filter-${filter.id}`} className="w-full">
										<SelectValue />
									</SelectTrigger>
									<SelectContent>
										{filter.options.map(([value, label]) => (
											<SelectItem key={value} value={value}>
												{label}
											</SelectItem>
										))}
									</SelectContent>
								</Select>
							</div>
						))}
					</div>
					<DialogFooter>
						<Button
							variant="outline"
							onClick={() => {
								setStatus("all")
								setRetainer("all")
								setSort("default")
								setPage(1)
							}}
						>
							Reset filters
						</Button>
						<Button onClick={() => setFiltersOpen(false)}>Done</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>
			{rows.length === 0 ? (
				<p className="text-muted-foreground rounded-xl border p-6 text-center text-sm">
					{items.length ? "No accounts match your filters." : "No billing companies yet."}
				</p>
			) : (
				<>
					<div className="hidden overflow-x-auto rounded-xl border lg:block">
						<table className="w-max min-w-full text-left text-sm">
							<thead>
								<tr className="text-muted-foreground border-b text-xs font-medium">
									{[
										"Company / Client",
										"Unbilled fees",
										"Retainer remaining",
										"Monthly retainer",
										"Status",
										"Actions",
									].map(label => (
										<th
											key={label}
											className={`px-4 py-3 font-medium whitespace-nowrap ${label === "Actions" ? "text-right" : ""}`}
										>
											{label}
										</th>
									))}
								</tr>
							</thead>
							<tbody>
								{rows.map(account => (
									<tr key={account.id} className="border-b last:border-b-0">
										<td className="px-4 py-3">
											<Link
												href={`${basePath}/${account.id}`}
												className="font-medium hover:underline"
											>
												{title(account)}
											</Link>
											{account.clientName && (
												<p className="text-muted-foreground text-xs">
													{account.clientName}
													{account.clientEmail ? ` · ${account.clientEmail}` : ""}
												</p>
											)}
										</td>
										<td className="px-4 py-3 tabular-nums">
											{money(account.arrangementUnbilledPhp)}
										</td>
										<td className="px-4 py-3 tabular-nums">
											{account.activeRetainer ? money(account.activeRetainer.remainingPhp) : "—"}
										</td>
										<td className="px-4 py-3 tabular-nums">
											{account.activeRetainer
												? money(account.activeRetainer.monthlyAmountPhp)
												: "—"}
										</td>
										<td className="px-4 py-3">{badge(account)}</td>
										<td className="px-4 py-3">
											<div className="flex justify-end">{actions(account)}</div>
										</td>
									</tr>
								))}
							</tbody>
						</table>
					</div>
					<ul className="grid gap-3 md:grid-cols-2 lg:hidden">
						{rows.map(account => (
							<li key={account.id} className="space-y-4 rounded-xl border p-4">
								<div className="flex items-start justify-between gap-3">
									<div className="min-w-0 space-y-2">
										<Link
											href={`${basePath}/${account.id}`}
											className="block font-medium break-words"
										>
											{title(account)}
										</Link>
										{badge(account)}
									</div>
									{actions(account)}
								</div>
								<dl className="grid grid-cols-2 gap-3 border-t pt-3 text-sm">
									<div>
										<dt className="text-muted-foreground text-xs">Unbilled fees</dt>
										<dd>{money(account.arrangementUnbilledPhp)}</dd>
									</div>
									<div>
										<dt className="text-muted-foreground text-xs">Retainer remaining</dt>
										<dd>
											{account.activeRetainer ? money(account.activeRetainer.remainingPhp) : "—"}
										</dd>
									</div>
									<div>
										<dt className="text-muted-foreground text-xs">Monthly retainer</dt>
										<dd>
											{account.activeRetainer
												? money(account.activeRetainer.monthlyAmountPhp)
												: "—"}
										</dd>
									</div>
								</dl>
							</li>
						))}
					</ul>
					<DocumentReviewPagination
						ariaLabel="Billing account pages"
						page={currentPage}
						pageSize={pageSize}
						total={filtered.length}
						onPageChange={setPage}
						variant="flat"
					/>
				</>
			)}
		</div>
	)
}
