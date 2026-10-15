"use client"

import * as React from "react"
import { format, parseISO } from "date-fns"
import { toast } from "sonner"

import type {
	HybridSignerSetupSlot,
	SaveHybridSignerSetupInput,
	SignerAppearanceMode,
} from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { HIDE_SCHEDULE_TIMES } from "@/core/lib/schedule-visibility"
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

function rowLabel(row: DraftRow, index: number, rows: DraftRow[], isEnpViewer: boolean): string {
	if (row.isBookingClient) return isEnpViewer ? "Client (principal)" : "You (principal)"
	const sameRole = rows.filter(r => !r.isBookingClient && r.role === row.role)
	const position = rows.slice(0, index + 1).filter(r => !r.isBookingClient && r.role === row.role)
	const base = row.role === "principal" ? "Principal" : "Witness"
	return sameRole.length > 1 ? `${base} ${position.length}` : base
}

function guestStatus(slot: HybridSignerSetupSlot | undefined): React.ReactNode {
	if (!slot?.invitedAt) return <Badge variant="outline">Not invited</Badge>
	if (!slot.appearanceMode) return <Badge variant="outline">Waiting for them to choose</Badge>
	return (
		<Badge variant="secondary">
			Chose {slot.appearanceMode === "in_person" ? "IEN — signing link" : "REN — meeting link"} sent
			{HIDE_SCHEDULE_TIMES ? null : ` ${format(parseISO(slot.invitedAt), "MMM d, h:mm a")}`}
		</Badge>
	)
}

function toAppearance(value: string): SignerAppearanceMode | "" {
	return value === "in_person" || value === "remote" ? value : ""
}

