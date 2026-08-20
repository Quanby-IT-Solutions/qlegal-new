"use client"

import * as React from "react"
import {
	Csv01Icon,
	Loading03Icon,
	MoreHorizontalCircle01Icon,
	Pdf01Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import type { UseMutationResult } from "@tanstack/react-query"
import { toast } from "sonner"

import type { AdminUser, UserRole } from "@repo/contracts"

import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "@/core/components/ui/alert-dialog"
import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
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
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "@/core/components/ui/dropdown-menu"
import { Input } from "@/core/components/ui/input"
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/core/components/ui/select"
import { Skeleton } from "@/core/components/ui/skeleton"
import { Spinner } from "@/core/components/ui/spinner"
import { Switch } from "@/core/components/ui/switch"
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/core/components/ui/table"
import { cn } from "@/core/lib/utils"
import {
	useAdminUsersQuery,
	useReinstateCertificateMutation,
	useRestoreUserMutation,
	useRevokeCertificateMutation,
	useSetComplianceAccessMutation,
	useSetEnpScCommissionStatusMutation,
	useSoftDeleteUserMutation,
	useSyncEnpScCommissionFromScMutation,
} from "@/features/admin/api/admin.hooks"
import { adminCertificateViewHref } from "@/features/admin/lib/admin-certificate-view-url"
import {
	downloadAdminUsersCsv,
	downloadAdminUsersPdf,
} from "@/features/admin/lib/export-admin-users"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import { EnpCertificateViewModal } from "@/features/dashboard/components/enp-certificate-view-modal"
import {
	adminLmsCertificateDownloadHref,
	isQlearnCertificateId,
} from "@/features/integration/lib/lms-certificate-download"
import { env } from "@/env"

const SC_COMMISSION_STATUS_OPTIONS = [
	"active",
	"inactive",
	"cancelled",
	"revoked",
	"disqualified",
	"suspended",
	"unknown",
] as const

type ScCommissionStatusOption = (typeof SC_COMMISSION_STATUS_OPTIONS)[number]

const ROLE_LABELS: Record<UserRole, string> = {
	admin: "Admin",
	super_admin: "Super Admin",
	enp: "ENP",
	client: "Client",
	sub_org_admin: "Sub-org admin",
	secretary: "Secretary",
	warehouse: "Warehouse",
}

function hasBuiltInComplianceAccess(role: UserRole): boolean {
	return role === "admin" || role === "super_admin"
}

const STATUS_BADGE: Record<"active" | "deleted", "default" | "destructive"> = {
	active: "default",
	deleted: "destructive",
}

const STATUS_LABEL: Record<"active" | "deleted", string> = {
	active: "Active",
	deleted: "Deactivated",
}

type DatePreset = "all" | "today" | "7d" | "30d"
type CertificateFilter = "all" | "qlearn" | "issued_today" | "issued_7d" | "issued_30d"

const DATE_PRESET_LABELS: Record<DatePreset, string> = {
	"all": "All time",
	"today": "Today",
	"7d": "Last 7 days",
	"30d": "Last 30 days",
}

const CERTIFICATE_FILTER_LABELS: Record<CertificateFilter, string> = {
	all: "All certificates",
	qlearn: "QLearn certificates",
	issued_today: "Issued today",
	issued_7d: "Issued last 7 days",
	issued_30d: "Issued last 30 days",
}

function startOfLocalDay(d: Date): Date {
	const copy = new Date(d)
	copy.setHours(0, 0, 0, 0)
	return copy
}

function matchesDatePreset(createdAt: string, preset: DatePreset): boolean {
	if (preset === "all") return true
	const created = new Date(createdAt)
	if (Number.isNaN(created.getTime())) return true

	const todayStart = startOfLocalDay(new Date())
	if (preset === "today") {
		return created >= todayStart
	}

	const from = new Date(todayStart)
	from.setDate(from.getDate() - (preset === "7d" ? 6 : 29))
	return created >= from
}

function hasQlearnCertificate(user: AdminUser): boolean {
	if (user.role !== "enp") return false
	return user.hasQlearnCertificate ?? isQlearnCertificateId(user.certificateId)
}

function getCertificateIssuedAt(user: AdminUser): Date | null {
	if (!hasQlearnCertificate(user) || !user.courseCompletedAt) return null
	const issuedAt = new Date(user.courseCompletedAt)
	return Number.isNaN(issuedAt.getTime()) ? null : issuedAt
}

function matchesCertificateFilter(user: AdminUser, filter: CertificateFilter): boolean {
	if (filter === "all") return true

	const issuedAt = getCertificateIssuedAt(user)
	if (filter === "qlearn") return hasQlearnCertificate(user)
	if (!issuedAt) return false

	const todayStart = startOfLocalDay(new Date())
	if (filter === "issued_today") {
		return issuedAt >= todayStart
	}

	const from = new Date(todayStart)
	from.setDate(from.getDate() - (filter === "issued_7d" ? 6 : 29))
	return issuedAt >= from
}

function buildCertificateIssuanceDailyCounts(users: AdminUser[], days: number) {
	const todayStart = startOfLocalDay(new Date())
	const daily = new Map<string, number>()

	for (let index = days - 1; index >= 0; index -= 1) {
		const day = new Date(todayStart)
		day.setDate(day.getDate() - index)
		daily.set(day.toISOString().slice(0, 10), 0)
	}

	for (const user of users) {
		const issuedAt = getCertificateIssuedAt(user)
		if (!issuedAt) continue
		const dayKey = startOfLocalDay(issuedAt).toISOString().slice(0, 10)
		if (!daily.has(dayKey)) continue
		daily.set(dayKey, (daily.get(dayKey) ?? 0) + 1)
	}

	return Array.from(daily.entries()).map(([date, count]) => ({
		date,
		label: new Date(`${date}T00:00:00`).toLocaleDateString(undefined, {
			month: "short",
			day: "numeric",
		}),
		count,
	}))
}

function canManagePlatformAccess(user: AdminUser): boolean {
	return !hasBuiltInComplianceAccess(user.role)
}

const USERS_PAGE_SIZE = 10

const apiBase = env.NEXT_PUBLIC_API_BASE_URL.replace(/\/$/, "")

function formatCreatedAt(iso: string): string {
	const d = new Date(iso)
	if (Number.isNaN(d.getTime())) return iso.slice(0, 16)
	return d.toLocaleString(undefined, {
		year: "numeric",
		month: "2-digit",
		day: "2-digit",
		hour: "numeric",
		minute: "2-digit",
	})
}

function userStatus(user: AdminUser): "active" | "deleted" {
	return user.isActive ? "active" : "deleted"
}

function isCertificateRevoked(user: AdminUser): boolean {
	return user.certificateStatus === "revoked"
}

function scStatusBadgeVariant(
	status: string | null | undefined
): "default" | "secondary" | "destructive" | "outline" {
	if (!status) return "outline"
	const lower = status.toLowerCase()
	if (lower === "active") return "default"
	if (lower === "inactive") return "secondary"
	return "destructive"
}

export function AdminUsersContent() {
	const profileQ = useAuthProfileMeQuery()
	const canMutateUsers = profileQ.data?.role === "admin" || profileQ.data?.role === "super_admin"
	const { data: users = [], isPending, isError, error, refetch } = useAdminUsersQuery()
	const reinstateCert = useReinstateCertificateMutation()
	const revokeCert = useRevokeCertificateMutation()
	const softDeleteUser = useSoftDeleteUserMutation()
	const restoreUser = useRestoreUserMutation()
	const setScCommissionStatus = useSetEnpScCommissionStatusMutation()
	const syncScCommission = useSyncEnpScCommissionFromScMutation()
	const complianceAccess = useSetComplianceAccessMutation()

	const [search, setSearch] = React.useState("")
	const [roleFilter, setRoleFilter] = React.useState<UserRole | "all">("all")
	const [datePreset, setDatePreset] = React.useState<DatePreset>("all")
	const [certificateFilter, setCertificateFilter] = React.useState<CertificateFilter>("all")
	const [showDeleted, setShowDeleted] = React.useState(false)
	const [page, setPage] = React.useState(0)
	const [exporting, setExporting] = React.useState<"csv" | "pdf" | null>(null)
	const kpis = React.useMemo(() => {
		const active = users.filter(u => u.isActive).length
		const deleted = users.filter(u => !u.isActive).length
		const enps = users.filter(u => u.role === "enp" && u.isActive).length
		const qlearnCertificates = users.filter(hasQlearnCertificate).length
		const issuedToday = users.filter(user => matchesCertificateFilter(user, "issued_today")).length
		return { total: users.length, active, deleted, enps, qlearnCertificates, issuedToday }
	}, [users])
	const certificateIssuanceDaily = React.useMemo(
		() => buildCertificateIssuanceDailyCounts(users, 7),
		[users]
	)

	const filtered = React.useMemo(() => {
		const q = search.trim().toLowerCase()
		return users.filter(u => {
			if (!showDeleted && !u.isActive) return false
			if (roleFilter !== "all" && u.role !== roleFilter) return false
			if (!matchesDatePreset(u.createdAt, datePreset)) return false
			if (!matchesCertificateFilter(u, certificateFilter)) return false
			if (
				q &&
				!u.name.toLowerCase().includes(q) &&
				!u.email.toLowerCase().includes(q) &&
				!u.id.toLowerCase().includes(q) &&
				!(u.phone?.toLowerCase().includes(q) ?? false)
			) {
				return false
			}
			return true
		})
	}, [users, showDeleted, roleFilter, datePreset, certificateFilter, search])
	const pageOffset = page * USERS_PAGE_SIZE
	const visibleUsers = filtered.slice(pageOffset, pageOffset + USERS_PAGE_SIZE)
	const rangeStart = filtered.length > 0 ? pageOffset + 1 : 0
	const rangeEnd = Math.min(pageOffset + visibleUsers.length, filtered.length)

	React.useEffect(() => {
		setPage(0)
	}, [search, roleFilter, datePreset, certificateFilter, showDeleted])

	React.useEffect(() => {
		if (filtered.length === 0 || pageOffset < filtered.length) return
		setPage(Math.max(0, Math.ceil(filtered.length / USERS_PAGE_SIZE) - 1))
	}, [filtered.length, pageOffset])

	const handleComplianceToggle = async (user: AdminUser, granted: boolean) => {
		await complianceAccess.mutateAsync({ userId: user.id, granted })
	}

	const exportMeta = React.useMemo(
		() => ({
			search,
			roleFilter,
			datePresetLabel: DATE_PRESET_LABELS[datePreset],
			certificateFilterLabel: CERTIFICATE_FILTER_LABELS[certificateFilter],
			showDeactivated: showDeleted,
		}),
		[search, roleFilter, datePreset, certificateFilter, showDeleted]
	)

	function handleExportCsv() {
		if (filtered.length === 0) {
			toast.error("No users match the current filters.")
			return
		}
		setExporting("csv")
		try {
			downloadAdminUsersCsv(filtered, exportMeta)
			toast.success(`Exported ${filtered.length} user${filtered.length === 1 ? "" : "s"} as CSV.`)
		} catch {
			toast.error("Could not generate CSV.")
		} finally {
			setExporting(null)
		}
	}

	async function handleExportPdf() {
		if (filtered.length === 0) {
			toast.error("No users match the current filters.")
			return
		}
		setExporting("pdf")
		try {
			await downloadAdminUsersPdf(filtered, exportMeta)
			toast.success(`Exported ${filtered.length} user${filtered.length === 1 ? "" : "s"} as PDF.`)
		} catch {
			toast.error("Could not generate PDF.")
		} finally {
			setExporting(null)
		}
	}

	return (
		<div className="space-y-6">
			<div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-6">
				<KpiTile label="Total" value={kpis.total} />
				<KpiTile label="Active" value={kpis.active} />
				<KpiTile label="Deactivated" value={kpis.deleted} />
				<KpiTile label="ENPs" value={kpis.enps} />
				<KpiTile label="QLearn Certs" value={kpis.qlearnCertificates} />
				<KpiTile label="Issued Today" value={kpis.issuedToday} />
			</div>

			<Card>
				<CardHeader>
					<CardTitle>ENP Certificate Issuance</CardTitle>
				</CardHeader>
				<CardContent>
					<div className="grid gap-3 sm:grid-cols-7">
						{certificateIssuanceDaily.map(day => (
							<div key={day.date} className="rounded-lg border p-3">
								<p className="text-muted-foreground text-xs font-medium uppercase">{day.label}</p>
								<p className="text-2xl font-bold">{day.count}</p>
							</div>
						))}
					</div>
				</CardContent>
			</Card>

			<Card>
				<CardHeader>
					<CardTitle>Users</CardTitle>
				</CardHeader>
				<CardContent className="space-y-4">
					{isError && (
						<div className="bg-destructive/10 text-destructive flex flex-wrap items-center justify-between gap-2 rounded-lg p-3 text-sm">
							<span>{error instanceof Error ? error.message : "Failed to load users"}</span>
							<Button variant="outline" size="sm" onClick={() => refetch()}>
								Retry
							</Button>
						</div>
					)}

					<div className="flex flex-wrap items-center gap-3">
						<Input
							placeholder="Search by name, email, phone, or user ID…"
							value={search}
							onChange={e => setSearch(e.target.value)}
							className="max-w-sm"
						/>
						<Select value={roleFilter} onValueChange={v => setRoleFilter(v as UserRole | "all")}>
							<SelectTrigger className="w-40">
								<SelectValue />
							</SelectTrigger>
							<SelectContent>
								<SelectItem value="all">All roles</SelectItem>
								{(Object.keys(ROLE_LABELS) as UserRole[]).map(r => (
									<SelectItem key={r} value={r}>
										{ROLE_LABELS[r]}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
						<Select value={datePreset} onValueChange={v => setDatePreset(v as DatePreset)}>
							<SelectTrigger className="w-40">
								<SelectValue />
							</SelectTrigger>
							<SelectContent>
								{(Object.keys(DATE_PRESET_LABELS) as DatePreset[]).map(preset => (
									<SelectItem key={preset} value={preset}>
										{DATE_PRESET_LABELS[preset]}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
						<Select
							value={certificateFilter}
							onValueChange={v => setCertificateFilter(v as CertificateFilter)}
						>
							<SelectTrigger className="w-44">
								<SelectValue />
							</SelectTrigger>
							<SelectContent>
								{(Object.keys(CERTIFICATE_FILTER_LABELS) as CertificateFilter[]).map(filter => (
									<SelectItem key={filter} value={filter}>
										{CERTIFICATE_FILTER_LABELS[filter]}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
						<label className="text-muted-foreground flex items-center gap-2 text-sm">
							<Switch checked={showDeleted} onCheckedChange={setShowDeleted} />
							Show deactivated
						</label>
						<div className="ml-auto flex flex-wrap items-center gap-2">
							<Button
								type="button"
								variant="outline"
								size="sm"
								disabled={exporting !== null || isPending || filtered.length === 0}
								onClick={handleExportCsv}
								aria-label="Export filtered users as CSV"
							>
								{exporting === "csv" ? (
									<HugeiconsIcon
										icon={Loading03Icon}
										className="size-3.5 animate-spin"
										strokeWidth={2}
									/>
								) : (
									<HugeiconsIcon icon={Csv01Icon} className="size-3.5" strokeWidth={2} />
								)}
								Export CSV
							</Button>
							<Button
								type="button"
								variant="outline"
								size="sm"
								disabled={exporting !== null || isPending || filtered.length === 0}
								onClick={() => void handleExportPdf()}
								aria-label="Export filtered users as PDF"
							>
								{exporting === "pdf" ? (
									<HugeiconsIcon
										icon={Loading03Icon}
										className="size-3.5 animate-spin"
										strokeWidth={2}
									/>
								) : (
									<HugeiconsIcon icon={Pdf01Icon} className="size-3.5" strokeWidth={2} />
								)}
								Export PDF
							</Button>
						</div>
					</div>
					<p className="text-muted-foreground text-xs">
						<strong>Deactivate</strong> blocks sign-in and platform use.{" "}
						<strong>Audit access</strong> only grants the compliance audit pages. For ENPs, use{" "}
						<strong>SC status</strong> or revoke certificate to block notarial acts.
						{" "}QLearn certificate filters and issuance counts are based on ENP course completion records.
					</p>
					<div className="flex flex-wrap items-center gap-2 text-sm">
						<Badge variant="secondary" className="tabular-nums">
							{filtered.length.toLocaleString()} matching user
							{filtered.length === 1 ? "" : "s"}
						</Badge>
						{certificateFilter !== "all" ? (
							<Badge variant="outline">{CERTIFICATE_FILTER_LABELS[certificateFilter]}</Badge>
						) : null}
						{roleFilter !== "all" ? (
							<Badge variant="outline">{ROLE_LABELS[roleFilter]}</Badge>
						) : null}
						{datePreset !== "all" ? (
							<Badge variant="outline">{DATE_PRESET_LABELS[datePreset]}</Badge>
						) : null}
					</div>

					<div className="overflow-x-auto rounded-lg border">
						<Table>
							<TableHeader>
								<TableRow className="hover:bg-transparent">
									<TableHead className="min-w-[12rem]">User</TableHead>
									<TableHead>Role</TableHead>
									<TableHead>Organization</TableHead>
									<TableHead>Account</TableHead>
									<TableHead className="text-center" title="Grants /compliance audit pages only">
										Audit access
									</TableHead>
									<TableHead className="min-w-[8rem]">SC status</TableHead>
									<TableHead className="min-w-[12rem]">QLearn Certificate</TableHead>
									<TableHead className="text-right">Actions</TableHead>
								</TableRow>
							</TableHeader>
							<TableBody>
								{isPending && <AdminUsersTableSkeleton />}
								{!isPending &&
									visibleUsers.map(user => {
										const status = userStatus(user)
										const isEnp = user.role === "enp"
										return (
											<TableRow key={user.id} className="align-middle">
												<TableCell>
													<div className="space-y-0.5">
														<p className="leading-tight font-medium">{user.name}</p>
														<p className="text-muted-foreground text-xs leading-tight">
															{user.email}
														</p>
														{user.phone ? (
															<p className="text-muted-foreground text-xs leading-tight">
																{user.phone}
															</p>
														) : null}
														<p
															className="text-muted-foreground/70 font-mono text-[0.65rem] leading-tight"
															title={user.id}
														>
															{user.id.slice(0, 8)}… · {formatCreatedAt(user.createdAt)}
														</p>
													</div>
												</TableCell>
												<TableCell>
													<Badge variant="secondary" className="font-normal">
														{ROLE_LABELS[user.role]}
													</Badge>
												</TableCell>
												<TableCell>
													{user.subOrgName ? (
														<span className="text-sm">{user.subOrgName}</span>
													) : (
														<span className="text-muted-foreground text-sm">—</span>
													)}
												</TableCell>
												<TableCell>
													<div className="flex flex-wrap items-center gap-1.5">
														<Badge variant={STATUS_BADGE[status]} className="capitalize">
															{STATUS_LABEL[status]}
														</Badge>
														<span className="text-muted-foreground text-xs capitalize">
															{user.identityStatus}
														</span>
													</div>
												</TableCell>
												<TableCell className="text-center">
													<Switch
														checked={user.complianceAuditAccess}
														disabled={
															complianceAccess.isPending ||
															!user.isActive ||
															hasBuiltInComplianceAccess(user.role)
														}
														onCheckedChange={checked => void handleComplianceToggle(user, checked)}
														aria-label={`Compliance audit access for ${user.name}`}
														title={
															hasBuiltInComplianceAccess(user.role)
																? "Platform operators already have compliance access"
																: "Grant /compliance audit access"
														}
													/>
												</TableCell>
												<TableCell>
													{isEnp ? (
														<EnpScCommissionBadge user={user} />
													) : (
														<span className="text-muted-foreground text-xs">—</span>
													)}
												</TableCell>
												<TableCell>
													{isEnp ? (
														<CertificateCell
															userId={user.id}
															certificateId={user.certificateId}
															fileObjectId={user.certificateFileObjectId}
														/>
													) : (
														<span className="text-muted-foreground text-xs">—</span>
													)}
												</TableCell>
												<TableCell className="text-right">
													<AdminUserActionsMenu
														user={user}
														canMutateUsers={canMutateUsers}
														softDeleteUser={softDeleteUser}
														restoreUser={restoreUser}
														revokeCert={revokeCert}
														reinstateCert={reinstateCert}
														setScCommissionStatus={setScCommissionStatus}
														syncScCommission={syncScCommission}
													/>
												</TableCell>
											</TableRow>
										)
									})}
								{!isPending && !isError && filtered.length === 0 && (
									<TableRow>
										<TableCell colSpan={8} className="text-muted-foreground py-8 text-center">
											No users match the current filters.
										</TableCell>
									</TableRow>
								)}
							</TableBody>
						</Table>
					</div>
					{!isPending && !isError && filtered.length > 0 && (
						<div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
							<p className="text-muted-foreground text-xs">
								Showing {rangeStart}–{rangeEnd} of {filtered.length}
							</p>
							<div className="flex gap-2">
								<Button
									variant="outline"
									size="sm"
									disabled={page === 0}
									onClick={() => setPage(current => Math.max(0, current - 1))}
								>
									Previous
								</Button>
								<Button
									variant="outline"
									size="sm"
									disabled={pageOffset + USERS_PAGE_SIZE >= filtered.length}
									onClick={() => setPage(current => current + 1)}
								>
									Next
								</Button>
							</div>
						</div>
					)}
				</CardContent>
			</Card>
		</div>
	)
}

function AdminUsersTableSkeleton() {
	return (
		<>
			{Array.from({ length: 10 }).map((_, index) => (
				<TableRow key={index} className="align-middle">
					<TableCell>
						<div className="space-y-2">
							<Skeleton className="h-4 w-40 max-w-full" />
							<Skeleton className="h-3 w-56 max-w-full" />
							<Skeleton className="h-3 w-32 max-w-full" />
						</div>
					</TableCell>
					<TableCell>
						<Skeleton className="h-5 w-24 rounded-full" />
					</TableCell>
					<TableCell>
						<Skeleton className="h-4 w-28 max-w-full" />
					</TableCell>
					<TableCell>
						<div className="flex items-center gap-2">
							<Skeleton className="h-5 w-16 rounded-full" />
							<Skeleton className="h-3 w-20" />
						</div>
					</TableCell>
					<TableCell className="text-center">
						<Skeleton className="mx-auto h-5 w-9 rounded-full" />
					</TableCell>
					<TableCell>
						<Skeleton className="h-5 w-24 rounded-full" />
					</TableCell>
					<TableCell>
						<Skeleton className="h-4 w-40 max-w-full" />
					</TableCell>
					<TableCell>
						<div className="flex justify-end">
							<Skeleton className="h-8 w-24 rounded-md" />
						</div>
					</TableCell>
				</TableRow>
			))}
		</>
	)
}

function CertificateCell({
	userId,
	certificateId,
	fileObjectId,
}: {
	userId: string
	certificateId?: string | null
	fileObjectId?: string | null
}) {
	const [modalOpen, setModalOpen] = React.useState(false)
	// Always hit the admin QLearn proxy by ENP user id — certificate_id in DB is optional cache.
	const viewHref = adminCertificateViewHref({
		apiBase,
		userId,
		certificateId,
		fileObjectId,
		allowLmsFetch: true,
	})
	const label = certificateId?.trim() || "Fetch from QLearn"
	const proxyHref = viewHref?.includes("/certificate/admin/")
		? adminLmsCertificateDownloadHref(userId, true)
		: viewHref
			? `${viewHref}?download=1`
			: null

	return (
		<div className="flex flex-col items-start gap-1.5">
			<p className={cn("text-xs break-all", certificateId ? "font-mono" : "text-muted-foreground")}>
				{label}
			</p>
			{viewHref ? (
				<>
					<Button type="button" variant="outline" size="sm" onClick={() => setModalOpen(true)}>
						View certificate
					</Button>
					<EnpCertificateViewModal
						open={modalOpen}
						onOpenChange={setModalOpen}
						certificateId={certificateId?.trim() || userId}
						proxyDownloadHref={proxyHref}
					/>
				</>
			) : null}
		</div>
	)
}

function EnpScCommissionBadge({ user }: { user: AdminUser }) {
	const label = user.scCommissionStatus ?? "Not synced"

	return (
		<div className="flex flex-wrap items-center gap-1.5">
			<Badge variant={scStatusBadgeVariant(user.scCommissionStatus)} className="capitalize">
				{label}
			</Badge>
			{user.scCommissionStatusAdminOverride ? (
				<span className="text-muted-foreground text-[0.65rem]">override</span>
			) : null}
		</div>
	)
}

type PendingDialog =
	| "deactivate"
	| "reactivate"
	| "revokeCert"
	| "reinstateCert"
	| "syncSc"
	| "editScStatus"
	| null

function AdminUserActionsMenu({
	user,
	canMutateUsers,
	softDeleteUser,
	restoreUser,
	revokeCert,
	reinstateCert,
	setScCommissionStatus,
	syncScCommission,
}: {
	user: AdminUser
	canMutateUsers: boolean
	softDeleteUser: UseMutationResult<{ ok: true }, Error, string, unknown>
	restoreUser: UseMutationResult<{ ok: true }, Error, string, unknown>
	revokeCert: UseMutationResult<{ ok: true }, Error, string, unknown>
	reinstateCert: UseMutationResult<{ ok: true }, Error, string, unknown>
	setScCommissionStatus: UseMutationResult<
		AdminUser,
		Error,
		{ userId: string; status: ScCommissionStatusOption },
		unknown
	>
	syncScCommission: UseMutationResult<AdminUser, Error, string, unknown>
}) {
	const [menuOpen, setMenuOpen] = React.useState(false)
	const [pendingDialog, setPendingDialog] = React.useState<PendingDialog>(null)
	const [scStatusDraft, setScStatusDraft] = React.useState<ScCommissionStatusOption>(
		(user.scCommissionStatus as ScCommissionStatusOption | null) ?? "active"
	)

	const isEnp = user.role === "enp"
	const manageAccess = canManagePlatformAccess(user)
	const certRevoked = isCertificateRevoked(user)
	const isBusy =
		softDeleteUser.isPending ||
		restoreUser.isPending ||
		revokeCert.isPending ||
		reinstateCert.isPending ||
		setScCommissionStatus.isPending ||
		syncScCommission.isPending

	const hasEnpActions = canMutateUsers && isEnp && user.isActive
	const hasAnyAction = canMutateUsers && (manageAccess || hasEnpActions)

	React.useEffect(() => {
		setScStatusDraft((user.scCommissionStatus as ScCommissionStatusOption | null) ?? "active")
	}, [user.scCommissionStatus, pendingDialog])

	const closeDialog = () => setPendingDialog(null)

	const openDialog = (dialog: PendingDialog) => {
		setMenuOpen(false)
		setPendingDialog(dialog)
	}

	if (!hasAnyAction) {
		return <span className="text-muted-foreground text-xs">—</span>
	}

	return (
		<>
			<DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
				<DropdownMenuTrigger
					render={
						<Button
							variant="outline"
							size="sm"
							className="size-8 p-0"
							disabled={isBusy}
							aria-label={`Actions for ${user.name}`}
						/>
					}
				>
					{isBusy ? (
						<Spinner className="size-4" />
					) : (
						<HugeiconsIcon icon={MoreHorizontalCircle01Icon} strokeWidth={2} className="size-4" />
					)}
				</DropdownMenuTrigger>
				<DropdownMenuContent align="end" className="w-52">
					{manageAccess && user.isActive ? (
						<DropdownMenuItem
							className="text-destructive focus:text-destructive"
							onSelect={() => openDialog("deactivate")}
						>
							Deactivate account
						</DropdownMenuItem>
					) : null}
					{manageAccess && !user.isActive ? (
						<DropdownMenuItem onSelect={() => openDialog("reactivate")}>
							Reactivate account
						</DropdownMenuItem>
					) : null}
					{hasEnpActions ? (
						<>
							{manageAccess ? <DropdownMenuSeparator /> : null}
							{certRevoked ? (
								<DropdownMenuItem onSelect={() => openDialog("reinstateCert")}>
									Reinstate certificate
								</DropdownMenuItem>
							) : (
								<DropdownMenuItem
									className="text-destructive focus:text-destructive"
									onSelect={() => openDialog("revokeCert")}
								>
									Revoke certificate
								</DropdownMenuItem>
							)}
							<DropdownMenuItem onSelect={() => openDialog("editScStatus")}>
								Edit SC commission status
							</DropdownMenuItem>
							<DropdownMenuItem onSelect={() => openDialog("syncSc")}>
								Sync SC status from Supreme Court
							</DropdownMenuItem>
						</>
					) : null}
				</DropdownMenuContent>
			</DropdownMenu>

			<AlertDialog
				open={pendingDialog === "deactivate"}
				onOpenChange={open => !open && closeDialog()}
			>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>Deactivate account?</AlertDialogTitle>
						<AlertDialogDescription>
							<strong>{user.name}</strong> ({user.email}) will be signed out and cannot sign in or
							use the platform until reactivated.
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel>Cancel</AlertDialogCancel>
						<AlertDialogAction
							className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
							disabled={softDeleteUser.isPending}
							onClick={() => {
								void softDeleteUser.mutateAsync(user.id).then(closeDialog)
							}}
						>
							{softDeleteUser.isPending ? "Deactivating…" : "Deactivate"}
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>

			<AlertDialog
				open={pendingDialog === "reactivate"}
				onOpenChange={open => !open && closeDialog()}
			>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>Reactivate account?</AlertDialogTitle>
						<AlertDialogDescription>
							Restore platform access for <strong>{user.name}</strong> ({user.email}).
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel>Cancel</AlertDialogCancel>
						<AlertDialogAction
							disabled={restoreUser.isPending}
							onClick={() => {
								void restoreUser.mutateAsync(user.id).then(closeDialog)
							}}
						>
							{restoreUser.isPending ? "Reactivating…" : "Reactivate"}
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>

			<AlertDialog
				open={pendingDialog === "revokeCert"}
				onOpenChange={open => !open && closeDialog()}
			>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>Revoke ENP certificate?</AlertDialogTitle>
						<AlertDialogDescription>
							<strong>{user.name}</strong> will not be able to perform notarial acts until the
							certificate is reinstated.
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel>Cancel</AlertDialogCancel>
						<AlertDialogAction
							className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
							disabled={revokeCert.isPending}
							onClick={() => {
								void revokeCert.mutateAsync(user.id).then(closeDialog)
							}}
						>
							{revokeCert.isPending ? "Revoking…" : "Revoke certificate"}
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>

			<AlertDialog
				open={pendingDialog === "reinstateCert"}
				onOpenChange={open => !open && closeDialog()}
			>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>Reinstate ENP certificate?</AlertDialogTitle>
						<AlertDialogDescription>
							Allow <strong>{user.name}</strong> to perform notarial acts again if other
							requirements are met.
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel>Cancel</AlertDialogCancel>
						<AlertDialogAction
							disabled={reinstateCert.isPending}
							onClick={() => {
								void reinstateCert.mutateAsync(user.id).then(closeDialog)
							}}
						>
							{reinstateCert.isPending ? "Reinstating…" : "Reinstate certificate"}
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>

			<AlertDialog open={pendingDialog === "syncSc"} onOpenChange={open => !open && closeDialog()}>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>Sync SC commission status?</AlertDialogTitle>
						<AlertDialogDescription>
							Pull the latest Supreme Court commission status for <strong>{user.name}</strong>. Any
							manual override will be cleared.
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel>Cancel</AlertDialogCancel>
						<AlertDialogAction
							disabled={syncScCommission.isPending}
							onClick={() => {
								void syncScCommission.mutateAsync(user.id).then(closeDialog)
							}}
						>
							{syncScCommission.isPending ? "Syncing…" : "Sync from SC"}
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>

			<Dialog open={pendingDialog === "editScStatus"} onOpenChange={open => !open && closeDialog()}>
				<DialogContent className="sm:max-w-md">
					<DialogHeader>
						<DialogTitle>Edit SC commission status</DialogTitle>
						<DialogDescription>
							Override the Supreme Court commission status for <strong>{user.name}</strong>. Blocked
							statuses prevent notarial acts.
						</DialogDescription>
					</DialogHeader>
					<div className="space-y-2">
						<Select
							value={scStatusDraft}
							onValueChange={value => setScStatusDraft(value as ScCommissionStatusOption)}
						>
							<SelectTrigger className="w-full">
								<SelectValue />
							</SelectTrigger>
							<SelectContent>
								{SC_COMMISSION_STATUS_OPTIONS.map(status => (
									<SelectItem key={status} value={status} className="capitalize">
										{status}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
					</div>
					<DialogFooter>
						<Button variant="outline" onClick={closeDialog}>
							Cancel
						</Button>
						<Button
							disabled={setScCommissionStatus.isPending}
							onClick={() => {
								void setScCommissionStatus
									.mutateAsync({ userId: user.id, status: scStatusDraft })
									.then(closeDialog)
							}}
						>
							{setScCommissionStatus.isPending ? "Saving…" : "Save status"}
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>
		</>
	)
}

function KpiTile({ label, value }: { label: string; value: number }) {
	return (
		<Card>
			<CardContent className="pt-6">
				<p className="text-muted-foreground text-xs font-medium uppercase">{label}</p>
				<p className="text-2xl font-bold">{value}</p>
			</CardContent>
		</Card>
	)
}
