"use client"

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react"

import {
	Button,
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
	Label,
} from "./placement/ui.js"
import type { SigningUiDataSource, SigningUiField, SigningUiSubmitInput } from "./types.js"

export type SignerRole = "principal" | "witness" | "enp"

export type SignerIdentity = {
	id: string
	name: string
	role: SignerRole
}

export type FieldSignedEvent = {
	documentId: string
	fieldId: string
	signerId: string
}

export type DeclinedEvent = {
	documentId: string
	signerId: string
	reason: string
}

export type CompletedEvent = {
	documentId: string
	signerId: string
	assentVersionId: string | null
}

export type CertificateCredential = {
	p12Base64: string
	passphrase: string
}

export type SignerFlowApi = {
	signField: (
		fieldId: string,
		signature: {
			dataUrl: string
			type: "drawn" | "typed" | "uploaded" | "default"
			clientTimezone?: string
		}
	) => Promise<void>
	decline: (reason: string) => Promise<void>
	complete: (input?: Omit<SigningUiSubmitInput, "assentVersionId">) => Promise<unknown>
	acceptedVersionId: string | null
	acceptAssent: (versionId: string) => void
	waitingForSigners: boolean
	/** Fields after a signature lands. Hosts that render `children` read this. */
	fields: SigningUiField[]
	/**
	 * The host keystore, already bound to this flow. Qsign renders it once,
	 * in place of its own certificate step.
	 */
	renderCertificate: (args: CertificateSlotArgs) => ReactNode
}

export type CertificateSlotArgs = {
	onReady: (credential: CertificateCredential | null) => void
	refusal?: string | null
	resetToken?: number
}

export type SignerFlowProps = {
	documentId: string
	dataSource: SigningUiDataSource
	signer: SignerIdentity
	fields: SigningUiField[]
	/**
	 * Adapter report for `NOTARY_SIGNS_LAST`. While true, an ENP's fields
	 * cannot be signed.
	 */
	otherSignersPending?: boolean
	/** Host wording. Calls back with the accepted version id. */
	assentSlot?: (args: {
		accept: (versionId: string) => void
		acceptedVersionId: string | null
	}) => ReactNode
	/** Host MFA. No auth library lives in this package. Return null to cancel. */
	stepUpSlot?: (args: { message?: string }) => Promise<string | null>
	isStepUp?: (error: unknown) => boolean
	/** Host keystore. Qsign mounts the FEAT-024 certificate step here. */
	certificateSlot?: (args: CertificateSlotArgs) => ReactNode
	onFieldSigned?: (event: FieldSignedEvent) => void
	onDeclined?: (event: DeclinedEvent) => void
	onCompleted?: (event: CompletedEvent) => void
	/** Qsign renders its own sign page. Omit this for the embeddable surface. */
	children?: (api: SignerFlowApi) => ReactNode
}

const TYPED_MARK = "data:image/png;base64,QQ=="

function signerRoleLabel(role: SignerRole): string {
	if (role === "enp") return "ENP"
	if (role === "witness") return "Witness"
	return "Principal"
}

