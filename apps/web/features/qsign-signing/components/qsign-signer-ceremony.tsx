"use client"

import {
	useCallback,
	useEffect,
	useMemo,
	useRef,
	useState,
	type ReactNode,
	type RefObject,
} from "react"
import { toast } from "sonner"

import {
	completeQsignSignatureRequestFromSignerFlow,
	type SigningField,
	type SigningScope,
} from "@repo/contracts"
import {
	SignaturePad,
	SignerFlow,
	type CertificateSlotArgs,
	type SignaturePadRef,
	type SigningUiDataSource,
	type SigningUiField,
} from "@repo/signing-ui"

import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { orpcClient } from "@/services/orpc/client"

import { QSIGN_ASSENT_VERSION_ID, QSIGN_ASSENT_WORDING } from "../lib/assent"
import { fieldsForCeremony, toCeremonyField, type CeremonyRole } from "../lib/ceremony-fields"
import { isQsignStepUp } from "../lib/is-step-up"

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

const POLL_MS = 3000

function clientTimezone(): string | undefined {
	try {
		return Intl.DateTimeFormat().resolvedOptions().timeZone
	} catch {
		return undefined
	}
}

function bytesToBase64(bytes: Uint8Array): string {
	let binary = ""
	const chunk = 0x8000
	for (let index = 0; index < bytes.length; index += chunk) {
		binary += String.fromCharCode(...bytes.subarray(index, index + chunk))
	}
	return btoa(binary)
}

function roleHeading(role: CeremonyRole): string {
	if (role === "enp") return "ENP"
	if (role === "witness") return "Witness"
	return "Principal"
}

function CertificateFields({ onReady }: CertificateSlotArgs) {
	const bytes = useRef<string | null>(null)
	const passphrase = useRef("")

	const publish = () => {
		if (!bytes.current || !passphrase.current) {
			onReady(null)
			return
		}
		onReady({ p12Base64: bytes.current, passphrase: passphrase.current })
	}

	return (
		<fieldset>
			<legend>ENP certificate</legend>
			<label htmlFor="qsign-certificate-file">Certificate file (.p12)</label>
			<input
				id="qsign-certificate-file"
				type="file"
				accept=".p12,application/x-pkcs12"
				onChange={event => {
					const file = event.target.files?.[0]
					if (!file) {
						bytes.current = null
						publish()
						return
					}
					void file.arrayBuffer().then(buffer => {
						bytes.current = bytesToBase64(new Uint8Array(buffer))
						publish()
					})
				}}
			/>
			<label htmlFor="qsign-certificate-passphrase">Certificate passphrase</label>
			<input
				id="qsign-certificate-passphrase"
				type="password"
				name="qsign-certificate-passphrase"
				autoComplete="new-password"
				onChange={event => {
					passphrase.current = event.target.value
					publish()
				}}
			/>
		</fieldset>
	)
}

