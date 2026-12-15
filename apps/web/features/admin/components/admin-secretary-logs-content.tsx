"use client"

import * as React from "react"

import {
	SECRETARY_LOG_CATEGORIES,
	SECRETARY_LOG_CATEGORY_LABELS,
	type AdminListSecretaryLogsInput,
	type SecretaryLogCategory,
	type SecretaryLogItem,
	type SecretaryLogPerson,
} from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/core/components/ui/select"
import { Skeleton } from "@/core/components/ui/skeleton"
import { useAdminSecretaryLogsQuery } from "@/features/admin/api/admin.hooks"
import { formatManilaDateTime } from "@/features/enterprises/lib/enterprise-copy"

const PAGE_SIZE = 25
const ALL = "all"

type Filters = {
	secretaryUserId: string
	category: string
	enpUserId: string
	from: string
	to: string
}

const EMPTY_FILTERS: Filters = {
	secretaryUserId: ALL,
	category: ALL,
	enpUserId: ALL,
	from: "",
	to: "",
}

function personLabel(person: SecretaryLogPerson | null): string {
	if (!person) return "—"
	return person.name?.trim() || person.email?.trim() || person.id
}

export function toSecretaryLogsInput(filters: Filters, page: number): AdminListSecretaryLogsInput {
	return {
		page,
		limit: PAGE_SIZE,
		...(filters.secretaryUserId !== ALL ? { secretaryUserId: filters.secretaryUserId } : {}),
		...(filters.category !== ALL ? { category: filters.category as SecretaryLogCategory } : {}),
		...(filters.enpUserId !== ALL ? { enpUserId: filters.enpUserId } : {}),
		...(filters.from ? { from: filters.from } : {}),
		...(filters.to ? { to: filters.to } : {}),
	}
}

function FilterSelect({
	id,
	label,
	value,
	onChange,
	allLabel,
	options,
}: {
	id: string
	label: string
	value: string
	onChange: (value: string) => void
	allLabel: string
	options: Array<{ value: string; label: string }>
}) {
	return (
		<div className="min-w-0 space-y-1.5">
			<Label htmlFor={id}>{label}</Label>
			<Select value={value} onValueChange={next => onChange(next ?? ALL)}>
				<SelectTrigger id={id} className="w-full">
					<SelectValue />
				</SelectTrigger>
				<SelectContent>
					<SelectItem value={ALL}>{allLabel}</SelectItem>
					{options.map(option => (
						<SelectItem key={option.value} value={option.value}>
							{option.label}
						</SelectItem>
					))}
				</SelectContent>
			</Select>
		</div>
	)
}

function LogRow({ item }: { item: SecretaryLogItem }) {
	const [open, setOpen] = React.useState(false)
	const detailsId = `secretary-log-details-${  item.id}`
	return (
		<li className="min-w-0 space-y-2 px-4 py-3 sm:px-6" data-testid="secretary-log-row">
			<div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
				<div className="min-w-0 space-y-1">
					<p className="text-foreground break-words font-medium">{item.action}</p>
					<p className="text-muted-foreground break-words text-sm">
						<span className="text-foreground">{personLabel(item.secretary)}</span>
						{item.enp ? <> · for {personLabel(item.enp)}</> : null}
					</p>
					{item.target ? (
						<p className="text-muted-foreground break-words text-sm">{item.target}</p>
					) : null}
				</div>
				<div className="flex shrink-0 flex-wrap items-center gap-2 sm:flex-col sm:items-end">
					<time
						dateTime={item.occurredAt}
						className="text-muted-foreground whitespace-nowrap text-sm"
					>
						{formatManilaDateTime(item.occurredAt)}
					</time>
					<Badge variant="secondary">{SECRETARY_LOG_CATEGORY_LABELS[item.category]}</Badge>
				</div>
			</div>
			<Button
				type="button"
				size="sm"
				variant="ghost"
				className="h-7 px-2"
				aria-expanded={open}
				aria-controls={detailsId}
				onClick={() => setOpen(value => !value)}
			>
				{open ? "Hide details" : "Details"}
			</Button>
			{open ? (
				<dl
					id={detailsId}
					className="bg-muted/40 grid grid-cols-1 gap-x-6 gap-y-1 rounded-lg border p-3 text-sm sm:grid-cols-[minmax(0,10rem)_minmax(0,1fr)]"
				>
					<dt className="text-muted-foreground">When (Asia/Manila)</dt>
					<dd className="text-foreground break-words">{formatManilaDateTime(item.occurredAt)}</dd>
					{item.secretary?.email ? (
						<>
							<dt className="text-muted-foreground">Secretary email</dt>
							<dd className="text-foreground break-all">{item.secretary.email}</dd>
						</>
					) : null}
					{item.details.map((detail, index) => (
						<React.Fragment key={detail.label + index}>
							<dt className="text-muted-foreground">{detail.label}</dt>
							<dd className="text-foreground break-all font-mono text-xs">{detail.value}</dd>
						</React.Fragment>
					))}
				</dl>
			) : null}
		</li>
	)
}

