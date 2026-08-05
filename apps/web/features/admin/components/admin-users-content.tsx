"use client"

import * as React from "react"

import type { AdminUser, UserRole } from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Button, buttonVariants } from "@/core/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
import { Input } from "@/core/components/ui/input"
import { Popover, PopoverContent, PopoverTrigger } from "@/core/components/ui/popover"
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/core/components/ui/select"
import { Skeleton } from "@/core/components/ui/skeleton"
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

const DATE_PRESET_LABELS: Record<DatePreset, string> = {
	all: "All time",
	today: "Today",
	"7d": "Last 7 days",
	"30d": "Last 30 days",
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

function canManagePlatformAccess(user: AdminUser): boolean {
	return !hasBuiltInComplianceAccess(user.role)
}

const USERS_PAGE_SIZE = 10

const apiBase = env.NEXT_PUBLIC_API_BASE_URL.replace(/\/$/, "")

function formatCreatedAt(iso: string): string {
	const d = new Date(iso)
	if (Number.isNaN(d.getTime())) return iso.slice(0, 10)
	return d.toISOString().slice(0, 10)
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
	const [showDeleted, setShowDeleted] = React.useState(false)
	const [page, setPage] = React.useState(0)
	const kpis = React.useMemo(() => {
		const active = users.filter(u => u.isActive).length
		const deleted = users.filter(u => !u.isActive).length
		const enps = users.filter(u => u.role === "enp" && u.isActive).length
		return { total: users.length, active, deleted, enps }
	}, [users])

	const filtered = React.useMemo(() => {
		const q = search.trim().toLowerCase()
		return users.filter(u => {
			if (!showDeleted && !u.isActive) return false
			if (roleFilter !== "all" && u.role !== roleFilter) return false
			if (!matchesDatePreset(u.createdAt, datePreset)) return false
			if (
				q &&
				!u.name.toLowerCase().includes(q) &&
				!u.email.toLowerCase().includes(q) &&
				!u.id.toLowerCase().includes(q)
			) {
				return false
			}
			return true
		})
	}, [users, showDeleted, roleFilter, datePreset, search])
	const pageOffset = page * USERS_PAGE_SIZE
	const visibleUsers = filtered.slice(pageOffset, pageOffset + USERS_PAGE_SIZE)
	const rangeStart = filtered.length > 0 ? pageOffset + 1 : 0
	const rangeEnd = Math.min(pageOffset + visibleUsers.length, filtered.length)

	React.useEffect(() => {
		setPage(0)
	}, [search, roleFilter, datePreset, showDeleted])

	React.useEffect(() => {
		if (filtered.length === 0 || pageOffset < filtered.length) return
		setPage(Math.max(0, Math.ceil(filtered.length / USERS_PAGE_SIZE) - 1))
	}, [filtered.length, pageOffset])

	const handleComplianceToggle = async (user: AdminUser, granted: boolean) => {
		await complianceAccess.mutateAsync({ userId: user.id, granted })
	}

	return (
		<div className="space-y-6">
			<div className="grid gap-4 sm:grid-cols-4">
				<KpiTile label="Total" value={kpis.total} />
				<KpiTile label="Active" value={kpis.active} />
				<KpiTile label="Deactivated" value={kpis.deleted} />
				<KpiTile label="ENPs" value={kpis.enps} />
			</div>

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
							placeholder="Search by name, email, or user ID…"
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
						<label className="text-muted-foreground flex items-center gap-2 text-sm">
							<Switch checked={showDeleted} onCheckedChange={setShowDeleted} />
							Show deactivated
						</label>
					</div>
					<p className="text-muted-foreground text-xs">
						<strong>Deactivate</strong> blocks sign-in and platform use.{" "}
						<strong>Audit access</strong> only grants the compliance audit pages. For ENPs, use{" "}
						<strong>SC status</strong> or revoke certificate to block notarial acts.
					</p>

					<div className="overflow-x-auto rounded-lg border">
						<Table>
							<TableHeader>
								<TableRow className="hover:bg-transparent">
									<TableHead className="min-w-[12rem]">User</TableHead>
									<TableHead>Role</TableHead>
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
													<div className="flex flex-col items-end gap-1.5">
														{canManagePlatformAccess(user) ? (
															user.isActive ? (
																<Button
																	variant="destructive"
																	size="sm"
																	className="h-8"
																	disabled={softDeleteUser.isPending}
																	onClick={() => {
																		if (
																			!window.confirm(
																				`Deactivate ${user.name}? They will be signed out and cannot use the platform.`
																			)
																		) {
																			return
																		}
																		void softDeleteUser.mutateAsync(user.id)
																	}}
																>
																	{softDeleteUser.isPending ? "…" : "Deactivate"}
																</Button>
															) : (
																<Button
																	variant="outline"
																	size="sm"
																	className="h-8"
																	disabled={restoreUser.isPending}
																	onClick={() => void restoreUser.mutateAsync(user.id)}
																>
																	{restoreUser.isPending ? "…" : "Reactivate"}
																</Button>
															)
														) : null}
														{isEnp ? (
															<>
																{isCertificateRevoked(user) ? (
																	<Button
																		variant="outline"
																		size="sm"
																		className="h-8"
																		disabled={
																			reinstateCert.isPending || !user.isActive
																		}
																		onClick={() => void reinstateCert.mutateAsync(user.id)}
																	>
																		{reinstateCert.isPending ? "…" : "Reinstate cert"}
																	</Button>
																) : (
																	<Button
																		variant="outline"
																		size="sm"
																		className="h-8"
																		disabled={revokeCert.isPending || !user.isActive}
																		onClick={() => {
																			if (
																				!window.confirm(
																					`Revoke certificate for ${user.name}? They cannot perform notarial acts until reinstated.`
																				)
																			) {
																				return
																			}
																			void revokeCert.mutateAsync(user.id)
																		}}
																	>
																		{revokeCert.isPending ? "…" : "Revoke cert"}
																	</Button>
																)}
																<EnpScCommissionEditAction
																	user={user}
																	onSetStatus={status =>
																		setScCommissionStatus.mutateAsync({
																			userId: user.id,
																			status,
																		})
																	}
																	onSync={() => syncScCommission.mutateAsync(user.id)}
																	isSetting={setScCommissionStatus.isPending}
																	isSyncing={syncScCommission.isPending}
																/>
															</>
														) : canManagePlatformAccess(user) ? null : (
															<span className="text-muted-foreground text-xs">—</span>
														)}
													</div>
												</TableCell>
											</TableRow>
										)
									})}
								{!isPending && !isError && filtered.length === 0 && (
									<TableRow>
										<TableCell colSpan={7} className="text-muted-foreground py-8 text-center">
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
	const viewHref = adminCertificateViewHref({ apiBase, userId, certificateId, fileObjectId })
	const label = certificateId?.trim() || "No certificate ID"

	return (
		<p className={cn("text-xs break-all", certificateId ? "font-mono" : "text-muted-foreground")}>
			{viewHref ? (
				<a
					href={viewHref}
					target="_blank"
					rel="noreferrer"
					className="underline-offset-2 hover:underline"
				>
					{label}
				</a>
			) : (
				label
			)}
		</p>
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

function EnpScCommissionEditAction({
	user,
	onSetStatus,
	onSync,
	isSetting,
	isSyncing,
}: {
	user: AdminUser
	onSetStatus: (status: ScCommissionStatusOption) => Promise<unknown>
	onSync: () => Promise<unknown>
	isSetting: boolean
	isSyncing: boolean
}) {
	const [open, setOpen] = React.useState(false)

	return (
		<Popover open={open} onOpenChange={setOpen}>
			<PopoverTrigger
				disabled={!user.isActive}
				className={cn(buttonVariants({ variant: "outline", size: "sm" }), "h-8")}
			>
				Edit SC status
			</PopoverTrigger>
			<PopoverContent align="end" className="w-56 space-y-3 p-3">
				<div className="space-y-1">
					<p className="text-sm font-medium">SC commission</p>
					<p className="text-muted-foreground text-xs">
						Override status or pull live data from Supreme Court.
					</p>
				</div>
				<Select
					value={user.scCommissionStatus ?? ""}
					disabled={isSetting || !user.isActive}
					onValueChange={value => {
						if (!value) return
						void onSetStatus(value as ScCommissionStatusOption).then(() => setOpen(false))
					}}
				>
					<SelectTrigger className="h-8 w-full text-xs">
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
				<Button
					variant="outline"
					size="sm"
					className="h-8 w-full"
					disabled={isSyncing || !user.isActive}
					onClick={() => void onSync().then(() => setOpen(false))}
				>
					{isSyncing ? "Syncing…" : "Sync from SC"}
				</Button>
			</PopoverContent>
		</Popover>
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
