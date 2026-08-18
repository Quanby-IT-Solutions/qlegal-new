"use client"

import type { SecretaryRegistryAct } from "@repo/contracts"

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
import { useSecretaryRegistryActsQuery } from "@/features/secretary/api/secretary.hooks"

function formatDate(value: string): string {
	const d = new Date(value)
	if (Number.isNaN(d.getTime())) return value.slice(0, 10)
	return d.toLocaleDateString()
}

function entryLabel(row: SecretaryRegistryAct): string {
	return (
		[
			row.entryNumber,
			row.bookNo ? `Book ${row.bookNo}` : null,
			row.pageNo ? `Page ${row.pageNo}` : null,
		]
			.filter(Boolean)
			.join(" / ") || "-"
	)
}

export function SecretaryRegistryContent() {
	const query = useSecretaryRegistryActsQuery({ limit: 50, offset: 0 })
	const rows = (query.data as { items?: SecretaryRegistryAct[] } | undefined)?.items ?? []

	return (
		<Card>
			<CardHeader>
				<CardTitle>Registry acts</CardTitle>
			</CardHeader>
			<CardContent>
				<div className="overflow-x-auto rounded-lg border">
					<Table>
						<TableHeader>
							<TableRow className="hover:bg-transparent">
								<TableHead>Act no.</TableHead>
								<TableHead>Entry</TableHead>
								<TableHead>ENP</TableHead>
								<TableHead>Act type</TableHead>
								<TableHead>Title</TableHead>
								<TableHead>SC status</TableHead>
								<TableHead>Executed</TableHead>
							</TableRow>
						</TableHeader>
						<TableBody>
							{query.isPending ? (
								<TableRow>
									<TableCell colSpan={7} className="text-muted-foreground py-8 text-center">
										Loading...
									</TableCell>
								</TableRow>
							) : rows.length > 0 ? (
								rows.map(row => (
									<TableRow key={row.id}>
										<TableCell className="font-mono text-xs">{row.actNumber}</TableCell>
										<TableCell>{entryLabel(row)}</TableCell>
										<TableCell>{row.enpName}</TableCell>
										<TableCell>{row.actType}</TableCell>
										<TableCell className="font-medium">{row.title}</TableCell>
										<TableCell>
											<Badge variant="secondary">{row.scStatus}</Badge>
										</TableCell>
										<TableCell>{formatDate(row.executedAt)}</TableCell>
									</TableRow>
								))
							) : (
								<TableRow>
									<TableCell colSpan={7} className="text-muted-foreground py-8 text-center">
										No registry acts found.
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
