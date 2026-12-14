"use client"

import * as React from "react"
import { toast } from "sonner"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import {
	useAdminClearPaymongoChildLinkMutation,
	useAdminPaymongoChildAccountsQuery,
	useAdminPaymongoChildLinksQuery,
	useAdminReverifyPaymongoChildLinkMutation,
	useAdminSetPaymongoChildLinkMutation,
} from "@/features/profile/api/paymongo-child-account.hooks"

type ChildOption = { id: string; tradeName: string | null; linkedEnpUserId: string | null; linkedEnpName: string | null }

function LinkEditor({
	enpUserId,
	children,
	onDone,
}: {
	enpUserId: string
	children: ChildOption[]
	onDone: () => void
}) {
	const setMut = useAdminSetPaymongoChildLinkMutation()
	const [picked, setPicked] = React.useState("")
	const [manual, setManual] = React.useState("")
	const chosen = manual.trim() || picked

	async function save() {
		if (!chosen) return
		try {
			await setMut.mutateAsync({ enpUserId, childAccountId: chosen })
			toast.success("PayMongo account linked")
			onDone()
		} catch (err) {
			toast.error(getOrpcMutationErrorMessage(err, "Could not link this PayMongo account."))
		}
	}

	return (
		<div className="space-y-2 rounded-md border p-3">
			<div className="space-y-1.5">
				<Label htmlFor={`pm-pick-${enpUserId}`}>Activated child accounts</Label>
				<select
					id={`pm-pick-${enpUserId}`}
					className="border-input bg-background h-9 w-full rounded-md border px-2 text-sm"
					value={picked}
					onChange={e => setPicked(e.target.value)}
					disabled={setMut.isPending}
				>
					<option value="">Choose an account…</option>
					{children.map(c => {
						const takenElsewhere = Boolean(c.linkedEnpUserId && c.linkedEnpUserId !== enpUserId)
						return (
							<option key={c.id} value={c.id} disabled={takenElsewhere}>
								{c.tradeName ?? "(no trade name)"} — {c.id}
								{takenElsewhere ? ` (linked to ${c.linkedEnpName ?? "another ENP"})` : ""}
							</option>
						)
					})}
				</select>
			</div>
			<div className="space-y-1.5">
				<Label htmlFor={`pm-manual-${enpUserId}`}>Or paste an account id</Label>
				<Input
					id={`pm-manual-${enpUserId}`}
					placeholder="org_…"
					value={manual}
					onChange={e => setManual(e.target.value)}
					disabled={setMut.isPending}
				/>
			</div>
			<div className="flex flex-wrap gap-2">
				<Button size="sm" disabled={!chosen || setMut.isPending} onClick={() => void save()}>
					{setMut.isPending ? "Checking…" : "Link"}
				</Button>
				<Button size="sm" variant="outline" disabled={setMut.isPending} onClick={onDone}>
					Cancel
				</Button>
			</div>
		</div>
	)
}

