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
import { FIXTURE_SUB_ORGS } from "@/features/admin/lib/fixtures"

export function AdminSubOrgsContent() {
	return (
		<Card>
			<CardHeader>
				<CardTitle>Sub-Organizations</CardTitle>
			</CardHeader>
			<CardContent>
				<Table>
					<TableHeader>
						<TableRow>
							<TableHead>Name</TableHead>
							<TableHead>Type</TableHead>
							<TableHead>Admin</TableHead>
							<TableHead>Members</TableHead>
							<TableHead>Created</TableHead>
							<TableHead>Status</TableHead>
						</TableRow>
					</TableHeader>
					<TableBody>
						{FIXTURE_SUB_ORGS.map(org => (
							<TableRow key={org.id}>
								<TableCell className="font-medium">{org.name}</TableCell>
								<TableCell className="text-muted-foreground text-sm">{org.type}</TableCell>
								<TableCell className="text-sm">{org.adminName}</TableCell>
								<TableCell className="text-sm">{org.memberCount}</TableCell>
								<TableCell className="text-muted-foreground text-sm">{org.createdAt}</TableCell>
								<TableCell>
									<Badge variant={org.status === "active" ? "default" : "secondary"}>
										{org.status}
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
