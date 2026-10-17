"use client"

import * as React from "react"
import { toast } from "sonner"

import {
	HYBRID_MODE_LABEL,
	HybridParticipantSchema,
	syncParticipantsToClientMode,
	validateHybridParticipants,
	type DocumentReviewRequest,
	type HybridParticipant,
	type SignerAppearanceMode,
} from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { Label } from "@/core/components/ui/label"
import { NativeSelect, NativeSelectOption } from "@/core/components/ui/native-select"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"

import { useSaveHybridParticipantsMutation } from "../api/document-review.hooks"
import { HybridParticipantsEditor } from "./hybrid-participants-editor"

const CLIENT_MODES: SignerAppearanceMode[] = ["in_person", "remote"]

export type HybridSetupDraftState = {
	/** The draft differs from the saved setup. */
	dirty: boolean
	/** Every row has a valid, unique email. */
	valid: boolean
}

export type HybridSetupViewer = "enp" | "client"

/** Whether this viewer may change the hybrid participants right now (mirrors the server rule). */
export function canEditHybridSetup(request: DocumentReviewRequest, viewer: HybridSetupViewer) {
	if (request.sessionMode !== "hybrid" || request.hybridSetupLockedAt) return false
	if (viewer === "client") return request.status === "quote_sent"
	return request.status === "pending" || request.status === "quote_sent"
}

/**
 * True while a hybrid quote has participants and the client has not confirmed the setup:
 * accept / pay stay blocked until the client confirms.
 */
export function hybridSetupNeedsConfirmation(request: DocumentReviewRequest | null): boolean {
	if (!request || request.sessionMode !== "hybrid" || request.hybridSetupLockedAt) return false
	return (request.hybridParticipants?.length ?? 0) > 0 && !request.hybridSetupConfirmedAt
}

function participantsKey(rows: HybridParticipant[]): string {
	return JSON.stringify(rows)
}

function draftError(rows: HybridParticipant[], reservedEmails: string[]): string | null {
	if (rows.some(row => !HybridParticipantSchema.safeParse(row).success)) {
		return "Enter a valid email for every participant."
	}
	return validateHybridParticipants(rows, reservedEmails)
}

function ModeBadge({ mode }: { mode: SignerAppearanceMode }) {
	return <Badge variant={mode === "remote" ? "secondary" : "outline"}>{HYBRID_MODE_LABEL[mode]}</Badge>
}

/**
 * Hybrid signing setup on a review: the other principals / witnesses and how each appears.
 * ENP edits and saves it while reviewing; the client edits it on the quote and must tick
 * the confirmation before accepting or paying. Read-only once the quote is paid.
 */
