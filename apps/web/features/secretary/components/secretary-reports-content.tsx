"use client"

import type { SecretaryReports } from "@repo/contracts"

import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/core/components/ui/table"
import { useSecretaryReportsQuery } from "@/features/secretary/api/secretary.hooks"

const METRICS: Array<[keyof SecretaryReports["metrics"], string]> = [
	["appointments", "Appointments"],
	["documentReviews", "Document reviews"],
	["quicksignProjects", "QuickSign"],
	["enbAccessRequests", "ENB access"],
	["registryActs", "Registry acts"],
	["pendingScSyncs", "SC sync pending"],
]

function formatDate(value: string): string {
	const d = new Date(value)
	if (Number.isNaN(d.getTime())) return value.slice(0, 10)
	return d.toLocaleDateString()
}

export function SecretaryReportsContent() {
	const query = useSecretaryReportsQuery({})
	const report = query.data as SecretaryReports | undefined

	return (
		<div className="space-y-6">
			<div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
				{METRICS.map(([key, label]) => (
					<Card key={key}>
						<CardContent className="p-4">
							<p className="text-muted-foreground text-xs tracking-wide uppercase">{label}</p>
							<p className="mt-2 text-2xl font-semibold tabular-nums">
								{query.isPending ? "..." : (report?.metrics[key] ?? 0)}
							</p>
						</CardContent>
					</Card>
				))}
			</div>

			<Card>
				<CardHeader>
					<CardTitle>Recent appointments</CardTitle>
				</CardHeader>
				<CardContent>
					<Table>
						<TableHeader>
							<TableRow>
								<TableHead>Title</TableHead>
								<TableHead>ENP</TableHead>
								<TableHead>Status</TableHead>
								<TableHead>Scheduled</TableHead>
							</TableRow>
						</TableHeader>
						<TableBody>
							{(report?.recentAppointments ?? []).map(row => (
								<TableRow key={row.id}>
									<TableCell>{row.title}</TableCell>
									<TableCell>{row.enpName}</TableCell>
									<TableCell>{row.status}</TableCell>
									<TableCell>{formatDate(row.scheduledAt)}</TableCell>
								</TableRow>
							))}
							{!query.isPending && (report?.recentAppointments ?? []).length === 0 ? (
								<TableRow>
									<TableCell colSpan={4} className="text-muted-foreground py-8 text-center">
										No recent appointments.
									</TableCell>
								</TableRow>
							) : null}
						</TableBody>
					</Table>
				</CardContent>
			</Card>
		</div>
	)
}
