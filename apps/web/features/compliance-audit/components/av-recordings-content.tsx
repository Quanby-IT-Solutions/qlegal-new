"use client"

import * as React from "react"

import { Button } from "@/core/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
import { Input } from "@/core/components/ui/input"
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/core/components/ui/table"
import {
	useAvRecordingsQuery,
	useAvRecordingUrlMutation,
} from "@/features/compliance-audit/api/compliance-audit.hooks"

function shortHash(hash: string): string {
	return hash.length > 18 ? `${hash.slice(0, 10)}…${hash.slice(-6)}` : hash
}

export function AvRecordingsContent() {
	const [enpUserId, setEnpUserId] = React.useState("")
	const [offset, setOffset] = React.useState(0)
	const limit = 50
	const filter = React.useMemo(
		() => ({ enpUserId: enpUserId.trim() || undefined, limit, offset }),
		[enpUserId, offset]
	)
	const recordings = useAvRecordingsQuery(filter)
	const openUrl = useAvRecordingUrlMutation()
	const rows = recordings.data ?? []

	const handleOpen = async (id: string) => {
		const result = await openUrl.mutateAsync(id)
		window.open(result.url, "_blank", "noopener,noreferrer")
	}

	return (
		<Card>
			<CardHeader>
				<CardTitle>AV Recordings</CardTitle>
			</CardHeader>
			<CardContent className="space-y-4">
				<p className="text-muted-foreground text-sm">Opening a recording is logged.</p>
				<Input
					placeholder="ENP user ID"
					aria-label="Filter by ENP user ID"
					value={enpUserId}
					onChange={e => setEnpUserId(e.target.value)}
					className="max-w-xs"
				/>
				<Table>
					<TableHeader>
						<TableRow>
							<TableHead>ID</TableHead>
							<TableHead>ENP</TableHead>
							<TableHead>Session / Appointment</TableHead>
							<TableHead>Size</TableHead>
							<TableHead>MIME</TableHead>
							<TableHead>SHA-256</TableHead>
							<TableHead>Created</TableHead>
							<TableHead className="text-right">Open</TableHead>
						</TableRow>
					</TableHeader>
					<TableBody>
						{recordings.isPending && (
							<TableRow>
								<TableCell colSpan={8} className="text-muted-foreground text-center">
									Loading recordings…
								</TableCell>
							</TableRow>
						)}
						{!recordings.isPending &&
							rows.map(row => (
								<TableRow key={row.id}>
									<TableCell className="font-mono text-xs">{row.id.slice(0, 8)}</TableCell>
									<TableCell className="text-sm">{row.enpName ?? row.enpUserId ?? "-"}</TableCell>
									<TableCell className="text-muted-foreground text-sm">
										{row.sessionId ?? "-"} / {row.appointmentId ?? "-"}
									</TableCell>
									<TableCell className="text-sm">{row.sizeBytes.toLocaleString()}</TableCell>
									<TableCell className="text-sm">{row.mime}</TableCell>
									<TableCell className="font-mono text-xs">{shortHash(row.sha256)}</TableCell>
									<TableCell className="text-sm">
										{new Date(row.createdAt).toISOString().slice(0, 10)}
									</TableCell>
									<TableCell className="text-right">
										<Button
											variant="outline"
											size="sm"
											disabled={openUrl.isPending}
											onClick={() => void handleOpen(row.id)}
										>
											Open
										</Button>
									</TableCell>
								</TableRow>
							))}
						{!recordings.isPending && !recordings.isError && rows.length === 0 && (
							<TableRow>
								<TableCell colSpan={8} className="text-muted-foreground text-center">
									No recordings match the current filters.
								</TableCell>
							</TableRow>
						)}
					</TableBody>
				</Table>
				<div className="flex justify-end gap-2">
					<Button
						variant="outline"
						size="sm"
						disabled={offset === 0 || recordings.isPending}
						onClick={() => setOffset(Math.max(0, offset - limit))}
					>
						Previous
					</Button>
					<Button
						variant="outline"
						size="sm"
						disabled={rows.length < limit || recordings.isPending}
						onClick={() => setOffset(offset + limit)}
					>
						Next
					</Button>
				</div>
			</CardContent>
		</Card>
	)
}
