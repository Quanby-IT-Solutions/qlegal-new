"use client"

import * as React from "react"
import { toast } from "sonner"

import type { FirmWalletLedgerEntry, SubOrg } from "@repo/contracts"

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
import { Skeleton } from "@/core/components/ui/skeleton"
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/core/components/ui/table"
import { Textarea } from "@/core/components/ui/textarea"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { useAdminSubOrgsQuery } from "@/features/admin/api/admin.hooks"
import {
	useAdminFirmCreditsLedgerQuery,
	useAdminFirmCreditsQuery,
	useEnsureFirmCreditsMutation,
	useFirmCreditsMineQuery,
	useFirmCreditsMyLedgerQuery,
	useRequestFirmCreditsTopUpMutation,
	useTopUpFirmCreditsMutation,
} from "@/features/admin/api/firm-credits.hooks"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"

function formatWhen(value: string | null | undefined): string {
	if (!value) return "—"
	return new Date(value).toLocaleString()
}

function entryLabel(entry: FirmWalletLedgerEntry): string {
	switch (entry.entryType) {
		case "top_up":
			return "Top-up"
		case "appointment_debit":
			return "Appointment completed"
		case "adjustment":
			return "Adjustment"
		default:
			return entry.entryType
	}
}

function CreditsBalanceCard({
	available,
	perAppointment,
	appointmentsRemaining,
	lowBalance,
	orgName,
}: {
	available: number
	perAppointment: number
	appointmentsRemaining: number
	lowBalance: boolean
	orgName?: string | null
}) {
	return (
		<Card className="border-primary/20">
			<CardHeader className="pb-2">
				<CardDescription>
					{orgName ? `${orgName} · platform credits` : "Platform credits"}
				</CardDescription>
				<CardTitle className="font-inter flex flex-wrap items-baseline gap-2 text-3xl tracking-tight">
					{available.toLocaleString()}
					<span className="text-muted-foreground text-sm font-normal">credits</span>
					{lowBalance ? <Badge variant="destructive">Low balance</Badge> : null}
				</CardTitle>
			</CardHeader>
			<CardContent className="text-muted-foreground space-y-1 text-sm">
				<p>
					≈ <span className="text-foreground font-medium">{appointmentsRemaining}</span> completed
					appointments remaining ({perAppointment} credit each)
				</p>
				<p>Gorriceta covers the platform fee; clients still pay the notarial fee to the ENP.</p>
			</CardContent>
		</Card>
	)
}

function LedgerTable({ items, loading }: { items: FirmWalletLedgerEntry[]; loading: boolean }) {
	if (loading) {
		return (
			<div className="space-y-2">
				<Skeleton className="h-10 w-full" />
				<Skeleton className="h-10 w-full" />
				<Skeleton className="h-10 w-full" />
			</div>
		)
	}

	if (items.length === 0) {
		return <p className="text-muted-foreground text-sm">No credit movements yet.</p>
	}

	return (
		<Table>
			<TableHeader>
				<TableRow>
					<TableHead>When</TableHead>
					<TableHead>Type</TableHead>
					<TableHead className="text-right">Credits</TableHead>
					<TableHead className="text-right">Balance after</TableHead>
				</TableRow>
			</TableHeader>
			<TableBody>
				{items.map(row => (
					<TableRow key={row.id}>
						<TableCell className="text-sm whitespace-nowrap">{formatWhen(row.createdAt)}</TableCell>
						<TableCell className="text-sm">{entryLabel(row)}</TableCell>
						<TableCell className="text-right font-medium tabular-nums">
							{row.amountCredits > 0 ? `+${row.amountCredits}` : row.amountCredits}
						</TableCell>
						<TableCell className="text-right tabular-nums">{row.balanceAfterCredits}</TableCell>
					</TableRow>
				))}
			</TableBody>
		</Table>
	)
}

