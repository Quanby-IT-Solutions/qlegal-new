"use client"

import * as React from "react"

import type {
	SecretaryAppointment,
	SecretaryDocumentReview,
	SecretaryQuicksignProject,
} from "@repo/contracts"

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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/core/components/ui/tabs"
import {
	useSecretaryAppointmentsQuery,
	useSecretaryAssignedEnpsQuery,
	useSecretaryDocumentReviewsQuery,
	useSecretaryQuicksignProjectsQuery,
} from "@/features/secretary/api/secretary.hooks"
import { SecretaryMessageClientButton } from "@/features/secretary/components/secretary-message-client-button"

const PAGE_INPUT = { limit: 25, offset: 0 }

function formatDateTime(value: string): string {
	const d = new Date(value)
	if (Number.isNaN(d.getTime())) return value.slice(0, 16)
	return d.toLocaleString()
}

export function SecretaryRequestsContent() {
	const [enpUserId, setEnpUserId] = React.useState("all")
	const scopedInput = enpUserId === "all" ? PAGE_INPUT : { ...PAGE_INPUT, enpUserId }
	const enpsQ = useSecretaryAssignedEnpsQuery()
	const appointmentsQ = useSecretaryAppointmentsQuery(scopedInput)
	const reviewsQ = useSecretaryDocumentReviewsQuery(scopedInput)
	const quicksignQ = useSecretaryQuicksignProjectsQuery(scopedInput)
	const appointments =
		(appointmentsQ.data as { items?: SecretaryAppointment[] } | undefined)?.items ?? []
	const reviews = (reviewsQ.data as { items?: SecretaryDocumentReview[] } | undefined)?.items ?? []
	const projects =
		(quicksignQ.data as { items?: SecretaryQuicksignProject[] } | undefined)?.items ?? []

	return (
		<Card>
			<CardHeader className="flex flex-row items-center justify-between gap-3 space-y-0">
				<CardTitle>Requests</CardTitle>
				<Select value={enpUserId} onValueChange={value => setEnpUserId(value ?? "all")}>
					<SelectTrigger className="w-56">
						<SelectValue />
					</SelectTrigger>
					<SelectContent>
						<SelectItem value="all">All assigned ENPs</SelectItem>
						{(enpsQ.data ?? []).map(enp => (
							<SelectItem key={enp.id} value={enp.id}>
								{enp.name}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
			</CardHeader>
			<CardContent>
				<Tabs defaultValue="appointments" className="space-y-4">
					<TabsList>
						<TabsTrigger value="appointments">Appointments</TabsTrigger>
						<TabsTrigger value="reviews">Document reviews</TabsTrigger>
						<TabsTrigger value="quicksign">QuickSign</TabsTrigger>
					</TabsList>
					<TabsContent value="appointments">
						<AppointmentsTable rows={appointments} loading={appointmentsQ.isPending} />
					</TabsContent>
					<TabsContent value="reviews">
						<DocumentReviewsTable rows={reviews} loading={reviewsQ.isPending} />
					</TabsContent>
					<TabsContent value="quicksign">
						<QuicksignTable rows={projects} loading={quicksignQ.isPending} />
					</TabsContent>
				</Tabs>
			</CardContent>
		</Card>
	)
}

function AppointmentsTable({ rows, loading }: { rows: SecretaryAppointment[]; loading: boolean }) {
	return (
		<ReadonlyTable
			loading={loading}
			empty="No appointments found."
			headers={["Title", "ENP", "Status", "Scheduled", "Client"]}
			rows={rows.map(row => [
				row.title,
				row.enpName,
				<Badge key="status" variant="secondary">
					{row.status}
				</Badge>,
				formatDateTime(row.scheduledAt),
				<SecretaryMessageClientButton key="message" clientUserId={row.clientUserId} />,
			])}
		/>
	)
}

function DocumentReviewsTable({
	rows,
	loading,
}: {
	rows: SecretaryDocumentReview[]
	loading: boolean
}) {
	return (
		<ReadonlyTable
			loading={loading}
			empty="No document reviews found."
			headers={["Title", "ENP", "Status", "Created", "Client"]}
			rows={rows.map(row => [
				row.title,
				row.enpName,
				<Badge key="status" variant="secondary">
					{row.status}
				</Badge>,
				formatDateTime(row.createdAt),
				<SecretaryMessageClientButton key="message" clientUserId={row.clientUserId} />,
			])}
		/>
	)
}

function QuicksignTable({
	rows,
	loading,
}: {
	rows: SecretaryQuicksignProject[]
	loading: boolean
}) {
	return (
		<ReadonlyTable
			loading={loading}
			empty="No QuickSign projects found."
			headers={["Title", "ENP", "Status", "Signing mode", "Created"]}
			rows={rows.map(row => [
				row.title,
				row.enpName,
				<Badge key="status" variant="secondary">
					{row.status}
				</Badge>,
				row.signingMode,
				formatDateTime(row.createdAt),
			])}
		/>
	)
}

function ReadonlyTable({
	headers,
	rows,
	empty,
	loading,
}: {
	headers: string[]
	rows: React.ReactNode[][]
	empty: string
	loading: boolean
}) {
	return (
		<div className="overflow-x-auto rounded-lg border">
			<Table>
				<TableHeader>
					<TableRow className="hover:bg-transparent">
						{headers.map(header => (
							<TableHead key={header}>{header}</TableHead>
						))}
					</TableRow>
				</TableHeader>
				<TableBody>
					{loading ? (
						<TableRow>
							<TableCell
								colSpan={headers.length}
								className="text-muted-foreground py-8 text-center"
							>
								Loading...
							</TableCell>
						</TableRow>
					) : rows.length > 0 ? (
						rows.map((cells, index) => (
							<TableRow key={index}>
								{cells.map((cell, cellIndex) => (
									<TableCell key={cellIndex} className="text-sm">
										{cell}
									</TableCell>
								))}
							</TableRow>
						))
					) : (
						<TableRow>
							<TableCell
								colSpan={headers.length}
								className="text-muted-foreground py-8 text-center"
							>
								{empty}
							</TableCell>
						</TableRow>
					)}
				</TableBody>
			</Table>
		</div>
	)
}