export function QsignSignerCeremony({
	scope,
	signer,
	fieldOwnerId,
	otherSignersPending = false,
	onPoll,
	onCompleted,
	onClose,
}: {
	scope: SigningScope
	signer: QsignCeremonySigner
	fieldOwnerId: string
	otherSignersPending?: boolean
	onPoll?: () => void
	onCompleted?: () => void
	onClose?: () => void
}) {
	const scopeRef = useRef(scope)
	useEffect(() => {
		scopeRef.current = scope
	}, [scope])
	const client = orpcClient as CeremonyClient
	const padRef = useRef<SignaturePadRef>(null)
	const [fields, setFields] = useState<SigningUiField[]>([])
	const [documentUrl, setDocumentUrl] = useState<string | null>(null)
	const [certificateReset, setCertificateReset] = useState(0)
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
				return fieldsForCeremony(rows, { fieldOwnerId, role: signer.role }).map(toCeremonyField)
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
				return signing.completeSigning({
					scope: scopeRef.current,
					...body,
					clientTimezone: clientTimezone(),
				})
			},
		}
	}, [client, fieldOwnerId, signer.role])

	useEffect(() => {
		let cancelled = false
		void (async () => {
			try {
				const [document, listed] = await Promise.all([
					dataSource.loadDocument(""),
					dataSource.listFields(""),
				])
				if (cancelled) return
				setDocumentUrl(document.url)
				setFields(listed)
			} catch (error) {
				if (!cancelled) toast.error(getOrpcMutationErrorMessage(error, "Could not open signing."))
			}
		})()
		return () => {
			cancelled = true
		}
	}, [dataSource])

	const stepUpSlot = useCallback(() => {
		return new Promise<string | null>(resolve => {
			setCode("")
			setStepUp({ resolve })
		})
	}, [])

	const certificateSlot = useCallback(
		(args: CertificateSlotArgs) => <CertificateFields key={certificateReset} {...args} />,
		[certificateReset]
	)

	const documentId =
		scope.kind === "quicksign" ? scope.quicksignProjectId : scope.documentFileObjectId

	return (
		<section aria-label={`${signer.name} signing`}>
			<SignerFlow
				documentId={documentId}
				dataSource={dataSource}
				signer={signer}
				fields={fields}
				otherSignersPending={otherSignersPending}
				stepUpSlot={stepUpSlot}
				isStepUp={isQsignStepUp}
				certificateSlot={signer.role === "enp" ? certificateSlot : undefined}
				onCompleted={() => onCompleted?.()}
			>
				{api => (
					<CeremonyBody
						api={api}
						signer={signer}
						documentUrl={documentUrl}
						padRef={padRef}
						onClose={onClose}
						onCertificateSpent={() => setCertificateReset(current => current + 1)}
					/>
				)}
			</SignerFlow>
			{stepUp ? (
				<div role="dialog" aria-labelledby="qsign-step-up-title">
					<h2 id="qsign-step-up-title">Email code</h2>
					<label htmlFor="qsign-email-code">Email code</label>
					<input
						id="qsign-email-code"
						value={code}
						autoComplete="one-time-code"
						onChange={event => setCode(event.target.value)}
					/>
					<button
						type="button"
						onClick={() => {
							const resolve = stepUp.resolve
							setStepUp(null)
							resolve(code.trim() || null)
						}}
					>
						Submit code
					</button>
					<button
						type="button"
						onClick={() => {
							const resolve = stepUp.resolve
							setStepUp(null)
							resolve(null)
						}}
					>
						Cancel
					</button>
				</div>
			) : null}
		</section>
	)
}

function CeremonyBody({
	api,
	signer,
	documentUrl,
	padRef,
	onClose,
	onCertificateSpent,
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
		renderCertificate: (args: CertificateSlotArgs) => ReactNode
	}
	signer: QsignCeremonySigner
	documentUrl: string | null
	padRef: RefObject<SignaturePadRef | null>
	onClose?: () => void
	onCertificateSpent: () => void
}) {
	return (
		<>
			<h2>
				{roleHeading(signer.role)}: {signer.name}
			</h2>
			{api.waitingForSigners ? <p role="status">Waiting for signers</p> : null}
			{documentUrl ? <a href={documentUrl}>Review document</a> : null}
			<ul>
				{api.fields.map(field => (
					<li key={field.id}>
						<span>{field.label}</span>
						{field.signed ? (
							<span>Signed</span>
						) : (
							<button
								type="button"
								disabled={api.waitingForSigners}
								onClick={() => {
									const pad = padRef.current
									const type = pad?.getSignatureType()
									if (!type) return
									const value =
										type === "typed"
											? (pad?.getSignatureText() ?? "")
											: (pad?.getSignatureData() ?? "")
									if (!value.trim()) return
									void api
										.signField(field.id, {
											dataUrl: value,
											type,
											clientTimezone: clientTimezone(),
										})
										.catch(error => {
											toast.error(getOrpcMutationErrorMessage(error, "Could not sign this field."))
										})
								}}
							>
								Sign {field.label}
							</button>
						)}
					</li>
				))}
			</ul>
			<fieldset disabled={api.waitingForSigners}>
				<SignaturePad ref={padRef} />
			</fieldset>
			<label>
				<input
					type="checkbox"
					checked={api.acceptedVersionId === QSIGN_ASSENT_VERSION_ID}
					onChange={event => {
						api.acceptAssent(event.target.checked ? QSIGN_ASSENT_VERSION_ID : "")
					}}
				/>
				{QSIGN_ASSENT_WORDING}
			</label>
			<p>Assent version {QSIGN_ASSENT_VERSION_ID}</p>
			{signer.role === "enp" ? api.renderCertificate({ onReady: () => undefined }) : null}
			<button
				type="button"
				disabled={api.waitingForSigners || api.acceptedVersionId !== QSIGN_ASSENT_VERSION_ID}
				onClick={() => {
					void api
						.complete()
						.catch(error => {
							toast.error(getOrpcMutationErrorMessage(error, "Could not complete signing."))
						})
						.finally(onCertificateSpent)
				}}
			>
				Complete signature
			</button>
			{onClose ? (
				<button type="button" onClick={onClose}>
					Close signing
				</button>
			) : null}
		</>
	)
}
