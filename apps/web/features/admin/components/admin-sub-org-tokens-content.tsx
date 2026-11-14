"use client"

import * as React from "react"
import { toast } from "sonner"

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
	useDirectEnpTokenGrantMutation,
	useRejectEnpTokenGrantMutation,
	useSubOrgTokenGrantQueueQuery,
	useSubOrgTokenMembersQuery,
	useSubOrgTokenPoolQuery,
} from "@/features/sub-org-tokens/api/sub-org-tokens.hooks"
import { SubOrgRestockApnCard } from "@/features/sub-org-tokens/components/sub-org-restock-apn-card"
import { usePostpaidSummaryQuery } from "@/features/tokens/api/tokens.hooks"
import { PostpaidBillingCard } from "@/features/tokens/components/postpaid-billing-card"
import { TokenCoinMark } from "@/features/tokens/components/token-coin-mark"
import {
	formatQreditsLabel,
	formatTokenCount,
	QREDITS_PLURAL,
} from "@/features/tokens/lib/token-display"

function formatPhp(n: number): string {
	return `₱${n.toLocaleString("en-PH")}`
}

export function AdminSubOrgTokensContent() {
	const poolQ = useSubOrgTokenPoolQuery()
	const grantsQ = useSubOrgTokenGrantQueueQuery()
	const membersQ = useSubOrgTokenMembersQuery()
	const postpaidSummaryQ = usePostpaidSummaryQuery()
	const approveM = useApproveEnpTokenGrantMutation()
	const rejectM = useRejectEnpTokenGrantMutation()
	const directM = useDirectEnpTokenGrantMutation()

	const [directEnpId, setDirectEnpId] = React.useState("")
	const [directTokens, setDirectTokens] = React.useState("10")
	const [directGrantOpen, setDirectGrantOpen] = React.useState(false)

	const postpaidActive = postpaidSummaryQ.data?.active === true

	if (poolQ.isPending) {
		return <p className="text-muted-foreground text-sm">Loading {QREDITS_PLURAL} inventory…</p>
	}
	if (poolQ.isError) {
		return (
			<p className="text-destructive text-sm">
				{poolQ.error instanceof Error ? poolQ.error.message : "Could not load inventory"}
			</p>
		)
	}

	const pool = poolQ.data
	const bank = pool?.bankTransfer
	const members = membersQ.data?.items ?? []
	const grants = grantsQ.data?.items ?? []
	const parsedDirectTokens = Math.floor(Number(directTokens))
	const directTokensValid = Number.isFinite(parsedDirectTokens) && parsedDirectTokens > 0
	const hasBankDetails = Boolean(
		bank?.bankName || bank?.accountName || bank?.accountNumber || bank?.notes
	)

	return (
		<div className="space-y-6">
			<PostpaidBillingCard usageBasePath="/admin/tokens/usage" />

			<Card>
				<CardHeader>
					<CardTitle>
						{pool?.subOrgName ?? "Sub-organization"} {QREDITS_PLURAL}
					</CardTitle>
					<CardDescription>
						{postpaidActive
							? `Optional prepaid inventory for grants. Firm ENP usage is billed on your monthly firm statement above.`
							: `Optional prepaid inventory for grants. With postpaid enabled, firm ENP usage is billed on your monthly firm statement above. Restock with AltPayNet for instant credit, or bank transfer (a superadmin credits your inventory after the deposit is confirmed).`}
					</CardDescription>
				</CardHeader>
				<CardContent className="space-y-4">
					<div className="flex min-w-0 items-center gap-4 sm:gap-5">
						<TokenCoinMark size="md" />
						<div className="min-w-0">
							<p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
								Available {QREDITS_PLURAL}
							</p>
							<p className="font-poppins text-foreground mt-1 text-3xl font-bold tracking-tight tabular-nums sm:text-4xl">
								{formatTokenCount(pool?.availableTokens ?? 0)}
							</p>
						</div>
					</div>

					{postpaidActive ? null : (
						<>
							<SubOrgRestockApnCard />

							<div className="space-y-3 rounded-lg border p-4">
								<div>
									<p className="text-sm font-semibold">Restock via bank transfer</p>
									<p className="text-muted-foreground mt-1 text-xs leading-relaxed">
										Transfer payment to Quanby&apos;s account below. Use your firm name as the
										transfer reference. {QREDITS_PLURAL} appear here after ops confirms the deposit.
									</p>
								</div>
								{hasBankDetails ? (
									<dl className="grid gap-2 text-sm sm:grid-cols-2">
										{bank?.bankName ? (
											<div>
												<dt className="text-muted-foreground text-xs">Bank</dt>
												<dd className="font-medium">{bank.bankName}</dd>
											</div>
										) : null}
										{bank?.accountName ? (
											<div>
												<dt className="text-muted-foreground text-xs">Account name</dt>
												<dd className="font-medium">{bank.accountName}</dd>
											</div>
										) : null}
										{bank?.accountNumber ? (
											<div className="sm:col-span-2">
												<dt className="text-muted-foreground text-xs">Account number</dt>
												<dd className="font-mono font-medium tracking-wide">
													{bank.accountNumber}
												</dd>
											</div>
										) : null}
										{bank?.notes ? (
											<div className="sm:col-span-2">
												<dt className="text-muted-foreground text-xs">Notes</dt>
												<dd className="text-muted-foreground">{bank.notes}</dd>
											</div>
										) : null}
										{bank?.phpPerToken ? (
											<div>
												<dt className="text-muted-foreground text-xs">Reference rate</dt>
												<dd className="font-medium">
													{formatPhp(bank.phpPerToken)} per Qredit
												</dd>
											</div>
										) : null}
									</dl>
								) : (
									<p className="text-muted-foreground text-sm">
										Bank account details are not configured yet. Contact Quanby support for
										transfer instructions.
									</p>
								)}
							</div>
						</>
					)}
				</CardContent>
			</Card>

			<Card>
				<CardHeader>
					<CardTitle>ENP requests</CardTitle>
					<CardDescription>
						Approve or reject {QREDITS_PLURAL} requests from your ENPs.
					</CardDescription>
				</CardHeader>
				<CardContent>
					{grants.length === 0 ? (
						<p className="text-muted-foreground text-sm">No pending requests.</p>
					) : (
						<Table>
							<TableHeader>
								<TableRow>
									<TableHead>ENP</TableHead>
									<TableHead className="text-right">{QREDITS_PLURAL}</TableHead>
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
											{formatQreditsLabel(row.requestedTokens)}
										</TableCell>
										<TableCell className="space-x-2 text-right">
											<Button
												size="sm"
												disabled={approveM.isPending}
												onClick={() =>
													approveM.mutate(
														{ requestId: row.id },
														{
															onSuccess: () => toast.success(`${QREDITS_PLURAL} granted`),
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
						Send {QREDITS_PLURAL} from inventory without waiting for a request.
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
								toast.error("Enter a positive Qredit amount")
								return
							}
							directM.mutate(
								{ enpUserId: directEnpId, tokens: parsedDirectTokens },
								{
									onSuccess: () => {
										toast.success(`${QREDITS_PLURAL} granted`)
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
								Send {QREDITS_PLURAL} from inventory without waiting for a request.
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
											{m.name} ({formatQreditsLabel(m.availableTokens)})
										</SelectItem>
									))}
								</SelectContent>
							</Select>
						</div>
						<div className="space-y-2">
							<Label htmlFor="direct-tokens">{QREDITS_PLURAL}</Label>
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
		</div>
	)
}
