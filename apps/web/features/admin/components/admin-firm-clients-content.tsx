"use client"

import { Badge } from "@/core/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/core/components/ui/table"
import { useAdminFirmClientInvitesQuery } from "@/features/admin/api/admin.hooks"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"

function formatWhen(iso: string): string {
	const d = new Date(iso)
	if (Number.isNaN(d.getTime())) return iso
	return d.toLocaleString()
}

export function AdminFirmClientsContent() {
	const profileQ = useAuthProfileMeQuery()
	const subOrgId = profileQ.data?.firmBranding?.subOrgId ?? null
	const invitesQ = useAdminFirmClientInvitesQuery(subOrgId)

	if (profileQ.isLoading) {
		return <p className="text-muted-foreground text-sm">Loading clients…</p>
	}

	if (!subOrgId) {
		return (
			<p className="text-muted-foreground text-sm">
				Firm clients will appear after your law firm organization is set up.
			</p>
		)
	}

	const invites = invitesQ.data ?? []

	return (
		<Card>
			<CardHeader>
				<CardTitle>Clients</CardTitle>
			</CardHeader>
			<CardContent>
				{invitesQ.isPending ? (
					<p className="text-muted-foreground text-sm">Loading clients…</p>
				) : invites.length === 0 ? (
					<p className="text-muted-foreground text-sm">No clients have joined yet.</p>
				) : (
					<Table>
						<TableHeader>
							<TableRow>
								<TableHead>Name</TableHead>
								<TableHead>Email</TableHead>
								<TableHead>Invited by</TableHead>
								<TableHead>Status</TableHead>
								<TableHead>Date</TableHead>
							</TableRow>
						</TableHeader>
						<TableBody>
							{invites.map(invite => {
								const accepted = Boolean(invite.acceptedAt)
								return (
									<TableRow key={invite.id}>
										<TableCell>{invite.name ?? "—"}</TableCell>
										<TableCell>{invite.email}</TableCell>
										<TableCell>{invite.invitedByEnpName ?? "—"}</TableCell>
										<TableCell>
											<Badge variant={accepted ? "secondary" : "outline"}>
												{accepted ? "Joined" : "Pending"}
											</Badge>
										</TableCell>
										<TableCell className="text-muted-foreground text-sm">
											{formatWhen(invite.acceptedAt ?? invite.createdAt)}
										</TableCell>
									</TableRow>
								)
							})}
						</TableBody>
					</Table>
				)}
			</CardContent>
		</Card>
	)
}