function FirmSelfServeCredits() {
	const mineQ = useFirmCreditsMineQuery()
	const ledgerQ = useFirmCreditsMyLedgerQuery(50)
	const requestTopUp = useRequestFirmCreditsTopUpMutation()

	const [open, setOpen] = React.useState(false)
	const [credits, setCredits] = React.useState("100")
	const [note, setNote] = React.useState("")

	const mine = mineQ.data
	const wallet = mine?.wallet ?? null
	const items = ledgerQ.data?.items ?? []

	async function submitRequest() {
		const amount = Math.floor(Number(credits))
		if (!Number.isFinite(amount) || amount <= 0) {
			toast.error("Enter a positive credit amount")
			return
		}
		try {
			await requestTopUp.mutateAsync({
				credits: amount,
				note: note.trim() || undefined,
			})
			toast.success(
				"Top-up request sent. Quanby will credit your wallet after payment is confirmed."
			)
			setOpen(false)
			setNote("")
		} catch (e) {
			toast.error(getOrpcMutationErrorMessage(e) ?? "Could not submit top-up request")
		}
	}

	if (mineQ.isLoading) {
		return <Skeleton className="h-40 w-full" />
	}

	if (!wallet || !mine?.subOrgId) {
		return (
			<Card>
				<CardHeader>
					<CardTitle>Platform credits</CardTitle>
					<CardDescription>
						No firm credit wallet is linked to your organization yet. Ask Quanby ops to enable
						enterprise billing for your firm sub-org.
					</CardDescription>
				</CardHeader>
			</Card>
		)
	}

	return (
		<div className="space-y-6">
			<div className="flex flex-wrap items-start justify-between gap-3">
				<CreditsBalanceCard
					available={wallet.availableCredits}
					perAppointment={wallet.creditsPerAppointment}
					appointmentsRemaining={mine.appointmentsRemaining}
					lowBalance={mine.lowBalance}
					orgName={mine.subOrgName}
				/>
				<Button type="button" onClick={() => setOpen(true)}>
					Request top-up
				</Button>
			</div>

			<Card>
				<CardHeader>
					<CardTitle className="text-base">Usage ledger</CardTitle>
					<CardDescription>Top-ups and per-appointment platform credit debits.</CardDescription>
				</CardHeader>
				<CardContent>
					<LedgerTable items={items} loading={ledgerQ.isLoading} />
				</CardContent>
			</Card>

			<Dialog open={open} onOpenChange={setOpen}>
				<DialogContent>
					<DialogHeader>
						<DialogTitle>Request credit top-up</DialogTitle>
						<DialogDescription>
							Arrange payment with Quanby, then submit how many credits you need. Credits are
							applied after payment is confirmed.
						</DialogDescription>
					</DialogHeader>
					<div className="space-y-3 py-2">
						<div className="space-y-1.5">
							<Label htmlFor="firm-topup-credits">Credits requested</Label>
							<Input
								id="firm-topup-credits"
								type="number"
								min={1}
								value={credits}
								onChange={e => setCredits(e.target.value)}
							/>
						</div>
						<div className="space-y-1.5">
							<Label htmlFor="firm-topup-note">Note (optional)</Label>
							<Textarea
								id="firm-topup-note"
								value={note}
								onChange={e => setNote(e.target.value)}
								placeholder="Invoice reference, PO number, etc."
								rows={3}
							/>
						</div>
					</div>
					<DialogFooter>
						<Button type="button" variant="outline" onClick={() => setOpen(false)}>
							Cancel
						</Button>
						<Button
							type="button"
							onClick={() => void submitRequest()}
							disabled={requestTopUp.isPending}
						>
							{requestTopUp.isPending ? "Sending…" : "Submit request"}
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>
		</div>
	)
}

