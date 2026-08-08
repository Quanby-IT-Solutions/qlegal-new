"use client"

import type { AdminScSyncStatus } from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
import { Skeleton } from "@/core/components/ui/skeleton"
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/core/components/ui/table"
import { useAdminScSyncQuery } from "@/features/admin/api/admin.hooks"

const STATUS_VARIANT: Record<string, "default" | "secondary" | "destructive" | "outline"> = {
	synced: "default",
	approved: "default",
	draft: "secondary",
	pending_upload: "secondary",
	uploaded: "secondary",
	pending_review: "secondary",
	rejected: "destructive",
	sync_failed: "destructive",
}

function formatStatus(status: string): string {
	return status.replaceAll("_", " ")
}

function formatDate(value: string | null): string {
	if (!value) return "—"
	return new Date(value).toLocaleString()
}

export function AdminScSyncContent() {
	const syncQ = useAdminScSyncQuery()
	const events = (syncQ.data ?? []) as AdminScSyncStatus[]

	const failed = events.filter(e => e.scStatus === "sync_failed").length
	const pending = events.filter(e => e.scStatus !== "sync_failed").length

	return (
		<div className="space-y-6">
			<div className="grid gap-4 sm:grid-cols-3">
				{syncQ.isLoading ? (
					<>
						<KpiSkeleton />
						<KpiSkeleton />
						<KpiSkeleton />
					</>
				) : (
					<>
						<Card>
							<CardContent className="pt-6">
								<p className="text-muted-foreground text-xs font-medium uppercase">Open Items</p>
								<p className="text-2xl font-bold">{events.length}</p>
							</CardContent>
						</Card>
						<Card>
							<CardContent className="pt-6">
								<p className="text-muted-foreground text-xs font-medium uppercase">
									Pending / In Progress
								</p>
								<p className="text-2xl font-bold">{pending}</p>
							</CardContent>
						</Card>
						<Card>
							<CardContent className="pt-6">
								<p className="text-muted-foreground text-xs font-medium uppercase">Failed</p>
								<p className="text-destructive text-2xl font-bold">{failed}</p>
							</CardContent>
						</Card>
					</>
				)}
			</div>

			<Card>
				<CardHeader>
					<CardTitle>SC Sync Events</CardTitle>
					<CardDescription>
						Monitor Supreme Court e-Notarial registry synchronization status. Open items exclude
						already synced or rejected acts.
					</CardDescription>
				</CardHeader>
				<CardContent>
					{syncQ.isLoading ? (
						<div className="space-y-2">
							<Skeleton className="h-10 w-full" />
							<Skeleton className="h-10 w-full" />
							<Skeleton className="h-10 w-full" />
						</div>
					) : syncQ.isError ? (
						<p className="text-destructive text-sm">Could not load SC sync status.</p>
					) : events.length === 0 ? (
						<p className="text-muted-foreground text-sm">No open SC sync items.</p>
					) : (
						<Table>
							<TableHeader>
								<TableRow>
									<TableHead>Registry No.</TableHead>
									<TableHead>Notary</TableHead>
									<TableHead>Status</TableHead>
									<TableHead>Last Attempt</TableHead>
									<TableHead>Error</TableHead>
								</TableRow>
							</TableHeader>
							<TableBody>
								{events.map(event => (
									<TableRow key={event.id}>
										<TableCell className="font-medium">{event.actNumber}</TableCell>
										<TableCell className="text-sm">{event.enpName}</TableCell>
										<TableCell>
											<Badge variant={STATUS_VARIANT[event.scStatus] ?? "outline"}>
												{formatStatus(event.scStatus)}
											</Badge>
										</TableCell>
										<TableCell className="text-muted-foreground text-sm">
											{formatDate(event.lastAttemptAt)}
										</TableCell>
										<TableCell className="max-w-[240px] truncate text-xs text-red-600">
											{event.errorMessage ?? "—"}
										</TableCell>
									</TableRow>
								))}
							</TableBody>
						</Table>
					)}
				</CardContent>
			</Card>
		</div>
	)
}

function KpiSkeleton() {
	return (
		<Card>
			<CardContent className="space-y-2 pt-6">
				<Skeleton className="h-3 w-24" />
				<Skeleton className="h-8 w-12" />
			</CardContent>
		</Card>
	)
}
