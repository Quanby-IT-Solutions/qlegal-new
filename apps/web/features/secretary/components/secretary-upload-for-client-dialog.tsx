"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { File01Icon, Tick02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import type { SecretaryFirmClient } from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/core/components/ui/select"
import { Textarea } from "@/core/components/ui/textarea"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { cn } from "@/core/lib/utils"
import { uploadDocumentReviewFileOnBehalf } from "@/features/appointments/lib/upload-appointment-file"
import { CreatePageGuide } from "@/features/document-review/components/create-page-guide"
import {
	DocumentsUploadStep,
	type UploadedDocument,
} from "@/features/document-review/components/documents-upload-step"
import {
	OnBehalfUploadDocumentDetailsStep,
	type OnBehalfUploadDocumentDetailsStepHandle,
	type OnBehalfUploadDocumentPayload,
} from "@/features/document-review/components/on-behalf-upload-document-details-step"
import { RmsClientAttachment } from "@/features/document-review/components/rms-client-attachment"
import { SharedSessionAdmissionNotice } from "@/features/document-review/components/shared-session-admission-notice"
import { TransactionDocumentPreview } from "@/features/document-review/components/transaction-document-preview"
import {
	SESSION_MODE_OPTIONS,
	type WizardSessionMode,
} from "@/features/document-review/lib/constants"
import { canSubmitDocumentUpload } from "@/features/document-review/lib/group-uploaded-documents-by-type"
import { fetchReviewFileBlob } from "@/features/document-review/lib/review-file-actions"
import {
	splitUploaderDisplayName,
	type UploaderIdentity,
} from "@/features/document-review/lib/upload-document-draft"
import {
	useCreateSecretaryDocumentReviewMutation,
	useSecretaryAssignedEnpsQuery,
	useSecretaryFirmClientsQuery,
} from "@/features/secretary/api/secretary.hooks"

function sessionModeUsesVideo(mode: WizardSessionMode): boolean {
	return mode === "remote" || mode === "hybrid"
}

/** Document details payloads must include the same fields the client upload form collects. */
export function hasCompleteOnBehalfDocumentPayloads(
	documents: readonly OnBehalfUploadDocumentPayload[]
): boolean {
	if (documents.length < 1) return false
	return documents.every(
		doc =>
			Boolean(doc.fileObjectId?.trim()) &&
			Boolean(doc.purposeOfNotarization?.trim()) &&
			Boolean(doc.notarizationType) &&
			Boolean(doc.signingDetails)
	)
}

