"use client"

import * as React from "react"
import { useSearchParams } from "next/navigation"
import { toast } from "sonner"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/core/components/ui/card"
import {
	Dialog,
	DialogContent,
	DialogDescription,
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
	readTlpeTransactionIdFromReturnUrl,
	storeTlpeCheckoutTransactionId,
} from "@/core/lib/tlpe-transaction-id"
import {
	MeetingPaymentBrandPicker,
	MeetingPaymentLinkDisplay,
} from "@/features/appointments/components/meeting/meeting-payment-panel"
import {
	useApproveEnpTokenGrantMutation,
	useCreateSubOrgTokenAllocationMutation,
	useDirectEnpTokenGrantMutation,
	usePaySubOrgTokenAllocationMutation,
	useRejectEnpTokenGrantMutation,
	useSubOrgTokenGrantQueueQuery,
	useSubOrgTokenMembersQuery,
	useSubOrgTokenPayStatusQuery,
	useSubOrgTokenPaymentBrandsQuery,
	useSubOrgTokenPoolQuery,
} from "@/features/sub-org-tokens/api/sub-org-tokens.hooks"
import { TokenCoinMark } from "@/features/tokens/components/token-coin-mark"

function formatTokens(n: number): string {
	return n.toLocaleString("en-PH")
}

function formatPhp(n: number | null | undefined): string {
	if (n == null) return "—"
	return `₱${n.toLocaleString("en-PH")}`
}

