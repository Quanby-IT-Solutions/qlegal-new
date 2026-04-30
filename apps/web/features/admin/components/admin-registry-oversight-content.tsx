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
import { FIXTURE_REGISTRY_OVERSIGHT } from "@/features/admin/lib/fixtures"

const COMMISSION_BADGE: Record<string, "default" | "secondary" | "destructive"> = {
	active: "default",
	expired: "destructive",
	suspended: "secondary",
}

export function AdminRegistryOversightContent() {
	return (
		<Card>
			<CardHeader>
				<CardTitle>Registry Oversight</CardTitle>
			</CardHeader>
			<CardContent>
				<Table>
					<TableHeader>
						<TableRow>
							<TableHead>Notary</TableHead>
							<TableHead>Total Acts</TableHead>
							<TableHead>Pending Sync</TableHead>
							<TableHead>Failed Sync</TableHead>
							<TableHead>Last Activity</TableHead>
							<TableHead>Commission</TableHead>
						</TableRow>
					</TableHeader>
					<TableBody>
						{FIXTURE_REGISTRY_OVERSIGHT.map(entry => (
							<TableRow key={entry.id}>
								<TableCell className="font-medium">{entry.notaryName}</TableCell>
								<TableCell className="text-sm">{entry.totalActs}</TableCell>
								<TableCell className="text-sm">{entry.pendingSync}</TableCell>
								<TableCell className="text-sm">
									{entry.failedSync > 0 ? (
										<span className="text-destructive font-medium">{entry.failedSync}</span>
									) : (
										entry.failedSync
									)}
								</TableCell>
								<TableCell className="text-muted-foreground text-sm">
									{entry.lastActivity}
								</TableCell>
								<TableCell>
									<Badge variant={COMMISSION_BADGE[entry.commissionStatus]}>
										{entry.commissionStatus}
									</Badge>
								</TableCell>
							</TableRow>
						))}
					</TableBody>
				</Table>
			</CardContent>
		</Card>
	)
}
