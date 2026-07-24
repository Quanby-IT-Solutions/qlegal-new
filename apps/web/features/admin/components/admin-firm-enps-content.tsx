"use client"

import { Badge } from "@/core/components/ui/badge"
import { Skeleton } from "@/core/components/ui/skeleton"
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/core/components/ui/table"
import { useAdminFirmEnpsQuery } from "@/features/admin/api/admin.hooks"

export function AdminFirmEnpsContent() {
	const enps = useAdminFirmEnpsQuery()

	if (enps.isLoading) {
		return <Skeleton className="h-48 w-full rounded-xl" />
	}

	if (enps.isError) {
		return (
			<p className="text-destructive text-sm">
				{enps.error instanceof Error ? enps.error.message : "Could not load firm ENPs."}
			</p>
		)
	}

	const rows = enps.data ?? []

	if (rows.length === 0) {
		return (
			<p className="text-muted-foreground text-sm">
				No ENPs are linked to this firm yet. Once Quanby adds them to the firm DocOnChain org, they
				will appear here.
			</p>
		)
	}

	return (
		<div className="overflow-x-auto rounded-xl border">
			<Table>
				<TableHeader>
					<TableRow>
						<TableHead>ENP</TableHead>
						<TableHead>Email</TableHead>
						<TableHead>Membership</TableHead>
						<TableHead className="text-right">Appointments</TableHead>
						<TableHead className="text-right">Registry</TableHead>
					</TableRow>
				</TableHeader>
				<TableBody>
					{rows.map(row => (
						<TableRow key={row.id}>
							<TableCell className="font-medium">{row.name}</TableCell>
							<TableCell>{row.email}</TableCell>
							<TableCell>
								<Badge variant="secondary" className="capitalize">
									{row.membershipEvent}
								</Badge>
							</TableCell>
							<TableCell className="text-right">{row.appointmentCount}</TableCell>
							<TableCell className="text-right">{row.registryActCount}</TableCell>
						</TableRow>
					))}
				</TableBody>
			</Table>
		</div>
	)
}
