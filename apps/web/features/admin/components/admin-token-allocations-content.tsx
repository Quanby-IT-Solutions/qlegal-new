"use client"

import { toast } from "sonner"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/core/components/ui/table"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import {
	useApproveSubOrgTokenAllocationMutation,
	useRejectSubOrgTokenAllocationMutation,
	useSubOrgTokenAllocationsQuery,
} from "@/features/sub-org-tokens/api/sub-org-tokens.hooks"

export function AdminTokenAllocationsContent() {
	const listQ = useSubOrgTokenAllocationsQuery()
	const approveM = useApproveSubOrgTokenAllocationMutation()
	const rejectM = useRejectSubOrgTokenAllocationMutation()

	if (listQ.isPending) {
		return <p className="text-muted-foreground text-sm">Loading allocation requests…</p>
	}
	if (listQ.isError) {
		return (
			<p className="text-destructive text-sm">
				{listQ.error instanceof Error ? listQ.error.message : "Could not load requests"}
			</p>
		)
	}

	const items = listQ.data?.items ?? []

	return (
		<Card>
			<CardHeader>
				<CardTitle>Sub-org token requests</CardTitle>
				<CardDescription>
					Approve a request to transfer tokens from the NotarioPH inventory.
				</CardDescription>
			</CardHeader>
			<CardContent>
				{items.length === 0 ? (
					<p className="text-muted-foreground text-sm">No allocation requests yet.</p>
				) : (
					<Table>
						<TableHeader>
							<TableRow>
								<TableHead>Sub-org</TableHead>
								<TableHead>Requested by</TableHead>
								<TableHead className="text-right">Tokens</TableHead>
								<TableHead>Status</TableHead>
								<TableHead className="text-right">Actions</TableHead>
							</TableRow>
						</TableHeader>
						<TableBody>
							{items.map(row => (
								<TableRow key={row.id}>
									<TableCell className="font-medium">{row.subOrgName}</TableCell>
									<TableCell>
										<div>{row.requestedByName}</div>
										<div className="text-muted-foreground text-xs">{row.requestedByEmail}</div>
									</TableCell>
									<TableCell className="text-right tabular-nums">
										{row.requestedTokens.toLocaleString("en-PH")}
									</TableCell>
									<TableCell>
										<Badge variant={row.status === "approved" ? "default" : "secondary"}>
											{row.status}
										</Badge>
									</TableCell>
									<TableCell className="text-right">
										{row.status === "pending" ? (
											<div className="flex items-center justify-end gap-2">
												<Button
													size="sm"
													disabled={approveM.isPending}
													onClick={() =>
														approveM.mutate(
															{ requestId: row.id },
															{
																onSuccess: () => toast.success("Tokens transferred"),
																onError: err => toast.error(getOrpcMutationErrorMessage(err)),
															}
														)
													}
												>
													Approve
												</Button>
												<Button
													size="sm"
													variant="outline"
													disabled={rejectM.isPending}
													onClick={() =>
														rejectM.mutate(
															{ requestId: row.id },
															{
																onSuccess: () => toast.success("Request rejected"),
																onError: err => toast.error(getOrpcMutationErrorMessage(err)),
															}
														)
													}
												>
													Reject
												</Button>
											</div>
										) : null}
									</TableCell>
								</TableRow>
							))}
						</TableBody>
					</Table>
				)}
			</CardContent>
		</Card>
	)
}