function AppearanceSelect({
	id,
	label,
	value,
	onChange,
	disabled,
	placeholder,
}: {
	id: string
	label: string
	value: SignerAppearanceMode | ""
	onChange: (value: SignerAppearanceMode | "") => void
	disabled: boolean
	placeholder: string
}) {
	return (
		<div className="space-y-1">
			<Label htmlFor={id} className="sr-only">
				{label} appearance
			</Label>
			<select
				id={id}
				className="border-input bg-background ring-offset-background h-10 w-full rounded-md border px-3 py-2 text-sm"
				value={value}
				onChange={e => onChange(toAppearance(e.target.value))}
				disabled={disabled}
			>
				<option value="">{placeholder}</option>
				<option value="in_person">IEN — in person (signing link)</option>
				<option value="remote">REN — video (meeting link)</option>
			</select>
		</div>
	)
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
	const [enpChoice, setEnpChoice] = React.useState<SignerAppearanceMode | "">("")

	const setupData = setupQ.data
	React.useEffect(() => {
		if (!setupData) return
		setRows(toDraft(setupData.slots))
		setEnpChoice(setupData.enpAppearanceMode ?? "")
	}, [setupData])

	if (setupQ.isPending || setupQ.isError || !setupQ.data) return null
	const setup = setupQ.data
	if (setup.slots.length === 0) return null

	const editable = setup.editable
	const busy = saveMut.isPending
	const isEnpViewer = setup.viewerRole === "enp"
	const disabled = !editable || busy

	function updateRow(index: number, patch: Partial<DraftRow>) {
		setRows(current => current.map((row, i) => (i === index ? { ...row, ...patch } : row)))
	}

	async function save() {
		const bookingRow = rows.find(row => row.isBookingClient)
		const clientAppearanceMode = bookingRow?.appearanceMode || fallbackClientAppearance
		if (!isEnpViewer && !clientAppearanceMode) {
			toast.error("Choose IEN or REN for yourself.")
			return
		}
		const guests = rows.filter(row => !row.isBookingClient && row.email.trim())
		const payload: SaveHybridSignerSetupInput = {
			appointmentId,
			...(clientAppearanceMode ? { clientAppearanceMode } : {}),
			...(isEnpViewer && enpChoice ? { enpAppearanceMode: enpChoice } : {}),
			guests: guests.map(row => ({
				role: row.role,
				email: row.email.trim(),
				...(isEnpViewer && row.appearanceMode ? { appearanceMode: row.appearanceMode } : {}),
			})),
		}
		try {
			await saveMut.mutateAsync(payload)
			toast.success(
				guests.length > 0
					? "Saved. New signers were emailed to choose IEN or REN."
					: "Signer setup saved."
			)
		} catch (e) {
			toast.error(getOrpcMutationErrorMessage(e, "Could not save signer setup."))
		}
	}

	return (
		<div className="space-y-3 sm:col-span-2">
			<div className="space-y-1">
				<p className="text-muted-foreground text-xs font-medium uppercase tracking-wide">
					Signer setup
				</p>
				<p className="text-muted-foreground text-xs leading-relaxed">
					{isEnpViewer
						? "Each signer chooses IEN or REN for themselves. You can override a choice until the session starts."
						: "Choose IEN (sign in person with the notary) or REN (join by video) for yourself, then add the other signers' emails. Each of them will be emailed to choose for themselves."}
				</p>
			</div>

			<ul className="space-y-3">
				{isEnpViewer ? (
					<li className="space-y-2 rounded-md border p-3">
						<span className="text-sm font-medium">You (notary)</span>
						<div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,14rem)]">
							<p className="text-muted-foreground self-center text-xs">
								{setup.enpForcedRemote
									? "A signer chose REN, so you'll run the video meeting (REN)."
									: setup.effectiveEnpAppearanceMode === "in_person"
										? "Everyone is IEN — no video meeting; signers use their signing links."
										: "You'll host the video meeting."}
							</p>
							<AppearanceSelect
								id="hybrid-enp-appearance"
								label="Your"
								value={enpChoice}
								onChange={setEnpChoice}
								disabled={disabled}
								placeholder="Choose IEN or REN"
							/>
						</div>
					</li>
				) : null}

				{rows.map((row, index) => {
					const saved = setup.slots[index]
					const label = rowLabel(row, index, rows, isEnpViewer)
					const emailId = `hybrid-signer-email-${index}`
					const appearanceId = `hybrid-signer-appearance-${index}`
					const showSelect = row.isBookingClient || isEnpViewer
					return (
						<li key={`${row.role}-${index}`} className="space-y-2 rounded-md border p-3">
							<div className="flex flex-wrap items-center justify-between gap-2">
								<span className="text-sm font-medium">{label}</span>
								{row.isBookingClient ? null : guestStatus(saved)}
							</div>
							<div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,14rem)]">
								{row.isBookingClient ? (
									<p className="text-muted-foreground self-center text-xs">
										{isEnpViewer
											? "Booking client — signs from their own account, no invite needed."
											: "No invite needed — use this page."}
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
											disabled={disabled}
										/>
									</div>
								)}
								{showSelect ? (
									<AppearanceSelect
										id={appearanceId}
										label={label}
										value={row.appearanceMode}
										onChange={appearanceMode => updateRow(index, { appearanceMode })}
										disabled={disabled}
										placeholder={row.isBookingClient ? "Choose IEN or REN" : "Let them choose"}
									/>
								) : null}
							</div>
						</li>
					)
				})}
			</ul>

			{editable ? (
				<div className="flex flex-wrap items-center gap-2">
					<Button type="button" size="sm" disabled={busy} onClick={() => void save()}>
						{busy ? "Saving…" : "Save"}
					</Button>
					<p className="text-muted-foreground text-xs leading-relaxed">
						Only new or changed signers are emailed. Removing someone cancels their link.
					</p>
				</div>
			) : (
				<p className="text-muted-foreground text-xs">
					{setup.locked
						? "Signer setup is locked because the notary finished plotting signatures."
						: "Signer setup is locked because the session has started."}
				</p>
			)}
		</div>
	)
}
