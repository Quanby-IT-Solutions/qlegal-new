"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { toast } from "sonner"

import {
	completeQsignSignatureRequestFromSignerFlow,
	NOTARY_NOT_PRESENT_MESSAGE,
	type FrameSkip,
	type SigningField,
	type SigningScope,
} from "@repo/contracts"
import {
	nextRotation,
	SignerFlow,
	type SigningUiDataSource,
	type SigningUiField,
} from "@repo/signing-ui"

import { Button } from "@/core/components/ui/button"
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
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { cn } from "@/core/lib/utils"
import { orpcClient } from "@/services/orpc/client"
import { subscribeQlegalEvent } from "@/services/ws/ws-client"

import { QSIGN_ASSENT_VERSION_ID } from "../lib/assent"
import { rawPdfBlocked, type QsignBackdropFailure } from "../lib/backdrop-failure"
import {
	autoFillCount,
	fieldsForCeremony,
	peerFieldsForCeremony,
	toCeremonyFields,
	type CeremonyRole,
} from "../lib/ceremony-fields"
import { isQsignNotaryNotPresent, isQsignStepUp } from "../lib/is-step-up"
import { describeSealFailure, sealFailureText, type QsignSealFailure } from "../lib/seal-failure"
import {
	isAccessWithdrawnError,
	revokesOpenCeremony,
	SIGNER_ACCESS_WITHDRAWN_MESSAGE,
} from "../lib/signer-access-revoked"
import {
	frameSkipsFromCompleteResult,
	loadQsignNotarialBackdropOutcome,
	type QsignNotarialBackdrop,
} from "../lib/signing-ui-data-source"
import { CeremonyAssentDialog } from "./ceremony-assent-dialog"
import { CeremonySignatureDialog } from "./ceremony-signature-dialog"
import { CeremonyDesktopShell, CeremonyMobileShell } from "./ceremony-signing-shell"
import {
	QsignBackdropFailureNotice,
	QsignDocumentUnavailable,
} from "./qsign-backdrop-failure-notice"
import { QsignFrameSkipNotice } from "./qsign-frame-skip-notice"
import { QsignSealFailureNotice } from "./qsign-seal-failure-notice"

type CeremonyClient = {
	qsignSigning: {
		getSigningDocument: (scope: SigningScope) => Promise<{ url: string }>
		listSigningFields: (scope: SigningScope) => Promise<SigningField[]>
		autoFillSigningFields: (input: {
			scope: SigningScope
			fieldId: string
			signatureType: "drawn" | "typed" | "uploaded" | "default"
			signatureValue: string
			clientTimezone?: string
		}) => Promise<unknown>
		clearSigningField: (input: { scope: SigningScope; fieldId: string }) => Promise<unknown>
		rotateSigningField: (input: {
			scope: SigningScope
			fieldId: string
			rotation: 0 | 90 | 180 | 270
		}) => Promise<SigningField>
		declineSigning: (input: { scope: SigningScope; reason: string }) => Promise<unknown>
		acceptSigningAssent: (input: {
			scope: SigningScope
			assentVersionId: string
			clientTimezone?: string
		}) => Promise<unknown>
		completeSigning: (input: {
			scope: SigningScope
			assentVersionId?: string
			mfaCode?: string
			p12Base64?: string
			passphrase?: string
			clientTimezone?: string
		}) => Promise<unknown>
	}
}

export type QsignCeremonySigner = {
	id: string
	name: string
	role: CeremonyRole
}

type CeremonyProps = {
	scope: SigningScope
	signer: QsignCeremonySigner
	fieldOwnerId: string
	otherSignersPending?: boolean
	/**
	 * The roster says it is not this signer's turn. Hides every per-field Sign and Redo button, and
	 * shows the waiting banner.
	 */
	notYourTurn?: boolean
	/** Banner copy from the signing-turn helper: "Waiting for Maria Santos to sign." */
	waitingForText?: string | null
	/**
	 * Remote meeting: the server reports the ENP is not connected. Same read-only view as
	 * `notYourTurn`, with the waiting-for-notary banner, until the next poll clears it.
	 */
	notaryAbsent?: boolean
	/**
	 * Roster display names by user id, used to label the other parties' fields
	 * ("Maria Santos — Signature", "Signed by Maria Santos").
	 */
	signerNames?: Readonly<Record<string, string>>
	/**
	 * Changes when the roster changes (someone finished, a name loaded). Re-reads
	 * the other parties' fields so their ink appears once they complete.
	 */
	peerRefreshKey?: string
	onPoll?: () => void
	onCompleted?: () => void
	onClose?: () => void
	className?: string
	/** Fill the dialog body height. */
	fill?: boolean
}

