"use client"

import {
	useCallback,
	useEffect,
	useMemo,
	useRef,
	useState,
	type ReactNode,
} from "react"
import { toast } from "sonner"

import {
	completeQsignSignatureRequestFromSignerFlow,
	type SigningField,
	type SigningScope,
} from "@repo/contracts"
import {
	PdfViewerWithOverlay,
	SignerFlow,
	type CertificateSlotArgs,
	type SigningUiDataSource,
	type SigningUiField,
} from "@repo/signing-ui"

import { Alert, AlertDescription, AlertTitle } from "@/core/components/ui/alert"
import { Badge } from "@/core/components/ui/badge"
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

import { QSIGN_ASSENT_VERSION_ID, QSIGN_ASSENT_WORDING } from "../lib/assent"
import { fieldsForCeremony, toCeremonyField, type CeremonyRole } from "../lib/ceremony-fields"
import { isQsignStepUp } from "../lib/is-step-up"
import { QSIGN_PDF_WORKER_SRC } from "../lib/pdf-worker"
import { CeremonySignatureDialog } from "./ceremony-signature-dialog"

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

type CeremonyProps = {
	scope: SigningScope
	signer: QsignCeremonySigner
	fieldOwnerId: string
	otherSignersPending?: boolean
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

function ceremonyDialogTitle(role: CeremonyRole): string {
	if (role === "enp") return "Sign as ENP"
	if (role === "witness") return "Sign as Witness"
	return "Sign as Principal"
}

function toOverlayFields(fields: readonly SigningUiField[], interactive: boolean) {
	return fields.map(field => ({
		id: field.id,
		type: field.type,
		label: field.label,
		position: { x: field.x, y: field.y, pageNumber: field.pageNumber },
		size: { width: field.width, height: field.height },
		signed: field.signed,
		signatureValue: field.signatureValue,
		rotation: field.rotation,
		interactive: interactive && !field.signed,
	}))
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
		<fieldset className="space-y-3 rounded-lg border p-3">
			<legend className="px-1 text-sm font-medium">ENP certificate</legend>
			<div className="space-y-1.5">
				<Label htmlFor="qsign-certificate-file">Certificate file (.p12)</Label>
				<Input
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
			</div>
			<div className="space-y-1.5">
				<Label htmlFor="qsign-certificate-passphrase">Certificate passphrase</Label>
				<Input
					id="qsign-certificate-passphrase"
					type="password"
					name="qsign-certificate-passphrase"
					autoComplete="new-password"
					onChange={event => {
						passphrase.current = event.target.value
						publish()
					}}
				/>
			</div>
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
	className,
	fill = false,
}: CeremonyProps) {
	const scopeRef = useRef(scope)
	useEffect(() => {
		scopeRef.current = scope
	}, [scope])
	const client = orpcClient as CeremonyClient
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
		<section
			aria-label={`${signer.name} signing`}
			className={cn(fill && "flex min-h-0 flex-1 flex-col", className)}
		>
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
						fill={fill}
						onClose={onClose}
						onCertificateSpent={() => setCertificateReset(current => current + 1)}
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

function CeremonyBody({
	api,
	signer,
	documentUrl,
	fill,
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
	fill?: boolean
	onClose?: () => void
	onCertificateSpent: () => void
}) {
	const [activeFieldId, setActiveFieldId] = useState<string | null>(null)
	const [signing, setSigning] = useState(false)

	const assentChecked = api.acceptedVersionId === QSIGN_ASSENT_VERSION_ID
	const allFieldsSigned = api.fields.length > 0 && api.fields.every(field => field.signed)
	const canComplete = !api.waitingForSigners && assentChecked && allFieldsSigned
	const fieldsInteractive = !api.waitingForSigners
	const activeField = api.fields.find(field => field.id === activeFieldId) ?? null

	return (
		<>
			<div
				className={cn(
					"grid min-h-0 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(280px,360px)]",
					fill && "flex-1"
				)}
			>
				<div className="bg-muted/30 min-h-[240px] overflow-hidden rounded-lg border lg:min-h-0">
					{documentUrl ? (
						<PdfViewerWithOverlay
							fileUrl={documentUrl}
							workerSrc={QSIGN_PDF_WORKER_SRC}
							fields={toOverlayFields(api.fields, fieldsInteractive)}
							fitMode="width"
							bare
							className="h-full min-h-[240px] lg:min-h-0"
							onFieldClick={fieldId => {
								if (api.waitingForSigners) return
								const target = api.fields.find(field => field.id === fieldId)
								if (!target || target.signed) return
								setActiveFieldId(fieldId)
							}}
						/>
					) : (
						<div className="text-muted-foreground flex h-full min-h-[240px] items-center justify-center p-6 text-sm">
							Loading document…
						</div>
					)}
				</div>

				<div className="flex min-h-0 flex-col gap-3 overflow-y-auto pr-1">
					<div>
						<h2 className="text-base font-semibold">
							{roleHeading(signer.role)}: {signer.name}
						</h2>
						{documentUrl ? (
							<a
								href={documentUrl}
								target="_blank"
								rel="noreferrer"
								className="text-muted-foreground text-xs underline-offset-2 hover:underline"
							>
								Review document
							</a>
						) : null}
						<p className="text-muted-foreground mt-1 text-xs">
							Click a field on the PDF or Sign below to apply your mark.
						</p>
					</div>

					{api.waitingForSigners ? (
						<Alert>
							<AlertTitle>Waiting for earlier signers</AlertTitle>
							<AlertDescription>
								<p role="status">Waiting for signers</p>
								You can review the document, but signing stays off until they finish.
							</AlertDescription>
						</Alert>
					) : null}

					<ul className="space-y-2">
						{api.fields.map(field => (
							<li
								key={field.id}
								className="flex items-center justify-between gap-2 rounded-md border px-2.5 py-2 text-sm"
							>
								<span className="min-w-0 truncate font-medium">{field.label}</span>
								{field.signed ? (
									<Badge variant="secondary">Signed</Badge>
								) : (
									<Button
										type="button"
										size="sm"
										variant="secondary"
										disabled={api.waitingForSigners || signing}
										onClick={() => setActiveFieldId(field.id)}
									>
										Sign {field.label}
									</Button>
								)}
							</li>
						))}
					</ul>

					<div className="space-y-2 rounded-lg border p-3">
						<label className="flex items-start gap-2 text-sm leading-snug">
							<input
								type="checkbox"
								className="mt-0.5 size-4 shrink-0"
								checked={assentChecked}
								onChange={event => {
									api.acceptAssent(event.target.checked ? QSIGN_ASSENT_VERSION_ID : "")
								}}
							/>
							<span>{QSIGN_ASSENT_WORDING}</span>
						</label>
						<p className="text-muted-foreground text-xs">Assent version {QSIGN_ASSENT_VERSION_ID}</p>
					</div>

					{signer.role === "enp"
						? api.renderCertificate({
								onReady: () => undefined,
							})
						: null}

					<div className="mt-auto flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
						{onClose ? (
							<Button type="button" variant="outline" onClick={onClose}>
								Close signing
							</Button>
						) : null}
						<Button
							type="button"
							disabled={!canComplete}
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
						</Button>
					</div>
				</div>
			</div>

			<CeremonySignatureDialog
				open={Boolean(activeField)}
				field={activeField}
				signing={signing}
				onOpenChange={open => {
					if (!open) setActiveFieldId(null)
				}}
				onApply={async payload => {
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
