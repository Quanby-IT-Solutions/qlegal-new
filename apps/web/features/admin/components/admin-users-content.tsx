"use client"

import * as React from "react"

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
import { Switch } from "@/core/components/ui/switch"
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/core/components/ui/table"
import {
	ADMIN_ROLE_LABELS,
	FIXTURE_ADMIN_USERS,
	getAdminUserKpis,
	type AdminUser,
	type AdminUserRole,
} from "@/features/admin/lib/fixtures"

const STATUS_BADGE: Record<string, "default" | "secondary" | "destructive"> = {
	active: "default",
	suspended: "secondary",
	deleted: "destructive",
}

export function AdminUsersContent() {
	const [search, setSearch] = React.useState("")
	const [roleFilter, setRoleFilter] = React.useState<AdminUserRole | "all">("all")
	const [showDeleted, setShowDeleted] = React.useState(false)
	const [revokeTarget, setRevokeTarget] = React.useState<AdminUser | null>(null)

	const kpis = getAdminUserKpis()

	const filtered = FIXTURE_ADMIN_USERS.filter(u => {
		if (!showDeleted && u.status === "deleted") return false
		if (roleFilter !== "all" && u.role !== roleFilter) return false
		if (search && !u.name.toLowerCase().includes(search.toLowerCase()) && !u.email.toLowerCase().includes(search.toLowerCase())) return false
		return true
	})

	return (
		<div className="space-y-6">
			<div className="grid gap-4 sm:grid-cols-4">
				<KpiTile label="Total" value={kpis.total} />
				<KpiTile label="Active" value={kpis.active} />
				<KpiTile label="Suspended" value={kpis.suspended} />
				<KpiTile label="Deleted" value={kpis.deleted} />
			</div>

			<Card>
				<CardHeader>
					<CardTitle>Users</CardTitle>
				</CardHeader>
				<CardContent className="space-y-4">
					<div className="flex flex-wrap items-center gap-3">
						<Input
							placeholder="Search by name or email…"
							value={search}
							onChange={e => setSearch(e.target.value)}
							className="max-w-xs"
						/>
						<Select
							value={roleFilter}
							onValueChange={v => setRoleFilter(v as AdminUserRole | "all")}
						>
							<SelectTrigger className="w-40">
								<SelectValue />
							</SelectTrigger>
							<SelectContent>
								<SelectItem value="all">All Roles</SelectItem>
								{(Object.keys(ADMIN_ROLE_LABELS) as AdminUserRole[]).map(r => (
									<SelectItem key={r} value={r}>
										{ADMIN_ROLE_LABELS[r]}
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
								<TableHead>Email</TableHead>
								<TableHead>Role</TableHead>
								<TableHead>Status</TableHead>
								<TableHead>Created</TableHead>
								<TableHead className="text-right">Actions</TableHead>
							</TableRow>
						</TableHeader>
						<TableBody>
							{filtered.map(user => (
								<TableRow key={user.id}>
									<TableCell className="font-medium">{user.name}</TableCell>
									<TableCell className="text-muted-foreground text-sm">
										{user.email}
									</TableCell>
									<TableCell>
										<Badge variant="secondary">{ADMIN_ROLE_LABELS[user.role]}</Badge>
									</TableCell>
									<TableCell>
										<Badge variant={STATUS_BADGE[user.status]}>{user.status}</Badge>
									</TableCell>
									<TableCell className="text-muted-foreground text-sm">
										{user.createdAt}
									</TableCell>
									<TableCell className="text-right">
										{user.hasCertificate && !user.certificateRevokedAt && (
											<Button
												variant="destructive"
												size="sm"
												onClick={() => setRevokeTarget(user)}
											>
												Revoke Cert
											</Button>
										)}
										{user.certificateRevokedAt && (
											<span className="text-destructive text-xs">Revoked</span>
										)}
									</TableCell>
								</TableRow>
							))}
							{filtered.length === 0 && (
								<TableRow>
									<TableCell colSpan={6} className="text-muted-foreground text-center">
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
							<strong>{revokeTarget?.name}</strong>? This action cannot be undone and will
							prevent them from performing notarizations.
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel>Cancel</AlertDialogCancel>
						<AlertDialogAction onClick={() => setRevokeTarget(null)}>
							Revoke Certificate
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
