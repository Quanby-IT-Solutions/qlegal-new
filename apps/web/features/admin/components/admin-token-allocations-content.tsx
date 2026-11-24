"use client"

import * as React from "react"
import { toast } from "sonner"

import { TOKEN_PHP_PER_TOKEN, type AdminDoconchainSubOrg } from "@repo/contracts"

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
	useAdminDoconchainSubOrgsQuery,
	useAdminSubOrgsQuery,
	useEnsureAdminDoconchainSubOrgInviteMutation,
} from "@/features/admin/api/admin.hooks"
import {
	useApproveSubOrgTokenAllocationMutation,
	useCreditSubOrgTokensMutation,
	useRejectSubOrgTokenAllocationMutation,
	useSubOrgTokenAllocationsQuery,
} from "@/features/sub-org-tokens/api/sub-org-tokens.hooks"

function formatPhp(n: number): string {
	return `₱${n.toLocaleString("en-PH")}`
}

function isActiveDoconchainOrg(org: AdminDoconchainSubOrg): boolean {
	const status = org.status?.trim().toLowerCase()
	return !status || status === "active"
}

type FirmOption = {
	/** Stable select value (DocOnChain uuid or QLegal firm id). */
	selectId: string
	/** QLegal firm wallet id when already provisioned. */
	qlegalSubOrgId: string | null
	name: string
	doconchain?: Pick<AdminDoconchainSubOrg, "uuid" | "id" | "name">
}

export function AdminTokenAllocationsContent() {
	const dcOrgsQ = useAdminDoconchainSubOrgsQuery()
	const subOrgsQ = useAdminSubOrgsQuery()
	const ensureInviteM = useEnsureAdminDoconchainSubOrgInviteMutation()
	const creditM = useCreditSubOrgTokensMutation()
	const listQ = useSubOrgTokenAllocationsQuery()
	const approveM = useApproveSubOrgTokenAllocationMutation()
	const rejectM = useRejectSubOrgTokenAllocationMutation()

	const [selectedId, setSelectedId] = React.useState("")
	const [tokens, setTokens] = React.useState("100")

	const firmOrgs = React.useMemo((): FirmOption[] => {
		const bySelectId = new Map<string, FirmOption>()
		const linkedQlegalIds = new Set<string>()

		for (const org of dcOrgsQ.data ?? []) {
			if (!isActiveDoconchainOrg(org)) continue
			const qlegalSubOrgId = org.qlegalSubOrgId?.trim() || null
			if (qlegalSubOrgId) linkedQlegalIds.add(qlegalSubOrgId)
			bySelectId.set(org.uuid, {
				selectId: org.uuid,
				qlegalSubOrgId,
				name: org.name,
				doconchain: { uuid: org.uuid, id: org.id, name: org.name },
			})
		}

		// Always include QLegal firm workspaces that are not already linked via DocOnChain.
		for (const org of subOrgsQ.data ?? []) {
			if (org.kind !== "firm" || !org.isActive) continue
			if (linkedQlegalIds.has(org.id) || bySelectId.has(org.id)) continue
			bySelectId.set(org.id, {
				selectId: org.id,
				qlegalSubOrgId: org.id,
				name: org.name,
			})
		}

		return [...bySelectId.values()].toSorted((a, b) => a.name.localeCompare(b.name))
	}, [dcOrgsQ.data, subOrgsQ.data])

	const selectedFirm = firmOrgs.find(o => o.selectId === selectedId) ?? null
	const parsedTokens = Math.floor(Number(tokens))
	const tokensValid = Number.isFinite(parsedTokens) && parsedTokens > 0
	const expectedPhp = tokensValid ? parsedTokens * TOKEN_PHP_PER_TOKEN : 0
	const firmsLoading = dcOrgsQ.isPending || subOrgsQ.isPending
	const firmsError = dcOrgsQ.isError && subOrgsQ.isError
	const submitting = creditM.isPending || ensureInviteM.isPending

	const pendingLegacy = (listQ.data?.items ?? []).filter(row => row.status === "pending")

	async function resolveQlegalSubOrgId(firm: FirmOption): Promise<string> {
		if (firm.qlegalSubOrgId) return firm.qlegalSubOrgId
		if (!firm.doconchain) {
			throw new Error(`This firm is missing a ${brand.shortName} workspace link`)
		}
		const ensured = await ensureInviteM.mutateAsync({
			subOrganizationUuid: firm.doconchain.uuid,
			doconchainOrganizationId: firm.doconchain.id,
			name: firm.doconchain.name,
		})
		const linkedId = ensured.qlegalSubOrgId?.trim()
		if (!linkedId) {
			throw new Error(
				`Could not provision a ${brand.shortName} firm wallet for this sub-organization`
			)
		}
		return linkedId
	}

	return (
		<div className="space-y-6">
			<Card>
				<CardHeader>
					<CardTitle>Credit firm Qredits</CardTitle>
					<CardDescription>
						After confirming an offline bank transfer to Quanby, credit Qredits from the{" "}
						{brand.shortName}
						by {brand.shortName} inventory to that firm ({formatPhp(TOKEN_PHP_PER_TOKEN)} per Qredit
						reference rate).
					</CardDescription>
				</CardHeader>
				<CardContent>
					<form
						className="grid max-w-xl gap-4"
						onSubmit={e => {
							e.preventDefault()
							if (!selectedFirm) {
								toast.error("Choose a firm")
								return
							}
							if (!tokensValid) {
								toast.error("Enter a positive Qredit amount")
								return
							}
							void (async () => {
								try {
									const subOrgId = await resolveQlegalSubOrgId(selectedFirm)
									await creditM.mutateAsync({ subOrgId, tokens: parsedTokens })
									toast.success(
										`Credited ${parsedTokens.toLocaleString("en-PH")} Qredits to ${selectedFirm.name}`
									)
									setTokens("100")
								} catch (err) {
									toast.error(getOrpcMutationErrorMessage(err))
								}
							})()
						}}
					>
						<div className="space-y-2">
							<Label htmlFor="credit-firm">Firm / sub-organization</Label>
							{firmsLoading ? (
								<p className="text-muted-foreground text-sm">Loading firms…</p>
							) : firmsError ? (
								<p className="text-destructive text-sm">Could not load firms</p>
							) : firmOrgs.length === 0 ? (
								<p className="text-muted-foreground text-sm">
									No firms found. Create one under Enterprise Management first, then return here to
									credit Qredits.
								</p>
							) : (
								<Select
									value={selectedId}
									onValueChange={value => {
										if (typeof value === "string") setSelectedId(value)
									}}
								>
									<SelectTrigger id="credit-firm" className="w-full">
										<SelectValue>{selectedFirm?.name ?? "Select firm"}</SelectValue>
									</SelectTrigger>
									<SelectContent>
										{firmOrgs.map(org => (
											<SelectItem key={org.selectId} value={org.selectId}>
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
							disabled={submitting || !selectedFirm || !tokensValid || firmOrgs.length === 0}
						>
							{submitting ? "Crediting…" : "Confirm funds received & credit"}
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
