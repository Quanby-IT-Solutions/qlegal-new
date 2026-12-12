"use client"

import type * as React from "react"
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react"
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
import {
	readStoredQsignAssent,
	signingScopeStorageKey,
	writeStoredQsignAssent,
} from "../lib/assent-session"
import { rawPdfBlocked, type QsignBackdropFailure } from "../lib/backdrop-failure"
import {
	autoFillCount,
	ceremonyRoleMayRotate,
	fieldsForCeremony,
	peerFieldsForCeremony,
	toCeremonyFields,
	type CeremonyRole,
} from "../lib/ceremony-fields"
import { isQsignNotaryNotPresent, isQsignStepUp } from "../lib/is-step-up"
import { ceremonyPlacementKey, placementFrozen } from "../lib/placement-sync"
import { signedAppearanceOverlays } from "../lib/preview-overlays"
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
import { AnchoredFieldCard } from "./anchored-field-card"
import { CeremonySignatureDialog } from "./ceremony-signature-dialog"
import { CeremonyDesktopShell, CeremonyMobileShell } from "./ceremony-signing-shell"
import {
	QsignBackdropFailureNotice,
	QsignDocumentUnavailable,
} from "./qsign-backdrop-failure-notice"
import { QsignDocumentPreviewDialog } from "./qsign-document-preview-dialog"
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

/**
 * A step that has to pass before the signature dialog opens for a field, shown as a card
 * pinned to that field on the PDF. IEN uses it for the ENP's notarial certification: the
 * server refuses ENP ink on a meeting document until that attestation is recorded.
 */