/** Enterprise admin "Secretary logs": every recorded action by this firm's secretaries. */
export function AdminSecretaryLogsContent() {
	const [filters, setFilters] = React.useState<Filters>(EMPTY_FILTERS)
	const [page, setPage] = React.useState(1)
	const logsQ = useAdminSecretaryLogsQuery(toSecretaryLogsInput(filters, page))
	const data = logsQ.data
	const items = data?.items ?? []
	const total = data?.total ?? 0
	const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE))
	const filtered = JSON.stringify(filters) !== JSON.stringify(EMPTY_FILTERS)

	const update = (patch: Partial<Filters>) => {
		setFilters(current => ({ ...current, ...patch }))
		setPage(1)
	}

	return (
		<div className="space-y-6">
			<Card>
				<CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
					<div className="space-y-1">
						<CardTitle>Filters</CardTitle>
						<p className="text-muted-foreground text-sm">Times are shown in Asia/Manila.</p>
					</div>
					{filtered ? (
						<Button size="sm" variant="outline" onClick={() => update(EMPTY_FILTERS)}>
							Clear filters
						</Button>
					) : null}
				</CardHeader>
				<CardContent className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
					<FilterSelect
						id="secretary-logs-secretary"
						label="Secretary"
						value={filters.secretaryUserId}
						onChange={value => update({ secretaryUserId: value })}
						allLabel="All secretaries"
						options={(data?.secretaries ?? []).map(person => ({
							value: person.id,
							label: personLabel(person),
						}))}
					/>
					<FilterSelect
						id="secretary-logs-category"
						label="Action"
						value={filters.category}
						onChange={value => update({ category: value })}
						allLabel="All actions"
						options={SECRETARY_LOG_CATEGORIES.map(category => ({
							value: category,
							label: SECRETARY_LOG_CATEGORY_LABELS[category],
						}))}
					/>
					<FilterSelect
						id="secretary-logs-enp"
						label="ENP"
						value={filters.enpUserId}
						onChange={value => update({ enpUserId: value })}
						allLabel="All ENPs"
						options={(data?.enps ?? []).map(person => ({
							value: person.id,
							label: personLabel(person),
						}))}
					/>
					<div className="min-w-0 space-y-1.5">
						<Label htmlFor="secretary-logs-from">From</Label>
						<Input
							id="secretary-logs-from"
							type="date"
							value={filters.from}
							max={filters.to || undefined}
							onChange={event => update({ from: event.target.value })}
						/>
					</div>
					<div className="min-w-0 space-y-1.5">
						<Label htmlFor="secretary-logs-to">To</Label>
						<Input
							id="secretary-logs-to"
							type="date"
							value={filters.to}
							min={filters.from || undefined}
							onChange={event => update({ to: event.target.value })}
						/>
					</div>
				</CardContent>
			</Card>

			<Card>
				<CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
					<CardTitle>Activity</CardTitle>
					{data ? (
						<p className="text-muted-foreground text-sm">
							{total === 1 ? "1 action" : `${total.toLocaleString("en-PH")  } actions`}
						</p>
					) : null}
				</CardHeader>
				<CardContent className="px-0">
					{logsQ.isPending ? (
						<div className="space-y-3 px-6 py-2" aria-label="Loading secretary logs">
							<Skeleton className="h-14 w-full" />
							<Skeleton className="h-14 w-full" />
							<Skeleton className="h-14 w-full" />
						</div>
					) : logsQ.isError ? (
						<div className="flex flex-wrap items-center gap-3 px-6 py-4">
							<p role="alert" className="text-sm text-red-700 dark:text-red-300">
								{logsQ.error instanceof Error
									? logsQ.error.message
									: "Couldn't load secretary logs."}
							</p>
							<Button size="sm" variant="outline" onClick={() => void logsQ.refetch()}>
								Retry
							</Button>
						</div>
					) : items.length === 0 ? (
						<p className="text-muted-foreground px-6 py-8 text-center text-sm">
							{filtered
								? "No secretary actions match these filters."
								: "No secretary actions recorded yet."}
						</p>
					) : (
						<ul className="divide-y" aria-label="Secretary actions">
							{items.map(item => (
								<LogRow key={item.id} item={item} />
							))}
						</ul>
					)}
					{data && total > PAGE_SIZE ? (
						<div className="flex flex-wrap items-center justify-between gap-3 border-t px-4 pt-4 sm:px-6">
							<p className="text-muted-foreground text-sm">
								Page {page} of {pageCount}
							</p>
							<div className="flex gap-2">
								<Button
									size="sm"
									variant="outline"
									disabled={page <= 1}
									onClick={() => setPage(value => Math.max(1, value - 1))}
								>
									Previous
								</Button>
								<Button
									size="sm"
									variant="outline"
									disabled={page >= pageCount}
									onClick={() => setPage(value => Math.min(pageCount, value + 1))}
								>
									Next
								</Button>
							</div>
						</div>
					) : null}
				</CardContent>
			</Card>
		</div>
	)
}
