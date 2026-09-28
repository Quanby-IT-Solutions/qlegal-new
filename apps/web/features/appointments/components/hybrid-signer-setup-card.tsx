"use client"

import * as React from "react"
import { format, parseISO } from "date-fns"
import { toast } from "sonner"

import type { HybridSignerSetupSlot, SignerAppearanceMode } from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import {
	useHybridSignerSetupQuery,
	useSaveHybridSignerSetupMutation,
} from "@/features/appointments/api/session-guest.hooks"

interface DraftRow {
	role: HybridSignerSetupSlot["role"]
	isBookingClient: boolean
	email: string
	appearanceMode: SignerAppearanceMode | ""
}

function toDraft(slots: HybridSignerSetupSlot[]): DraftRow[] {
	return slots.map(slot => ({
		role: slot.role,
		isBookingClient: slot.isBookingClient,
		email: slot.email ?? "",
		appearanceMode: slot.appearanceMode ?? "",
	}))
}

function rowLabel(row: DraftRow, index: number, rows: DraftRow[]): string {
	if (row.isBookingClient) return "You (principal)"
	const sameRole = rows.filter(r => !r.isBookingClient && r.role === row.role)
	const position = rows.slice(0, index + 1).filter(r => !r.isBookingClient && r.role === row.role)
	const base = row.role === "principal" ? "Principal" : "Witness"
	return sameRole.length > 1 ? `${base} ${position.length}` : base
}

export function HybridSignerSetupCard({
	appointmentId,
	fallbackClientAppearance,
}: {
	appointmentId: string
	fallbackClientAppearance: SignerAppearanceMode | null
}) {
	const setupQ = useHybridSignerSetupQuery(appointmentId)
	const saveMut = useSaveHybridSignerSetupMutation()
	const [rows, setRows] = React.useState<DraftRow[]>([])

	const slots = setupQ.data?.slots
	React.useEffect(() => {
		if (slots) setRows(toDraft(slots))
	}, [slots])

	if (setupQ.isPending || setupQ.isError || !setupQ.data) return null
	const setup = setupQ.data
	if (setup.slots.length === 0) return null

	const editable = setup.editable
	const busy = saveMut.isPending
	const isEnpViewer = setup.viewerRole === "enp"

	function updateRow(index: number, patch: Partial<DraftRow>) {
		setRows(current => current.map((row, i) => (i === index ? { ...row, ...patch } : row)))
	}

	async function save() {
		const bookingRow = rows.find(row => row.isBookingClient)
		const clientAppearanceMode = bookingRow?.appearanceMode || fallbackClientAppearance
		if (!clientAppearanceMode) {
			toast.error("Choose IEN or REN for the booking principal.")
			return
		}
		const guests = rows.filter(row => !row.isBookingClient && row.email.trim())
		const missingAppearance = guests.find(row => !row.appearanceMode)
		if (missingAppearance) {
			toast.error(`Choose IEN or REN for ${missingAppearance.email.trim()}.`)
			return
		}
		try {
			await saveMut.mutateAsync({
				appointmentId,
				clientAppearanceMode,
				guests: guests.map(row => ({
					role: row.role,
					email: row.email.trim(),
					appearanceMode: row.appearanceMode as SignerAppearanceMode,
				})),
			})
			toast.success(
				guests.length > 0 ? "Signer setup saved. Links were emailed." : "Signer setup saved."
			)
		} catch (e) {
			toast.error(getOrpcMutationErrorMessage(e, "Could not save signer setup."))
		}
	}

	return (
		<div className="space-y-3 sm:col-span-2">
			<div className="space-y-1">
				<p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
					Signer setup
				</p>
				<p className="text-muted-foreground text-xs leading-relaxed">
					{isEnpViewer
						? "Review how each signer appears. You can change the client's choices until the session starts."
						: "Choose how each signer appears. IEN signers get a signing link and sign in person with the notary. REN signers get a link to join the video meeting."}
				</p>
			</div>

			<ul className="space-y-3">
				{rows.map((row, index) => {
					const saved = setup.slots[index]
					const label = rowLabel(row, index, rows)
					const emailId = `hybrid-signer-email-${index}`
					const appearanceId = `hybrid-signer-appearance-${index}`
					return (
						<li key={`${row.role}-${index}`} className="space-y-2 rounded-md border p-3">
							<div className="flex flex-wrap items-center justify-between gap-2">
								<span className="text-sm font-medium">{label}</span>
								{saved?.invitedAt ? (
									<Badge variant="secondary">
										{saved.appearanceMode === "in_person" ? "Signing link" : "Meeting link"} sent{" "}
										{format(parseISO(saved.invitedAt), "MMM d, h:mm a")}
									</Badge>
								) : !row.isBookingClient ? (
									<Badge variant="outline">Not invited</Badge>
								) : null}
							</div>
							<div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,14rem)]">
								{row.isBookingClient ? (
									<p className="text-muted-foreground self-center text-xs">
										{isEnpViewer ? "Booking client" : "No invite needed — use this page."}
									</p>
								) : (
									<div className="space-y-1">
										<Label htmlFor={emailId} className="sr-only">
											{label} email
										</Label>
										<Input
											id={emailId}
											type="email"
											value={row.email}
											onChange={e => updateRow(index, { email: e.target.value })}
											placeholder="signer@example.com"
											autoComplete="off"
											disabled={!editable || busy}
										/>
									</div>
								)}
								<div className="space-y-1">
									<Label htmlFor={appearanceId} className="sr-only">
										{label} appearance
									</Label>
									<select
										id={appearanceId}
										className="border-input bg-background ring-offset-background h-10 w-full rounded-md border px-3 py-2 text-sm"
										value={row.appearanceMode}
										onChange={e =>
											updateRow(index, {
												appearanceMode:
													e.target.value === "in_person" || e.target.value === "remote"
														? e.target.value
														: "",
											})
										}
										disabled={!editable || busy}
									>
										<option value="">Choose IEN or REN</option>
										<option value="in_person">IEN — in person (signing link)</option>
										<option value="remote">REN — video (meeting link)</option>
									</select>
								</div>
							</div>
						</li>
					)
				})}
			</ul>

			{editable ? (
				<div className="flex flex-wrap items-center gap-2">
					<Button type="button" size="sm" disabled={busy} onClick={() => void save()}>
						{busy ? "Saving…" : "Save and send links"}
					</Button>
					<p className="text-muted-foreground text-xs leading-relaxed">
						Only new or changed signers are emailed. Removing someone cancels their link.
					</p>
				</div>
			) : (
				<p className="text-muted-foreground text-xs">
					Signer setup is locked because the session has started.
				</p>
			)}
		</div>
	)
}