export function SecretaryUploadForClientDialog({
	rmsHandoffToken,
	pageLayout = false,
}: {
	rmsHandoffToken?: string
	pageLayout?: boolean
}) {
	const router = useRouter()
	const previewFiles = React.useRef(new Map<string, Blob>())
	const loadPreviewFile = React.useCallback(async (id: string) => {
		const file = previewFiles.current.get(id)
		if (file) return file
		return fetchReviewFileBlob(id)
	}, [])
	const [previewIndex, setPreviewIndex] = React.useState(0)
	const topRef = React.useRef<HTMLDivElement>(null)
	const [attempted, setAttempted] = React.useState(false)
	const [open, setOpen] = React.useState(pageLayout)
	const [step, setStep] = React.useState<"details" | "documentDetails">("details")
	const [enpUserId, setEnpUserId] = React.useState("")
	const [clientUserId, setClientUserId] = React.useState("")
	const [selectedClient, setSelectedClient] = React.useState<SecretaryFirmClient | null>(null)
	const [clientSearch, setClientSearch] = React.useState("")
	const [debouncedClientSearch, setDebouncedClientSearch] = React.useState("")
	const [title, setTitle] = React.useState("")
	const [note, setNote] = React.useState("")
	const [sessionMode, setSessionMode] = React.useState<WizardSessionMode>("remote")
	const [uploadedDocs, setUploadedDocs] = React.useState<UploadedDocument[]>([])
	const [docsUploading, setDocsUploading] = React.useState(false)
	const documentDetailsRef = React.useRef<OnBehalfUploadDocumentDetailsStepHandle>(null)

	React.useEffect(() => {
		const timer = window.setTimeout(() => setDebouncedClientSearch(clientSearch.trim()), 200)
		return () => window.clearTimeout(timer)
	}, [clientSearch])

	const enpsQ = useSecretaryAssignedEnpsQuery()
	const clientsQ = useSecretaryFirmClientsQuery(
		{ q: debouncedClientSearch || undefined, limit: 50 },
		{ enabled: open }
	)
	const createMutation = useCreateSecretaryDocumentReviewMutation()

	const enps = enpsQ.data ?? []
	const clients = clientsQ.data ?? []
	const selectedEnp = enps.find(enp => enp.id === enpUserId)
	const canContinueToDetails =
		Boolean(enpUserId) &&
		Boolean(clientUserId) &&
		canSubmitDocumentUpload({
			appointmentPurpose: "notarization",
			documents: uploadedDocs,
			note,
		}) &&
		!docsUploading &&
		!createMutation.isPending

	const clientUploader = React.useMemo<UploaderIdentity | null>(() => {
		if (!selectedClient) return null
		const { firstName, lastName } = splitUploaderDisplayName(selectedClient.name)
		return {
			name: selectedClient.name,
			email: selectedClient.email,
			firstName,
			lastName,
		}
	}, [selectedClient])

	function resetForm() {
		previewFiles.current.clear()
		setStep("details")
		setEnpUserId("")
		setClientUserId("")
		setSelectedClient(null)
		setClientSearch("")
		setDebouncedClientSearch("")
		setTitle("")
		setNote("")
		setSessionMode("remote")
		setUploadedDocs([])
		setDocsUploading(false)
		createMutation.reset()
	}

	function close() {
		if (pageLayout) {
			router.push("/secretary/requests")
			return
		}
		setOpen(false)
		resetForm()
	}

	function handleSelectClient(client: SecretaryFirmClient) {
		setClientUserId(client.id)
		setSelectedClient(client)
		setUploadedDocs([])
	}

	function continueToDocumentDetails() {
		setAttempted(true)
		if (!canContinueToDetails) {
			const id = !enpUserId
				? "secretary-upload-enp"
				: !clientUserId
					? "secretary-upload-client-search"
					: "secretary-upload-files"
			const field = document.getElementById(id)
			field?.scrollIntoView({ block: "center", behavior: "smooth" })
			field?.focus({ preventScroll: true })
			return
		}
		setStep("documentDetails")
	}

	React.useEffect(() => {
		if (pageLayout) topRef.current?.scrollIntoView({ block: "start", behavior: "smooth" })
	}, [step, pageLayout])

	function handleSubmit() {
		if (step !== "documentDetails") return
		const handle = documentDetailsRef.current
		if (!handle?.validate()) {
			const first = handle?.collectErrors()[0]
			if (first) toast.error(first)
			return
		}
		const documentPayloads = handle.buildDocuments()
		if (!hasCompleteOnBehalfDocumentPayloads(documentPayloads)) {
			toast.error("Fill in document details before creating the request.")
			return
		}
		const resolvedTitle =
			title.trim() ||
			(uploadedDocs.length === 1
				? uploadedDocs[0]!.displayName
				: `Document upload (${uploadedDocs.length} files)`)

		createMutation.mutate(
			{
				clientUserId,
				enpId: enpUserId,
				title: resolvedTitle,
				sessionMode,
				appointmentPurpose: "notarization",
				signingMode: "live",
				documentTypeIds: [],
				proposedSlots: [],
				signerAdmissionMode: "shared_room",
				...(note.trim() ? { note: note.trim() } : {}),
				documents: documentPayloads,
			},
			{
				onSuccess: () => {
					toast.success("Upload created. It appears under Needs quote until the ENP sends a quote.")
					close()
				},
				onError: error => {
					toast.error(getOrpcMutationErrorMessage(error, "Could not create the document review"))
				},
			}
		)
	}

	const clientFields = (
		<>
			{" "}
			<div className="space-y-2">
				<Label htmlFor="secretary-upload-enp">ENP</Label>
				{attempted && !enpUserId ? (
					<p className="text-destructive text-sm" role="alert">
						Select an assigned ENP.
					</p>
				) : null}
				<Select
					value={enpUserId}
					onValueChange={value => {
						setEnpUserId(value ?? "")
						setUploadedDocs([])
					}}
				>
					<SelectTrigger
						id="secretary-upload-enp"
						aria-invalid={attempted && !enpUserId}
						className="w-full"
					>
						<SelectValue>{selectedEnp?.name ?? "Select assigned ENP"}</SelectValue>
					</SelectTrigger>
					<SelectContent>
						{enps.map(enp => (
							<SelectItem key={enp.id} value={enp.id}>
								{enp.name}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
			</div>
			<div className="space-y-2">
				<Label htmlFor="secretary-upload-client-search">Client</Label>
				{attempted && !clientUserId ? (
					<p className="text-destructive text-sm" role="alert">
						Select a client.
					</p>
				) : null}
				{selectedClient ? (
					<div className="border-border/70 bg-muted/30 flex items-center justify-between gap-3 rounded-xl border px-3 py-2.5">
						<div className="min-w-0">
							<p className="truncate text-sm font-medium">{selectedClient.name}</p>
							<p className="text-muted-foreground truncate text-xs">{selectedClient.email}</p>
						</div>
						<Button
							type="button"
							variant="ghost"
							size="sm"
							onClick={() => {
								setClientUserId("")
								setSelectedClient(null)
							}}
						>
							Change
						</Button>
					</div>
				) : (
					<>
						<Input
							id="secretary-upload-client-search"
							aria-invalid={attempted && !clientUserId}
							value={clientSearch}
							onChange={event => setClientSearch(event.target.value)}
							placeholder="Search firm clients by name or email"
							autoComplete="off"
						/>
						<div className="border-border/70 max-h-48 overflow-y-auto rounded-xl border">
							{clientsQ.isPending ? (
								<p className="text-muted-foreground px-3 py-4 text-sm">Loading clients…</p>
							) : clients.length === 0 ? (
								<p className="text-muted-foreground px-3 py-4 text-sm">
									{debouncedClientSearch
										? "No firm clients match that search."
										: "No firm clients found for your assigned ENPs."}
								</p>
							) : (
								<ul className="divide-border/60 divide-y p-1" role="listbox">
									{clients.map(client => {
										const selected = client.id === clientUserId
										return (
											<li key={client.id}>
												<button
													type="button"
													role="option"
													aria-selected={selected}
													className={cn(
														"hover:bg-muted/60 flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left transition-colors",
														selected && "bg-primary/10"
													)}
													onClick={() => handleSelectClient(client)}
												>
													<div className="min-w-0 flex-1">
														<p className="truncate text-sm font-medium">{client.name}</p>
														<p className="text-muted-foreground truncate text-xs">{client.email}</p>
													</div>
													{selected ? (
														<HugeiconsIcon
															icon={Tick02Icon}
															className="text-primary size-4 shrink-0"
														/>
													) : null}
												</button>
											</li>
										)
									})}
								</ul>
							)}
						</div>
					</>
				)}
			</div>{" "}
		</>
	)
	const requestFields = (
		<>
			{" "}
			<div className="space-y-2">
				<Label htmlFor="secretary-upload-session-mode">Session mode</Label>
				<Select
					value={sessionMode}
					onValueChange={value => {
						setSessionMode((value ?? "remote") as WizardSessionMode)
					}}
				>
					<SelectTrigger id="secretary-upload-session-mode" className="w-full">
						<SelectValue />
					</SelectTrigger>
					<SelectContent>
						{SESSION_MODE_OPTIONS.map(option => (
							<SelectItem key={option.value} value={option.value}>
								{option.label}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
			</div>
			{sessionModeUsesVideo(sessionMode) ? (
				<div className="lg:col-span-2">
					<SharedSessionAdmissionNotice />
				</div>
			) : null}
			<div className="space-y-2">
				<Label htmlFor="secretary-upload-title">Title (optional)</Label>
				<Input
					id="secretary-upload-title"
					value={title}
					onChange={event => setTitle(event.target.value)}
					placeholder="Defaults from file name"
					maxLength={255}
				/>
			</div>
			<div className="space-y-2">
				<Label htmlFor="secretary-upload-note">Note (optional)</Label>
				<Textarea
					id="secretary-upload-note"
					value={note}
					onChange={event => setNote(event.target.value)}
					placeholder="Context for the ENP / quote"
					rows={3}
					maxLength={2000}
				/>
			</div>{" "}
		</>
	)
	const uploadFields = (
		<div id="secretary-upload-files" tabIndex={-1} className="scroll-mt-24 lg:col-span-2">
			{attempted && !uploadedDocs.length ? (
				<p className="text-destructive mb-2 text-sm" role="alert">
					Attach at least one document to continue.
				</p>
			) : null}
			{enpUserId && clientUserId ? (
				<>
					{rmsHandoffToken && (
						<RmsClientAttachment
							token={rmsHandoffToken}
							notaryId={enpUserId}
							clientUserId={clientUserId}
							setDocuments={setUploadedDocs}
						/>
					)}
					<DocumentsUploadStep
						notaryId={enpUserId}
						uploaded={uploadedDocs}
						onChange={setUploadedDocs}
						onUploadingChange={setDocsUploading}
						uploadFile={async file => {
							const result = await uploadDocumentReviewFileOnBehalf({
								file,
								notaryId: enpUserId,
								clientUserId,
							})
							previewFiles.current.set(result.fileObjectId, file)
							return result
						}}
					/>
				</>
			) : (
				<p className="text-muted-foreground text-xs">
					Select an ENP and client before attaching documents.
				</p>
			)}
		</div>
	)

	if (pageLayout)
		return (
			<div ref={topRef} className="scroll-mt-24">
				<div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(380px,520px)]">
					<div className="min-w-0 lg:sticky lg:top-20">
						{step === "details" ? (
							<section
								data-create-guide="files"
								className="bg-card space-y-6 rounded-2xl border p-4 sm:p-6"
							>
								<h2 className="font-semibold">Client and documents</h2>
								{clientFields}
								{uploadFields}
							</section>
						) : (
							<TransactionDocumentPreview
								sticky={false}
								loadFile={loadPreviewFile}
								documents={uploadedDocs}
								selectedIndex={previewIndex}
								onSelect={setPreviewIndex}
							/>
						)}
					</div>
					<section
						data-create-guide="details"
						className="bg-card min-w-0 rounded-2xl border shadow-sm"
					>
						<div className="border-b p-4 sm:p-6">
							<p className="text-muted-foreground mb-2 text-xs">
								{step === "details" ? "1" : "2"} of 2
							</p>
							<h2 className="font-semibold">
								{step === "details" ? "Upload documents" : "Document details"}
							</h2>
						</div>
						<div className={cn("space-y-5 p-4 sm:p-6", step !== "details" && "hidden")}>
							{requestFields}
						</div>
						{clientUploader && (
							<div className={cn("p-4 sm:p-6", step !== "documentDetails" && "hidden")}>
								<OnBehalfUploadDocumentDetailsStep
									key={selectedClient?.id}
									pageLayout
									ref={documentDetailsRef}
									documents={uploadedDocs}
									uploader={clientUploader}
									lockedMode={sessionMode}
									enpName={selectedEnp?.name}
									disabled={createMutation.isPending}
								/>
							</div>
						)}
						<footer
							data-create-guide="actions"
							className="bg-card sticky bottom-0 z-10 flex flex-wrap items-center justify-end gap-2 border-t p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:static sm:p-6 [&_button]:h-10 [&_button]:w-auto [&_button]:flex-none [&_button]:px-3 [&_button]:text-sm sm:[&_button]:h-8"
						>
							{pageLayout && <CreatePageGuide kind="secretary" />}
							<Button type="button" variant="outline" onClick={close}>
								Cancel
							</Button>
							{step === "details" ? (
								<Button
									type="button"
									disabled={docsUploading || createMutation.isPending}
									onClick={continueToDocumentDetails}
								>
									<span className="sm:hidden">Next</span>
									<span className="hidden sm:inline">Next</span>
								</Button>
							) : (
								<>
									<Button type="button" variant="outline" onClick={() => setStep("details")}>
										<span className="sm:hidden">Back</span>
										<span className="hidden sm:inline">Back to documents</span>
									</Button>
									<Button type="button" disabled={createMutation.isPending} onClick={handleSubmit}>
										{createMutation.isPending ? "Creating…" : "Create request"}
									</Button>
								</>
							)}
						</footer>
					</section>
				</div>
			</div>
		)

	return (
		<>
			<div ref={topRef} className="scroll-mt-24" />
			{!pageLayout ? (
				<Button
					type="button"
					variant="default"
					size="lg"
					className="h-10 shrink-0 rounded-xl"
					onClick={() => setOpen(true)}
				>
					<HugeiconsIcon icon={File01Icon} className="mr-1.5 size-4" />
					Upload for client
				</Button>
			) : null}

			<UploadFormFrame
				pageLayout={pageLayout}
				open={open && step === "details"}
				onClose={close}
				title="Upload for client"
				description={
					<>
						Attach documents on behalf of a firm client under an assigned ENP, then fill in the same
						document details the client would. The request lands in Needs quote until the ENP sends
						a quote to that client.
					</>
				}
			>
				<div
					className={cn(
						"space-y-4 py-1",
						pageLayout && "grid items-start gap-5 space-y-0 lg:grid-cols-2"
					)}
				>
					{clientFields}

					{requestFields}

					{uploadFields}
				</div>

				<div className="bg-card sticky bottom-0 z-10 flex flex-wrap justify-end gap-2 border-t py-4 [&_button]:h-9 [&_button]:px-3 [&_button]:text-sm">
					<Button type="button" variant="outline" onClick={close}>
						Cancel
					</Button>
					<Button
						type="button"
						disabled={docsUploading || createMutation.isPending}
						onClick={continueToDocumentDetails}
					>
						Next
					</Button>
				</div>
			</UploadFormFrame>

			<UploadFormFrame
				pageLayout={pageLayout}
				open={open && step === "documentDetails"}
				onClose={close}
				title="Document details"
				description={
					<>
						Fill in the same document type, notarial act, purpose, and signing parties the client
						would enter when uploading.
					</>
				}
			>
				<div className="space-y-4 py-1">
					{clientUploader ? (
						<OnBehalfUploadDocumentDetailsStep
							ref={documentDetailsRef}
							documents={uploadedDocs}
							uploader={clientUploader}
							lockedMode={sessionMode}
							enpName={selectedEnp?.name}
							disabled={createMutation.isPending}
						/>
					) : null}
				</div>

				<div className="bg-card sticky bottom-0 z-10 flex flex-wrap justify-end gap-2 border-t py-4 [&_button]:h-9 [&_button]:px-3 [&_button]:text-sm">
					<Button type="button" variant="outline" onClick={close}>
						Cancel
					</Button>
					<Button type="button" variant="outline" onClick={() => setStep("details")}>
						Back to upload
					</Button>
					<Button type="button" disabled={createMutation.isPending} onClick={handleSubmit}>
						{createMutation.isPending ? "Creating…" : "Create request"}
					</Button>
				</div>
			</UploadFormFrame>
		</>
	)
}

function UploadFormFrame({
	pageLayout,
	open,
	onClose,
	title,
	description,
	children,
}: {
	pageLayout: boolean
	open: boolean
	onClose: () => void
	title: string
	description: React.ReactNode
	children: React.ReactNode
}) {
	if (pageLayout)
		return open ? (
			<section className="bg-card rounded-2xl border p-4 sm:p-6">
				<header className="mb-6 space-y-2 border-b pb-5">
					<h2 className="text-lg font-semibold">{title}</h2>
					<p className="text-muted-foreground max-w-3xl text-sm leading-6">{description}</p>
				</header>
				{children}
			</section>
		) : null
	return (
		<Dialog
			open={open}
			onOpenChange={next => {
				if (!next) onClose()
			}}
			disablePointerDismissal
		>
			<DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
				<DialogHeader>
					<DialogTitle>{title}</DialogTitle>
					<DialogDescription>{description}</DialogDescription>
				</DialogHeader>
				{children}
			</DialogContent>
		</Dialog>
	)
}
