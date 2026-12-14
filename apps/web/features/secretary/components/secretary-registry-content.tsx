"use client"

import * as React from "react"

import type { SecretaryRegistryAct } from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/core/components/ui/select"
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/core/components/ui/table"
import { RegistryContent } from "@/features/registry/components/registry-content"
import {
	useSecretaryAssignedEnpsQuery,
	useSecretaryRegistryActsQuery,
} from "@/features/secretary/api/secretary.hooks"
import { useIsEnterpriseSecretary } from "@/features/secretary/lib/secretary-kind-context"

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

function EnpSecretaryRegistryTable() {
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

function EnterpriseSecretaryRegistryContent() {
	const enpsQ = useSecretaryAssignedEnpsQuery()
	const enps = enpsQ.data ?? []
	const [enpUserId, setEnpUserId] = React.useState<string | null>(null)
	const selectedId = enpUserId ?? enps[0]?.id ?? ""
	const selected = enps.find(enp => enp.id === selectedId)

	return (
		<div className="space-y-4">
			<div className="max-w-md">
				<label htmlFor="secretary-registry-enp" className="text-muted-foreground text-xs">
					ENP notarial book
				</label>
				<Select
					value={selectedId || undefined}
					onValueChange={value => setEnpUserId(value ?? "")}
					disabled={enpsQ.isPending || enps.length === 0}
				>
					<SelectTrigger id="secretary-registry-enp" className="mt-2 w-full">
						<SelectValue>
							{(value: string | null) => {
								if (!value) {
									return enpsQ.isPending ? "Loading ENPs…" : "No ENPs in this organization"
								}
								return enps.find(enp => enp.id === value)?.name ?? value
							}}
						</SelectValue>
					</SelectTrigger>
					<SelectContent>
						{enps.map(enp => (
							<SelectItem key={enp.id} value={enp.id}>
								{enp.name}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
			</div>

			{selected ? (
				<RegistryContent key={selected.id} actingEnpUserId={selected.id} />
			) : enpsQ.isPending ? (
				<p className="text-muted-foreground text-sm">Loading ENPs…</p>
			) : (
				<p className="text-muted-foreground text-sm">
					No ENPs in your organization. Ask your firm admin to invite notaries first.
				</p>
			)}
		</div>
	)
}

export function SecretaryRegistryContent() {
	const isEnterpriseSecretary = useIsEnterpriseSecretary()
	if (isEnterpriseSecretary) {
		return <EnterpriseSecretaryRegistryContent />
	}
	return <EnpSecretaryRegistryTable />
}
