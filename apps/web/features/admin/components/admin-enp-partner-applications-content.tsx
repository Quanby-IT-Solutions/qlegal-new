"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { Csv01Icon, Loading03Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import type { AdminEnpPartnerApplication } from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
import { Input } from "@/core/components/ui/input"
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
import { useAdminEnpPartnerApplicationsQuery } from "@/features/admin/api/admin.hooks"
import { downloadAdminEnpPartnerApplicationsCsv } from "@/features/admin/lib/export-admin-enp-partner-applications"
import { useEnpOnboardingSubOrgsQuery } from "@/features/enp-onboarding/api/enp-onboarding-sub-orgs.hooks"

const PAGE_SIZE = 20

type ApplicationStatus = AdminEnpPartnerApplication["status"]
type StatusFilter = ApplicationStatus | "all"
type PartnerFilter = string | "all"

const STATUS_OPTIONS: StatusFilter[] = ["all", "new", "under_review", "approved", "rejected"]

function prettyLabel(value: string): string {
	return value.replace(/_/g, " ")
}

function statusBadgeVariant(
	status: ApplicationStatus
): "default" | "secondary" | "outline" | "destructive" {
	switch (status) {
		case "new":
			return "outline"
		case "under_review":
			return "secondary"
		case "approved":
			return "default"
		case "rejected":
			return "destructive"
		default:
			return "outline"
	}
}

function enpStatusLabel(status: AdminEnpPartnerApplication["electronicNotaryStatus"]): string {
	switch (status) {
		case "yes":
			return "Commissioned ENP"
		case "pending":
			return "Application pending"
		case "no":
			return "Not commissioned"
		default:
			return prettyLabel(status)
	}
}