function PlatformAdminFirmCredits() {
	const subOrgsQ = useAdminSubOrgsQuery()
	const orgs = ((subOrgsQ.data ?? []) as SubOrg[]).filter(o => o.kind === "firm")
	const [subOrgId, setSubOrgId] = React.useState<string>("")
	const selectedId = subOrgId || orgs[0]?.id || null

	React.useEffect(() => {
		if (!subOrgId && orgs[0]?.id) setSubOrgId(orgs[0].id)
	}, [orgs, subOrgId])

	const walletQ = useAdminFirmCreditsQuery(selectedId)
	const ledgerQ = useAdminFirmCreditsLedgerQuery(selectedId, 50)
	const ensure = useEnsureFirmCreditsMutation()
	const topUp = useTopUpFirmCreditsMutation()

	const [topUpOpen, setTopUpOpen] = React.useState(false)
	const [credits, setCredits] = React.useState("100")
	const [note, setNote] = React.useState("")

	const wallet = walletQ.data
	const selectedOrg = orgs.find(o => o.id === selectedId)
	const per = wallet?.creditsPerAppointment ?? 1
	const available = wallet?.availableCredits ?? 0
	const remaining = wallet ? Math.max(0, Math.floor(available / per)) : 0

	async function onEnsure() {
		if (!selectedId) return
		try {
			await ensure.mutateAsync(selectedId)
			toast.success("Firm credit wallet ready")
		} catch (e) {
			toast.error(getOrpcMutationErrorMessage(e) ?? "Could not create wallet")
		}
	}

	async function onTopUp() {
		if (!selectedId) return
		const amount = Math.floor(Number(credits))
		if (!Number.isFinite(amount) || amount <= 0) {
			toast.error("Enter a positive credit amount")
			return
		}
		try {
			await topUp.mutateAsync({
				subOrgId: selectedId,
				credits: amount,
				note: note.trim() || undefined,
			})
			toast.success(`Added ${amount.toLocaleString()} credits`)
			setTopUpOpen(false)
			setNote("")
		} catch (e) {
			toast.error(getOrpcMutationErrorMessage(e) ?? "Top-up failed")
		}
	}

	return (
		<div className="space-y-6">
			<Card>
				<CardHeader>
					<CardTitle className="text-base">Firm organization</CardTitle>
					<CardDescription>
						Select the Gorriceta firm. When an ENP who is a Gorriceta member finishes a REN/IEN
						appointment, this wallet loses 1 credit (not per document). Keep ENPs on this firm via
						Sub-organizations → DC members.
					</CardDescription>
				</CardHeader>
				<CardContent className="flex flex-wrap items-end gap-3">
					<div className="min-w-[16rem] flex-1 space-y-1.5">
						<Label htmlFor="firm-credits-org">Firm sub-org</Label>
						<select
							id="firm-credits-org"
							className="border-input bg-background h-9 w-full rounded-md border px-3 text-sm"
							value={selectedId ?? ""}
							onChange={e => setSubOrgId(e.target.value)}
							disabled={subOrgsQ.isLoading || orgs.length === 0}
						>
							{orgs.length === 0 ? <option value="">No firm sub-orgs</option> : null}
							{orgs.map(o => (
								<option key={o.id} value={o.id}>
									{o.name}
								</option>
							))}
						</select>
					</div>
					{selectedId && !wallet ? (
						<Button type="button" onClick={() => void onEnsure()} disabled={ensure.isPending}>
							{ensure.isPending ? "Creating…" : "Enable wallet"}
						</Button>
					) : null}
					{selectedId && wallet ? (
						<Button type="button" onClick={() => setTopUpOpen(true)}>
							Top up credits
						</Button>
					) : null}
				</CardContent>
			</Card>

			{walletQ.isLoading ? <Skeleton className="h-40 w-full" /> : null}

			{wallet ? (
				<>
					<CreditsBalanceCard
						available={available}
						perAppointment={per}
						appointmentsRemaining={remaining}
						lowBalance={available < per}
						orgName={selectedOrg?.name}
					/>
					<Card>
						<CardHeader>
							<CardTitle className="text-base">Usage ledger</CardTitle>
						</CardHeader>
						<CardContent>
							<LedgerTable items={ledgerQ.data?.items ?? []} loading={ledgerQ.isLoading} />
						</CardContent>
					</Card>
				</>
			) : selectedId && !walletQ.isLoading ? (
				<p className="text-muted-foreground text-sm">
					This firm has no credit wallet yet. Click <strong>Enable wallet</strong>, then top up.
				</p>
			) : null}

			<Dialog open={topUpOpen} onOpenChange={setTopUpOpen}>
				<DialogContent>
					<DialogHeader>
						<DialogTitle>Top up firm credits</DialogTitle>
						<DialogDescription>
							Apply after Gorriceta&apos;s commercial payment is confirmed.
						</DialogDescription>
					</DialogHeader>
					<div className="space-y-3 py-2">
						<div className="space-y-1.5">
							<Label htmlFor="admin-topup-credits">Credits to add</Label>
							<Input
								id="admin-topup-credits"
								type="number"
								min={1}
								value={credits}
								onChange={e => setCredits(e.target.value)}
							/>
						</div>
						<div className="space-y-1.5">
							<Label htmlFor="admin-topup-note">Note (optional)</Label>
							<Textarea
								id="admin-topup-note"
								value={note}
								onChange={e => setNote(e.target.value)}
								rows={3}
							/>
						</div>
					</div>
					<DialogFooter>
						<Button type="button" variant="outline" onClick={() => setTopUpOpen(false)}>
							Cancel
						</Button>
						<Button type="button" onClick={() => void onTopUp()} disabled={topUp.isPending}>
							{topUp.isPending ? "Saving…" : "Apply top-up"}
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>
		</div>
	)
}

export function AdminFirmCreditsContent() {
	const profileQ = useAuthProfileMeQuery()
	const role = profileQ.data?.role

	if (profileQ.isLoading) {
		return <Skeleton className="h-40 w-full" />
	}

	if (role === "sub_org_admin" || role === "admin") {
		return <FirmSelfServeCredits />
	}

	return <PlatformAdminFirmCredits />
}