export function HybridSetupPanel({
	request,
	viewer,
	readOnly = false,
	onConfirmedChange,
	onDraftChange,
}: {
	request: DocumentReviewRequest
	viewer: HybridSetupViewer
	/** Force the read-only summary (e.g. the client confirms inside the quote dialog instead). */
	readOnly?: boolean
	onConfirmedChange?: (confirmed: boolean) => void
	onDraftChange?: (state: HybridSetupDraftState) => void
}) {
	const save = useSaveHybridParticipantsMutation()
	const serverParticipants = React.useMemo(
		() => request.hybridParticipants ?? [],
		[request.hybridParticipants]
	)
	const serverKey = participantsKey(serverParticipants)
	const serverClientMode: SignerAppearanceMode = request.clientAppearanceMode ?? "in_person"
	const [draft, setDraft] = React.useState<HybridParticipant[]>(serverParticipants)
	const [clientMode, setClientMode] = React.useState<SignerAppearanceMode>(serverClientMode)
	const [confirmed, setConfirmed] = React.useState(Boolean(request.hybridSetupConfirmedAt))

	// A save (ours or the other party's) replaces the draft with the server copy.
	React.useEffect(() => {
		setDraft(JSON.parse(serverKey) as HybridParticipant[])
	}, [serverKey])
	React.useEffect(() => {
		setClientMode(serverClientMode)
	}, [serverClientMode])
	React.useEffect(() => {
		setConfirmed(Boolean(request.hybridSetupConfirmedAt))
	}, [request.hybridSetupConfirmedAt])

	const editable = !readOnly && canEditHybridSetup(request, viewer)
	const locked = Boolean(request.hybridSetupLockedAt)
	// Nothing to confirm when there are no other participants (saved or being drafted).
	const showConfirm =
		editable && viewer === "client" && (serverParticipants.length > 0 || draft.length > 0)
	const reservedEmails = request.clientEmail ? [request.clientEmail] : []
	const error = draftError(draft, reservedEmails)
	const dirty = participantsKey(draft) !== serverKey || clientMode !== serverClientMode
	const busy = save.isPending

	React.useEffect(() => {
		onDraftChange?.({ dirty, valid: error === null })
	}, [dirty, error, onDraftChange])

	function clearConfirmation() {
		if (viewer !== "client") return
		setConfirmed(false)
		onConfirmedChange?.(false)
	}

	function handleDraftChange(next: HybridParticipant[]) {
		setDraft(next)
		clearConfirmation()
	}

	function handleClientModeChange(mode: SignerAppearanceMode) {
		setClientMode(mode)
		setDraft(rows => syncParticipantsToClientMode(rows, mode))
		clearConfirmation()
	}

	async function persist(confirm: boolean): Promise<boolean> {
		try {
			await save.mutateAsync({
				id: request.id,
				clientAppearanceMode: clientMode,
				participants: draft,
				...(confirm ? { confirm: true } : {}),
			})
			return true
		} catch (err) {
			toast.error(getOrpcMutationErrorMessage(err, "Could not save the signing setup."))
			return false
		}
	}

	async function handleSave() {
		if (busy || !dirty) return
		if (error) {
			toast.error(error)
			return
		}
		if (await persist(false)) toast.success("Signing setup saved")
	}

	async function handleConfirmToggle(checked: boolean) {
		if (!checked) {
			clearConfirmation()
			return
		}
		if (error) {
			toast.error(error)
			return
		}
		if (dirty && !(await persist(true))) return
		setConfirmed(true)
		onConfirmedChange?.(true)
	}

	const clientModeLabel = viewer === "client" ? "You appear" : "Client appears"
	const confirmId = `hybrid-setup-confirm-${request.id}`

	return (
		<section className="space-y-3 rounded-lg border p-4" aria-label="Signing setup">
			<div className="flex flex-wrap items-start justify-between gap-2">
				<div className="space-y-0.5">
					<h3 className="text-sm font-medium">Signing setup</h3>
					<p className="text-muted-foreground text-xs leading-relaxed">
						{locked
							? "Locked after payment."
							: viewer === "enp"
								? "Who signs and how each person appears. Changes need the client's confirmation."
								: "Check who signs and how each person appears before you pay."}
					</p>
				</div>
				{viewer === "enp" && !locked && serverParticipants.length > 0 ? (
					<Badge variant={request.hybridSetupConfirmedAt ? "secondary" : "outline"}>
						{request.hybridSetupConfirmedAt ? "Client confirmed" : "Awaiting client confirmation"}
					</Badge>
				) : null}
			</div>

			<div className="flex flex-wrap items-center gap-2 text-sm">
				{editable && viewer === "client" ? (
					<>
						<Label htmlFor={`hybrid-client-mode-${request.id}`} className="font-normal">
							{clientModeLabel}
						</Label>
						<NativeSelect
							id={`hybrid-client-mode-${request.id}`}
							value={clientMode}
							disabled={busy}
							onChange={e => handleClientModeChange(e.target.value as SignerAppearanceMode)}
						>
							{CLIENT_MODES.map(mode => (
								<NativeSelectOption key={mode} value={mode}>
									{HYBRID_MODE_LABEL[mode]}
								</NativeSelectOption>
							))}
						</NativeSelect>
					</>
				) : (
					<>
						<span className="text-muted-foreground">{clientModeLabel}</span>
						<ModeBadge mode={serverClientMode} />
					</>
				)}
			</div>

			{editable ? (
				<HybridParticipantsEditor
					value={draft}
					onChange={handleDraftChange}
					clientMode={clientMode}
					disabled={busy}
				/>
			) : serverParticipants.length > 0 ? (
				<ul className="space-y-1.5">
					{serverParticipants.map((p, index) => (
						<li
							key={`${p.email}-${index}`}
							className="flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2 text-sm"
						>
							<span className="min-w-0 truncate">
								<span className="font-medium capitalize">{p.role}</span>
								<span className="text-muted-foreground"> · </span>
								<span>{p.email}</span>
							</span>
							<ModeBadge mode={p.appearanceMode} />
						</li>
					))}
				</ul>
			) : (
				<p className="text-muted-foreground text-xs">No other participants.</p>
			)}

			{editable && error && draft.length > 0 ? (
				<p className="text-destructive text-xs">{error}</p>
			) : null}

			{editable && viewer === "enp" ? (
				<div className="flex justify-end">
					<Button
						type="button"
						size="sm"
						onClick={() => void handleSave()}
						disabled={busy || !dirty || error !== null}
					>
						{busy ? "Saving…" : "Save setup"}
					</Button>
				</div>
			) : null}

			{showConfirm ? (
				<div className="flex items-start gap-2 text-sm">
					<input
						type="checkbox"
						id={confirmId}
						checked={confirmed}
						required
						disabled={busy}
						onChange={e => void handleConfirmToggle(e.currentTarget.checked)}
						className="border-input accent-primary size-4 shrink-0 cursor-pointer rounded border"
					/>
					<Label htmlFor={confirmId} className="cursor-pointer text-sm font-normal">
						I confirm the signing setup
					</Label>
				</div>
			) : null}
		</section>
	)
}
