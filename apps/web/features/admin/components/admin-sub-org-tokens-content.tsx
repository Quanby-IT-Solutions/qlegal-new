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
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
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
import {
	useApproveEnpTokenGrantMutation,
	useCreateSubOrgTokenAllocationMutation,
	useDirectEnpTokenGrantMutation,
	useRejectEnpTokenGrantMutation,
	useSubOrgTokenGrantQueueQuery,
	useSubOrgTokenMembersQuery,
	useSubOrgTokenPoolQuery,
} from "@/features/sub-org-tokens/api/sub-org-tokens.hooks"
import { TokenCoinMark } from "@/features/tokens/components/token-coin-mark"

function formatTokens(n: number): string {
	return n.toLocaleString("en-PH")
}

export function AdminSubOrgTokensContent() {
	const poolQ = useSubOrgTokenPoolQuery()
	const grantsQ = useSubOrgTokenGrantQueueQuery()
	const membersQ = useSubOrgTokenMembersQuery()
	const createAllocM = useCreateSubOrgTokenAllocationMutation()
	const approveM = useApproveEnpTokenGrantMutation()
	const rejectM = useRejectEnpTokenGrantMutation()
	const directM = useDirectEnpTokenGrantMutation()

	const [requestTokens, setRequestTokens] = React.useState("100")
	const [requestConfirmOpen, setRequestConfirmOpen] = React.useState(false)
	const [directEnpId, setDirectEnpId] = React.useState("")
	const [directTokens, setDirectTokens] = React.useState("10")
	const [directGrantOpen, setDirectGrantOpen] = React.useState(false)

	if (poolQ.isPending) {
		return <p className="text-muted-foreground text-sm">Loading token inventory…</p>
	}
	if (poolQ.isError) {
		return (
			<p className="text-destructive text-sm">
				{poolQ.error instanceof Error ? poolQ.error.message : "Could not load inventory"}
			</p>
		)
	}

	const pool = poolQ.data
	const open = pool?.openAllocation ?? null
	const members = membersQ.data?.items ?? []
	const grants = grantsQ.data?.items ?? []
	const parsedRequestTokens = Math.floor(Number(requestTokens))
	const requestTokensValid = Number.isFinite(parsedRequestTokens) && parsedRequestTokens > 0
	const parsedDirectTokens = Math.floor(Number(directTokens))
	const directTokensValid = Number.isFinite(parsedDirectTokens) && parsedDirectTokens > 0

	return (
		<div className="space-y-6">
			<Card>
				<CardHeader>
					<CardTitle>{pool?.subOrgName ?? "Sub-organization"} tokens</CardTitle>
					<CardDescription>
						Tokens in this inventory can be granted to ENPs in your sub-organization. Request more
						from superadmin when you need to restock.
					</CardDescription>
				</CardHeader>
				<CardContent className="space-y-4">
					<div className="flex min-w-0 items-center gap-4 sm:gap-5">
						<TokenCoinMark size="md" />
						<div className="min-w-0">
							<p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
								Available tokens
							</p>
							<p className="font-poppins text-foreground mt-1 text-3xl font-bold tracking-tight tabular-nums sm:text-4xl">
								{formatTokens(pool?.availableTokens ?? 0)}
							</p>
						</div>
					</div>
					{open ? (
						<div className="space-y-2 rounded-lg border p-3">
							<div className="flex flex-wrap items-center gap-2">
								<Badge variant="secondary">{open.status}</Badge>
								<span className="text-sm">{formatTokens(open.requestedTokens)} tokens</span>
							</div>
							<p className="text-muted-foreground text-xs">
								Waiting for superadmin to approve this request.
							</p>
						</div>
					) : (
						<Button
							type="button"
							disabled={createAllocM.isPending}
							onClick={() => {
								setRequestTokens("100")
								setRequestConfirmOpen(true)
							}}
						>
							Request from superadmin
						</Button>
					)}
				</CardContent>
			</Card>

			<Card>
				<CardHeader>
					<CardTitle>ENP requests</CardTitle>
					<CardDescription>Approve or reject token requests from your ENPs.</CardDescription>
				</CardHeader>
				<CardContent>
					{grants.length === 0 ? (
						<p className="text-muted-foreground text-sm">No pending requests.</p>
					) : (
						<Table>
							<TableHeader>
								<TableRow>
									<TableHead>ENP</TableHead>
									<TableHead className="text-right">Tokens</TableHead>
									<TableHead className="text-right">Actions</TableHead>
								</TableRow>
							</TableHeader>
							<TableBody>
								{grants.map(row => (
									<TableRow key={row.id}>
										<TableCell>
											<div>{row.enpName}</div>
											<div className="text-muted-foreground text-xs">{row.enpEmail}</div>
										</TableCell>
										<TableCell className="text-right tabular-nums">
											{formatTokens(row.requestedTokens)}
										</TableCell>
										<TableCell className="space-x-2 text-right">
											<Button
												size="sm"
												disabled={approveM.isPending}
												onClick={() =>
													approveM.mutate(
														{ requestId: row.id },
														{
															onSuccess: () => toast.success("Tokens granted"),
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
										</TableCell>
									</TableRow>
								))}
							</TableBody>
						</Table>
					)}
				</CardContent>
			</Card>

			<Card>
				<CardHeader>
					<CardTitle>Grant to a member</CardTitle>
					<CardDescription>
						Send tokens from inventory without waiting for a request.
					</CardDescription>
				</CardHeader>
				<CardContent>
					<Button
						type="button"
						disabled={directM.isPending}
						onClick={() => {
							setDirectEnpId("")
							setDirectTokens("10")
							setDirectGrantOpen(true)
						}}
					>
						Grant to a member
					</Button>
				</CardContent>
			</Card>

			<Dialog
				open={directGrantOpen}
				onOpenChange={nextOpen => {
					if (directM.isPending) return
					setDirectGrantOpen(nextOpen)
					if (!nextOpen) {
						setDirectEnpId("")
						setDirectTokens("10")
					}
				}}
			>
				<DialogContent className="sm:max-w-md">
					<form
						className="grid gap-4"
						onSubmit={e => {
							e.preventDefault()
							if (!directEnpId) {
								toast.error("Choose an ENP")
								return
							}
							if (!directTokensValid) {
								toast.error("Enter a positive token amount")
								return
							}
							directM.mutate(
								{ enpUserId: directEnpId, tokens: parsedDirectTokens },
								{
									onSuccess: () => {
										toast.success("Tokens granted")
										setDirectEnpId("")
										setDirectTokens("10")
										setDirectGrantOpen(false)
									},
									onError: err => toast.error(getOrpcMutationErrorMessage(err)),
								}
							)
						}}
					>
						<DialogHeader>
							<DialogTitle>Grant to a member</DialogTitle>
							<DialogDescription>
								Send tokens from inventory without waiting for a request.
							</DialogDescription>
						</DialogHeader>
						<div className="space-y-2">
							<Label htmlFor="direct-enp">ENP</Label>
							<Select
								value={directEnpId}
								onValueChange={value => {
									if (typeof value === "string") setDirectEnpId(value)
								}}
							>
								<SelectTrigger id="direct-enp" className="w-full">
									<SelectValue>
										{members.find(m => m.userId === directEnpId)?.name ?? "Select ENP"}
									</SelectValue>
								</SelectTrigger>
								<SelectContent>
									{members.map(m => (
										<SelectItem key={m.userId} value={m.userId}>
											{m.name} ({formatTokens(m.availableTokens)})
										</SelectItem>
									))}
								</SelectContent>
							</Select>
						</div>
						<div className="space-y-2">
							<Label htmlFor="direct-tokens">Tokens</Label>
							<Input
								id="direct-tokens"
								inputMode="numeric"
								value={directTokens}
								onChange={e => setDirectTokens(e.target.value)}
							/>
						</div>
						<DialogFooter>
							<Button
								type="button"
								variant="outline"
								onClick={() => setDirectGrantOpen(false)}
								disabled={directM.isPending}
							>
								Cancel
							</Button>
							<Button
								type="submit"
								disabled={directM.isPending || !directEnpId || !directTokensValid}
							>
								{directM.isPending ? "Granting…" : "Grant"}
							</Button>
						</DialogFooter>
					</form>
				</DialogContent>
			</Dialog>

			<Dialog
				open={requestConfirmOpen}
				onOpenChange={nextOpen => {
					if (createAllocM.isPending) return
					setRequestConfirmOpen(nextOpen)
					if (!nextOpen) setRequestTokens("100")
				}}
			>
				<DialogContent className="sm:max-w-md">
					<form
						className="grid gap-4"
						onSubmit={e => {
							e.preventDefault()
							if (!requestTokensValid) {
								toast.error("Enter a positive token amount")
								return
							}
							createAllocM.mutate(
								{ requestedTokens: parsedRequestTokens },
								{
									onSuccess: () => {
										toast.success("Request sent to superadmin")
										setRequestTokens("100")
										setRequestConfirmOpen(false)
									},
									onError: err => toast.error(getOrpcMutationErrorMessage(err)),
								}
							)
						}}
					>
						<DialogHeader>
							<DialogTitle>Request tokens from superadmin</DialogTitle>
							<DialogDescription>
								Enter how many tokens you need. Superadmin will approve the request from the
								NotarioPH inventory.
							</DialogDescription>
						</DialogHeader>
						<div className="space-y-2">
							<Label htmlFor="request-tokens">Tokens</Label>
							<Input
								id="request-tokens"
								inputMode="numeric"
								value={requestTokens}
								onChange={e => setRequestTokens(e.target.value)}
							/>
						</div>
						<DialogFooter>
							<Button
								type="button"
								variant="outline"
								onClick={() => setRequestConfirmOpen(false)}
								disabled={createAllocM.isPending}
							>
								Cancel
							</Button>
							<Button type="submit" disabled={createAllocM.isPending || !requestTokensValid}>
								{createAllocM.isPending ? "Sending…" : "Send request"}
							</Button>
						</DialogFooter>
					</form>
				</DialogContent>
			</Dialog>
		</div>
	)
}
