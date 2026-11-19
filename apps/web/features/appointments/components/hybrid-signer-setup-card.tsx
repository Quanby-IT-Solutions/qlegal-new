"use client"

import * as React from "react"
import { format, parseISO } from "date-fns"
import { toast } from "sonner"

import {
	HYBRID_MODE_LABEL,
	partySigningStatusLabel,
	type HybridSignerSetupSlot,
	type SaveHybridSignerSetupInput,
	type SignerAppearanceMode,
} from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { HIDE_SCHEDULE_TIMES } from "@/core/lib/schedule-visibility"
import { cn } from "@/core/lib/utils"
import {
	useHybridSignerSetupQuery,
	useSaveHybridSignerSetupMutation,
} from "@/features/appointments/api/session-guest.hooks"
import { CorrectEmailButton } from "@/features/appointments/components/correct-email-button"
import { CorrectGuestInviteEmailDialog } from "@/features/appointments/components/correct-guest-invite-email-dialog"

interface DraftRow {
	role: HybridSignerSetupSlot["role"]
	isBookingClient: boolean
	email: string
	appearanceMode: SignerAppearanceMode | ""
	attendsSession: boolean
	signingStatus: "pre_signed" | "to_sign" | null
}

function isPreSignedRow(row: { attendsSession?: boolean; signingStatus?: string | null } | undefined): boolean {
	if (!row) return false
	return row.attendsSession === false || row.signingStatus === "pre_signed"
}

function toDraft(slots: HybridSignerSetupSlot[]): DraftRow[] {
	return slots.map(slot => ({
		role: slot.role,
		isBookingClient: slot.isBookingClient,
		email: slot.email ?? "",
		appearanceMode: slot.appearanceMode ?? "",
		attendsSession: slot.attendsSession !== false,
		signingStatus: slot.signingStatus ?? null,
	}))
}

function rowLabel(row: DraftRow, index: number, rows: DraftRow[], isEnpViewer: boolean): string {
	if (row.isBookingClient) return isEnpViewer ? "Client (principal)" : "You (principal)"
	const position = rows.slice(0, index + 1).filter(r => !r.isBookingClient && r.role === row.role)
	const base = row.role === "principal" ? "Principal" : "Witness"
	return `${base} ${position.length}`
}