/** Admin: link each ENP to a PayMongo child account under Quanby. Shown as stacked cards (mobile-friendly). */
export function AdminPaymongoChildAccountsContent() {
	const linksQ = useAdminPaymongoChildLinksQuery()
	const childrenQ = useAdminPaymongoChildAccountsQuery()
	const clearMut = useAdminClearPaymongoChildLinkMutation()
	const reverifyMut = useAdminReverifyPaymongoChildLinkMutation()
	const [filter, setFilter] = React.useState("")
	const [editing, setEditing] = React.useState<string | null>(null)

	const children = childrenQ.data?.accounts ?? []
	const q = filter.trim().toLowerCase()
	const enps = (linksQ.data?.enps ?? []).filter(
		e =>
			!q ||
			(e.name ?? "").toLowerCase().includes(q) ||
			(e.email ?? "").toLowerCase().includes(q) ||
			(e.link.childAccountId ?? "").toLowerCase().includes(q) ||
			(e.link.tradeName ?? "").toLowerCase().includes(q)
	)

	async function clear(enpUserId: string) {
		if (!globalThis.confirm("Unlink this ENP&apos;s PayMongo account? Their new quote payments go to Quanby's account."))
			return
		try {
			await clearMut.mutateAsync({ enpUserId })
			toast.success("PayMongo account unlinked")
		} catch (err) {
			toast.error(getOrpcMutationErrorMessage(err, "Could not unlink."))
		}
	}

	async function reverify(enpUserId: string) {
		try {
			const next = await reverifyMut.mutateAsync({ enpUserId })
			if (next.status === "linked") toast.success("PayMongo account verified")
			else toast.error(next.lastError ?? "PayMongo no longer accepts this account.")
		} catch (err) {
			toast.error(getOrpcMutationErrorMessage(err, "Could not reach PayMongo."))
		}
	}

	if (linksQ.data && !linksQ.data.enabled) {
		return <p className="text-muted-foreground text-sm">PayMongo is not configured on this server.</p>
	}

	return (
		<div className="space-y-4">
			<Card>
				<CardHeader className="pb-3">
					<CardTitle className="text-base">
						Activated child accounts under Quanby ({" "}
						{childrenQ.isLoading ? "…" : children.length})
					</CardTitle>
				</CardHeader>
				<CardContent>
					{childrenQ.isError ? (
						<p className="text-destructive text-sm break-words">
							{getOrpcMutationErrorMessage(
								childrenQ.error,
								"Could not load child accounts from PayMongo."
							)}
						</p>
					) : children.length === 0 && !childrenQ.isLoading ? (
						<p className="text-muted-foreground text-sm">No activated child accounts found.</p>
					) : (
						<ul className="space-y-2">
							{children.map(c => (
								<li key={c.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
									<span className="break-all">
										<span className="font-medium">{c.tradeName ?? "(no trade name)"}</span>{" "}
										<span className="text-muted-foreground">{c.id}</span>
									</span>
									<Badge variant={c.linkedEnpUserId ? "default" : "outline"}>
										{c.linkedEnpUserId ? `Linked: ${c.linkedEnpName ?? c.linkedEnpUserId}` : "Not linked"}
									</Badge>
								</li>
							))}
						</ul>
					)}
				</CardContent>
			</Card>

			<Input
				placeholder="Search ENP, email, or account id"
				value={filter}
				onChange={e => setFilter(e.target.value)}
				aria-label="Search ENPs"
			/>

			{linksQ.isLoading ? <p className="text-muted-foreground text-sm">Loading…</p> : null}
			{linksQ.isError ? (
				<p className="text-destructive text-sm break-words">
					{getOrpcMutationErrorMessage(linksQ.error, "Could not load ENP PayMongo links.")}
				</p>
			) : null}
			<div className="grid gap-3 md:grid-cols-2">
				{enps.map(e => {
					const link = e.link
					return (
						<Card key={e.enpUserId}>
							<CardHeader className="pb-2">
								<div className="flex items-start justify-between gap-2">
									<div className="min-w-0">
										<CardTitle className="text-sm break-words">{e.name ?? e.enpUserId}</CardTitle>
										<p className="text-muted-foreground text-xs break-all">{e.email}</p>
									</div>
									<Badge
										variant={
											link.status === "linked"
												? "default"
												: link.status === "invalid"
													? "destructive"
													: "outline"
										}
									>
										{link.status === "linked"
											? "Linked"
											: link.status === "invalid"
												? "Needs attention"
												: "Quanby account"}
									</Badge>
								</div>
							</CardHeader>
							<CardContent className="space-y-2 text-sm">
								{link.status !== "none" ? (
									<div className="break-all">
										<p>{link.tradeName ?? "—"}</p>
										<p className="text-muted-foreground text-xs">{link.childAccountId}</p>
										<p className="text-muted-foreground text-xs">
											Webhook: {link.webhookRegistered ? "registered" : "not registered"}
										</p>
										{link.webhookError ? (
											<p className="text-xs text-amber-700 dark:text-amber-400">{link.webhookError}</p>
										) : null}
										{link.lastError ? <p className="text-destructive text-xs">{link.lastError}</p> : null}
									</div>
								) : (
									<p className="text-muted-foreground text-xs">
										Not linked — PayMongo quote payments go to Quanby&apos;s account.
									</p>
								)}
								{editing === e.enpUserId ? (
									<LinkEditor
										enpUserId={e.enpUserId}
										children={children}
										onDone={() => setEditing(null)}
									/>
								) : (
									<div className="flex flex-wrap gap-2">
										<Button size="sm" variant="outline" onClick={() => setEditing(e.enpUserId)}>
											{link.status === "none" ? "Link account" : "Change"}
										</Button>
										{link.status !== "none" ? (
											<>
												<Button
													size="sm"
													variant="outline"
													disabled={reverifyMut.isPending}
													onClick={() => void reverify(e.enpUserId)}
												>
													Re-check
												</Button>
												<Button
													size="sm"
													variant="ghost"
													disabled={clearMut.isPending}
													onClick={() => void clear(e.enpUserId)}
												>
													Unlink
												</Button>
											</>
										) : null}
									</div>
								)}
							</CardContent>
						</Card>
					)
				})}
			</div>
		</div>
	)
}
