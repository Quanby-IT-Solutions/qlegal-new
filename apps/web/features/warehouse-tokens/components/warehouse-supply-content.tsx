"use client"

import * as React from "react"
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
	useApproveSupplyMutation,
	useDirectSupplyMutation,
	useRejectSupplyMutation,
	useStockWarehouseMutation,
	useWarehouseInventoryQuery,
	useWarehouseSupplyRequestsQuery,
} from "@/features/warehouse-tokens/api/warehouse-tokens.hooks"

function formatTokens(n: number): string {
	return n.toLocaleString("en-PH")
}

export function WarehouseSupplyContent() {
	const inventoryQ = useWarehouseInventoryQuery()
	const requestsQ = useWarehouseSupplyRequestsQuery()
	const stockM = useStockWarehouseMutation()
	const supplyM = useDirectSupplyMutation()
	const approveM = useApproveSupplyMutation()
	const rejectM = useRejectSupplyMutation()
	const [stockAmount, setStockAmount] = React.useState("")
	const [supplyAmount, setSupplyAmount] = React.useState("")

	if (inventoryQ.isPending) {
		return <p className="text-muted-foreground text-sm">Loading warehouse inventory…</p>
	}
	if (inventoryQ.isError) {
		return (
			<p className="text-destructive text-sm">
				{inventoryQ.error instanceof Error
					? inventoryQ.error.message
					: "Could not load warehouse inventory"}
			</p>
		)
	}

	const inventory = inventoryQ.data
	const requests = requestsQ.data?.items ?? []

	return (
		<div className="space-y-6">
			<div className="grid gap-4 md:grid-cols-2">
				<Card>
					<CardHeader>
						<CardTitle>Warehouse inventory</CardTitle>
						<CardDescription>Tokens available to supply to NotarioPH by QLegal.</CardDescription>
					</CardHeader>
					<CardContent className="space-y-4">
						<p className="text-3xl font-semibold tabular-nums">
							{formatTokens(inventory?.availableTokens ?? 0)}
						</p>
						<div className="flex items-end gap-2">
							<div className="space-y-1.5">
								<Label htmlFor="warehouse-stock">Stock tokens</Label>
								<Input
									id="warehouse-stock"
									className="h-9 w-36"
									inputMode="numeric"
									placeholder="Amount"
									value={stockAmount}
									onChange={e => setStockAmount(e.target.value)}
								/>
							</div>
							<Button
								size="sm"
								disabled={stockM.isPending}
								onClick={() => {
									const tokens = Math.floor(Number(stockAmount))
									if (!Number.isFinite(tokens) || tokens <= 0) {
										toast.error("Enter a positive token amount")
										return
									}
									stockM.mutate(
										{ tokens },
										{
											onSuccess: () => {
												setStockAmount("")
												toast.success(`Added ${formatTokens(tokens)} tokens to the warehouse`)
											},
											onError: error => toast.error(getOrpcMutationErrorMessage(error)),
										}
									)
								}}
							>
								Add stock
							</Button>
						</div>
					</CardContent>
				</Card>

				<Card>
					<CardHeader>
						<CardTitle>NotarioPH by QLegal inventory</CardTitle>
						<CardDescription>Tokens already supplied to the superadmin pool.</CardDescription>
					</CardHeader>
					<CardContent className="space-y-4">
						<p className="text-3xl font-semibold tabular-nums">
							{formatTokens(inventory?.notarioPhAvailableTokens ?? 0)}
						</p>
						<div className="flex items-end gap-2">
							<div className="space-y-1.5">
								<Label htmlFor="warehouse-supply">Supply to NotarioPH by QLegal</Label>
								<Input
									id="warehouse-supply"
									className="h-9 w-36"
									inputMode="numeric"
									placeholder="Amount"
									value={supplyAmount}
									onChange={e => setSupplyAmount(e.target.value)}
								/>
							</div>
							<Button
								size="sm"
								disabled={supplyM.isPending}
								onClick={() => {
									const tokens = Math.floor(Number(supplyAmount))
									if (!Number.isFinite(tokens) || tokens <= 0) {
										toast.error("Enter a positive token amount")
										return
									}
									supplyM.mutate(
										{ tokens },
										{
											onSuccess: () => {
												setSupplyAmount("")
												toast.success(
													`Supplied ${formatTokens(tokens)} tokens to NotarioPH by QLegal`
												)
											},
											onError: error => toast.error(getOrpcMutationErrorMessage(error)),
										}
									)
								}}
							>
								Supply
							</Button>
						</div>
					</CardContent>
				</Card>
			</div>

			<Card>
				<CardHeader>
					<CardTitle>NotarioPH by QLegal requests</CardTitle>
					<CardDescription>
						Approve a request to transfer tokens from the warehouse to NotarioPH by QLegal.
					</CardDescription>
				</CardHeader>
				<CardContent>
					{requestsQ.isPending ? (
						<p className="text-muted-foreground text-sm">Loading requests…</p>
					) : requests.length === 0 ? (
						<p className="text-muted-foreground text-sm">No supply requests yet.</p>
					) : (
						<Table>
							<TableHeader>
								<TableRow>
									<TableHead>Requested by</TableHead>
									<TableHead className="text-right">Tokens</TableHead>
									<TableHead>Status</TableHead>
									<TableHead className="text-right">Actions</TableHead>
								</TableRow>
							</TableHeader>
							<TableBody>
								{requests.map(row => (
									<TableRow key={row.id}>
										<TableCell>
											<div>{row.requestedByName}</div>
											<div className="text-muted-foreground text-xs">{row.requestedByEmail}</div>
										</TableCell>
										<TableCell className="text-right tabular-nums">
											{formatTokens(row.requestedTokens)}
										</TableCell>
										<TableCell>
											<Badge variant={row.status === "approved" ? "default" : "secondary"}>
												{row.status}
											</Badge>
										</TableCell>
										<TableCell className="text-right">
											{row.status === "pending" ? (
												<div className="flex justify-end gap-2">
													<Button
														size="sm"
														disabled={approveM.isPending}
														onClick={() => {
															approveM.mutate(
																{ requestId: row.id },
																{
																	onSuccess: () =>
																		toast.success("Tokens supplied to NotarioPH by QLegal"),
																	onError: error => toast.error(getOrpcMutationErrorMessage(error)),
																}
															)
														}}
													>
														Approve
													</Button>
													<Button
														size="sm"
														variant="outline"
														disabled={rejectM.isPending}
														onClick={() => {
															rejectM.mutate(
																{ requestId: row.id },
																{
																	onSuccess: () => toast.success("Request rejected"),
																	onError: error => toast.error(getOrpcMutationErrorMessage(error)),
																}
															)
														}}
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
		</div>
	)
}
