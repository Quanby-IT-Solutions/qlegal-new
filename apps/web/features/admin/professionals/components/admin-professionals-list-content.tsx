"use client"

import * as React from "react"
import Link from "next/link"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { AlertCircleIcon, Clock01Icon, Search01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { Button } from "@/core/components/ui/button"
import { Card, CardContent, CardHeader } from "@/core/components/ui/card"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { Progress } from "@/core/components/ui/progress"
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/core/components/ui/select"
import { Skeleton } from "@/core/components/ui/skeleton"
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/core/components/ui/table"
import { useProfessionalsQuery } from "@/features/admin/professionals/api/professionals.hooks"
import {
	CannotNotarizeChip,
	CertificateStatusBadge,
	CommissionValidity,
	ProfessionalAvatar,
	ProfessionalRoleBadge,
	ScStatus,
} from "@/features/admin/professionals/components/professional-badges"
import {
	cannotNotarizeChip,
	CERT_FILTER_LABEL,
	describeFilters,
	hasActiveFilters,
	parseProfessionalFilters,
	PROFESSIONALS_PAGE_SIZE,
	ROLE_FILTER_LABEL,
	SC_FILTER_LABEL,
	serializeProfessionalFilters,
	toListInput,
	type ProfessionalFilters,
} from "@/features/admin/professionals/lib/professionals-view"

const ALL = "all"

/** T-008 design §8: professionals list; filters live in the query string. */
export function AdminProfessionalsListContent() {
	const router = useRouter()
	const pathname = usePathname()
	const searchParams = useSearchParams()
	const filters = React.useMemo(() => parseProfessionalFilters(searchParams), [searchParams])
	const queryString = serializeProfessionalFilters(filters)

	const [searchInput, setSearchInput] = React.useState(filters.q)
	const update = React.useCallback(
		(patch: Partial<ProfessionalFilters>) => {
			const next = { ...filters, page: 1, ...patch }
			const qs = serializeProfessionalFilters(next)
			router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false })
		},
		[filters, pathname, router]
	)

	React.useEffect(() => {
		if (searchInput.trim() === filters.q.trim()) return
		const timer = window.setTimeout(() => update({ q: searchInput }), 250)
		return () => window.clearTimeout(timer)
	}, [searchInput, filters.q, update])

	const listQ = useProfessionalsQuery(toListInput(filters))
	const items = listQ.data?.items ?? []
	const total = listQ.data?.total ?? 0
	const totalPages = Math.max(1, Math.ceil(total / PROFESSIONALS_PAGE_SIZE))
	const page = filters.page
	const filtered = hasActiveFilters(filters)

	const clearFilters = () => {
		setSearchInput("")
		router.replace(pathname, { scroll: false })
	}

	return (
		<Card className="border-border/80 bg-card/80 shadow-sm shadow-black/5 dark:shadow-black/20">
			<CardHeader className="border-border gap-4 border-b pb-4">
				<div className="flex flex-col gap-3 lg:flex-row lg:flex-wrap lg:items-end">
					<div className="relative w-full lg:max-w-sm">
						<HugeiconsIcon
							icon={Search01Icon}
							className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
							strokeWidth={1.8}
						/>
						<Input
							value={searchInput}
							onChange={event => setSearchInput(event.target.value)}
							placeholder="Name, email, exact Roll or NPN"
							aria-label="Search professionals"
							className="h-10 rounded-xl pl-9"
						/>
					</div>
					<FilterSelect
						id="professionals-role-filter"
						label="Role"
						value={filters.role ?? ALL}
						labels={ROLE_FILTER_LABEL}
						onChange={value =>
							update({ role: value === ALL ? null : (value as ProfessionalFilters["role"]) })
						}
					/>
					<FilterSelect
						id="professionals-certificate-filter"
						label="Certificate"
						value={filters.cert ?? ALL}
						labels={CERT_FILTER_LABEL}
						onChange={value =>
							update({ cert: value === ALL ? null : (value as ProfessionalFilters["cert"]) })
						}
					/>
					<FilterSelect
						id="professionals-sc-filter"
						label="SC status"
						value={filters.sc ?? ALL}
						labels={SC_FILTER_LABEL}
						onChange={value =>
							update({ sc: value === ALL ? null : (value as ProfessionalFilters["sc"]) })
						}
					/>
					<div className="flex gap-2">
						<Button
							type="button"
							variant={filters.expiring ? "secondary" : "outline"}
							className="h-10 rounded-xl"
							aria-pressed={filters.expiring}
							onClick={() => update({ expiring: !filters.expiring })}
						>
							<HugeiconsIcon icon={Clock01Icon} strokeWidth={2} aria-hidden />
							Expiring ≤30 days
						</Button>
						<Button
							type="button"
							variant={filters.missing ? "secondary" : "outline"}
							className="h-10 rounded-xl"
							aria-pressed={filters.missing}
							onClick={() => update({ missing: !filters.missing })}
						>
							<HugeiconsIcon icon={AlertCircleIcon} strokeWidth={2} aria-hidden />
							Missing credential
						</Button>
					</div>
				</div>
			</CardHeader>
			<CardContent className="p-0">
				{listQ.isPending ? (
					<div aria-busy="true" className="space-y-3 px-5 py-6">
						<span className="sr-only">Loading professionals</span>
						{Array.from({ length: 5 }, (_, i) => (
							<Skeleton key={i} className="h-10 w-full rounded-lg" />
						))}
					</div>
				) : listQ.isError ? (
					<div className="space-y-3 px-5 py-8" role="alert">
						<p className="text-sm font-medium text-red-700 dark:text-red-300">
							Couldn&apos;t load professionals
						</p>
						<p className="text-sm text-red-700 dark:text-red-300">
							Something went wrong on our side. Your filters are kept.
						</p>
						<Button type="button" size="sm" variant="outline" onClick={() => listQ.refetch()}>
							Try again
						</Button>
					</div>
				) : items.length === 0 ? (
					filtered ? (
						<div className="space-y-3 px-5 py-8">
							<p className="text-foreground text-sm font-medium">No professionals match</p>
							<p className="text-muted-foreground text-sm">
								No results for “{filters.q.trim()}” with {describeFilters(filters)}. Roll and NPN
								search needs the exact number.
							</p>
							<Button type="button" size="sm" variant="outline" onClick={clearFilters}>
								Clear filters
							</Button>
						</div>
					) : (
						<div className="space-y-1 px-5 py-8">
							<p className="text-foreground text-sm font-medium">No professionals yet</p>
							<p className="text-muted-foreground text-sm">
								Lawyers appear here after they start ENP setup. Nothing to review right now.
							</p>
						</div>
					)
				) : (
					<div className="overflow-x-auto">
						<Table aria-busy={listQ.isFetching ? true : undefined}>
							<TableHeader>
								<TableRow className="bg-muted/50 hover:bg-muted/70">
									<TableHead className="pl-5">Professional</TableHead>
									<TableHead>Contact</TableHead>
									<TableHead>Role</TableHead>
									<TableHead>Certificate</TableHead>
									<TableHead>SC status</TableHead>
									<TableHead>Commission valid until</TableHead>
									<TableHead>Credentials</TableHead>
									<TableHead>Sub-org</TableHead>
									<TableHead className="pr-5 text-right">
										<span className="sr-only">Open</span>
									</TableHead>
								</TableRow>
							</TableHeader>
							<TableBody>
								{items.map(row => {
									const chip = cannotNotarizeChip(row.role, row.notarization, row.sc.status)
									return (
										<TableRow key={row.userId} className="hover:bg-muted/50">
											<TableCell className="pl-5">
												<div className="flex items-center gap-3">
													<ProfessionalAvatar name={row.displayName} photoUrl={row.photoUrl} />
													<span className="text-foreground font-medium">{row.displayName}</span>
												</div>
											</TableCell>
											<TableCell className="text-xs">
												<div>{row.email}</div>
												{row.phoneE164 ? (
													<div className="text-muted-foreground">{row.phoneE164}</div>
												) : null}
											</TableCell>
											<TableCell>
												<div className="flex flex-col items-start gap-1">
													<ProfessionalRoleBadge role={row.role} label={row.roleLabel} />
													<CannotNotarizeChip text={chip} />
												</div>
											</TableCell>
											<TableCell>
												<CertificateStatusBadge status={row.certificateStatus} />
											</TableCell>
											<TableCell>
												<ScStatus status={row.sc.status} syncedAt={row.sc.syncedAt} />
											</TableCell>
											<TableCell>
												<CommissionValidity
													validUntil={row.commissionValidUntil}
													validity={row.validity}
													daysLeft={row.daysLeft}
												/>
											</TableCell>
											<TableCell className="min-w-40 text-xs">
												<div>
													{row.credentials.present}/{row.credentials.total} credentials
												</div>
												<Progress
													value={(row.credentials.present / row.credentials.total) * 100}
													aria-label={`${row.credentials.present} of ${row.credentials.total} credentials`}
													className="mt-1"
												/>
												{row.credentials.missing.length ? (
													<div className="mt-1 text-amber-800 dark:text-amber-300">
														Missing: {row.credentials.missing.join(", ")}
													</div>
												) : null}
											</TableCell>
											<TableCell className="text-xs">
												{row.subOrgName ?? <span className="text-muted-foreground">—</span>}
											</TableCell>
											<TableCell className="pr-5 text-right">
												<Button
													size="sm"
													variant="outline"
													nativeButton={false}
													render={
														<Link
															href={`/admin/professionals/${encodeURIComponent(row.userId)}${queryString ? `?${queryString}` : ""}`}
														/>
													}
													aria-label={`Open ${row.displayName}`}
												>
													Open
												</Button>
											</TableCell>
										</TableRow>
									)
								})}
							</TableBody>
						</Table>
					</div>
				)}
				<div className="border-border flex flex-col items-center gap-2 border-t px-5 py-4 sm:flex-row sm:justify-between">
					<p className="text-muted-foreground text-xs">
						{total === 0
							? "0 professionals"
							: `Showing ${(page - 1) * PROFESSIONALS_PAGE_SIZE + 1}–${Math.min(page * PROFESSIONALS_PAGE_SIZE, total)} of ${total.toLocaleString("en-PH")} professionals`}{" "}
						· Page {page} of {totalPages}
					</p>
					<div className="flex items-center gap-2">
						<Button
							type="button"
							size="sm"
							variant="outline"
							disabled={page <= 1 || listQ.isFetching}
							onClick={() => update({ page: Math.max(1, page - 1) })}
						>
							Previous
						</Button>
						<Button
							type="button"
							size="sm"
							variant="outline"
							disabled={page >= totalPages || listQ.isFetching}
							onClick={() => update({ page: Math.min(totalPages, page + 1) })}
						>
							Next
						</Button>
					</div>
				</div>
			</CardContent>
		</Card>
	)
}

function FilterSelect({
	id,
	label,
	value,
	labels,
	onChange,
}: {
	id: string
	label: string
	value: string
	labels: Record<string, string>
	onChange: (value: string) => void
}) {
	return (
		<div className="flex items-center gap-2">
			<Label htmlFor={id} className="text-muted-foreground text-xs whitespace-nowrap">
				{label}
			</Label>
			<Select value={value} onValueChange={next => onChange(String(next ?? ALL))}>
				<SelectTrigger id={id} className="h-10 w-40 rounded-xl">
					<SelectValue>{labels[value] ?? labels[ALL]}</SelectValue>
				</SelectTrigger>
				<SelectContent>
					{Object.entries(labels).map(([key, text]) => (
						<SelectItem key={key} value={key}>
							{text}
						</SelectItem>
					))}
				</SelectContent>
			</Select>
		</div>
	)
}
