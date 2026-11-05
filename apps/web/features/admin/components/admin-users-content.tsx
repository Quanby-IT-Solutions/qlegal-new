"use client"

import * as React from "react"
import {
	AiUserIcon,
	Certificate01Icon,
	ChartRingIcon,
	Csv01Icon,
	File01Icon,
	Loading03Icon,
	MoreHorizontalCircle01Icon,
	Pdf01Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { useQueryClient, type UseMutationResult } from "@tanstack/react-query"
import { toast } from "sonner"

import type {
	AccountTier,
	AdminListUsersInput,
	AdminUser,
	AdminUserRole,
	AdminUserSummary,
} from "@repo/contracts"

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
	fetchAllAdminUsers,
	useAdminUsersQuery,
	usePromoteUserToEnpMutation,
	useReinstateCertificateMutation,
	useRestoreUserMutation,
	useRevokeCertificateMutation,
	useSetComplianceAccessMutation,
	useSetEnpScCommissionStatusMutation,
	useSetUserAccountTierMutation,
	useSetUserEmailMfaMutation,
	useSetUserKycBypassMutation,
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
import { useEnpOnboardingSubOrgsQuery } from "@/features/enp-onboarding/api/enp-onboarding-sub-orgs.hooks"
import { adminLmsCertificateDownloadHref } from "@/features/integration/lib/lms-certificate-download"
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

const ROLE_LABELS: Record<AdminUserRole, string> = {
	admin: "Admin",
	super_admin: "Super Admin",
	enp: "ENP",
	lawyer: "Lawyer",
	client: "Client",
	sub_org_admin: "Sub-org admin",
	secretary: "Secretary",
	warehouse: "Warehouse",
	accounting: "Accounting",
	sales: "Sales",
}

function hasBuiltInComplianceAccess(role: AdminUserRole): boolean {
	return role === "admin" || role === "super_admin"
}

/** Mirrors `MFA_EXEMPT_PLATFORM_ROLES` in `@repo/auth/mfa-requirement`. */
function isMfaExemptRole(role: AdminUserRole): boolean {
	return role === "admin" || role === "super_admin" || role === "secretary"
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
type AccountStatusFilter = "active" | "all"

const DATE_PRESET_LABELS: Record<DatePreset, string> = {
	"all": "All time",
	"today": "Today",
	"7d": "Last 7 days",
	"30d": "Last 30 days",
}

const ACCOUNT_STATUS_LABELS: Record<AccountStatusFilter, string> = {
	active: "Active Only",
	all: "All Accounts",
}

function roleFilterLabelWithCount(
	role: AdminUserRole,
	summary: Pick<AdminUserSummary, "enps" | "lawyers" | "clients">
): string {
	if (role === "enp") return `${ROLE_LABELS[role]} (${summary.enps})`
	if (role === "lawyer") return `${ROLE_LABELS[role]} (${summary.lawyers ?? 0})`
	if (role === "client") return `${ROLE_LABELS[role]} (${summary.clients})`
	return ROLE_LABELS[role]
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

function formatChartDayLabel(date: Date): string {
	return date.toLocaleDateString(undefined, {
		month: "short",
		day: "numeric",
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
	const queryClient = useQueryClient()
	const profileQ = useAuthProfileMeQuery()
	const canMutateUsers = profileQ.data?.role === "admin" || profileQ.data?.role === "super_admin"
	const reinstateCert = useReinstateCertificateMutation()
	const revokeCert = useRevokeCertificateMutation()
	const softDeleteUser = useSoftDeleteUserMutation()
	const restoreUser = useRestoreUserMutation()
	const setScCommissionStatus = useSetEnpScCommissionStatusMutation()
	const syncScCommission = useSyncEnpScCommissionFromScMutation()
	const complianceAccess = useSetComplianceAccessMutation()
	const isSuperAdmin = profileQ.data?.role === "super_admin"
	const userEmailMfa = useSetUserEmailMfaMutation()

	const [searchInput, setSearchInput] = React.useState("")
	const [search, setSearch] = React.useState("")
	const [roleFilter, setRoleFilter] = React.useState<AdminUserRole | "all">("all")
	const [partnerFilter, setPartnerFilter] = React.useState<string | "all">("all")
	const [accountTierFilter, setAccountTierFilter] = React.useState<AccountTier | "all">("all")
	const [datePreset, setDatePreset] = React.useState<DatePreset>("all")
	const [showDeleted, setShowDeleted] = React.useState(false)
	const [page, setPage] = React.useState(0)
	const [exporting, setExporting] = React.useState<"csv" | "pdf" | null>(null)
	React.useEffect(() => {
		const timer = window.setTimeout(() => {
			setSearch(searchInput.trim())
			setPage(0)
		}, 250)
		return () => window.clearTimeout(timer)
	}, [searchInput])

	const subOrgsQ = useEnpOnboardingSubOrgsQuery()
	const subOrgs = subOrgsQ.data?.items ?? []
	const showPartnerFilter = roleFilter === "all" || roleFilter === "enp" || roleFilter === "lawyer"
	const selectedPartnerLabel =
		partnerFilter === "all"
			? "All partners"
			: (subOrgs.find(subOrg => subOrg.id === partnerFilter)?.name ?? "Partner")

	const summaryQueryInput = React.useMemo(
		() =>
			({
				page: 0,
				limit: 1,
				createdAtPreset: "all",
				certificateFilter: "all",
				includeDeleted: true,
			}) satisfies AdminListUsersInput,
		[]
	)
	const tableQueryInput = React.useMemo(
		() =>
			({
				page,
				limit: USERS_PAGE_SIZE,
				createdAtPreset: datePreset,
				certificateFilter: "all",
				includeDeleted: showDeleted,
				...(search ? { search } : {}),
				...(roleFilter !== "all" ? { role: roleFilter } : {}),
				...(accountTierFilter !== "all" ? { accountTier: accountTierFilter } : {}),
				...(showPartnerFilter && partnerFilter !== "all" ? { subOrgId: partnerFilter } : {}),
			}) satisfies AdminListUsersInput,
		[
			page,
			search,
			roleFilter,
			accountTierFilter,
			partnerFilter,
			showPartnerFilter,
			datePreset,
			showDeleted,
		]
	)
	const {
		data: tableData,
		isPending,
		isFetching,
		isError,
		error,
		refetch,
	} = useAdminUsersQuery(tableQueryInput)
	const { data: summaryData } = useAdminUsersQuery(summaryQueryInput)
	const visibleUsers = tableData?.items ?? []
	const total = tableData?.total ?? 0
	const summary = summaryData?.summary
	const visibleClientCount = visibleUsers.filter(user => user.role === "client").length
	const kpis = {
		total: summary?.total ?? 0,
		active: summary?.active ?? 0,
		deactivated: summary?.deactivated ?? 0,
		enps: summary?.enps ?? 0,
		lawyers: summary?.lawyers ?? 0,
		clients: Math.max(summary?.clients ?? 0, visibleClientCount),
		qlearnCertificates: summary?.qlearnCertificates ?? 0,
		issuedToday: summary?.issuedToday ?? 0,
		certificateIssuanceDaily: summary?.certificateIssuanceDaily ?? [],
	}
	const certificateIssuanceDaily = kpis.certificateIssuanceDaily
	const pageOffset = page * USERS_PAGE_SIZE
	const rangeStart = total > 0 ? pageOffset + 1 : 0
	const rangeEnd = Math.min(pageOffset + visibleUsers.length, total)

	React.useEffect(() => {
		setPage(0)
	}, [roleFilter, accountTierFilter, partnerFilter, datePreset, showDeleted])

	React.useEffect(() => {
		if (showPartnerFilter) return
		setPartnerFilter("all")
	}, [showPartnerFilter])

	React.useEffect(() => {
		if (total === 0 || pageOffset < total) return
		setPage(Math.max(0, Math.ceil(total / USERS_PAGE_SIZE) - 1))
	}, [total, pageOffset])

	function clearAllFilters() {
		setSearchInput("")
		setSearch("")
		setRoleFilter("all")
		setAccountTierFilter("all")
		setPartnerFilter("all")
		setDatePreset("all")
		setShowDeleted(false)
		setPage(0)
	}

	const handleComplianceToggle = async (user: AdminUser, granted: boolean) => {
		await complianceAccess.mutateAsync({ userId: user.id, granted })
	}

	const handleEmailMfaToggle = (user: AdminUser, enabled: boolean) => {
		void userEmailMfa
			.mutateAsync({ userId: user.id, enabled })
			.then(() => {
				toast.success(`Login MFA ${enabled ? "on" : "off"} for ${user.name}`)
			})
			.catch((err: unknown) => {
				toast.error(err instanceof Error ? err.message : "Could not update login MFA")
			})
	}

	const exportMeta = React.useMemo(
		() => ({
			search,
			roleFilter,
			datePresetLabel: DATE_PRESET_LABELS[datePreset],
			certificateFilterLabel: "All certificates",
			showDeactivated: showDeleted,
			partnerFilterLabel: showPartnerFilter ? selectedPartnerLabel : "N/A",
		}),
		[search, roleFilter, datePreset, showDeleted, showPartnerFilter, selectedPartnerLabel]
	)

	async function handleExportCsv() {
		if (total === 0) {
			toast.error("No users to export.")
			return
		}
		setExporting("csv")
		try {
			const allUsers = await fetchAllAdminUsers(queryClient, {
				createdAtPreset: datePreset,
				certificateFilter: "all",
				includeDeleted: showDeleted,
				...(search ? { search } : {}),
				...(roleFilter !== "all" ? { role: roleFilter } : {}),
				...(accountTierFilter !== "all" ? { accountTier: accountTierFilter } : {}),
				...(showPartnerFilter && partnerFilter !== "all" ? { subOrgId: partnerFilter } : {}),
			})
			if (allUsers.length === 0) {
				toast.error("No users to export.")
				return
			}
			downloadAdminUsersCsv(allUsers, exportMeta)
			toast.success(`Exported ${allUsers.length} user${allUsers.length === 1 ? "" : "s"} as CSV.`)
		} catch {
			toast.error("Could not generate CSV.")
		} finally {
			setExporting(null)
		}
	}

	async function handleExportPdf() {
		if (visibleUsers.length === 0) {
			toast.error("No loaded users to export.")
			return
		}
		setExporting("pdf")
		try {
			await downloadAdminUsersPdf(visibleUsers, exportMeta)
			toast.success(
				`Exported ${visibleUsers.length} loaded user${visibleUsers.length === 1 ? "" : "s"} as PDF.`
			)
		} catch {
			toast.error("Could not generate PDF.")
		} finally {
			setExporting(null)
		}
	}

	return (
		<div className="space-y-6">
			<div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
				<KpiTile
					label="QLearn Certs"
					value={kpis.qlearnCertificates}
					helper="Issued"
					icon={Certificate01Icon}
					tone="warning"
				/>
				<KpiTile
					label="ENPs"
					value={kpis.enps}
					helper="Approved commission certificate"
					icon={File01Icon}
					tone="info"
				/>
				<KpiTile
					label="Lawyers"
					value={kpis.lawyers}
					helper="QLearn done, no approved commission"
					icon={Certificate01Icon}
					tone="primary"
				/>
				<KpiTile
					label="Clients"
					value={kpis.clients}
					helper="Client accounts"
					icon={AiUserIcon}
					tone="primary"
				/>
			</div>

			<div className="grid gap-4 xl:grid-cols-[1.2fr_1fr]">
				<Card>
					<CardHeader className="flex flex-row items-center justify-between gap-3">
						<CardTitle>ENP Certificate Issuance</CardTitle>
						<div className="flex flex-wrap items-center gap-2">
							<Badge variant="outline">Last 7 days</Badge>
							<Badge variant="secondary" className="tabular-nums">
								Today · {formatChartDayLabel(new Date())} · {kpis.issuedToday}
							</Badge>
						</div>
					</CardHeader>
					<CardContent>
						<CertificateIssuanceChart data={certificateIssuanceDaily} />
					</CardContent>
				</Card>
				<Card>
					<CardHeader>
						<CardTitle>Users by Status</CardTitle>
					</CardHeader>
					<CardContent>
						<UsersStatusChart active={kpis.active} deactivated={kpis.deactivated} />
					</CardContent>
				</Card>
			</div>

			<div className="border-primary/15 bg-primary/5 text-foreground flex gap-2 rounded-lg border px-3 py-2 text-xs">
				<HugeiconsIcon
					icon={ChartRingIcon}
					strokeWidth={2}
					className="text-primary mt-0.5 size-4"
				/>
				<p>
					<strong>Deactivate</strong> blocks sign-in and platform use. <strong>Audit access</strong>{" "}
					only grants the compliance audit pages. For ENPs, use <strong>SC status</strong> or revoke
					certificate to block notarial acts. QLearn certificate filters and issuance counts are
					based on ENP course completion records.
				</p>
			</div>

			<Card>
				<CardHeader>
					<CardTitle>Filter Users</CardTitle>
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

					<div className="bg-muted/20 grid w-full gap-2 rounded-lg p-2 lg:grid-cols-[repeat(auto-fit,minmax(10rem,1fr))] lg:items-stretch">
						<AdminUsersFilterSelect
							label="Access Role"
							value={roleFilter}
							displayValue={
								roleFilter === "all" ? "All Roles" : roleFilterLabelWithCount(roleFilter, kpis)
							}
							onValueChange={value => {
								setRoleFilter(value as AdminUserRole | "all")
								setPage(0)
							}}
						>
							<AdminUsersFilterSelectItem value="all">All Roles</AdminUsersFilterSelectItem>
							{(Object.keys(ROLE_LABELS) as AdminUserRole[]).map(role => (
								<AdminUsersFilterSelectItem key={role} value={role}>
									{roleFilterLabelWithCount(role, kpis)}
								</AdminUsersFilterSelectItem>
							))}
						</AdminUsersFilterSelect>
						<AdminUsersFilterSelect
							label="Account Type"
							value={accountTierFilter}
							displayValue={
								accountTierFilter === "all"
									? "All Types"
									: (ACCOUNT_TIER_OPTIONS.find(option => option.value === accountTierFilter)
											?.label ?? accountTierFilter)
							}
							onValueChange={value => {
								setAccountTierFilter(value as AccountTier | "all")
								setPage(0)
							}}
						>
							<AdminUsersFilterSelectItem value="all">All Types</AdminUsersFilterSelectItem>
							{ACCOUNT_TIER_OPTIONS.map(option => (
								<AdminUsersFilterSelectItem key={option.value} value={option.value}>
									{option.label}
								</AdminUsersFilterSelectItem>
							))}
						</AdminUsersFilterSelect>
						{showPartnerFilter ? (
							<AdminUsersFilterSelect
								label="Onboarding partner"
								value={partnerFilter}
								displayValue={selectedPartnerLabel}
								onValueChange={value => {
									setPartnerFilter(value)
									setPage(0)
								}}
							>
								<AdminUsersFilterSelectItem value="all">All partners</AdminUsersFilterSelectItem>
								{subOrgs.map(subOrg => (
									<AdminUsersFilterSelectItem key={subOrg.id} value={subOrg.id}>
										{subOrg.name}
									</AdminUsersFilterSelectItem>
								))}
							</AdminUsersFilterSelect>
						) : null}
						<AdminUsersFilterSelect
							label="Joined Date"
							value={datePreset}
							displayValue={DATE_PRESET_LABELS[datePreset]}
							onValueChange={value => {
								setDatePreset(value as DatePreset)
								setPage(0)
							}}
						>
							{(Object.keys(DATE_PRESET_LABELS) as DatePreset[]).map(preset => (
								<AdminUsersFilterSelectItem key={preset} value={preset}>
									{DATE_PRESET_LABELS[preset]}
								</AdminUsersFilterSelectItem>
							))}
						</AdminUsersFilterSelect>
						<AdminUsersFilterSelect
							label="Account Status"
							value={showDeleted ? "all" : "active"}
							displayValue={ACCOUNT_STATUS_LABELS[showDeleted ? "all" : "active"]}
							statusDot={showDeleted ? "muted" : "success"}
							onValueChange={value => {
								setShowDeleted((value as AccountStatusFilter) === "all")
								setPage(0)
							}}
						>
							<AdminUsersFilterSelectItem value="active">Active Only</AdminUsersFilterSelectItem>
							<AdminUsersFilterSelectItem value="all">All Accounts</AdminUsersFilterSelectItem>
						</AdminUsersFilterSelect>
						<div className="flex items-center justify-end px-2 lg:pl-3">
							<Button
								type="button"
								variant="ghost"
								size="sm"
								className="text-muted-foreground h-9 px-2"
								onClick={clearAllFilters}
							>
								Clear All
							</Button>
						</div>
					</div>
					<div className="flex flex-col gap-2 sm:flex-row sm:items-center">
						<Input
							id="admin-users-search"
							placeholder="Search by name, email, phone, or user ID"
							value={searchInput}
							onChange={event => setSearchInput(event.target.value)}
							className="sm:max-w-sm"
							aria-label="Search users"
						/>
						<div className="flex flex-wrap items-center gap-2 sm:ml-auto">
							<Badge variant="secondary" className="tabular-nums">
								{total.toLocaleString()} matching user
								{total === 1 ? "" : "s"}
							</Badge>
							<Button
								type="button"
								variant="outline"
								size="sm"
								disabled={exporting !== null || isPending || total === 0}
								onClick={() => void handleExportCsv()}
								aria-label="Export all filtered users as CSV"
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
								disabled={exporting !== null || isPending || visibleUsers.length === 0}
								onClick={() => void handleExportPdf()}
								aria-label="Export loaded user page as PDF"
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
								Export page PDF
							</Button>
						</div>
					</div>
				</CardContent>
			</Card>

			<Card className="gap-0 py-0">
				<CardContent className="p-0">
					<Table>
						<TableHeader>
							<TableRow className="hover:bg-transparent">
								<TableHead className="min-w-[12rem] px-4">User</TableHead>
								<TableHead>Role</TableHead>
								<TableHead>Organization</TableHead>
								<TableHead>Partner</TableHead>
								<TableHead>Account</TableHead>
								<TableHead className="text-center" title="Grants /compliance audit pages only">
									Audit access
								</TableHead>
								{isSuperAdmin ? (
									<TableHead className="text-center" title="Email one-time code at login">
										Login MFA
									</TableHead>
								) : null}
								<TableHead className="min-w-[8rem]">SC status</TableHead>
								<TableHead className="min-w-[12rem]">QLearn Certificate</TableHead>
								<TableHead className="px-4 text-right">Actions</TableHead>
							</TableRow>
						</TableHeader>
						<TableBody>
							{isPending && <AdminUsersTableSkeleton showMfa={isSuperAdmin} />}
							{!isPending &&
								visibleUsers.map(user => {
									const status = userStatus(user)
									// Lawyers also have an ENP profile (firm, certificate columns).
									const isEnp = user.role === "enp" || user.role === "lawyer"
									return (
										<TableRow key={user.id} className="align-middle">
											<TableCell className="px-4">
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
												{isEnp && user.subOrgName ? (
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
													{user.kycBypass ? (
														<Badge variant="outline" className="font-normal">
															eKYC + liveness bypass
														</Badge>
													) : null}
													{user.accountTier === "enterprise" ? (
														<Badge variant="default" className="font-normal">
															Enterprise
														</Badge>
													) : null}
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
											{isSuperAdmin ? (
												<TableCell className="text-center">
													<Switch
														checked={!isMfaExemptRole(user.role) && user.emailMfaEnabled === true}
														disabled={
															userEmailMfa.isPending || !user.isActive || isMfaExemptRole(user.role)
														}
														onCheckedChange={checked => handleEmailMfaToggle(user, checked)}
														aria-label={`Login MFA for ${user.name}`}
														title={
															isMfaExemptRole(user.role)
																? "Admins, super admins, and secretaries never get the login OTP"
																: "Require an emailed code at login"
														}
													/>
												</TableCell>
											) : null}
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
											<TableCell className="px-4 text-right">
												<AdminUserActionsMenu
													user={user}
													canMutateUsers={canMutateUsers}
													isSuperAdmin={isSuperAdmin}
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
							{!isPending && !isError && total === 0 && (
								<TableRow>
									<TableCell
										colSpan={isSuperAdmin ? 10 : 9}
										className="text-muted-foreground px-4 py-8 text-center"
									>
										No users match the current filters.
									</TableCell>
								</TableRow>
							)}
						</TableBody>
					</Table>
					{!isPending && !isError && total > 0 && (
						<div className="border-border flex flex-col gap-2 border-t px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
							<p className="text-muted-foreground text-xs">
								Showing {rangeStart}–{rangeEnd} of {total}
								{isFetching ? " · Loading latest batch..." : ""}
							</p>
							<div className="flex gap-2">
								<Button
									variant="outline"
									size="sm"
									disabled={page === 0 || isFetching}
									onClick={() => setPage(current => Math.max(0, current - 1))}
								>
									Previous
								</Button>
								<Button
									variant="outline"
									size="sm"
									disabled={pageOffset + USERS_PAGE_SIZE >= total || isFetching}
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

function AdminUsersTableSkeleton({ showMfa }: { showMfa: boolean }) {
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
						<Skeleton className="h-4 w-24 max-w-full" />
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
					{showMfa ? (
						<TableCell className="text-center">
							<Skeleton className="mx-auto h-5 w-9 rounded-full" />
						</TableCell>
					) : null}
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

function CertificateIssuanceChart({
	data,
}: {
	data: Array<{ date: string; label: string; count: number }>
}) {
	const [hoveredDate, setHoveredDate] = React.useState<string | null>(null)
	const max = Math.max(1, ...data.map(day => day.count))
	const points = data.map((day, index) => {
		const x = data.length <= 1 ? 320 : 40 + (index / (data.length - 1)) * 560
		const y = 105 - (day.count / max) * 70
		return { ...day, x, y }
	})
	const hoveredPoint = points.find(point => point.date === hoveredDate)
	const path = points
		.map((point, index) => `${index === 0 ? "M" : "L"} ${point.x} ${point.y}`)
		.join(" ")
	const peopleLabel = (count: number) => `${count} ${count === 1 ? "person" : "people"}`

	return (
		<div className="relative h-48" onPointerLeave={() => setHoveredDate(null)}>
			<svg
				viewBox="0 0 640 180"
				className="h-full w-full"
				role="img"
				aria-label="Certificate issuance trend"
			>
				<line x1="40" y1="105" x2="610" y2="105" className="stroke-border" strokeWidth="1" />
				<line x1="40" y1="35" x2="610" y2="35" className="stroke-border/60" strokeWidth="1" />
				<text x="12" y="39" className="fill-muted-foreground text-[0.625rem]">
					{max}
				</text>
				<text x="14" y="109" className="fill-muted-foreground text-[0.625rem]">
					0
				</text>
				{points.length > 0 ? (
					<path
						d={path}
						fill="none"
						className="stroke-primary"
						strokeWidth="2"
						strokeLinecap="round"
					/>
				) : null}
				{points.map(point => {
					const isHovered = hoveredDate === point.date
					return (
						<g
							key={point.date}
							tabIndex={0}
							className="cursor-pointer outline-none"
							onPointerEnter={() => setHoveredDate(point.date)}
							onFocus={() => setHoveredDate(point.date)}
							onBlur={() => setHoveredDate(null)}
							aria-label={`${point.label}: ${peopleLabel(point.count)}`}
						>
							<line
								x1={point.x}
								y1="28"
								x2={point.x}
								y2="112"
								className="stroke-border/60"
								strokeWidth="1"
								strokeDasharray="4 4"
							/>
							<circle cx={point.x} cy={point.y} r="16" className="fill-transparent" />
							<circle
								cx={point.x}
								cy={point.y}
								r={isHovered ? "5.5" : "4"}
								className="fill-primary transition-all"
							/>
							<text
								x={point.x}
								y="136"
								textAnchor="middle"
								className="fill-muted-foreground text-[0.625rem]"
							>
								{point.label}
							</text>
							<title>{`${point.label}: ${peopleLabel(point.count)}`}</title>
						</g>
					)
				})}
				<circle cx="280" cy="162" r="4" className="fill-primary" />
				<text x="292" y="166" className="fill-muted-foreground text-[0.6875rem]">
					Certificates Issued
				</text>
			</svg>
			{hoveredPoint ? (
				<div
					className="bg-popover text-popover-foreground border-border pointer-events-none absolute z-10 rounded-lg border px-3 py-2 text-xs shadow-lg"
					style={{
						left: `${(hoveredPoint.x / 640) * 100}%`,
						top: `${((hoveredPoint.y - 10) / 180) * 100}%`,
						transform: "translate(-50%, -100%)",
					}}
				>
					<p className="font-medium">{hoveredPoint.label}</p>
					<p className="text-muted-foreground tabular-nums">
						{peopleLabel(hoveredPoint.count)} issued
					</p>
				</div>
			) : null}
		</div>
	)
}

function UsersStatusChart({ active, deactivated }: { active: number; deactivated: number }) {
	const total = active + deactivated
	const activePercent = total > 0 ? Math.round((active / total) * 100) : 0
	const deactivatedPercent = total > 0 ? 100 - activePercent : 0

	return (
		<div className="grid min-h-48 gap-4 md:grid-cols-[minmax(12rem,1fr)_12rem] md:items-center">
			<div className="relative mx-auto size-40">
				<svg
					viewBox="0 0 120 120"
					className="size-full -rotate-90"
					role="img"
					aria-label="Users by status"
				>
					<circle
						cx="60"
						cy="60"
						r="42"
						fill="none"
						className="stroke-muted"
						strokeWidth="16"
						pathLength="100"
					/>
					<circle
						cx="60"
						cy="60"
						r="42"
						fill="none"
						className="stroke-primary"
						strokeWidth="16"
						strokeLinecap="round"
						pathLength="100"
						strokeDasharray={`${activePercent} ${100 - activePercent}`}
					/>
				</svg>
				<div className="absolute inset-0 flex flex-col items-center justify-center text-center">
					<p className="text-2xl font-bold tabular-nums">{total}</p>
					<p className="text-muted-foreground text-xs">Total Users</p>
				</div>
			</div>
			<div className="space-y-2">
				<StatusLegend label="Active" value={active} percent={activePercent} tone="primary" />
				<StatusLegend
					label="Deactivated"
					value={deactivated}
					percent={deactivatedPercent}
					tone="muted"
				/>
			</div>
		</div>
	)
}

function StatusLegend({
	label,
	value,
	percent,
	tone,
}: {
	label: string
	value: number
	percent: number
	tone: "primary" | "muted"
}) {
	return (
		<div className="rounded-lg border px-3 py-2">
			<div className="flex items-start gap-2">
				<span
					className={cn("mt-1 size-2 rounded-full", tone === "primary" ? "bg-primary" : "bg-muted")}
				/>
				<div>
					<p className="text-xs font-medium">{label}</p>
					<p className="text-sm font-semibold tabular-nums">
						{value} <span className="text-muted-foreground text-xs font-normal">({percent}%)</span>
					</p>
				</div>
			</div>
		</div>
	)
}

function AdminUsersFilterSelect({
	label,
	value,
	displayValue,
	statusDot,
	onValueChange,
	children,
}: {
	label: string
	value: string
	displayValue: string
	statusDot?: "success" | "muted"
	onValueChange: (value: string) => void
	children: React.ReactNode
}) {
	return (
		<Select
			value={value}
			onValueChange={nextValue => {
				if (nextValue) onValueChange(nextValue)
			}}
		>
			<SelectTrigger className="bg-primary/10 text-foreground hover:bg-primary/15 focus-visible:ring-primary/30 min-h-16 w-full min-w-0 border-0 px-4 py-3 shadow-none focus-visible:ring-2 lg:flex-1">
				<div className="min-w-0 text-left leading-none">
					<p className="text-primary text-[0.65rem] leading-none font-semibold tracking-wide uppercase">
						{label}
					</p>
					<div className="mt-2 flex min-w-0 items-center gap-1.5">
						{statusDot ? (
							<span
								className={cn(
									"size-1.5 rounded-full",
									statusDot === "success" ? "bg-emerald-500" : "bg-muted-foreground"
								)}
							/>
						) : null}
						<span className="truncate text-sm leading-none font-medium">{displayValue}</span>
					</div>
				</div>
			</SelectTrigger>
			<SelectContent align="start">{children}</SelectContent>
		</Select>
	)
}

function AdminUsersFilterSelectItem({
	className,
	...props
}: React.ComponentProps<typeof SelectItem>) {
	return (
		<SelectItem
			className={cn(
				"hover:bg-primary hover:text-primary-foreground focus:bg-primary! focus:text-primary-foreground! data-highlighted:bg-primary! data-highlighted:text-primary-foreground! data-selected:bg-primary! data-selected:text-primary-foreground! [&[data-selected]_svg]:text-primary-foreground!",
				className
			)}
			{...props}
		/>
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
	| "promoteEnp"
	| "kycBypass"
	| "accountTier"
	| null

const ACCOUNT_TIER_OPTIONS: { value: AccountTier; label: string; description: string }[] = [
	{
		value: "normal",
		label: "Normal account",
		description:
			"Account label only. Every certified professional can still offer and take consultations.",
	},
	{
		value: "enterprise",
		label: "Enterprise account",
		description:
			"Account label only. Every certified professional can still offer and take consultations.",
	},
]

function AdminUserActionsMenu({
	user,
	canMutateUsers,
	isSuperAdmin,
	softDeleteUser,
	restoreUser,
	revokeCert,
	reinstateCert,
	setScCommissionStatus,
	syncScCommission,
}: {
	user: AdminUser
	canMutateUsers: boolean
	isSuperAdmin: boolean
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

	const promoteEnp = usePromoteUserToEnpMutation()
	const kycBypass = useSetUserKycBypassMutation()
	const accountTier = useSetUserAccountTierMutation()
	const [accountTierDraft, setAccountTierDraft] = React.useState<AccountTier>(user.accountTier)
	const isEnp = user.role === "enp" || user.role === "lawyer"
	const manageAccess = canManagePlatformAccess(user)
	const certRevoked = isCertificateRevoked(user)
	const canPromoteEnp =
		isSuperAdmin &&
		user.isActive &&
		(user.role === "client" || user.role === "enp" || user.role === "lawyer")
	const canSetAccountTier = canMutateUsers && user.isActive
	const kycBypassed = user.kycBypass === true
	const isBusy =
		promoteEnp.isPending ||
		kycBypass.isPending ||
		accountTier.isPending ||
		softDeleteUser.isPending ||
		restoreUser.isPending ||
		revokeCert.isPending ||
		reinstateCert.isPending ||
		setScCommissionStatus.isPending ||
		syncScCommission.isPending

	const hasEnpActions = canMutateUsers && isEnp && user.isActive
	const hasAnyAction =
		canMutateUsers && (manageAccess || hasEnpActions || canPromoteEnp || canSetAccountTier)

	React.useEffect(() => {
		setScStatusDraft((user.scCommissionStatus as ScCommissionStatusOption | null) ?? "active")
	}, [user.scCommissionStatus, pendingDialog])

	React.useEffect(() => {
		setAccountTierDraft(user.accountTier)
	}, [user.accountTier, pendingDialog])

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
							onClick={() => openDialog("deactivate")}
						>
							Deactivate account
						</DropdownMenuItem>
					) : null}
					{manageAccess && !user.isActive ? (
						<DropdownMenuItem onClick={() => openDialog("reactivate")}>
							Reactivate account
						</DropdownMenuItem>
					) : null}
					{hasEnpActions ? (
						<>
							{manageAccess ? <DropdownMenuSeparator /> : null}
							{certRevoked ? (
								<DropdownMenuItem onClick={() => openDialog("reinstateCert")}>
									Reinstate certificate
								</DropdownMenuItem>
							) : (
								<DropdownMenuItem
									className="text-destructive focus:text-destructive"
									onClick={() => openDialog("revokeCert")}
								>
									Revoke certificate
								</DropdownMenuItem>
							)}
							<DropdownMenuItem onClick={() => openDialog("editScStatus")}>
								Edit SC commission status
							</DropdownMenuItem>
							<DropdownMenuItem onClick={() => openDialog("syncSc")}>
								Sync SC status from Supreme Court
							</DropdownMenuItem>
						</>
					) : null}
					{canPromoteEnp ? (
						<>
							<DropdownMenuSeparator />
							<DropdownMenuItem onClick={() => openDialog("promoteEnp")}>
								{isEnp ? "Auto-pass ENP requirements" : "Promote to ENP"}
							</DropdownMenuItem>
							<DropdownMenuItem onClick={() => openDialog("kycBypass")}>
								{kycBypassed ? "Remove eKYC & liveness bypass" : "Bypass eKYC & liveness"}
							</DropdownMenuItem>
						</>
					) : null}
					{canSetAccountTier ? (
						<>
							{manageAccess || hasEnpActions || canPromoteEnp ? <DropdownMenuSeparator /> : null}
							<DropdownMenuItem onClick={() => openDialog("accountTier")}>
								Change account type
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

			<AlertDialog
				open={pendingDialog === "promoteEnp"}
				onOpenChange={open => !open && closeDialog()}
			>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>
							{isEnp ? "Auto-pass ENP requirements?" : "Promote to ENP?"}
						</AlertDialogTitle>
						<AlertDialogDescription>
							<strong>{user.name}</strong> ({user.email}) becomes a certified, identity-verified ENP
							with an active commission, skipping the course, exam and KYC. Existing profile details
							are kept; missing ones (NPN, roll, PTR, IBP) get placeholders to edit later. They need
							to sign out and back in to see ENP pages.
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel>Cancel</AlertDialogCancel>
						<AlertDialogAction
							disabled={promoteEnp.isPending}
							onClick={() => {
								void promoteEnp
									.mutateAsync(user.id)
									.then(() => {
										toast.success(`${user.name} is now an ENP`)
										closeDialog()
									})
									.catch((err: unknown) => {
										toast.error(err instanceof Error ? err.message : "Could not promote to ENP")
									})
							}}
						>
							{promoteEnp.isPending ? "Promoting…" : isEnp ? "Auto-pass" : "Promote"}
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>

			<AlertDialog
				open={pendingDialog === "kycBypass"}
				onOpenChange={open => !open && closeDialog()}
			>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>
							{kycBypassed ? "Remove eKYC & liveness bypass?" : "Bypass eKYC & liveness?"}
						</AlertDialogTitle>
						<AlertDialogDescription>
							{kycBypassed ? (
								<>
									<strong>{user.name}</strong> will need to pass identity verification and liveness
									checks again. If they never completed a real HyperVerge check, their identity goes
									back to unverified.
								</>
							) : (
								<>
									<strong>{user.name}</strong> ({user.email}) is marked identity-verified and skips
									HyperVerge eKYC, daily liveness and session liveness checks until you remove the
									bypass. Government ID expiry will not reset their identity.
								</>
							)}
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel>Cancel</AlertDialogCancel>
						<AlertDialogAction
							disabled={kycBypass.isPending}
							onClick={() => {
								const enabled = !kycBypassed
								void kycBypass
									.mutateAsync({ userId: user.id, enabled })
									.then(() => {
										toast.success(
											enabled
												? `eKYC & liveness bypassed for ${user.name}`
												: `Bypass removed for ${user.name}`
										)
										closeDialog()
									})
									.catch((err: unknown) => {
										toast.error(err instanceof Error ? err.message : "Could not update bypass")
									})
							}}
						>
							{kycBypass.isPending ? "Saving…" : kycBypassed ? "Remove bypass" : "Bypass"}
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

			<Dialog open={pendingDialog === "accountTier"} onOpenChange={open => !open && closeDialog()}>
				<DialogContent className="sm:max-w-md">
					<DialogHeader>
						<DialogTitle>Change account type</DialogTitle>
						<DialogDescription>
							Set whether <strong>{user.name}</strong> ({user.email}) is a normal or enterprise
							account. This label does not change who appears under Book a consultation or who can
							take consultations.
						</DialogDescription>
					</DialogHeader>
					<div className="space-y-2">
						<Select
							value={accountTierDraft}
							onValueChange={value => setAccountTierDraft(value as AccountTier)}
						>
							<SelectTrigger className="w-full" aria-label="Account type">
								<SelectValue>
									{(value: AccountTier) =>
										ACCOUNT_TIER_OPTIONS.find(option => option.value === value)?.label ?? value
									}
								</SelectValue>
							</SelectTrigger>
							<SelectContent>
								{ACCOUNT_TIER_OPTIONS.map(option => (
									<SelectItem key={option.value} value={option.value}>
										{option.label}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
						<p className="text-muted-foreground text-xs">
							{ACCOUNT_TIER_OPTIONS.find(option => option.value === accountTierDraft)?.description}
						</p>
					</div>
					<DialogFooter>
						<Button variant="outline" onClick={closeDialog}>
							Cancel
						</Button>
						<Button
							disabled={accountTier.isPending || accountTierDraft === user.accountTier}
							onClick={() => {
								const next = accountTierDraft
								void accountTier
									.mutateAsync({ userId: user.id, accountTier: next })
									.then(() => {
										toast.success(
											next === "enterprise"
												? `${user.name} is now an enterprise account`
												: `${user.name} is now a normal account`
										)
										closeDialog()
									})
									.catch((err: unknown) => {
										toast.error(
											err instanceof Error ? err.message : "Could not update account type"
										)
									})
							}}
						>
							{accountTier.isPending ? "Saving…" : "Save account type"}
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>
		</>
	)
}

type KpiTone = "primary" | "success" | "muted" | "info" | "warning"

const KPI_TONE_CLASSES: Record<KpiTone, { iconWrap: string; icon: string }> = {
	primary: { iconWrap: "bg-primary/10", icon: "text-primary" },
	success: { iconWrap: "bg-emerald-500/10", icon: "text-emerald-600" },
	muted: { iconWrap: "bg-muted", icon: "text-muted-foreground" },
	info: { iconWrap: "bg-sky-500/10", icon: "text-sky-600" },
	warning: { iconWrap: "bg-amber-500/10", icon: "text-amber-600" },
}

function KpiTile({
	label,
	value,
	helper,
	icon,
	tone,
}: {
	label: string
	value: number
	helper: string
	icon: React.ComponentProps<typeof HugeiconsIcon>["icon"]
	tone: KpiTone
}) {
	const toneClasses = KPI_TONE_CLASSES[tone]

	return (
		<Card>
			<CardContent className="flex items-start gap-3 p-4">
				<div
					className={cn(
						"flex size-9 shrink-0 items-center justify-center rounded-lg",
						toneClasses.iconWrap
					)}
				>
					<HugeiconsIcon icon={icon} className={cn("size-4", toneClasses.icon)} strokeWidth={2} />
				</div>
				<div className="min-w-0">
					<p className="text-muted-foreground truncate text-xs font-semibold">{label}</p>
					<p className="mt-1 text-2xl leading-none font-bold tabular-nums">{value}</p>
					<p className="text-muted-foreground mt-1 truncate text-xs">{helper}</p>
				</div>
			</CardContent>
		</Card>
	)
}
