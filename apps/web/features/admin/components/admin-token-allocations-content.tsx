"use client"

import * as React from "react"
import { toast } from "sonner"

import { TOKEN_PHP_PER_TOKEN } from "@repo/contracts"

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
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { useAdminSubOrgsQuery } from "@/features/admin/api/admin.hooks"
import {
	useApproveSubOrgTokenAllocationMutation,
	useCreditSubOrgTokensMutation,
	useRejectSubOrgTokenAllocationMutation,
	useSubOrgTokenAllocationsQuery,
} from "@/features/sub-org-tokens/api/sub-org-tokens.hooks"

function formatPhp(n: number): string {
	return `₱${n.toLocaleString("en-PH")}`
}

export function AdminTokenAllocationsContent() {
	const subOrgsQ = useAdminSubOrgsQuery()
	const creditM = useCreditSubOrgTokensMutation()
	const listQ = useSubOrgTokenAllocationsQuery()
	const approveM = useApproveSubOrgTokenAllocationMutation()
	const rejectM = useRejectSubOrgTokenAllocationMutation()

	const [subOrgId, setSubOrgId] = React.useState("")
	const [tokens, setTokens] = React.useState("100")

	const firmOrgs = (subOrgsQ.data ?? []).filter(org => org.kind === "firm" && org.isActive)
	const parsedTokens = Math.floor(Number(tokens))
	const tokensValid = Number.isFinite(parsedTokens) && parsedTokens > 0
	const expectedPhp = tokensValid ? parsedTokens * TOKEN_PHP_PER_TOKEN : 0

	const pendingLegacy = (listQ.data?.items ?? []).filter(row => row.status === "pending")

	return (
		<div className="space-y-6">
			<Card>
				<CardHeader>
					<CardTitle>Credit firm Qredits</CardTitle>
					<CardDescription>
						After confirming an offline bank transfer to Quanby, credit Qredits from the NotarioPH
						by QLegal inventory to that firm ({formatPhp(TOKEN_PHP_PER_TOKEN)} per Qredit reference
						rate).
					</CardDescription>
				</CardHeader>
				<CardContent>
					<form
						className="grid max-w-xl gap-4"
						onSubmit={e => {
							e.preventDefault()
							if (!subOrgId) {
								toast.error("Choose a firm")
								return
							}
							if (!tokensValid) {
								toast.error("Enter a positive Qredit amount")
								return
							}
							creditM.mutate(
								{ subOrgId, tokens: parsedTokens },
								{
									onSuccess: result => {
										toast.success(
											`Credited ${result.tokensCredited.toLocaleString("en-PH")} Qredits to ${result.subOrgName}`
										)
										setTokens("100")
									},
									onError: err => toast.error(getOrpcMutationErrorMessage(err)),
								}
							)
						}}
					>
						<div className="space-y-2">
							<Label htmlFor="credit-firm">Firm / sub-organization</Label>
							{subOrgsQ.isPending ? (
								<p className="text-muted-foreground text-sm">Loading firms…</p>
							) : subOrgsQ.isError ? (
								<p className="text-destructive text-sm">Could not load firms</p>
							) : (
								<Select
									value={subOrgId}
									onValueChange={value => {
										if (typeof value === "string") setSubOrgId(value)
									}}
								>
									<SelectTrigger id="credit-firm" className="w-full">
										<SelectValue>
											{firmOrgs.find(o => o.id === subOrgId)?.name ?? "Select firm"}
										</SelectValue>
									</SelectTrigger>
									<SelectContent>
										{firmOrgs.map(org => (
											<SelectItem key={org.id} value={org.id}>
												{org.name}
											</SelectItem>
										))}
									</SelectContent>
								</Select>
							)}
						</div>
						<div className="space-y-2">
							<Label htmlFor="credit-tokens">Qredits to credit</Label>
							<Input
								id="credit-tokens"
								inputMode="numeric"
								value={tokens}
								onChange={e => setTokens(e.target.value)}
							/>
							{tokensValid ? (
								<p className="text-muted-foreground text-xs">
									Expected transfer amount: {formatPhp(expectedPhp)}
								</p>
							) : null}
						</div>
						<Button
							type="submit"
							disabled={creditM.isPending || !subOrgId || !tokensValid || firmOrgs.length === 0}
						>
							{creditM.isPending ? "Crediting…" : "Confirm funds received & credit"}
						</Button>
					</form>
				</CardContent>
			</Card>

			{pendingLegacy.length > 0 ? (
				<Card>
					<CardHeader>
						<CardTitle>Legacy open requests</CardTitle>
						<CardDescription>
							Older in-app requests awaiting a decision. Prefer the credit form above for new
							restocks.
						</CardDescription>
					</CardHeader>
					<CardContent>
						{listQ.isPending ? (
							<p className="text-muted-foreground text-sm">Loading…</p>
						) : (
							<Table>
								<TableHeader>
									<TableRow>
										<TableHead>Sub-org</TableHead>
										<TableHead>Requested by</TableHead>
										<TableHead className="text-right">Qredits</TableHead>
										<TableHead className="text-right">Expected</TableHead>
										<TableHead>Status</TableHead>
										<TableHead className="text-right">Actions</TableHead>
									</TableRow>
								</TableHeader>
								<TableBody>
									{pendingLegacy.map(row => (
										<TableRow key={row.id}>
											<TableCell className="font-medium">{row.subOrgName}</TableCell>
											<TableCell>
												<div>{row.requestedByName}</div>
												<div className="text-muted-foreground text-xs">{row.requestedByEmail}</div>
											</TableCell>
											<TableCell className="text-right tabular-nums">
												{row.requestedTokens.toLocaleString("en-PH")}
											</TableCell>
											<TableCell className="text-right tabular-nums">
												{formatPhp(row.requestedTokens * TOKEN_PHP_PER_TOKEN)}
											</TableCell>
											<TableCell>
												<Badge variant="secondary">{row.status}</Badge>
											</TableCell>
											<TableCell className="text-right">
												<div className="flex items-center justify-end gap-2">
													<Button
														size="sm"
														disabled={approveM.isPending}
														onClick={() =>
															approveM.mutate(
																{ requestId: row.id },
																{
																	onSuccess: () =>
																		toast.success("Funds confirmed — Qredits transferred"),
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
											</TableCell>
										</TableRow>
									))}
								</TableBody>
							</Table>
						)}
					</CardContent>
				</Card>
			) : null}
		</div>
	)
}