export function AdminSubOrgTokensContent() {
	const searchParams = useSearchParams()
	const returnPaymentIntentId = searchParams.get("paymentIntentId")?.trim() || ""
	const isPaymentReturn = searchParams.get("payment") === "return" || Boolean(returnPaymentIntentId)

	const poolQ = useSubOrgTokenPoolQuery()
	const grantsQ = useSubOrgTokenGrantQueueQuery()
	const membersQ = useSubOrgTokenMembersQuery()
	const createAllocM = useCreateSubOrgTokenAllocationMutation()
	const approveM = useApproveEnpTokenGrantMutation()
	const rejectM = useRejectEnpTokenGrantMutation()
	const directM = useDirectEnpTokenGrantMutation()
	const payM = usePaySubOrgTokenAllocationMutation()

	const [requestTokens, setRequestTokens] = React.useState("100")
	const [directEnpId, setDirectEnpId] = React.useState("")
	const [directTokens, setDirectTokens] = React.useState("10")
	const [payOpen, setPayOpen] = React.useState(false)
	const [selectedBrandLabel, setSelectedBrandLabel] = React.useState("")
	const [checkoutUrl, setCheckoutUrl] = React.useState<string | null>(null)
	const [activeIntentId, setActiveIntentId] = React.useState(returnPaymentIntentId)

	const brandsQ = useSubOrgTokenPaymentBrandsQuery(payOpen)
	const brands = brandsQ.data?.brands ?? []
	const tlpeTxn = readTlpeTransactionIdFromReturnUrl(
		typeof window !== "undefined" ? window.location.search : ""
	)
	const payStatusQ = useSubOrgTokenPayStatusQuery(activeIntentId, {
		enabled: Boolean(activeIntentId),
		syncFromRemote: isPaymentReturn,
		tlpeTransactionId: tlpeTxn,
	})

	React.useEffect(() => {
		if (isPaymentReturn && returnPaymentIntentId) {
			setPayOpen(true)
			setActiveIntentId(returnPaymentIntentId)
		}
	}, [isPaymentReturn, returnPaymentIntentId])

	React.useEffect(() => {
		if (payStatusQ.data?.paid) {
			void poolQ.refetch()
		}
	}, [payStatusQ.data?.paid, poolQ])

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
								<span className="text-sm">
									{formatTokens(open.requestedTokens)} tokens
									{open.quotedAmountPhp != null ? ` · ${formatPhp(open.quotedAmountPhp)}` : ""}
								</span>
							</div>
							{open.status === "quoted" ? (
								<Button size="sm" onClick={() => setPayOpen(true)}>
									Pay quote
								</Button>
							) : (
								<p className="text-muted-foreground text-xs">Waiting for superadmin to set a price.</p>
							)}
						</div>
					) : (
						<form
							className="flex flex-wrap items-end gap-2"
							onSubmit={e => {
								e.preventDefault()
								const requestedTokens = Math.floor(Number(requestTokens))
								if (!Number.isFinite(requestedTokens) || requestedTokens <= 0) {
									toast.error("Enter a positive token amount")
									return
								}
								createAllocM.mutate(
									{ requestedTokens },
									{
										onSuccess: () => toast.success("Request sent to superadmin"),
										onError: err => toast.error(getOrpcMutationErrorMessage(err)),
									}
								)
							}}
						>
							<div className="space-y-1">
								<Label htmlFor="request-tokens">Request tokens</Label>
								<Input
									id="request-tokens"
									className="w-36"
									inputMode="numeric"
									value={requestTokens}
									onChange={e => setRequestTokens(e.target.value)}
								/>
							</div>
							<Button type="submit" disabled={createAllocM.isPending}>
								Request from superadmin
							</Button>
						</form>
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
					<CardDescription>Send tokens from inventory without waiting for a request.</CardDescription>
				</CardHeader>
				<CardContent>
					<form
						className="flex flex-wrap items-end gap-2"
						onSubmit={e => {
							e.preventDefault()
							const tokens = Math.floor(Number(directTokens))
							if (!directEnpId) {
								toast.error("Choose an ENP")
								return
							}
							if (!Number.isFinite(tokens) || tokens <= 0) {
								toast.error("Enter a positive token amount")
								return
							}
							directM.mutate(
								{ enpUserId: directEnpId, tokens },
								{
									onSuccess: () => toast.success("Tokens granted"),
									onError: err => toast.error(getOrpcMutationErrorMessage(err)),
								}
							)
						}}
					>
						<div className="space-y-1">
							<Label>ENP</Label>
							<Select
								value={directEnpId}
								onValueChange={value => {
									if (typeof value === "string") setDirectEnpId(value)
								}}
							>
								<SelectTrigger className="w-64">
									<SelectValue placeholder="Select ENP" />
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
						<div className="space-y-1">
							<Label htmlFor="direct-tokens">Tokens</Label>
							<Input
								id="direct-tokens"
								className="w-28"
								inputMode="numeric"
								value={directTokens}
								onChange={e => setDirectTokens(e.target.value)}
							/>
						</div>
						<Button type="submit" disabled={directM.isPending}>
							Grant
						</Button>
					</form>
				</CardContent>
			</Card>

			<Dialog open={payOpen} onOpenChange={setPayOpen}>
				<DialogContent className="sm:max-w-md">
					<DialogHeader>
						<DialogTitle>Pay token quote</DialogTitle>
						<DialogDescription>
							{open
								? `${formatTokens(open.requestedTokens)} tokens for ${formatPhp(open.quotedAmountPhp)}`
								: "Complete checkout in AltPayNet."}
						</DialogDescription>
					</DialogHeader>
					{payStatusQ.data?.paid ? (
						<p className="text-sm">
							Payment complete. Inventory is now {formatTokens(payStatusQ.data.availableTokens ?? 0)}{" "}
							tokens.
						</p>
					) : (
						<div className="space-y-3">
							{brandsQ.isLoading ? (
								<p className="text-muted-foreground text-xs">Loading payment options…</p>
							) : brands.length > 0 ? (
								<MeetingPaymentBrandPicker
									brands={brands}
									selectedLabel={selectedBrandLabel}
									onSelect={setSelectedBrandLabel}
									disabled={payM.isPending}
								/>
							) : null}
							{checkoutUrl ? (
								<MeetingPaymentLinkDisplay
									paymentUrl={checkoutUrl}
									brandLabel={selectedBrandLabel}
								/>
							) : (
								<Button
									disabled={payM.isPending || !open}
									onClick={() => {
										if (!open) return
										payM.mutate(
											{
												requestId: open.id,
												...(selectedBrandLabel
													? { paymentOptionCode: selectedBrandLabel }
													: {}),
											},
											{
												onSuccess: result => {
													setActiveIntentId(result.paymentIntentId)
													setCheckoutUrl(result.checkoutUrl)
													if (result.paymentIntentId) {
														storeTlpeCheckoutTransactionId(result.paymentIntentId, "")
													}
												},
												onError: err => toast.error(getOrpcMutationErrorMessage(err)),
											}
										)
									}}
								>
									Create checkout
								</Button>
							)}
						</div>
					)}
				</DialogContent>
			</Dialog>
		</div>
	)
}