const POLL_MS = 3000

/** Shown to meeting signers: the other parties see their ink only after they finish. */
const PEER_DISCLOSURE_NOTE =
	"Other parties can see where you sign. They see your signature after you finish signing."

function clientTimezone(): string | undefined {
	try {
		return Intl.DateTimeFormat().resolvedOptions().timeZone
	} catch {
		return undefined
	}
}

function roleHeading(role: CeremonyRole): string {
	if (role === "enp") return "ENP"
	if (role === "witness") return "Witness"
	return "Principal"
}

function ceremonyDialogTitle(role: CeremonyRole): string {
	if (role === "enp") return "Sign as ENP"
	if (role === "witness") return "Sign as Witness"
	return "Sign as Principal"
}

export function QsignSignerCeremony({
	scope,
	signer,
	fieldOwnerId,
	otherSignersPending = false,
	notYourTurn = false,
	waitingForText = null,
	notaryAbsent = false,
	signerNames,
	peerRefreshKey,
	onPoll,
	onCompleted,
	onClose,
	className,
	fill = false,
}: CeremonyProps) {
	const scopeRef = useRef(scope)
	useEffect(() => {
		scopeRef.current = scope
	}, [scope])
	const client = orpcClient as CeremonyClient
	const [fields, setFields] = useState<SigningUiField[]>([])
	const [peerFields, setPeerFields] = useState<SigningUiField[]>([])
	const signerNamesRef = useRef(signerNames)
	useEffect(() => {
		signerNamesRef.current = signerNames
	}, [signerNames])
	// Other parties' fields, drawn read-only. The server decides what each caller may
	// see: placement and status for everyone, ink only once that party has finished.
	const showPeerFields = useCallback(
		(rows: readonly SigningField[]) => {
			setPeerFields(
				peerFieldsForCeremony(rows, { fieldOwnerId, role: signer.role }, signerNamesRef.current)
			)
		},
		[fieldOwnerId, signer.role]
	)
	const [documentUrl, setDocumentUrl] = useState<string | null>(null)
	// The ENP corrected this slot's email, so this account is no longer its
	// recipient (QUA-712). Once set, the viewer, the fields and the signature
	// controls all go away: nothing of the document stays on screen.
	const [accessWithdrawn, setAccessWithdrawn] = useState(false)
	// Which file Complete could not seal, and why. Cleared when Complete is tried again.
	const [sealFailure, setSealFailure] = useState<QsignSealFailure | null>(null)
	// Set when the composed preview could not be built: the original pages are shown and signing goes on.
	const [backdropFailure, setBackdropFailure] = useState<QsignBackdropFailure | null>(null)
	const backdropRef = useRef<QsignNotarialBackdrop | null>(null)
	const [frameSkips, setFrameSkips] = useState<FrameSkip[]>([])
	const [code, setCode] = useState("")
	const [stepUp, setStepUp] = useState<{
		resolve: (value: string | null) => void
	} | null>(null)

	useEffect(() => {
		if (!onPoll) return
		const id = window.setInterval(onPoll, POLL_MS)
		return () => window.clearInterval(id)
	}, [onPoll])

	// The server refused because the notary is not connected: re-read the roster now so
	// the banner shows (and clears once they join) without waiting for the next poll.
	const onPollRef = useRef(onPoll)
	useEffect(() => {
		onPollRef.current = onPoll
	}, [onPoll])
	const refreshOnNotaryAbsent = useCallback((error: unknown) => {
		if (isQsignNotaryNotPresent(error)) onPollRef.current?.()
	}, [])

	/** Drop every trace of the document this tab had loaded. */
	const withdrawAccess = useCallback(() => {
		setAccessWithdrawn(true)
		setDocumentUrl(null)
		setFields([])
		setPeerFields([])
		backdropRef.current = null
		setFrameSkips([])
	}, [setFields, setPeerFields])

	// The live force-out. A tab that misses it (offline, asleep) falls back to the
	// refused refetch below, which lands on the same message.
	useEffect(() => {
		const off = subscribeQlegalEvent("session:signer-access-revoked", event => {
			if (revokesOpenCeremony(scopeRef.current, event)) withdrawAccess()
		})
		return off
	}, [withdrawAccess])

	const failOnAccessWithdrawn = useCallback(
		(error: unknown) => {
			if (isAccessWithdrawnError(error)) withdrawAccess()
		},
		[withdrawAccess]
	)

	const dataSource = useMemo<SigningUiDataSource>(() => {
		const signing = client.qsignSigning
		return {
			loadDocument: async () => {
				const document = await signing.getSigningDocument(scopeRef.current).catch(error => {
					failOnAccessWithdrawn(error)
					throw error
				})
				return { url: document.url }
			},
			listFields: async () => {
				const rows = await signing.listSigningFields(scopeRef.current).catch(error => {
					failOnAccessWithdrawn(error)
					throw error
				})
				return toCeremonyFields(
					fieldsForCeremony(rows, { fieldOwnerId, role: signer.role }),
					signer.name
				)
			},
			saveField: async () => {
				throw new Error("This screen signs fields. It does not place them.")
			},
			signField: async (_documentId, fieldId, signature) => {
				// The signer's first signature (or first initials) also fills their other
				// unsigned fields of that type on the server, so reload the list to show them.
				await signing
					.autoFillSigningFields({
						scope: scopeRef.current,
						fieldId,
						signatureType: signature.type,
						signatureValue: signature.dataUrl,
						clientTimezone: signature.clientTimezone,
					})
					.catch(error => {
						refreshOnNotaryAbsent(error)
						failOnAccessWithdrawn(error)
						throw error
					})
				try {
					const rows = await signing.listSigningFields(scopeRef.current)
					setFields(
						toCeremonyFields(
							fieldsForCeremony(rows, { fieldOwnerId, role: signer.role }),
							signer.name
						)
					)
					showPeerFields(rows)
				} catch {
					// The mark is saved. SignerFlow still shows this field as signed, and the
					// next load shows the fields it filled.
				}
			},
			decline: async ({ reason }) => {
				await signing.declineSigning({ scope: scopeRef.current, reason })
			},
			submit: async (_documentId, input) => {
				const body = completeQsignSignatureRequestFromSignerFlow(input ?? {})
				const result = await signing
					.completeSigning({
						scope: scopeRef.current,
						...body,
						clientTimezone: clientTimezone(),
					})
					.catch(error => {
						refreshOnNotaryAbsent(error)
						failOnAccessWithdrawn(error)
						throw error
					})
				// The ENP's seal reports every frame part the package went out without. The dialog
				// closes right after this, so say it in a toast that outlives it (QUA-630).
				const skipped = frameSkipsFromCompleteResult(result)
				if (skipped.length > 0) {
					toast.warning("Sealed, but some pages are missing part of the notarial frame.", {
						description: skipped.map(skip => skip.message).join(" "),
						duration: 20_000,
					})
				}
				return result
			},
		}
	}, [
		client,
		failOnAccessWithdrawn,
		fieldOwnerId,
		refreshOnNotaryAbsent,
		showPeerFields,
		signer.name,
		signer.role,
	])

	useEffect(() => {
		let cancelled = false
		void (async () => {
			try {
				// Backdrop first: provisions the locked notary certificate field and
				// includes the fixed certificate page so ceremony matches plotting.
				const [document, outcome] = await Promise.all([
					dataSource.loadDocument(""),
					loadQsignNotarialBackdropOutcome(scopeRef.current),
				])
				const loadedBackdrop = outcome.backdrop
				if (cancelled) {
					loadedBackdrop?.release()
					return
				}
				backdropRef.current?.release()
				backdropRef.current = loadedBackdrop
				const rows = await client.qsignSigning.listSigningFields(scopeRef.current)
				if (cancelled) return
				const owner = { fieldOwnerId, role: signer.role }
				// An original that cannot be drawn is not handed to the viewer: an encrypted PDF makes
				// it ask for a password in a loop. The alert and the unavailable panel stand in.
				setDocumentUrl(
					rawPdfBlocked(outcome.failure) ? null : (loadedBackdrop?.url ?? document.url)
				)
				setBackdropFailure(outcome.failure)
				setFrameSkips(loadedBackdrop?.frameSkips ?? [])
				setFields(toCeremonyFields(fieldsForCeremony(rows, owner), signer.name))
				showPeerFields(rows)
			} catch (error) {
				if (!cancelled) toast.error(getOrpcMutationErrorMessage(error, "Could not open signing."))
			}
		})()
		return () => {
			cancelled = true
		}
	}, [client, dataSource, fieldOwnerId, showPeerFields, signer.name, signer.role])

	// The roster changed (a party finished, or names arrived): re-read the other
	// parties' fields so their ink and labels catch up. Own fields are untouched.
	useEffect(() => {
		if (!peerRefreshKey) return
		let cancelled = false
		void client.qsignSigning
			.listSigningFields(scopeRef.current)
			.then(rows => {
				if (!cancelled) showPeerFields(rows)
			})
			.catch(() => {
				// Keep the last overlay; the next roster change tries again.
			})
		return () => {
			cancelled = true
		}
	}, [client, peerRefreshKey, showPeerFields])

	useEffect(
		() => () => {
			backdropRef.current?.release()
			backdropRef.current = null
		},
		[]
	)

	const stepUpSlot = useCallback(() => {
		return new Promise<string | null>(resolve => {
			setCode("")
			setStepUp({ resolve })
		})
	}, [])

	// Per-field redo: take the mark off one field. Only that field changes.
	const clearField = useCallback(
		async (fieldId: string) => {
			await client.qsignSigning
				.clearSigningField({ scope: scopeRef.current, fieldId })
				.catch(error => {
					refreshOnNotaryAbsent(error)
					throw error
				})
			const rows = await client.qsignSigning.listSigningFields(scopeRef.current)
			setFields(
				toCeremonyFields(fieldsForCeremony(rows, { fieldOwnerId, role: signer.role }), signer.name)
			)
			showPeerFields(rows)
		},
		[client, fieldOwnerId, refreshOnNotaryAbsent, showPeerFields, signer.name, signer.role]
	)

	// AD4: the signer turns their own mark. `current` is what the screen shows
	// right now (SignerFlow's copy, with any mark signed a moment ago), so the
	// new rotation lands on it rather than on a stale list.
	const rotateField = useCallback(
		async (current: readonly SigningUiField[], fieldId: string) => {
			const target = current.find(field => field.id === fieldId)
			if (!target) return
			const saved = await client.qsignSigning
				.rotateSigningField({
					scope: scopeRef.current,
					fieldId,
					rotation: nextRotation(target.rotation),
				})
				.catch(error => {
					refreshOnNotaryAbsent(error)
					throw error
				})
			setFields(
				current.map(field =>
					field.id === fieldId ? { ...field, rotation: saved.rotation } : field
				)
			)
		},
		[client, refreshOnNotaryAbsent]
	)

	// Non-notary signers stay read-only while the notary is away (signing pauses; saved
	// signatures stay). The ENP's own ceremony is never gated by this.
	const notaryGate = notaryAbsent && signer.role !== "enp"
	const readOnly = notYourTurn || notaryGate
	const documentId =
		scope.kind === "quicksign" ? scope.quicksignProjectId : scope.documentFileObjectId

	const unviewable = rawPdfBlocked(backdropFailure)

	return (
		<section
			aria-label={`${signer.name} signing`}
			className={cn(fill && "flex h-full min-h-0 flex-1 flex-col", className)}
		>
			<QsignBackdropFailureNotice failure={backdropFailure} className="mb-2" />
			{signer.role === "enp" ? <QsignFrameSkipNotice skips={frameSkips} className="mb-2" /> : null}
			{accessWithdrawn ? (
				// Nothing of the document is left to show, and retrying this URL cannot
				// restore it: the server refuses every ceremony call for this account now.
				<QsignDocumentUnavailable
					message={SIGNER_ACCESS_WITHDRAWN_MESSAGE}
					onClose={onClose}
					closeLabel="Close"
				/>
			) : unviewable ? (
				// Signing this document is not offered: no viewer, no signature controls, no Complete.
				<QsignDocumentUnavailable
					message="Signing is unavailable for this document until it is replaced with a copy that can be opened."
					onClose={onClose}
					closeLabel="Close"
				/>
			) : (
				<>
					{scope.kind === "meeting" && signer.role !== "enp" ? (
						<p className="text-muted-foreground mb-2 shrink-0 px-3 text-xs lg:px-0">
							{PEER_DISCLOSURE_NOTE}
						</p>
					) : null}
					<SignerFlow
						documentId={documentId}
						dataSource={dataSource}
						signer={signer}
						fields={fields}
						otherSignersPending={otherSignersPending}
						stepUpSlot={stepUpSlot}
						isStepUp={isQsignStepUp}
						onCompleted={() => onCompleted?.()}
					>
						{api => (
							<CeremonyBody
								api={api}
								sealFailure={sealFailure}
								recordAssent={async () => {
									await client.qsignSigning.acceptSigningAssent({
										scope: scopeRef.current,
										assentVersionId: QSIGN_ASSENT_VERSION_ID,
										clientTimezone: clientTimezone(),
									})
								}}
								signer={signer}
								documentUrl={documentUrl}
								peerFields={peerFields}
								fill={fill}
								onClose={onClose}
								onCompleteFailed={setSealFailure}
								onClearField={readOnly ? undefined : clearField}
								onRotateField={readOnly ? undefined : rotateField}
								waitingForText={waitingForText}
								turnNotice={
									notaryGate
										? NOTARY_NOT_PRESENT_MESSAGE
										: notYourTurn
											? (waitingForText ?? NOT_YOUR_TURN_FALLBACK)
											: undefined
								}
							/>
						)}
					</SignerFlow>
				</>
			)}
			<Dialog
				open={Boolean(stepUp)}
				onOpenChange={open => {
					if (open || !stepUp) return
					const resolve = stepUp.resolve
					setStepUp(null)
					resolve(null)
				}}
			>
				<DialogContent className="sm:max-w-md">
					<DialogHeader>
						<DialogTitle id="qsign-step-up-title">Email code</DialogTitle>
						<DialogDescription>
							Enter the one-time code sent to your email to finish signing.
						</DialogDescription>
					</DialogHeader>
					<div className="space-y-2">
						<Label htmlFor="qsign-email-code">Email code</Label>
						<Input
							id="qsign-email-code"
							value={code}
							autoComplete="one-time-code"
							onChange={event => setCode(event.target.value)}
						/>
					</div>
					<DialogFooter>
						<Button
							type="button"
							variant="outline"
							onClick={() => {
								if (!stepUp) return
								const resolve = stepUp.resolve
								setStepUp(null)
								resolve(null)
							}}
						>
							Cancel
						</Button>
						<Button
							type="button"
							onClick={() => {
								if (!stepUp) return
								const resolve = stepUp.resolve
								setStepUp(null)
								resolve(code.trim() || null)
							}}
						>
							Submit code
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>
		</section>
	)
}

