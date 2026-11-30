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
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import {
	useDirectEnpTokenGrantMutation,
	useSubOrgTokenMembersQuery,
} from "@/features/sub-org-tokens/api/sub-org-tokens.hooks"
import { usePostpaidSummaryQuery } from "@/features/tokens/api/tokens.hooks"
import { PostpaidBillingCard } from "@/features/tokens/components/postpaid-billing-card"
import { formatQreditsLabel, QREDITS_PLURAL } from "@/features/tokens/lib/token-display"

export function AdminSubOrgTokensContent() {
	const membersQ = useSubOrgTokenMembersQuery()
	const directM = useDirectEnpTokenGrantMutation()
	const summaryQ = usePostpaidSummaryQuery()
	const postpaidActive = summaryQ.data?.active === true

	const [directEnpId, setDirectEnpId] = React.useState("")
	const [directTokens, setDirectTokens] = React.useState("10")
	const [directGrantOpen, setDirectGrantOpen] = React.useState(false)

	const members = membersQ.data?.items ?? []
	const parsedDirectTokens = Math.floor(Number(directTokens))
	const directTokensValid = Number.isFinite(parsedDirectTokens) && parsedDirectTokens > 0

	return (
		<div className="space-y-6">
			<PostpaidBillingCard usageBasePath="/admin/tokens/usage" />

			{!postpaidActive ? (
				<>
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
				</>
			) : null}
		</div>
	)
}