export function SignerFlow({
	documentId,
	dataSource,
	signer,
	fields,
	otherSignersPending = false,
	assentSlot,
	stepUpSlot,
	isStepUp,
	certificateSlot,
	onFieldSigned,
	onDeclined,
	onCompleted,
	children,
}: SignerFlowProps) {
	const [acceptedVersionId, setAcceptedVersionId] = useState<string | null>(null)
	const [credential, setCredential] = useState<CertificateCredential | null>(null)
	const hostReady = useRef<(credential: CertificateCredential | null) => void>(() => {})
	const acceptCredential = useCallback((next: CertificateCredential | null) => {
		setCredential(next)
		hostReady.current(next)
	}, [])
	const renderCertificate = useCallback(
		(args: CertificateSlotArgs) => {
			hostReady.current = args.onReady
			return certificateSlot?.({ ...args, onReady: acceptCredential }) ?? null
		},
		[acceptCredential, certificateSlot]
	)
	const [declineOpen, setDeclineOpen] = useState(false)
	const [reason, setReason] = useState("")
	const [localFields, setLocalFields] = useState(fields)
	useEffect(() => {
		setLocalFields(fields)
	}, [fields])
	const waitingForSigners = signer.role === "enp" && otherSignersPending

	const signField: SignerFlowApi["signField"] = async (fieldId, signature) => {
		if (waitingForSigners) return
		await dataSource.signField(documentId, fieldId, signature)
		setLocalFields(current =>
			current.map(field =>
				field.id === fieldId ? { ...field, signed: true, signatureValue: signature.dataUrl } : field
			)
		)
		onFieldSigned?.({ documentId, fieldId, signerId: signer.id })
	}

	const decline: SignerFlowApi["decline"] = async nextReason => {
		if (!dataSource.decline) throw new Error("SigningUiDataSource.decline is required to decline")
		await dataSource.decline({ documentId, reason: nextReason })
		onDeclined?.({ documentId, signerId: signer.id, reason: nextReason })
	}

	const complete: SignerFlowApi["complete"] = async input => {
		const send = (mfaCode?: string) =>
			dataSource.submit(documentId, {
				...(credential
					? { p12Base64: credential.p12Base64, passphrase: credential.passphrase }
					: {}),
				...input,
				...(mfaCode ? { mfaCode } : {}),
				...(acceptedVersionId ? { assentVersionId: acceptedVersionId } : {}),
			})
		try {
			try {
				const result = await send(input?.mfaCode)
				onCompleted?.({ documentId, signerId: signer.id, assentVersionId: acceptedVersionId })
				return result
			} catch (error) {
				if (!isStepUp?.(error) || !stepUpSlot) throw error
				const code = await stepUpSlot({
					message: error instanceof Error ? error.message : undefined,
				})
				if (!code) throw error
				const result = await send(code)
				onCompleted?.({ documentId, signerId: signer.id, assentVersionId: acceptedVersionId })
				return result
			}
		} finally {
			setCredential(null)
			hostReady.current(null)
		}
	}

	const api: SignerFlowApi = {
		signField,
		decline,
		complete,
		acceptedVersionId,
		acceptAssent: setAcceptedVersionId,
		waitingForSigners,
		fields: localFields,
		renderCertificate,
	}

	if (children) return <>{children(api)}</>

	return (
		<section aria-label={`${signer.name} signing`}>
			<h2>
				{signerRoleLabel(signer.role)}: {signer.name}
			</h2>
			{waitingForSigners ? <p role="status">Waiting for signers</p> : null}
			<ul>
				{localFields.map(field => (
					<li key={field.id}>
						<span>{field.label}</span>
						{field.signed ? (
							<span>Signed</span>
						) : (
							<Button
								type="button"
								disabled={waitingForSigners}
								onClick={() => void signField(field.id, { dataUrl: TYPED_MARK, type: "typed" })}
							>
								Sign {field.label}
							</Button>
						)}
					</li>
				))}
			</ul>
			{assentSlot?.({ accept: setAcceptedVersionId, acceptedVersionId })}
			{certificateSlot?.({ onReady: setCredential })}
			<Button type="button" variant="outline" onClick={() => setDeclineOpen(true)}>
				Decline to sign
			</Button>
			<Button
				type="button"
				disabled={waitingForSigners || (assentSlot ? !acceptedVersionId : false)}
				onClick={() => void complete()}
			>
				Complete signature
			</Button>
			<Dialog open={declineOpen} onOpenChange={setDeclineOpen}>
				<DialogContent>
					<DialogHeader>
						<DialogTitle>Decline to sign?</DialogTitle>
						<DialogDescription>Tell the host why you are declining.</DialogDescription>
					</DialogHeader>
					<form
						onSubmit={event => {
							event.preventDefault()
							void decline(reason.trim()).then(() => setDeclineOpen(false))
						}}
					>
						<Label htmlFor="signer-flow-decline-reason">Reason for declining</Label>
						<textarea
							id="signer-flow-decline-reason"
							value={reason}
							onChange={event => setReason(event.target.value)}
						/>
						<DialogFooter>
							<Button type="button" variant="outline" onClick={() => setDeclineOpen(false)}>
								Cancel
							</Button>
							<Button type="submit" disabled={!reason.trim()}>
								Confirm decline
							</Button>
						</DialogFooter>
					</form>
				</DialogContent>
			</Dialog>
		</section>
	)
}
