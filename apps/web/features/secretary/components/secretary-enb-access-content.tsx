"use client"

import type { SecretaryEnbAccessRequest } from "@repo/contracts"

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
import { useSecretaryEnbAccessRequestsQuery } from "@/features/secretary/api/secretary.hooks"

function formatDate(value: string): string {
	const d = new Date(value)
	if (Number.isNaN(d.getTime())) return value.slice(0, 10)
	return d.toLocaleDateString()
}

function outcomeVariant(outcome: string): "default" | "secondary" | "destructive" {
	if (outcome === "granted") return "default"
	if (outcome === "refused") return "destructive"
	return "secondary"
}

export function SecretaryEnbAccessContent() {
	const query = useSecretaryEnbAccessRequestsQuery({ limit: 50, offset: 0 })
	const rows = (query.data as { items?: SecretaryEnbAccessRequest[] } | undefined)?.items ?? []

	return (
		<Card>
			<CardHeader>
				<CardTitle>ENB access requests</CardTitle>
			</CardHeader>
			<CardContent>
				<div className="overflow-x-auto rounded-lg border">
					<Table>
						<TableHeader>
							<TableRow className="hover:bg-transparent">
								<TableHead>Requester</TableHead>
								<TableHead>ENP</TableHead>
								<TableHead>Type</TableHead>
								<TableHead>CTC</TableHead>
								<TableHead>Outcome</TableHead>
								<TableHead>Requested</TableHead>
							</TableRow>
						</TableHeader>
						<TableBody>
							{query.isPending ? (
								<TableRow>
									<TableCell colSpan={6} className="text-muted-foreground py-8 text-center">
										Loading...
									</TableCell>
								</TableRow>
							) : rows.length > 0 ? (
								rows.map(row => (
									<TableRow key={row.id}>
										<TableCell className="font-medium">{row.requesterName}</TableCell>
										<TableCell>{row.enpName}</TableCell>
										<TableCell className="capitalize">{row.requestType}</TableCell>
										<TableCell>{row.certifiedTrueCopy ? "Yes" : "No"}</TableCell>
										<TableCell>
											<Badge variant={outcomeVariant(row.outcome)}>{row.outcome}</Badge>
										</TableCell>
										<TableCell>{formatDate(row.requestedAt)}</TableCell>
									</TableRow>
								))
							) : (
								<TableRow>
									<TableCell colSpan={6} className="text-muted-foreground py-8 text-center">
										No ENB access requests found.
									</TableCell>
								</TableRow>
							)}
						</TableBody>
					</Table>
				</div>
			</CardContent>
		</Card>
	)
}
