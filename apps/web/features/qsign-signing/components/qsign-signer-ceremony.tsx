"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { toast } from "sonner"

import {
	completeQsignSignatureRequestFromSignerFlow,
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

import {
	fieldsForCeremony,
	peerSignedFieldsForCeremony,
	toCeremonyFields,
	type CeremonyRole,
} from "../lib/ceremony-fields"
import { isQsignStepUp } from "../lib/is-step-up"
import {
	frameSkipsFromCompleteResult,
	loadQsignNotarialBackdrop,
	type QsignNotarialBackdrop,
} from "../lib/signing-ui-data-source"
import { CeremonySignatureDialog } from "./ceremony-signature-dialog"
import { CeremonyDesktopShell, CeremonyMobileShell } from "./ceremony-signing-shell"
import { QsignFrameSkipNotice } from "./qsign-frame-skip-notice"

type CeremonyClient = {
	qsignSigning: {
		getSigningDocument: (scope: SigningScope) => Promise<{ url: string }>
		listSigningFields: (scope: SigningScope) => Promise<SigningField[]>
		signSigningField: (input: {
			scope: SigningScope
			fieldId: string
			signatureType: "drawn" | "typed" | "uploaded" | "default"
			signatureValue: string
			clientTimezone?: string
		}) => Promise<unknown>
		rotateSigningField: (input: {
			scope: SigningScope
			fieldId: string
			rotation: 0 | 90 | 180 | 270
		}) => Promise<SigningField>
		signAllSigningFields: (input: {
			scope: SigningScope
			signatureType: "drawn" | "typed" | "uploaded" | "default"
			signatureValue: string
			assentVersionId: string
			mfaCode?: string
			clientTimezone?: string
		}) => Promise<unknown>
		declineSigning: (input: { scope: SigningScope; reason: string }) => Promise<unknown>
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
	 * The roster says it is not this signer's turn. Hides "Sign all my fields" and every per-field
	 * Sign button, and shows the waiting banner.
	 */
	notYourTurn?: boolean
	/** Banner copy from the signing-turn helper: "Waiting for Maria Santos to sign." */
	waitingForText?: string | null
	onPoll?: () => void
	onCompleted?: () => void
	onClose?: () => void
	className?: string
	/** Fill the dialog body height. */
	fill?: boolean
}

const POLL_MS = 3000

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
	const [documentUrl, setDocumentUrl] = useState<string | null>(null)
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

	const dataSource = useMemo<SigningUiDataSource>(() => {
		const signing = client.qsignSigning
		return {
			loadDocument: async () => {
				const document = await signing.getSigningDocument(scopeRef.current)
				return { url: document.url }
			},
			listFields: async () => {
				const rows = await signing.listSigningFields(scopeRef.current)
				return toCeremonyFields(
					fieldsForCeremony(rows, { fieldOwnerId, role: signer.role }),
					signer.name
				)
			},
			saveField: async () => {
				throw new Error("This screen signs fields. It does not place them.")
			},
			signField: async (_documentId, fieldId, signature) => {
				await signing.signSigningField({
					scope: scopeRef.current,
					fieldId,
					signatureType: signature.type,
					signatureValue: signature.dataUrl,
					clientTimezone: signature.clientTimezone,
				})
			},
			decline: async ({ reason }) => {
				await signing.declineSigning({ scope: scopeRef.current, reason })
			},
			submit: async (_documentId, input) => {
				const body = completeQsignSignatureRequestFromSignerFlow(input ?? {})
				const result = await signing.completeSigning({
					scope: scopeRef.current,
					...body,
					clientTimezone: clientTimezone(),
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
	}, [client, fieldOwnerId, signer.name, signer.role])

	useEffect(() => {
		let cancelled = false
		void (async () => {
			try {
				// Backdrop first: provisions the locked notary certificate field and
				// includes the fixed certificate page so ceremony matches plotting.
				const [document, loadedBackdrop] = await Promise.all([
					dataSource.loadDocument(""),
					loadQsignNotarialBackdrop(scopeRef.current),
				])
				if (cancelled) {
					loadedBackdrop?.release()
					return
				}
				backdropRef.current?.release()
				backdropRef.current = loadedBackdrop
				const rows = await client.qsignSigning.listSigningFields(scopeRef.current)
				if (cancelled) return
				const owner = { fieldOwnerId, role: signer.role }
				setDocumentUrl(loadedBackdrop?.url ?? document.url)
				setFrameSkips(loadedBackdrop?.frameSkips ?? [])
				setFields(toCeremonyFields(fieldsForCeremony(rows, owner), signer.name))
				// Earlier signers' ink, drawn read-only. The server already limits
				// who sees whose rows; the ENP receives everyone's.
				setPeerFields(toCeremonyFields(peerSignedFieldsForCeremony(rows, owner)))
			} catch (error) {
				if (!cancelled) toast.error(getOrpcMutationErrorMessage(error, "Could not open signing."))
			}
		})()
		return () => {
			cancelled = true
		}
	}, [client, dataSource, fieldOwnerId, signer.name, signer.role])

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

	// QUA-620: one mark, one assent and (when asked) one email code for the batch.
	const signAllFields = useCallback(
		async (
			payload: {
				dataUrl: string
				type: "drawn" | "typed" | "uploaded" | "default"
				clientTimezone?: string
			},
			assentVersionId: string
		) => {
			const send = (mfaCode?: string) =>
				client.qsignSigning.signAllSigningFields({
					scope: scopeRef.current,
					signatureType: payload.type,
					signatureValue: payload.dataUrl,
					assentVersionId,
					clientTimezone: payload.clientTimezone ?? clientTimezone(),
					...(mfaCode ? { mfaCode } : {}),
				})
			try {
				await send()
			} catch (error) {
				if (!isQsignStepUp(error)) throw error
				const mfaCode = await stepUpSlot()
				if (!mfaCode) throw error
				await send(mfaCode)
			}
			const rows = await client.qsignSigning.listSigningFields(scopeRef.current)
			setFields(
				toCeremonyFields(fieldsForCeremony(rows, { fieldOwnerId, role: signer.role }), signer.name)
			)
		},
		[client, fieldOwnerId, signer.name, signer.role, stepUpSlot]
	)

	// AD4: the signer turns their own mark. `current` is what the screen shows
	// right now (SignerFlow's copy, with any mark signed a moment ago), so the
	// new rotation lands on it rather than on a stale list.
	const rotateField = useCallback(
		async (current: readonly SigningUiField[], fieldId: string) => {
			const target = current.find(field => field.id === fieldId)
			if (!target) return
			const saved = await client.qsignSigning.rotateSigningField({
				scope: scopeRef.current,
				fieldId,
				rotation: nextRotation(target.rotation),
			})
			setFields(
				current.map(field =>
					field.id === fieldId ? { ...field, rotation: saved.rotation } : field
				)
			)
		},
		[client]
	)

	const documentId =
		scope.kind === "quicksign" ? scope.quicksignProjectId : scope.documentFileObjectId

	return (
		<section
			aria-label={`${signer.name} signing`}
			className={cn(fill && "flex h-full min-h-0 flex-1 flex-col", className)}
		>
			{signer.role === "enp" ? <QsignFrameSkipNotice skips={frameSkips} className="mb-2" /> : null}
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
						signer={signer}
						documentUrl={documentUrl}
						peerFields={peerFields}
						fill={fill}
						onClose={onClose}
						onSignAll={notYourTurn ? undefined : signAllFields}
						onRotateField={notYourTurn ? undefined : rotateField}
						turnNotice={notYourTurn ? (waitingForText ?? NOT_YOUR_TURN_FALLBACK) : undefined}
					/>
				)}
			</SignerFlow>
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
						Review the document, apply your signature, accept the terms, then complete.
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
	onSignAll,
	onRotateField,
	turnNotice,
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
	onSignAll?: (
		payload: {
			dataUrl: string
			type: "drawn" | "typed" | "uploaded" | "default"
			clientTimezone?: string
		},
		assentVersionId: string
	) => Promise<void>
	/** AD4: persist the next 90° step for one of the signer's own fields. */
	onRotateField?: (current: readonly SigningUiField[], fieldId: string) => Promise<void>
	/** Not this signer's turn: no Sign buttons, this copy instead. */
	turnNotice?: string
}) {
	const [signAllMode, setSignAllMode] = useState<"idle" | "reviewing" | "marking">("idle")
	const [activeFieldId, setActiveFieldId] = useState<string | null>(null)
	const [signing, setSigning] = useState(false)
	const [completing, setCompleting] = useState(false)
	const [rotatingFieldId, setRotatingFieldId] = useState<string | null>(null)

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

	const activeField = api.fields.find(field => field.id === activeFieldId) ?? null
	const unsignedCount = api.fields.filter(field => !field.signed).length
	// A batch that has nothing left to sign (signed one by one, or by a retry) closes itself.
	const signAllActive = signAllMode !== "idle" && unsignedCount >= 2
	const shellApi = {
		...api,
		waitingForSigners: api.waitingForSigners || Boolean(turnNotice),
		turnNotice,
		signAll: onSignAll
			? {
					count: unsignedCount,
					reviewing: signAllActive,
					start: () => setSignAllMode("reviewing"),
					cancel: () => setSignAllMode("idle"),
					confirm: () => setSignAllMode("marking"),
				}
			: undefined,
		rotateField: onRotateField ? rotateField : undefined,
		rotatingFieldId,
	}
	const signerHeading = `${roleHeading(signer.role)}: ${signer.name}`

	function openField(fieldId: string) {
		const target = api.fields.find(field => field.id === fieldId)
		if (!target || target.signed || shellApi.waitingForSigners) return
		setActiveFieldId(fieldId)
	}

	function runComplete() {
		setCompleting(true)
		void api
			.complete()
			.catch(error => {
				toast.error(getOrpcMutationErrorMessage(error, "Could not complete signing."))
			})
			.finally(() => {
				setCompleting(false)
			})
	}

	return (
		<>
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
				/>
			</div>

			<CeremonySignatureDialog
				open={Boolean(activeField) || (signAllActive && signAllMode === "marking")}
				field={activeField}
				batchCount={
					signAllActive && signAllMode === "marking" && !activeField ? unsignedCount : undefined
				}
				signing={signing}
				onOpenChange={open => {
					if (open) return
					setActiveFieldId(null)
					setSignAllMode(current => (current === "marking" ? "reviewing" : current))
				}}
				onApply={async payload => {
					if (!activeField && signAllMode === "marking" && onSignAll) {
						setSigning(true)
						try {
							await onSignAll(payload, api.acceptedVersionId ?? "")
							setSignAllMode("idle")
						} catch (error) {
							if (!isQsignStepUp(error)) {
								toast.error(getOrpcMutationErrorMessage(error, "Could not sign your fields."))
							}
							throw error
						} finally {
							setSigning(false)
						}
						return
					}
					if (!activeField) return
					setSigning(true)
					try {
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