function guestStatus(
	slot: HybridSignerSetupSlot | undefined,
	isEnpViewer: boolean
): React.ReactNode {
	if (isPreSignedRow(slot)) {
		return <Badge variant="secondary">{partySigningStatusLabel("pre_signed") ?? "Pre-signed"}</Badge>
	}
	if (!slot?.email && !slot?.invitedAt) return <Badge variant="outline">Not invited</Badge>
	if (!slot.appearanceMode) {
		return (
			<Badge variant="outline">
				{isEnpViewer
					? "Set IEN or REN to send their link"
					: "Waiting for your notary to choose IEN or REN. No link is sent until then."}
			</Badge>
		)
	}
	if (!slot.invitedAt) {
		const mode = slot.appearanceMode === "in_person" ? "IEN" : "REN"
		return (
			<Badge variant="outline">
				{isEnpViewer
					? `${mode} chosen at upload. Save to confirm and send their link.`
					: `${mode} was chosen at upload. Your notary confirms it before a link is sent.`}
			</Badge>
		)
	}
	if (slot.appearanceMode === "in_person") {
		return (
			<Badge variant="secondary">
				{HYBRID_MODE_LABEL.in_person} · signing link sent when plotting is done
			</Badge>
		)
	}
	return (
		<Badge variant="secondary">
			{HYBRID_MODE_LABEL.remote} · meeting link sent
			{HIDE_SCHEDULE_TIMES || !slot.invitedAt
				? null
				: ` ${format(parseISO(slot.invitedAt), "MMM d, h:mm a")}`}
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
	invalid,
}: {
	id: string
	label: string
	value: SignerAppearanceMode | ""
	onChange: (value: SignerAppearanceMode | "") => void
	disabled: boolean
	placeholder: string
	invalid?: boolean
}) {
	return (
		<div className="space-y-1">
			<Label htmlFor={id} className="sr-only">
				{label} appearance
			</Label>
			<select
				id={id}
				className={cn(
					"border-input bg-background ring-offset-background h-10 w-full rounded-md border px-3 py-2 text-sm",
					invalid && "border-destructive"
				)}
				value={value}
				aria-invalid={invalid || undefined}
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
	const [correctEmail, setCorrectEmail] = React.useState<string | null>(null)

	const setupData = setupQ.data
	React.useEffect(() => {
		if (!setupData) return
		setRows(toDraft(setupData.slots))
	}, [setupData])

	if (setupQ.isPending || setupQ.isError || !setupQ.data) return null
	const setup = setupQ.data
	if (setup.slots.length === 0) return null

	const editable = setup.editable
	const busy = saveMut.isPending
	const isEnpViewer = setup.viewerRole === "enp"
	// Quote participants were invited at payment and are locked; only the booking client's mode moves.
	const reviewManaged = setup.reviewManaged
	const disabled = !editable || busy
	// When the email field is locked (plotted / session started / quote-locked), ENP still
	// corrects a mistyped invite via the same Correct email dialog as remote bookings.
	const showCorrectEmailForLockedGuests = isEnpViewer && (disabled || reviewManaged)
	// The notary decides IEN or REN for every invited signer before anything is saved or started.
	const missingModeCount =
		isEnpViewer && !reviewManaged
			? rows.filter(
					row =>
						!row.isBookingClient &&
						!isPreSignedRow(row) &&
						row.email.trim() &&
						!row.appearanceMode
				).length
			: 0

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
		const guests = rows.filter(
			row => !row.isBookingClient && !isPreSignedRow(row) && row.email.trim()
		)
		if (missingModeCount > 0) {
			toast.error("Choose IEN or REN for every signer before saving.")
			return
		}
		const payload: SaveHybridSignerSetupInput = {
			appointmentId,
			...(clientAppearanceMode ? { clientAppearanceMode } : {}),
			// Only the notary invites guests; the client's save changes just their own mode.
			// Review-managed participants are locked server-side, so they are never resent.
			guests:
				isEnpViewer && !reviewManaged
					? guests.map(row => ({
							role: row.role,
							email: row.email.trim(),
							...(row.appearanceMode ? { appearanceMode: row.appearanceMode } : {}),
						}))
					: [],
		}
		try {
			await saveMut.mutateAsync(payload)
			toast.success(
				isEnpViewer && !reviewManaged && guests.length > 0
					? "Saved. REN signers were emailed their meeting link; IEN signers get their signing link once you finish plotting."
					: "Signer setup saved."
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
					{reviewManaged
						? isEnpViewer
							? "Participants were set on the quote and are locked after payment. The client's own mode can change until you finish plotting."
							: "Participants were set on the quote and are locked after payment. Your own mode can change until the notary finishes plotting."
						: isEnpViewer
							? "Ask each signer whether they will join by video (REN) or sign in person (IEN), then set it here. You always join by video. This locks once you finish plotting signatures."
							: "Choose IEN (sign in person with the notary) or REN (join by video) for yourself. Your notary invites the other signers and sets IEN or REN for each of them."}
				</p>
			</div>

			<ul className="space-y-3">
				{isEnpViewer ? (
					<li className="space-y-1 rounded-md border p-3">
						<span className="text-sm font-medium">You (notary)</span>
						<p className="text-muted-foreground text-xs">
							You always run the video meeting (REN), even when every signer is in person (IEN).
						</p>
					</li>
				) : null}

				{rows.map((row, index) => {
					const saved = setup.slots[index]
					const label = rowLabel(row, index, rows, isEnpViewer)
					const emailId = `hybrid-signer-email-${index}`
					const appearanceId = `hybrid-signer-appearance-${index}`
					const alreadySigned = isPreSignedRow(row)
					const showSelect =
						!alreadySigned && (row.isBookingClient || (isEnpViewer && !reviewManaged))
					return (
						<li key={`${row.role}-${index}`} className="space-y-2 rounded-md border p-3">
							<div className="flex flex-wrap items-center justify-between gap-2">
								<div className="min-w-0">
									<span className="text-sm font-medium">{label}</span>
									{!row.isBookingClient && saved?.name ? (
										<p className="text-muted-foreground text-xs">
											{saved.name}
											{saved.principalCapacity === "representative"
												? " · Representative"
												: null}
										</p>
									) : null}
								</div>
								{row.isBookingClient ? null : guestStatus(saved, isEnpViewer)}
							</div>
							<div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,14rem)]">
								{row.isBookingClient ? (
									<p className="text-muted-foreground self-center text-xs">
										{isEnpViewer
											? "Booking client — signs from their own account, no invite needed."
											: "No invite needed — use this page."}
									</p>
								) : reviewManaged ? (
									<span className="flex flex-wrap items-center gap-2 self-center">
										<p className="text-muted-foreground text-xs break-all">
											{row.email || "No participant set on the quote."}
										</p>
										{showCorrectEmailForLockedGuests && row.email.trim() ? (
											<CorrectEmailButton
												data-testid={`correct-hybrid-guest-${row.email}`}
												title={`Edit email for ${row.email}`}
												onClick={() => setCorrectEmail(row.email.trim())}
											/>
										) : null}
									</span>
								) : alreadySigned ? (
									<p className="text-muted-foreground self-center text-xs break-all">
										{row.email
											? `Already signed — no session invite needed: ${row.email}.`
											: "Already signed — no session invite needed."}
									</p>
								) : !isEnpViewer ? (
									<p className="text-muted-foreground self-center text-xs">
										{row.email
											? saved?.appearanceMode || saved?.invitedAt
												? `Invited by your notary: ${row.email}`
												: `Named at upload: ${row.email}`
											: "Your notary invites this signer."}
									</p>
								) : (
									<div className="flex flex-wrap items-end gap-2">
										<div className="min-w-0 flex-1 space-y-1">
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
										{showCorrectEmailForLockedGuests && row.email.trim() ? (
											<CorrectEmailButton
												data-testid={`correct-hybrid-guest-${row.email}`}
												title={`Edit email for ${row.email}`}
												onClick={() => setCorrectEmail(row.email.trim())}
											/>
										) : null}
									</div>
								)}
								{showSelect ? (
									<AppearanceSelect
										id={appearanceId}
										label={label}
										value={row.appearanceMode}
										onChange={appearanceMode => updateRow(index, { appearanceMode })}
										disabled={disabled}
										invalid={
											isEnpViewer &&
											!row.isBookingClient &&
											!alreadySigned &&
											Boolean(row.email.trim()) &&
											!row.appearanceMode
										}
										placeholder={row.isBookingClient ? "Choose IEN or REN" : "Set IEN or REN"}
									/>
								) : null}
							</div>
						</li>
					)
				})}
			</ul>

			{editable ? (
				<div className="flex flex-wrap items-center gap-2">
					<Button
						type="button"
						size="sm"
						disabled={busy || missingModeCount > 0}
						onClick={() => void save()}
					>
						{busy ? "Saving…" : "Save"}
					</Button>
					<p className="text-muted-foreground text-xs leading-relaxed">
						{missingModeCount > 0
							? "Choose IEN or REN for every signer to save. You can't start the meeting until each one has a mode."
							: reviewManaged
								? isEnpViewer
									? "Saving changes only the client's own mode."
									: "Saving changes only your own mode."
								: "Only new or changed signers are emailed. Removing someone cancels their link."}
					</p>
				</div>
			) : (
				<p className="text-muted-foreground text-xs">
					{setup.locked
						? "Signer setup is locked because the notary finished plotting signatures."
						: "Signer setup is locked because the session has started."}
				</p>
			)}

			{correctEmail ? (
				<CorrectGuestInviteEmailDialog
					open
					onOpenChange={open => {
						if (!open) setCorrectEmail(null)
					}}
					appointmentId={appointmentId}
					currentEmail={correctEmail}
					roleLabel="Signer"
				/>
			) : null}
		</div>
	)
}
