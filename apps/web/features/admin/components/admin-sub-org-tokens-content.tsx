"use client"

import * as React from "react"
import { useSearchParams } from "next/navigation"
import { CheckmarkCircle02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import { Alert, AlertDescription, AlertTitle } from "@/core/components/ui/alert"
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
import { useAutoTlpePaymentLink } from "@/core/hooks/use-auto-tlpe-payment-link"
import { useRefetchOnPaymentReturn } from "@/core/hooks/use-refetch-on-payment-return"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { readTlpeTransactionIdFromReturnUrl } from "@/core/lib/tlpe-transaction-id"
import {
	defaultPaymentBrandLabel,
	MeetingPaymentBrandPicker,
	MeetingPaymentLinkDisplay,
} from "@/features/appointments/components/meeting/meeting-payment-panel"
import { isVisaClickToPayBrand } from "@/features/payments/lib/visa-click-to-pay-brand"
import {
	useApproveEnpTokenGrantMutation,
	useCreateSubOrgTokenAllocationMutation,
	useDirectEnpTokenGrantMutation,
	usePaySubOrgTokenAllocationMutation,
	useRejectEnpTokenGrantMutation,
	useSubOrgTokenGrantQueueQuery,
	useSubOrgTokenMembersQuery,
	useSubOrgTokenPaymentBrandsQuery,
	useSubOrgTokenPayStatusQuery,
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

	const [requestTokens, setRequestTokens] = React.useState("100")
	const [requestConfirmOpen, setRequestConfirmOpen] = React.useState(false)
	const [directEnpId, setDirectEnpId] = React.useState("")
	const [directTokens, setDirectTokens] = React.useState("10")
	const [directGrantOpen, setDirectGrantOpen] = React.useState(false)
	const [payOpen, setPayOpen] = React.useState(false)
	const [selectedBrandLabel, setSelectedBrandLabel] = React.useState("")
	const [activeIntentId, setActiveIntentId] = React.useState(returnPaymentIntentId)
	const [confirmingReturn, setConfirmingReturn] = React.useState(isPaymentReturn)

	const quotedRequestId =
		poolQ.data?.openAllocation?.status === "quoted" ? poolQ.data.openAllocation.id : null
	const payM = usePaySubOrgTokenAllocationMutation(quotedRequestId)

	const brandsQ = useSubOrgTokenPaymentBrandsQuery(payOpen)
	const brands = React.useMemo(() => brandsQ.data?.brands ?? [], [brandsQ.data?.brands])
	const tlpeTxn = readTlpeTransactionIdFromReturnUrl(
		typeof window !== "undefined" ? window.location.search : ""
	)
	const payStatusQ = useSubOrgTokenPayStatusQuery(activeIntentId, {
		enabled: Boolean(activeIntentId),
		syncFromRemote: isPaymentReturn,
		tlpeTransactionId: tlpeTxn,
	})
	const paid = payStatusQ.data?.paid ?? false

	React.useEffect(() => {
		if (!brands.length) return
		setSelectedBrandLabel(prev => {
			if (prev && brands.some(b => b.label === prev)) return prev
			return defaultPaymentBrandLabel(brands)
		})
	}, [brands])

	React.useEffect(() => {
		if (isPaymentReturn && returnPaymentIntentId) {
			setPayOpen(true)
			setActiveIntentId(returnPaymentIntentId)
			setConfirmingReturn(true)
		}
	}, [isPaymentReturn, returnPaymentIntentId])

	React.useEffect(() => {
		if (!payM.data?.paymentIntentId) return
		setActiveIntentId(payM.data.paymentIntentId)
	}, [payM.data?.paymentIntentId])

	React.useEffect(() => {
		if (!paid) return
		setConfirmingReturn(false)
		void poolQ.refetch()
	}, [paid, poolQ.refetch])

	const paymentStatusForLink =
		payStatusQ.data ??
		(payM.data
			? {
					paymentIntentId: payM.data.paymentIntentId,
					status: payM.data.status,
					paid: false,
					amountPhp: payM.data.amountPhp,
					tokensToCredit: payM.data.tokensToCredit,
					checkoutUrl: payM.data.checkoutUrl,
					qrCode: payM.data.qrCode,
					selectedPaymentBrand: payM.data.selectedPaymentBrand,
				}
			: undefined)

	const selectedBrand = React.useMemo(
		() => brands.find(brand => brand.label === selectedBrandLabel) ?? null,
		[brands, selectedBrandLabel]
	)
	const visaClickToPaySelected = selectedBrand ? isVisaClickToPayBrand(selectedBrand) : false

	const { paymentUrl, linkReady, preparing, checkoutError } = useAutoTlpePaymentLink({
		enabled:
			payOpen &&
			Boolean(quotedRequestId) &&
			!paid &&
			!confirmingReturn &&
			Boolean(brands.length) &&
			!visaClickToPaySelected,
		selectedBrandLabel,
		paymentStatus: paymentStatusForLink,
		createPayment: payM,
	})

	useRefetchOnPaymentReturn(
		() => void payStatusQ.refetch(),
		payOpen && Boolean(activeIntentId) && !paid
	)

	function handlePayOpenChange(next: boolean) {
		setPayOpen(next)
		if (!next) {
			void poolQ.refetch()
			if (paid) {
				payM.reset()
				setSelectedBrandLabel("")
				setActiveIntentId("")
				setConfirmingReturn(false)
			}
		}
	}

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
								<p className="text-muted-foreground text-xs">
									Waiting for superadmin to set a price.
								</p>
							)}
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
								Enter how many tokens you need. Superadmin will set a price before you can pay.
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

			<Dialog open={payOpen} onOpenChange={handlePayOpenChange}>
				<DialogContent className="sm:max-w-md">
					<DialogHeader>
						<DialogTitle>{paid ? "Payment complete" : "Pay token quote"}</DialogTitle>
						<DialogDescription>
							{paid
								? "Tokens were added to your organization inventory."
								: open
									? `${formatTokens(open.requestedTokens)} tokens for ${formatPhp(open.quotedAmountPhp)}`
									: "Complete checkout in AltPayNet."}
						</DialogDescription>
					</DialogHeader>
					{paid ? (
						<div className="space-y-4">
							<div className="flex min-w-0 items-center gap-4">
								<TokenCoinMark size="md" />
								<div className="min-w-0">
									<p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
										Available tokens
									</p>
									<p className="font-poppins text-foreground mt-1 text-3xl font-bold tracking-tight tabular-nums">
										{formatTokens(payStatusQ.data?.availableTokens ?? pool?.availableTokens ?? 0)}
									</p>
								</div>
							</div>
							<Alert className="border-emerald-200 bg-emerald-50/80 dark:border-emerald-900 dark:bg-emerald-950/30">
								<HugeiconsIcon
									icon={CheckmarkCircle02Icon}
									strokeWidth={2}
									className="text-emerald-600 dark:text-emerald-400"
								/>
								<AlertTitle className="text-emerald-800 dark:text-emerald-200">
									Payment complete
									{payStatusQ.data?.selectedPaymentBrand
										? ` · ${payStatusQ.data.selectedPaymentBrand}`
										: ""}
								</AlertTitle>
								<AlertDescription>
									<p className="text-muted-foreground text-left text-xs leading-relaxed">
										{formatTokens(payStatusQ.data?.tokensToCredit ?? 0)} tokens credited
										{payStatusQ.data?.amountPhp ? ` · ${formatPhp(payStatusQ.data.amountPhp)}` : ""}
										.
									</p>
								</AlertDescription>
							</Alert>
							<Button type="button" size="sm" onClick={() => handlePayOpenChange(false)}>
								Done
							</Button>
						</div>
					) : confirmingReturn ? (
						<div className="space-y-2">
							<p className="text-muted-foreground text-center text-sm">
								Confirming your AltPayNet payment…
							</p>
							<p className="text-muted-foreground text-center text-xs">
								Inventory will update as soon as payment is verified.
							</p>
						</div>
					) : (
						<div className="space-y-3">
							{brandsQ.isLoading ? (
								<p className="text-muted-foreground text-xs">Loading payment options…</p>
							) : brandsQ.isError ? (
								<p className="text-destructive text-xs" role="alert">
									{getOrpcMutationErrorMessage(brandsQ.error, "Could not load payment methods.")}
								</p>
							) : brands.length > 0 ? (
								<MeetingPaymentBrandPicker
									brands={brands}
									selectedLabel={selectedBrandLabel}
									onSelect={setSelectedBrandLabel}
									disabled={preparing}
								/>
							) : null}

							{visaClickToPaySelected ? (
								<p className="text-muted-foreground text-xs leading-relaxed">
									Visa Click to Pay is only available for booking quotes. Choose another payment
									method to pay this quote.
								</p>
							) : null}

							{preparing ? (
								<p className="text-muted-foreground text-center text-xs">Preparing checkout…</p>
							) : null}

							{checkoutError ? (
								<p className="text-destructive text-center text-xs" role="alert">
									{checkoutError}
								</p>
							) : null}

							{!visaClickToPaySelected && linkReady && paymentUrl ? (
								<MeetingPaymentLinkDisplay
									paymentUrl={paymentUrl}
									brandLabel={paymentStatusForLink?.selectedPaymentBrand ?? selectedBrandLabel}
								/>
							) : null}
						</div>
					)}
				</DialogContent>
			</Dialog>
		</div>
	)
}
