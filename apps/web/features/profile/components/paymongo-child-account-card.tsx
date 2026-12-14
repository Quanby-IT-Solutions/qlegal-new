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
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { cn } from "@/core/lib/utils"
import {
	useLinkPaymongoChildAccountMutation,
	usePaymongoChildAccountStatusQuery,
	useReverifyPaymongoChildAccountMutation,
	useUnlinkPaymongoChildAccountMutation,
} from "@/features/profile/api/paymongo-child-account.hooks"

export const PAYMONGO_CHILD_PROFILE_ANCHOR = "profile-paymongo"

/**
 * ENP links their PayMongo child account (under Quanby) so quote payments settle to it.
 * Bank / payout details are set up by the ENP in their own PayMongo dashboard, not here.
 */
export function PaymongoChildAccountCard({ className }: { className?: string }) {
	const statusQ = usePaymongoChildAccountStatusQuery()
	const linkMut = useLinkPaymongoChildAccountMutation()
	const reverifyMut = useReverifyPaymongoChildAccountMutation()
	const unlinkMut = useUnlinkPaymongoChildAccountMutation()
	const [value, setValue] = React.useState("")
	const [editing, setEditing] = React.useState(false)
	const [error, setError] = React.useState<string | null>(null)

	const data = statusQ.data
	if (!data?.enabled) return null

	const status = data.status
	const showForm = status === "none" || editing
	const busy = linkMut.isPending || reverifyMut.isPending || unlinkMut.isPending
	const trimmed = value.trim()
	const canSubmit = /^org_[A-Za-z0-9]+$/.test(trimmed)

	async function submit(e: React.FormEvent) {
		e.preventDefault()
		if (!canSubmit || busy) return
		setError(null)
		try {
			await linkMut.mutateAsync({ childAccountId: trimmed })
			setValue("")
			setEditing(false)
			toast.success("PayMongo account linked")
		} catch (err) {
			const msg = getOrpcMutationErrorMessage(err, "Could not link your PayMongo account.")
			setError(msg)
			toast.error(msg)
		}
	}

	async function reverify() {
		setError(null)
		try {
			const next = await reverifyMut.mutateAsync()
			if (next.status === "linked") toast.success("PayMongo account verified")
			else toast.error(next.lastError ?? "PayMongo no longer accepts this account.")
		} catch (err) {
			const msg = getOrpcMutationErrorMessage(err, "Could not reach PayMongo. Try again.")
			setError(msg)
			toast.error(msg)
		}
	}

	async function unlink() {
		if (
			!globalThis.confirm(
				"Unlink your PayMongo account? New quote payments will go to Quanby's PayMongo account."
			)
		)
			return
		setError(null)
		try {
			await unlinkMut.mutateAsync()
			setEditing(false)
			toast.success("PayMongo account unlinked")
		} catch (err) {
			const msg = getOrpcMutationErrorMessage(err, "Could not unlink PayMongo.")
			setError(msg)
			toast.error(msg)
		}
	}

	return (
		<Card
			id={PAYMONGO_CHILD_PROFILE_ANCHOR}
			className={cn("border-border/80 scroll-mt-24 shadow-sm", className)}
		>
			<CardHeader className="space-y-2 pb-3">
				<div className="flex items-start justify-between gap-3">
					<div className="space-y-1">
						<CardTitle className="text-base">PayMongo account</CardTitle>
						<CardDescription>
							If your PayMongo account is linked under Quanby, paste its account id (starts with
							org_). Clients&apos; quote payments (QR Ph) then go straight to your PayMongo account.
							Set up your bank and payout details in your own PayMongo dashboard.
						</CardDescription>
					</div>
					<Badge
						variant={
							status === "linked" ? "default" : status === "invalid" ? "destructive" : "outline"
						}
					>
						{status === "linked"
							? "Linked"
							: status === "invalid"
								? "Needs attention"
								: "Not linked"}
					</Badge>
				</div>
			</CardHeader>
			<CardContent className="space-y-3">
				{status !== "none" ? (
					<div className="text-sm break-words">
						<p>
							Account: <span className="font-medium">{data.tradeName ?? "—"}</span>
						</p>
						<p className="text-muted-foreground mt-1">{data.childAccountId}</p>
						{status === "invalid" ? (
							<p className="text-destructive mt-1">
								{data.lastError ?? "PayMongo no longer accepts this account."} Quote payments to
								this account are paused until it is fixed or unlinked.
							</p>
						) : data.linkedAt ? (
							<p className="text-muted-foreground mt-1">
								Linked {new Date(data.linkedAt).toLocaleString()}
								{data.linkSource === "admin" ? " by an admin" : ""}
							</p>
						) : null}
					</div>
				) : null}

				{showForm ? (
					<form className="space-y-3" onSubmit={e => void submit(e)} autoComplete="off">
						<div className="space-y-1.5">
							<Label htmlFor="paymongo-child-account-id">PayMongo account id</Label>
							<Input
								id="paymongo-child-account-id"
								placeholder="org_…"
								value={value}
								onChange={e => setValue(e.target.value)}
								autoComplete="off"
								disabled={busy}
							/>
						</div>
						<div className="flex flex-wrap gap-2">
							<Button type="submit" disabled={!canSubmit || busy}>
								{linkMut.isPending ? "Checking…" : "Link account"}
							</Button>
							{editing ? (
								<Button
									type="button"
									variant="outline"
									disabled={busy}
									onClick={() => {
										setEditing(false)
										setValue("")
									}}
								>
									Cancel
								</Button>
							) : null}
						</div>
					</form>
				) : (
					<div className="flex flex-wrap gap-2">
						<Button variant="outline" disabled={busy} onClick={() => setEditing(true)}>
							Change account
						</Button>
						<Button variant="outline" disabled={busy} onClick={() => void reverify()}>
							{reverifyMut.isPending ? "Checking…" : "Re-check"}
						</Button>
						<Button variant="ghost" disabled={busy} onClick={() => void unlink()}>
							Unlink
						</Button>
					</div>
				)}
				{error ? <p className="text-destructive text-sm">{error}</p> : null}
			</CardContent>
		</Card>
	)
}
