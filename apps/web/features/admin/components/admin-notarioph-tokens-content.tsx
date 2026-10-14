"use client"

import * as React from "react"
import { toast } from "sonner"

import { brand } from "@/core/brand/brand"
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
	useCreatePlatformSupplyRequestMutation,
	usePlatformInventoryQuery,
	usePlatformSupplyRequestsQuery,
} from "@/features/warehouse-tokens/api/warehouse-tokens.hooks"

function formatTokens(n: number): string {
	return n.toLocaleString("en-PH")
}

export function AdminNotarioPhTokensContent() {
	const inventoryQ = usePlatformInventoryQuery()
	const requestsQ = usePlatformSupplyRequestsQuery()
	const requestM = useCreatePlatformSupplyRequestMutation()
	const [amount, setAmount] = React.useState("")

	if (inventoryQ.isPending) {
		return <p className="text-muted-foreground text-sm">Loading {brand.name} token inventory…</p>
	}
	if (inventoryQ.isError) {
		return (
			<p className="text-destructive text-sm">
				{inventoryQ.error instanceof Error
					? inventoryQ.error.message
					: `Could not load ${brand.name} token inventory`}
			</p>
		)
	}

	const inventory = inventoryQ.data
	const requests = requestsQ.data?.items ?? []

	return (
		<div className="space-y-6">
			<Card>
				<CardHeader>
					<CardTitle>{brand.name} token inventory</CardTitle>
					<CardDescription>
						Tokens supplied by the warehouse. Sub-org allocations are filled from this pool.
					</CardDescription>
				</CardHeader>
				<CardContent className="space-y-4">
					<p className="text-3xl font-semibold tabular-nums">
						{formatTokens(inventory?.availableTokens ?? 0)}
					</p>
					<div className="flex items-end gap-2">
						<div className="space-y-1.5">
							<Label htmlFor="notarioph-request">Request from warehouse</Label>
							<Input
								id="notarioph-request"
								className="h-9 w-36"
								inputMode="numeric"
								placeholder="Amount"
								value={amount}
								onChange={e => setAmount(e.target.value)}
							/>
						</div>
						<Button
							size="sm"
							disabled={requestM.isPending}
							onClick={() => {
								const requestedTokens = Math.floor(Number(amount))
								if (!Number.isFinite(requestedTokens) || requestedTokens <= 0) {
									toast.error("Enter a positive token amount")
									return
								}
								requestM.mutate(
									{ requestedTokens },
									{
										onSuccess: () => {
											setAmount("")
											toast.success("Request sent to the warehouse")
										},
										onError: error => toast.error(getOrpcMutationErrorMessage(error)),
									}
								)
							}}
						>
							Request tokens
						</Button>
					</div>
				</CardContent>
			</Card>

			<Card>
				<CardHeader>
					<CardTitle>Warehouse requests</CardTitle>
					<CardDescription>Status of token requests sent to the warehouse.</CardDescription>
				</CardHeader>
				<CardContent>
					{requestsQ.isPending ? (
						<p className="text-muted-foreground text-sm">Loading requests…</p>
					) : requests.length === 0 ? (
						<p className="text-muted-foreground text-sm">No warehouse requests yet.</p>
					) : (
						<Table>
							<TableHeader>
								<TableRow>
									<TableHead className="text-right">Tokens</TableHead>
									<TableHead>Status</TableHead>
									<TableHead>Requested</TableHead>
								</TableRow>
							</TableHeader>
							<TableBody>
								{requests.map(row => (
									<TableRow key={row.id}>
										<TableCell className="text-right tabular-nums">
											{formatTokens(row.requestedTokens)}
										</TableCell>
										<TableCell>
											<Badge variant={row.status === "approved" ? "default" : "secondary"}>
												{row.status}
											</Badge>
										</TableCell>
										<TableCell className="text-muted-foreground text-sm">
											{new Date(row.createdAt).toLocaleString()}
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