export function AdminEnpPartnerApplicationsContent({
	applicationsBasePath = "/admin/enp-partner-applications",
}: {
	applicationsBasePath?: string
}) {
	const router = useRouter()
	const [page, setPage] = React.useState(0)
	const [searchInput, setSearchInput] = React.useState("")
	const [query, setQuery] = React.useState("")
	const [status, setStatus] = React.useState<StatusFilter>("all")
	const [partnerFilter, setPartnerFilter] = React.useState<PartnerFilter>("all")
	const [exporting, setExporting] = React.useState(false)

	const subOrgsQ = useEnpOnboardingSubOrgsQuery()
	const subOrgs = subOrgsQ.data?.items ?? []

	React.useEffect(() => {
		const timer = window.setTimeout(() => {
			setQuery(searchInput.trim())
			setPage(0)
		}, 250)
		return () => window.clearTimeout(timer)
	}, [searchInput])

	const offset = page * PAGE_SIZE
	const applicationsQ = useAdminEnpPartnerApplicationsQuery({
		limit: PAGE_SIZE,
		offset,
		...(query ? { q: query } : {}),
		...(status !== "all" ? { status } : {}),
		...(partnerFilter !== "all" ? { subOrgId: partnerFilter } : {}),
	})

	const items = applicationsQ.data?.items ?? []
	const total = applicationsQ.data?.total ?? 0
	const canPrev = page > 0
	const canNext = offset + PAGE_SIZE < total
	const rangeStart = total > 0 ? offset + 1 : 0
	const rangeEnd = Math.min(offset + items.length, total)

	const selectedPartnerLabel =
		partnerFilter === "all"
			? "All partners"
			: (subOrgs.find(subOrg => subOrg.id === partnerFilter)?.name ?? "Partner")

	const exportMeta = React.useMemo(
		() => ({
			search: query,
			statusFilter: status,
			partnerFilter: selectedPartnerLabel,
		}),
		[query, status, selectedPartnerLabel]
	)

	function handleExportCsv() {
		if (items.length === 0) {
			toast.error("No loaded applications to export.")
			return
		}
		setExporting(true)
		try {
			downloadAdminEnpPartnerApplicationsCsv(items, exportMeta)
			toast.success(
				`Exported ${items.length} loaded application${items.length === 1 ? "" : "s"} as CSV.`
			)
		} catch {
			toast.error("Could not generate CSV.")
		} finally {
			setExporting(false)
		}
	}

	return (
		<Card>
			<CardHeader className="gap-4">
				<div>
					<CardTitle>ENP Partner Applications</CardTitle>
					<p className="text-muted-foreground mt-1 text-sm">
						Review ENP Partner Network applications submitted from the public form.
					</p>
				</div>
				<div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
					<div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
						<Input
							value={searchInput}
							onChange={event => setSearchInput(event.target.value)}
							placeholder="Search by name, email, law office, roll no…"
							className="sm:max-w-sm"
						/>
						<Select value={status} onValueChange={value => setStatus(value as StatusFilter)}>
							<SelectTrigger className="sm:w-48">
								<SelectValue>{status === "all" ? "All statuses" : prettyLabel(status)}</SelectValue>
							</SelectTrigger>
							<SelectContent>
								{STATUS_OPTIONS.map(option => (
									<SelectItem key={option} value={option}>
										{option === "all" ? "All statuses" : prettyLabel(option)}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
						<Select
							value={partnerFilter}
							onValueChange={value => {
								setPartnerFilter(value as PartnerFilter)
								setPage(0)
							}}
							disabled={subOrgsQ.isPending}
						>
							<SelectTrigger className="sm:w-52">
								<SelectValue>{selectedPartnerLabel}</SelectValue>
							</SelectTrigger>
							<SelectContent>
								<SelectItem value="all">All partners</SelectItem>
								{subOrgs.map(subOrg => (
									<SelectItem key={subOrg.id} value={subOrg.id}>
										{subOrg.name}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
					</div>
					<Button
						type="button"
						variant="outline"
						size="sm"
						disabled={exporting || applicationsQ.isPending || items.length === 0}
						onClick={handleExportCsv}
						aria-label="Export loaded applications page as CSV"
					>
						{exporting ? (
							<HugeiconsIcon
								icon={Loading03Icon}
								className="size-3.5 animate-spin"
								strokeWidth={2}
							/>
						) : (
							<HugeiconsIcon icon={Csv01Icon} className="size-3.5" strokeWidth={2} />
						)}
						Export page CSV
					</Button>
				</div>
			</CardHeader>
			<CardContent className="space-y-4">
				{applicationsQ.isPending ? (
					<div className="space-y-2">
						<Skeleton className="h-10 w-full" />
						<Skeleton className="h-10 w-full" />
						<Skeleton className="h-10 w-full" />
					</div>
				) : applicationsQ.isError ? (
					<p className="text-destructive text-sm" role="alert">
						{applicationsQ.error instanceof Error
							? applicationsQ.error.message
							: "Could not load ENP partner applications."}
					</p>
				) : items.length === 0 ? (
					<p className="text-muted-foreground text-sm">No applications found.</p>
				) : (
					<div className="overflow-x-auto">
						<Table>
							<TableHeader>
								<TableRow>
									<TableHead>Applicant</TableHead>
									<TableHead>Partner</TableHead>
									<TableHead>Law office</TableHead>
									<TableHead>ENP status</TableHead>
									<TableHead>Submitted</TableHead>
									<TableHead>Status</TableHead>
									<TableHead className="text-right">Action</TableHead>
								</TableRow>
							</TableHeader>
							<TableBody>
								{items.map(application => (
									<TableRow key={application.id}>
										<TableCell>
											<div className="font-medium">{application.fullName}</div>
											<div className="text-muted-foreground text-xs">{application.email}</div>
										</TableCell>
										<TableCell>
											{application.subOrgName ? (
												<div className="text-sm">{application.subOrgName}</div>
											) : (
												<span className="text-muted-foreground text-sm">—</span>
											)}
										</TableCell>
										<TableCell>{application.lawOffice}</TableCell>
										<TableCell>{enpStatusLabel(application.electronicNotaryStatus)}</TableCell>
										<TableCell>{new Date(application.createdAt).toLocaleString()}</TableCell>
										<TableCell>
											<Badge variant={statusBadgeVariant(application.status)}>
												{prettyLabel(application.status)}
											</Badge>
										</TableCell>
										<TableCell className="text-right">
											<Button
												type="button"
												variant="outline"
												size="sm"
												onClick={() => router.push(`${applicationsBasePath}/${application.id}`)}
											>
												View
											</Button>
										</TableCell>
									</TableRow>
								))}
							</TableBody>
						</Table>
					</div>
				)}

				<div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
					<p className="text-muted-foreground text-sm">
						{total > 0 ? `Showing ${rangeStart}–${rangeEnd} of ${total}` : "No results"}
					</p>
					<div className="flex gap-2">
						<Button
							type="button"
							variant="outline"
							size="sm"
							disabled={!canPrev}
							onClick={() => setPage(current => Math.max(current - 1, 0))}
						>
							Previous
						</Button>
						<Button
							type="button"
							variant="outline"
							size="sm"
							disabled={!canNext}
							onClick={() => setPage(current => current + 1)}
						>
							Next
						</Button>
					</div>
				</div>
			</CardContent>
		</Card>
	)
}