export type CeremonyBeforeSign = {
	/** True while the step is still owed. False lets taps go straight to the signature dialog. */
	required: boolean
	/**
	 * The signing terms (assent) are asked in the same card instead of the rail checkbox
	 * (IEN ENP). Field taps work before assent; the card records it first.
	 */
	includeAssent?: boolean
	/** Accessible name of the pinned card. */
	title: string
	render: (args: {
		/** The field that was tapped, e.g. "Notary — Signature". */
		fieldLabel: string
		/** The signing terms still need accepting in this card. */
		needsAssent: boolean
		/** Records the signing terms (audit row first), then marks them accepted on screen. */
		acceptAssent: () => Promise<void>
		/** Call once the step is recorded: the signature dialog then opens for that field. */
		onConfirmed: () => void
		onCancel: () => void
	}) => React.ReactNode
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
	/** Text of the rail's onClose button (default "Return to session"). */
	closeLabel?: string
	className?: string
	/** Fill the dialog body height. */
	fill?: boolean
	/** Optional per-field step before signing (IEN ENP notarial certification). */
	beforeSign?: CeremonyBeforeSign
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
	closeLabel,
	className,
	fill = false,
	beforeSign,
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

	/** The field set last shown, keyed by id and geometry, for the placement refresh below. */
	const placementKeyRef = useRef<string | null>(null)
	const [placementSettled, setPlacementSettled] = useState(false)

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
				placementKeyRef.current = ceremonyPlacementKey(rows)
				if (placementFrozen(rows)) setPlacementSettled(true)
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

	// Placement can still change until the first mark (QUA-786): the ENP may
	// drag a field onto another page while this tab is open. Ride the same
	// 3-second beat as the roster poll and re-read the fields only while
	// nothing is signed; a re-placed set (new page, new spot, new ids) replaces
	// what this tab shows. Once any field is signed placement is frozen, so the
	// refresh stops and SignerFlow's own state is left alone.
	useEffect(() => {
		if (!onPoll || placementSettled || accessWithdrawn) return
		let cancelled = false
		let inFlight = false
		const id = window.setInterval(() => {
			if (inFlight) return
			if (typeof document !== "undefined" && document.visibilityState === "hidden") return
			inFlight = true
			void client.qsignSigning
				.listSigningFields(scopeRef.current)
				.then(rows => {
					if (cancelled) return
					if (placementFrozen(rows)) {
						setPlacementSettled(true)
						return
					}
					const key = ceremonyPlacementKey(rows)
					if (placementKeyRef.current === null) {
						placementKeyRef.current = key
						return
					}
					if (key === placementKeyRef.current) return
					placementKeyRef.current = key
					setFields(
						toCeremonyFields(
							fieldsForCeremony(rows, { fieldOwnerId, role: signer.role }),
							signer.name
						)
					)
					showPeerFields(rows)
				})
				.catch(() => {
					// Keep what is on screen; the next beat tries again.
				})
				.finally(() => {
					inFlight = false
				})
		}, POLL_MS)
		return () => {
			cancelled = true
			window.clearInterval(id)
		}
	}, [
		accessWithdrawn,
		client,
		fieldOwnerId,
		onPoll,
		placementSettled,
		showPeerFields,
		signer.name,
		signer.role,
	])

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
								recordAssent={async () => {
									await client.qsignSigning.acceptSigningAssent({
										scope: scopeRef.current,
										assentVersionId: QSIGN_ASSENT_VERSION_ID,
										clientTimezone: clientTimezone(),
									})
									writeStoredQsignAssent(
										signingScopeStorageKey(scopeRef.current),
										QSIGN_ASSENT_VERSION_ID
									)
								}}
								initialAcceptedVersionId={readStoredQsignAssent(
									signingScopeStorageKey(scope)
								)}
								signer={signer}
								sealFailure={sealFailure}
								documentUrl={documentUrl}
								peerFields={peerFields}
								fill={fill}
								onClose={onClose}
								closeLabel={closeLabel}
								onCompleteFailed={setSealFailure}
								beforeSign={readOnly ? undefined : beforeSign}
								onClearField={readOnly ? undefined : clearField}
								onRotateField={
									readOnly || !ceremonyRoleMayRotate(signer.role) ? undefined : rotateField
								}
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

/**
 * While a before-sign card (the ENP's terms/certification sheet) is open, the dialog's own
 * close requests (Escape, the close button) close that card instead of the dialog, so the
 * host's "leave signing?" prompt is not raised on top of it.
 */
const CeremonySheetGuardContext = createContext<React.MutableRefObject<(() => void) | null> | null>(
	null
)

export function QsignCeremonyDialog({
	open,
	onOpenChange,
	title,
	description,
	headerExtra,
	body,
	...rest
}: CeremonyProps & {
	open: boolean
	onOpenChange: (open: boolean) => void
	title?: string
	description?: React.ReactNode
	/** Optional strip under the description (IEN: the ENP's step guide). */
	headerExtra?: React.ReactNode
	/** Replaces the ceremony while a step must come first (IEN: the ENP's presence check). */
	body?: React.ReactNode
}) {
	const closeSheetRef = useRef<(() => void) | null>(null)
	return (
		<Dialog
			open={open}
			onOpenChange={(next, details) => {
				const closeSheet = closeSheetRef.current
				if (!next && closeSheet) {
					details?.cancel()
					closeSheet()
					return
				}
				onOpenChange(next)
			}}
		>
			<DialogContent className="flex h-[100dvh] w-screen max-w-none flex-col gap-3 overflow-hidden rounded-none p-3 sm:h-[min(94dvh,1000px)] sm:w-[min(97vw,1280px)] sm:max-w-none sm:rounded-xl sm:p-4">
				<DialogHeader className="pr-8">
					<DialogTitle>{title ?? ceremonyDialogTitle(rest.signer.role)}</DialogTitle>
					<DialogDescription>
						{description ??
							"Review the document, accept the terms, apply your signature, then complete."}
					</DialogDescription>
					{headerExtra}
				</DialogHeader>
				{open && body ? (
					<div className="min-h-0 flex-1 overflow-y-auto">{body}</div>
				) : open ? (
					<CeremonySheetGuardContext.Provider value={closeSheetRef}>
						<QsignSignerCeremony
							{...rest}
							fill
							onClose={() => onOpenChange(false)}
							onCompleted={() => {
								// Report completion first so a host that confirms on close knows it finished.
								rest.onCompleted?.()
								onOpenChange(false)
							}}
						/>
					</CeremonySheetGuardContext.Provider>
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
	closeLabel,
	sealFailure,
	onCompleteFailed,
	onClearField,
	onRotateField,
	turnNotice,
	waitingForText,
	recordAssent,
	beforeSign,
	initialAcceptedVersionId,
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
	closeLabel?: string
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
	beforeSign?: CeremonyBeforeSign
	/** Restored from sessionStorage after refresh when assent was already accepted. */
	initialAcceptedVersionId?: string | null
}) {
	const [activeFieldId, setActiveFieldId] = useState<string | null>(null)
	// Set while the open dialog replaces the mark on one signed field (per-field redo).
	const [redoing, setRedoing] = useState(false)
	const [signing, setSigning] = useState(false)
	const [completing, setCompleting] = useState(false)
	const [rotatingFieldId, setRotatingFieldId] = useState<string | null>(null)
	// The optional read-only look at the signed document. Nothing waits on it.
	const [previewOpen, setPreviewOpen] = useState(false)
	// The field whose before-sign step (ENP notarial certification) is showing, pinned to it.
	const [gate, setGate] = useState<{ fieldId: string; redo: boolean } | null>(null)
	// Previous / Next / Next field move this cursor; the PDF scrolls to it and highlights it.
	const [focusedFieldId, setFocusedFieldId] = useState<string | null>(null)
	// Focusing the field that is already current clears it for a frame so the viewer scrolls
	// back to it (the viewer scrolls on change).
	const focusField = useCallback((fieldId: string) => {
		setFocusedFieldId(current => {
			if (current !== fieldId) return fieldId
			requestAnimationFrame(() => setFocusedFieldId(fieldId))
			return null
		})
	}, [])
	const layoutRef = useRef<HTMLDivElement>(null)
	const assentInGate = Boolean(beforeSign?.includeAssent)
	const assentAccepted = api.acceptedVersionId === QSIGN_ASSENT_VERSION_ID
	const gateNeeded = Boolean(
		beforeSign && (beforeSign.required || (assentInGate && !assentAccepted))
	)

	// Refresh: restore local assent so Complete is not stuck, and re-hit accept so the
	// server can persist a missing notarial attestation row (lobby/sessionStorage race).
	const hydratedAssentRef = useRef(false)
	useEffect(() => {
		if (hydratedAssentRef.current) return
		if (!initialAcceptedVersionId || initialAcceptedVersionId !== QSIGN_ASSENT_VERSION_ID) return
		hydratedAssentRef.current = true
		api.acceptAssent(QSIGN_ASSENT_VERSION_ID)
		void recordAssent().catch(() => {
			/* Keep local restore; the next Sign/Complete still enforces server gates. */
		})
	}, [api, initialAcceptedVersionId, recordAssent])

	const activeField = api.fields.find(field => field.id === activeFieldId) ?? null
	const waiting = api.waitingForSigners || Boolean(turnNotice)
	const signerHeading = `${roleHeading(signer.role)}: ${signer.name}`

	// Inside QsignCeremonyDialog: while the card is open, a dialog close request closes the card.
	const sheetGuard = useContext(CeremonySheetGuardContext)
	const gateOpen = gate !== null
	useEffect(() => {
		if (!sheetGuard || !gateOpen) return
		sheetGuard.current = () => setGate(null)
		return () => {
			sheetGuard.current = null
		}
	}, [gateOpen, sheetGuard])

	// Parties became pending again: drop a pinned before-sign card too.
	useEffect(() => {
		if (!waiting || !gate) return
		setGate(null)
	}, [waiting, gate])

	// The step stopped being owed while its card was open (server state loaded, e.g. the ENP
	// already certified this session): carry on to the field.
	useEffect(() => {
		if (!gate || gateNeeded) return
		setGate(null)
		setRedoing(gate.redo)
		setActiveFieldId(gate.fieldId)
	}, [gate, gateNeeded])

	// Close an open mark dialog if parties/attestation become pending mid-apply.
	useEffect(() => {
		if (!waiting || !activeFieldId) return
		setActiveFieldId(null)
		setRedoing(false)
	}, [waiting, activeFieldId])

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
		if (!target || target.signed || waiting || (!assentAccepted && !assentInGate)) return
		setFocusedFieldId(fieldId)
		if (gateNeeded) {
			setGate({ fieldId, redo: false })
			return
		}
		setRedoing(false)
		setActiveFieldId(fieldId)
	}

	// The old mark stays until the new one is applied, so cancelling a redo changes nothing.
	function redoField(fieldId: string) {
		const target = api.fields.find(field => field.id === fieldId)
		if (!target || !target.signed || waiting || !onClearField) return
		setFocusedFieldId(fieldId)
		if (gateNeeded) {
			setGate({ fieldId, redo: true })
			return
		}
		setRedoing(true)
		setActiveFieldId(fieldId)
	}

	const gateField = gate ? (api.fields.find(field => field.id === gate.fieldId) ?? null) : null

	const shellApi = {
		...api,
		waitingForSigners: waiting,
		// Prefer the roster/attestation banner copy when ENP is waiting on parties.
		waitingNotice:
			!turnNotice && api.waitingForSigners && waitingForText ? waitingForText : undefined,
		rotateField: onRotateField ? rotateField : undefined,
		previewDocument: documentUrl ? () => setPreviewOpen(true) : undefined,
		rotatingFieldId,
		turnNotice,
		redoField: onClearField ? redoField : undefined,
		assentInGate,
		focusedFieldId,
		focusField,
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
			<div
				ref={layoutRef}
				className={cn("relative flex min-h-0 flex-col", fill && "h-full min-h-0 flex-1")}
			>
				<CeremonyDesktopShell
					signerHeading={signerHeading}
					documentUrl={documentUrl}
					api={shellApi}
					peerFields={peerFields}
					signing={signing}
					completing={completing}
					fill={fill}
					onClose={onClose}
					closeLabel={closeLabel}
					onSignField={openField}
					onComplete={runComplete}
					onRecordAssent={recordAssent}
					highlightFieldId={gate?.fieldId ?? activeFieldId ?? focusedFieldId ?? undefined}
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
					closeLabel={closeLabel}
					onSignField={openField}
					onComplete={runComplete}
					onRecordAssent={recordAssent}
					highlightFieldId={gate?.fieldId ?? activeFieldId ?? focusedFieldId ?? undefined}
				/>
				{gate && gateField && beforeSign ? (
					<AnchoredFieldCard
						containerRef={layoutRef}
						fieldId={gate.fieldId}
						fixedSheet={fill}
						labelledBy="ceremony-before-sign-title"
						onEscape={() => setGate(null)}
					>
						<p id="ceremony-before-sign-title" className="sr-only">
							{beforeSign.title}
						</p>
						{beforeSign.render({
							fieldLabel: gateField.label,
							needsAssent: assentInGate && !assentAccepted,
							acceptAssent: async () => {
								await recordAssent()
								api.acceptAssent(QSIGN_ASSENT_VERSION_ID)
							},
							onCancel: () => setGate(null),
							onConfirmed: () => {
								const next = gate
								setGate(null)
								setRedoing(next.redo)
								setActiveFieldId(next.fieldId)
							},
						})}
					</AnchoredFieldCard>
				) : null}
			</div>

			<QsignDocumentPreviewDialog
				open={previewOpen}
				onOpenChange={setPreviewOpen}
				title="Preview: signed document"
				description={
					signer.role === "enp"
						? "How the document looks with the principals' completed signatures and your signatures applied so far. Nothing is sealed until you complete, and you can complete without opening this."
						: "How the document looks with the signatures applied so far. Other parties' signatures appear once they finish. You can complete without opening this."
				}
				documentUrl={documentUrl}
				fields={previewOpen ? signedAppearanceOverlays(api.fields, peerFields) : []}
			/>
			<CeremonySignatureDialog
				open={Boolean(activeField)}
				field={activeField}
				signerName={signer.name}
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
