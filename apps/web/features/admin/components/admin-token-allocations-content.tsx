"use client"

import * as React from "react"
import { toast } from "sonner"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/core/components/ui/card"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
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
	useQuoteSubOrgTokenAllocationMutation,
	useRejectSubOrgTokenAllocationMutation,
	useSubOrgTokenAllocationsQuery,
} from "@/features/sub-org-tokens/api/sub-org-tokens.hooks"

function formatPhp(n: number | null): string {
	if (n == null) return "—"
	return `₱${n.toLocaleString("en-PH")}`
}

export function AdminTokenAllocationsContent() {
	const listQ = useSubOrgTokenAllocationsQuery()
	const quoteM = useQuoteSubOrgTokenAllocationMutation()
	const rejectM = useRejectSubOrgTokenAllocationMutation()
	const [quotes, setQuotes] = React.useState<Record<string, string>>({})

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
					Set a PHP price for each request. The sub-org admin pays that amount, then tokens are
					added to their organization inventory.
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
								<TableHead>Price</TableHead>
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
										<Badge variant={row.status === "paid" ? "default" : "secondary"}>
											{row.status}
										</Badge>
									</TableCell>
									<TableCell className="tabular-nums">{formatPhp(row.quotedAmountPhp)}</TableCell>
									<TableCell className="text-right">
										{row.status === "pending" ? (
											<div className="flex items-center justify-end gap-2">
												<Label className="sr-only" htmlFor={`quote-${row.id}`}>
													PHP amount
												</Label>
												<Input
													id={`quote-${row.id}`}
													className="h-8 w-28"
													inputMode="numeric"
													placeholder="PHP"
													value={quotes[row.id] ?? ""}
													onChange={e =>
														setQuotes(curr => ({ ...curr, [row.id]: e.target.value }))
													}
												/>
												<Button
													size="sm"
													disabled={quoteM.isPending}
													onClick={() => {
														const amountPhp = Math.floor(Number(quotes[row.id]))
														if (!Number.isFinite(amountPhp) || amountPhp <= 0) {
															toast.error("Enter a positive PHP amount")
															return
														}
														quoteM.mutate(
															{ requestId: row.id, amountPhp },
															{
																onSuccess: () => toast.success("Quote sent"),
																onError: err =>
																	toast.error(getOrpcMutationErrorMessage(err)),
															}
														)
													}}
												>
													Quote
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
																onError: err =>
																	toast.error(getOrpcMutationErrorMessage(err)),
															}
														)
													}
												>
													Reject
												</Button>
											</div>
										) : row.status === "quoted" ? (
											<Button
												size="sm"
												variant="outline"
												disabled={rejectM.isPending}
												onClick={() =>
													rejectM.mutate(
														{ requestId: row.id },
														{
															onSuccess: () => toast.success("Quote cancelled"),
															onError: err => toast.error(getOrpcMutationErrorMessage(err)),
														}
													)
												}
											>
												Cancel quote
											</Button>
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