export function QsignCeremonyDialog({
	open,
	onOpenChange,
	...rest
}: CeremonyProps & {
	open: boolean
	onOpenChange: (open: boolean) => void
}) {
	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="flex h-[min(92dvh,960px)] w-[min(96vw,1200px)] max-w-none flex-col gap-3 overflow-hidden p-4 sm:max-w-none">
				<DialogHeader className="pr-8">
					<DialogTitle>{ceremonyDialogTitle(rest.signer.role)}</DialogTitle>
					<DialogDescription>
						Review the document, accept the terms, apply your signature, then complete.
					</DialogDescription>
				</DialogHeader>
				{open ? (
					<QsignSignerCeremony
						{...rest}
						fill
						onClose={() => onOpenChange(false)}
						onCompleted={() => {
							onOpenChange(false)
							rest.onCompleted?.()
						}}
					/>
				) : null}
			</DialogContent>
		</Dialog>
	)
}

const NOT_YOUR_TURN_FALLBACK = "It is not your turn to sign yet."

function CeremonyBody({
	api,
	signer,
	documentUrl,
	peerFields,
	fill,
	onClose,
	sealFailure,
	onCompleteFailed,
	onClearField,
	onRotateField,
	turnNotice,
	waitingForText,
	recordAssent,
}: {
	api: {
		signField: (
			fieldId: string,
			signature: {
				dataUrl: string
				type: "drawn" | "typed" | "uploaded" | "default"
				clientTimezone?: string
			}
		) => Promise<void>
		complete: () => Promise<unknown>
		acceptedVersionId: string | null
		acceptAssent: (versionId: string) => void
		waitingForSigners: boolean
		fields: SigningUiField[]
	}
	signer: QsignCeremonySigner
	documentUrl: string | null
	peerFields: SigningUiField[]
	fill?: boolean
	onClose?: () => void
	/** The seal failure the parent is showing. Null when Complete has not failed. */
	sealFailure?: QsignSealFailure | null
	/** Complete was refused: which file and why. Called with null when Complete is tried again. */
	onCompleteFailed?: (failure: QsignSealFailure | null) => void
	/** Per-field redo: clear one of the signer's fields before it is signed again. */
	onClearField?: (fieldId: string) => Promise<void>
	/** AD4: persist the next 90° step for one of the signer's own fields. */
	onRotateField?: (current: readonly SigningUiField[], fieldId: string) => Promise<void>
	/** Not this signer's turn: no Sign buttons, this copy instead. */
	turnNotice?: string
	/** Roster/attestation banner when ENP is waiting on parties (not turn-order). */
	waitingForText?: string | null
	recordAssent: () => Promise<void>
}) {
	const [activeFieldId, setActiveFieldId] = useState<string | null>(null)
	// Set while the open dialog replaces the mark on one signed field (per-field redo).
	const [redoing, setRedoing] = useState(false)
	const [signing, setSigning] = useState(false)
	const [completing, setCompleting] = useState(false)
	const [rotatingFieldId, setRotatingFieldId] = useState<string | null>(null)

	const activeField = api.fields.find(field => field.id === activeFieldId) ?? null
	const waiting = api.waitingForSigners || Boolean(turnNotice)
	const signerHeading = `${roleHeading(signer.role)}: ${signer.name}`

	// Close an open mark dialog if parties/attestation become pending mid-apply.
	useEffect(() => {
		if (!waiting || !activeFieldId) return
		setActiveFieldId(null)
		setRedoing(false)
	}, [waiting, activeFieldId])

	// One-time Review and accept (QUA-666 consent). The server refuses every field
	// signature until consent is recorded, and records it only on the signer's turn,
	// so the step opens by itself once when signing opens, and again when the signer
	// taps a field before accepting. It records consent exactly as the old checkbox did.
	const consentRecorded = api.acceptedVersionId === QSIGN_ASSENT_VERSION_ID
	const signingOpen = !waiting && api.fields.length > 0
	const [assentOpen, setAssentOpen] = useState(false)
	const [assentPrompted, setAssentPrompted] = useState(false)
	const [recordingAssent, setRecordingAssent] = useState(false)
	const [pendingFieldId, setPendingFieldId] = useState<string | null>(null)

	useEffect(() => {
		if (!signingOpen || consentRecorded || assentPrompted) return
		setAssentPrompted(true)
		setAssentOpen(true)
	}, [signingOpen, consentRecorded, assentPrompted])

	// Consent can only be recorded on the signer's turn: close the step if signing pauses.
	useEffect(() => {
		if (!waiting || !assentOpen || recordingAssent) return
		setAssentOpen(false)
		setPendingFieldId(null)
	}, [waiting, assentOpen, recordingAssent])

	function openAssent(fieldId: string | null) {
		if (waiting || consentRecorded) return
		setPendingFieldId(fieldId)
		setAssentOpen(true)
	}

	function acceptAssent() {
		if (recordingAssent) return
		setRecordingAssent(true)
		const resumeFieldId = pendingFieldId
		void recordAssent()
			.then(() => {
				api.acceptAssent(QSIGN_ASSENT_VERSION_ID)
				setAssentOpen(false)
				setPendingFieldId(null)
				// Carry on to the field the signer tapped before accepting.
				const target = resumeFieldId
					? api.fields.find(field => field.id === resumeFieldId)
					: undefined
				if (target && !target.signed) {
					setRedoing(false)
					setActiveFieldId(target.id)
				}
			})
			.catch(error => {
				toast.error(getOrpcMutationErrorMessage(error, "Could not record signing consent."))
			})
			.finally(() => {
				setRecordingAssent(false)
			})
	}

	function rotateField(fieldId: string) {
		if (!onRotateField || rotatingFieldId) return
		setRotatingFieldId(fieldId)
		void onRotateField(api.fields, fieldId)
			.catch(error => {
				toast.error(getOrpcMutationErrorMessage(error, "Could not rotate this field."))
			})
			.finally(() => {
				setRotatingFieldId(null)
			})
	}

	function openField(fieldId: string) {
		const target = api.fields.find(field => field.id === fieldId)
		if (!target || target.signed || waiting) return
		if (api.acceptedVersionId !== QSIGN_ASSENT_VERSION_ID) {
			openAssent(fieldId)
			return
		}
		setRedoing(false)
		setActiveFieldId(fieldId)
	}

	// The old mark stays until the new one is applied, so cancelling a redo changes nothing.
	function redoField(fieldId: string) {
		const target = api.fields.find(field => field.id === fieldId)
		if (!target || !target.signed || waiting || !onClearField) return
		setRedoing(true)
		setActiveFieldId(fieldId)
	}

	const shellApi = {
		...api,
		waitingForSigners: waiting,
		// Prefer the roster/attestation banner copy when ENP is waiting on parties.
		waitingNotice:
			!turnNotice && api.waitingForSigners && waitingForText ? waitingForText : undefined,
		rotateField: onRotateField ? rotateField : undefined,
		rotatingFieldId,
		turnNotice,
		redoField: onClearField ? redoField : undefined,
	}

	function runComplete() {
		setCompleting(true)
		onCompleteFailed?.(null)
		void api
			.complete()
			.catch(error => {
				const failure = describeSealFailure(error, "Could not complete signing.")
				onCompleteFailed?.(failure)
				toast.error(sealFailureText(failure))
			})
			.finally(() => {
				setCompleting(false)
			})
	}

	return (
		<>
			<QsignSealFailureNotice
				failure={sealFailure ?? null}
				className="mb-2"
				onRetry={signer.role === "enp" ? runComplete : undefined}
				retrying={completing}
			/>
			<div className={cn("flex min-h-0 flex-col", fill && "h-full min-h-0 flex-1")}>
				<CeremonyDesktopShell
					signerHeading={signerHeading}
					documentUrl={documentUrl}
					api={shellApi}
					peerFields={peerFields}
					signing={signing}
					completing={completing}
					fill={fill}
					onClose={onClose}
					onSignField={openField}
					onComplete={runComplete}
					onOpenAssent={() => openAssent(null)}
				/>
				<CeremonyMobileShell
					signerHeading={signerHeading}
					documentUrl={documentUrl}
					api={shellApi}
					peerFields={peerFields}
					signing={signing}
					completing={completing}
					fill={fill}
					onClose={onClose}
					onSignField={openField}
					onComplete={runComplete}
					onOpenAssent={() => openAssent(null)}
				/>
			</div>

			<CeremonyAssentDialog
				open={assentOpen}
				recording={recordingAssent}
				onOpenChange={open => {
					setAssentOpen(open)
					if (!open) setPendingFieldId(null)
				}}
				onAccept={acceptAssent}
			/>

			<CeremonySignatureDialog
				open={Boolean(activeField)}
				field={activeField}
				redo={redoing}
				autoFillCount={
					activeField && !redoing ? autoFillCount(api.fields, activeField.id, signer.role) : 0
				}
				signing={signing}
				onOpenChange={open => {
					if (open) return
					setActiveFieldId(null)
					setRedoing(false)
				}}
				onApply={async payload => {
					if (!activeField) return
					setSigning(true)
					try {
						if (redoing && activeField.signed) await onClearField?.(activeField.id)
						await api.signField(activeField.id, payload)
					} catch (error) {
						toast.error(getOrpcMutationErrorMessage(error, "Could not sign this field."))
						throw error
					} finally {
						setSigning(false)
					}
				}}
			/>
		</>
	)
}
