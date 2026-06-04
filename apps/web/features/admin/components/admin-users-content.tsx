"use client"

import * as React from "react"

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
import { Input } from "@/core/components/ui/input"
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/core/components/ui/select"
// import { Switch } from "@/core/components/ui/switch"
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/core/components/ui/table"
import {
	useAdminUsersQuery,
	useRevokeCertificateMutation,
	// useSetComplianceAccessMutation,
} from "@/features/admin/api/admin.hooks"

const ROLE_LABELS: Record<UserRole, string> = {
	admin: "Admin",
	enp: "ENP (Notary)",
	client: "Client",
	sub_org_admin: "Sub-org admin",
}

const STATUS_BADGE: Record<"active" | "deleted", "default" | "destructive"> = {
	active: "default",
	deleted: "destructive",
}

function formatCreatedAt(iso: string): string {
	const d = new Date(iso)
	if (Number.isNaN(d.getTime())) return iso.slice(0, 10)
	return d.toISOString().slice(0, 10)
}

function userStatus(user: AdminUser): "active" | "deleted" {
	return user.isActive ? "active" : "deleted"
}

function canRevokeCertificate(user: AdminUser): boolean {
	return user.role === "enp" && user.certificateStatus === "active"
}

function isCertificateRevoked(user: AdminUser): boolean {
	return user.certificateStatus === "revoked"
}

export function AdminUsersContent() {
	const { data: users = [], isPending, isError, error, refetch } = useAdminUsersQuery()
	const revokeCert = useRevokeCertificateMutation()
	// const complianceAccess = useSetComplianceAccessMutation()

	const [search, setSearch] = React.useState("")
	const [roleFilter, setRoleFilter] = React.useState<UserRole | "all">("all")
	const [showDeleted, setShowDeleted] = React.useState(false)
	const [revokeTarget, setRevokeTarget] = React.useState<AdminUser | null>(null)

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
	}, [users, showDeleted, roleFilter, search])

	const handleRevokeConfirm = async () => {
		if (!revokeTarget) return
		try {
			await revokeCert.mutateAsync(revokeTarget.id)
			setRevokeTarget(null)
		} catch {
			// Error surfaced via mutation state if needed
		}
	}

	// const handleComplianceToggle = async (user: AdminUser, granted: boolean) => {
	// 	await complianceAccess.mutateAsync({ userId: user.id, granted })
	// }

	return (
		<div className="space-y-6">
			<div className="grid gap-4 sm:grid-cols-4">
				<KpiTile label="Total" value={kpis.total} />
				<KpiTile label="Active" value={kpis.active} />
				<KpiTile label="Deleted" value={kpis.deleted} />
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
							<SelectTrigger className="w-44">
								<SelectValue />
							</SelectTrigger>
							<SelectContent>
								<SelectItem value="all">All Roles</SelectItem>
								{(Object.keys(ROLE_LABELS) as UserRole[]).map(r => (
									<SelectItem key={r} value={r}>
										{ROLE_LABELS[r]}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
						<label className="text-muted-foreground flex items-center gap-2 text-sm">
							<Switch checked={showDeleted} onCheckedChange={setShowDeleted} />
							Show deleted
						</label>
					</div>

					<Table>
						<TableHeader>
							<TableRow>
								<TableHead>Name</TableHead>
								<TableHead>User ID</TableHead>
								<TableHead>Email</TableHead>
								<TableHead>Role</TableHead>
								<TableHead>Status</TableHead>
								{/* Compliance audit grant disabled while feature is under review.
								<TableHead>
									<span className="block">Compliance audit</span>
									<span className="text-muted-foreground font-normal">/compliance access</span>
								</TableHead>
								*/}
								<TableHead>Identity</TableHead>
								<TableHead>Created</TableHead>
								<TableHead className="text-right">Actions</TableHead>
							</TableRow>
						</TableHeader>
						<TableBody>
							{isPending && (
								<TableRow>
									<TableCell colSpan={8} className="text-muted-foreground text-center">
										Loading users…
									</TableCell>
								</TableRow>
							)}
							{!isPending &&
								filtered.map(user => {
									const status = userStatus(user)
									return (
										<TableRow key={user.id}>
											<TableCell className="font-medium">{user.name}</TableCell>
											<TableCell>
												<code
													className="bg-muted block max-w-[200px] truncate rounded px-1.5 py-0.5 text-xs"
													title={user.id}
												>
													{user.id}
												</code>
											</TableCell>
											<TableCell className="text-muted-foreground text-sm">{user.email}</TableCell>
											<TableCell>
												<Badge variant="secondary">{ROLE_LABELS[user.role]}</Badge>
											</TableCell>
											<TableCell>
												<Badge variant={STATUS_BADGE[status]}>{status}</Badge>
											</TableCell>
											{/* <TableCell>
												<div className="flex items-center gap-2">
													<Switch
														checked={user.complianceAuditAccess}
														disabled={
															complianceAccess.isPending ||
															!user.isActive ||
															user.role === "admin"
														}
														onCheckedChange={checked =>
															void handleComplianceToggle(user, checked)
														}
														aria-label={`Toggle compliance audit access for ${user.name}`}
														title={
															user.role === "admin"
																? "Admins already have compliance audit access"
																: "Allows /compliance (ENB inspect, documents, access log). Does not change ENP notarial book data."
														}
													/>
													<Badge variant={user.complianceAuditAccess ? "default" : "secondary"}>
														{user.role === "admin" || user.complianceAuditAccess
															? "Granted"
															: "Off"}
													</Badge>
												</div>
											</TableCell> */}
											<TableCell className="text-muted-foreground text-sm capitalize">
												{user.identityStatus}
											</TableCell>
											<TableCell className="text-muted-foreground text-sm">
												{formatCreatedAt(user.createdAt)}
											</TableCell>
											<TableCell className="text-right">
												{canRevokeCertificate(user) && (
													<Button
														variant="destructive"
														size="sm"
														disabled={revokeCert.isPending}
														onClick={() => setRevokeTarget(user)}
													>
														Revoke Cert
													</Button>
												)}
												{isCertificateRevoked(user) && (
													<span className="text-destructive text-xs">Revoked</span>
												)}
											</TableCell>
										</TableRow>
									)
								})}
							{!isPending && !isError && filtered.length === 0 && (
								<TableRow>
									<TableCell colSpan={8} className="text-muted-foreground text-center">
										No users match the current filters.
									</TableCell>
								</TableRow>
							)}
						</TableBody>
					</Table>
				</CardContent>
			</Card>

			<AlertDialog open={!!revokeTarget} onOpenChange={open => !open && setRevokeTarget(null)}>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>Revoke Certificate</AlertDialogTitle>
						<AlertDialogDescription>
							Are you sure you want to revoke the ENP certificate for{" "}
							<strong>{revokeTarget?.name}</strong>? This action cannot be undone and will prevent
							them from performing notarizations.
						</AlertDialogDescription>
					</AlertDialogHeader>
					{revokeCert.isError && (
						<p className="text-destructive text-sm">
							{revokeCert.error instanceof Error
								? revokeCert.error.message
								: "Failed to revoke certificate"}
						</p>
					)}
					<AlertDialogFooter>
						<AlertDialogCancel disabled={revokeCert.isPending}>Cancel</AlertDialogCancel>
						<AlertDialogAction
							disabled={revokeCert.isPending}
							onClick={e => {
								e.preventDefault()
								void handleRevokeConfirm()
							}}
						>
							{revokeCert.isPending ? "Revoking…" : "Revoke Certificate"}
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</div>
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
