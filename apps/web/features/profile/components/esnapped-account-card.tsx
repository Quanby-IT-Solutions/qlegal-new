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
	useConnectEsnappedAccountMutation,
	useDisconnectEsnappedAccountMutation,
	useEsnappedAccountStatusQuery,
	useReverifyEsnappedAccountMutation,
} from "@/features/profile/api/esnapped-account.hooks"

export const ESNAPPED_PROFILE_ANCHOR = "profile-esnapped"

const EMPTY_FORM = { username: "", password: "", hmacSecret: "" }

export function EsnappedAccountCard({ className }: { className?: string }) {
	const statusQ = useEsnappedAccountStatusQuery()
	const connectMut = useConnectEsnappedAccountMutation()
	const reverifyMut = useReverifyEsnappedAccountMutation()
	const disconnectMut = useDisconnectEsnappedAccountMutation()
	const [form, setForm] = React.useState(EMPTY_FORM)
	const [editing, setEditing] = React.useState(false)
	const [error, setError] = React.useState<string | null>(null)

	const data = statusQ.data
	if (!data?.enabled) return null

	const status = data.status
	const showForm = status === "none" || editing
	const busy = connectMut.isPending || reverifyMut.isPending || disconnectMut.isPending
	const canSubmit =
		form.username.trim() !== "" && form.password !== "" && form.hmacSecret.trim() !== ""

	async function submit(e: React.FormEvent) {
		e.preventDefault()
		if (!canSubmit || busy) return
		setError(null)
		try {
			await connectMut.mutateAsync(form)
			setForm(EMPTY_FORM)
			setEditing(false)
			toast.success("e-Snapped account connected")
		} catch (err) {
			const msg = getOrpcMutationErrorMessage(err, "Could not verify your e-Snapped credentials.")
			setError(msg)
			toast.error(msg)
		}
	}

	async function reverify() {
		setError(null)
		try {
			const next = await reverifyMut.mutateAsync()
			if (next.status === "connected") toast.success("e-Snapped credentials verified")
			else toast.error(next.lastError ?? "e-Snapped rejected your saved credentials.")
		} catch (err) {
			const msg = getOrpcMutationErrorMessage(err, "Could not reach e-Snapped. Try again.")
			setError(msg)
			toast.error(msg)
		}
	}

	async function disconnect() {
		if (!globalThis.confirm("Remove your e-Snapped credentials? You won't be able to send quotes."))
			return
		setError(null)
		try {
			await disconnectMut.mutateAsync()
			setEditing(false)
			toast.success("e-Snapped account disconnected")
		} catch (err) {
			const msg = getOrpcMutationErrorMessage(err, "Could not disconnect e-Snapped.")
			setError(msg)
			toast.error(msg)
		}
	}

	return (
		<Card
			id={ESNAPPED_PROFILE_ANCHOR}
			className={cn("border-border/80 scroll-mt-24 shadow-sm", className)}
		>
			<CardHeader className="space-y-2 pb-3">
				<div className="flex items-start justify-between gap-3">
					<div className="space-y-1">
						<CardTitle className="text-base">e-Snapped payments</CardTitle>
						<CardDescription>
							Enter the e-Snapped credentials AltPayNet emailed you. Clients pay your quotes through
							e-Snapped.
						</CardDescription>
					</div>
					<Badge
						variant={
							status === "connected" ? "default" : status === "invalid" ? "destructive" : "outline"
						}
					>
						{status === "connected"
							? "Connected"
							: status === "invalid"
								? "Needs attention"
								: "Not connected"}
					</Badge>
				</div>
			</CardHeader>
			<CardContent className="space-y-3">
				{status !== "none" ? (
					<div className="text-sm">
						<p>
							Account: <span className="font-medium">{data.username ?? "—"}</span>
						</p>
						{status === "invalid" ? (
							<p className="text-destructive mt-1">
								{data.lastError ?? "e-Snapped rejected your saved credentials."} Update them to keep
								sending quotes.
							</p>
						) : data.verifiedAt ? (
							<p className="text-muted-foreground mt-1">
								Verified {new Date(data.verifiedAt).toLocaleString()}
							</p>
						) : null}
					</div>
				) : null}

				{showForm ? (
					<form className="space-y-3" onSubmit={e => void submit(e)} autoComplete="off">
						<div className="space-y-1.5">
							<Label htmlFor="esnapped-username">Username</Label>
							<Input
								id="esnapped-username"
								value={form.username}
								onChange={e => setForm(f => ({ ...f, username: e.target.value }))}
								autoComplete="off"
								disabled={busy}
							/>
						</div>
						<div className="space-y-1.5">
							<Label htmlFor="esnapped-password">Password</Label>
							<Input
								id="esnapped-password"
								type="password"
								value={form.password}
								onChange={e => setForm(f => ({ ...f, password: e.target.value }))}
								autoComplete="new-password"
								disabled={busy}
							/>
						</div>
						<div className="space-y-1.5">
							<Label htmlFor="esnapped-hmac">HMAC secret</Label>
							<Input
								id="esnapped-hmac"
								type="password"
								value={form.hmacSecret}
								onChange={e => setForm(f => ({ ...f, hmacSecret: e.target.value }))}
								autoComplete="off"
								disabled={busy}
							/>
						</div>
						<div className="flex flex-wrap gap-2">
							<Button type="submit" disabled={!canSubmit || busy}>
								{connectMut.isPending ? "Verifying…" : "Save and verify"}
							</Button>
							{editing ? (
								<Button
									type="button"
									variant="outline"
									disabled={busy}
									onClick={() => {
										setEditing(false)
										setForm(EMPTY_FORM)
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
							Update credentials
						</Button>
						<Button variant="outline" disabled={busy} onClick={() => void reverify()}>
							{reverifyMut.isPending ? "Verifying…" : "Re-verify"}
						</Button>
						<Button variant="ghost" disabled={busy} onClick={() => void disconnect()}>
							Disconnect
						</Button>
					</div>
				)}
				{error ? <p className="text-destructive text-sm">{error}</p> : null}
			</CardContent>
		</Card>
	)
}
