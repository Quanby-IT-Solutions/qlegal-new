"use client"

import * as React from "react"
import { File01Icon, Tick02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import type { SecretaryFirmClient, SignerAdmissionMode } from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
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
import {
	DocumentsUploadStep,
	type UploadedDocument,
} from "@/features/document-review/components/documents-upload-step"
import {
	SESSION_MODE_OPTIONS,
	type WizardSessionMode,
} from "@/features/document-review/lib/constants"
import { canSubmitDocumentUpload } from "@/features/document-review/lib/group-uploaded-documents-by-type"
import {
	useCreateSecretaryDocumentReviewMutation,
	useSecretaryAssignedEnpsQuery,
	useSecretaryFirmClientsQuery,
} from "@/features/secretary/api/secretary.hooks"

function sessionModeUsesVideo(mode: WizardSessionMode): boolean {
	return mode === "remote" || mode === "hybrid"
}

export function SecretaryUploadForClientDialog() {
	const [open, setOpen] = React.useState(false)
	const [enpUserId, setEnpUserId] = React.useState("")
	const [clientUserId, setClientUserId] = React.useState("")
	const [selectedClient, setSelectedClient] = React.useState<SecretaryFirmClient | null>(null)
	const [clientSearch, setClientSearch] = React.useState("")
	const [debouncedClientSearch, setDebouncedClientSearch] = React.useState("")
	const [title, setTitle] = React.useState("")
	const [note, setNote] = React.useState("")
	const [sessionMode, setSessionMode] = React.useState<WizardSessionMode>("remote")
	const [signerAdmissionMode, setSignerAdmissionMode] =
		React.useState<SignerAdmissionMode>("shared_room")
	const [uploadedDocs, setUploadedDocs] = React.useState<UploadedDocument[]>([])
	const [docsUploading, setDocsUploading] = React.useState(false)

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
	const canSubmit =
		Boolean(enpUserId) &&
		Boolean(clientUserId) &&
		canSubmitDocumentUpload({
			appointmentPurpose: "notarization",
			documents: uploadedDocs,
			note,
		}) &&
		!docsUploading &&
		!createMutation.isPending

	function resetForm() {
		setEnpUserId("")
		setClientUserId("")
		setSelectedClient(null)
		setClientSearch("")
		setDebouncedClientSearch("")
		setTitle("")
		setNote("")
		setSessionMode("remote")
		setSignerAdmissionMode("shared_room")
		setUploadedDocs([])
		setDocsUploading(false)
	}

	function handleOpenChange(next: boolean) {
		setOpen(next)
		if (!next) resetForm()
	}

	function handleSelectClient(client: SecretaryFirmClient) {
		setClientUserId(client.id)
		setSelectedClient(client)
		setUploadedDocs([])
	}

	function handleSubmit() {
		if (!canSubmit) return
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
				signerAdmissionMode: sessionModeUsesVideo(sessionMode)
					? signerAdmissionMode
					: "shared_room",
				...(note.trim() ? { note: note.trim() } : {}),
				documents: uploadedDocs.map(doc => ({
					fileObjectId: doc.fileObjectId,
					displayName: doc.displayName,
				})),
			},
			{
				onSuccess: () => {
					toast.success("Upload created. It appears under Needs quote until the ENP sends a quote.")
					handleOpenChange(false)
				},
				onError: error => {
					toast.error(getOrpcMutationErrorMessage(error, "Could not create the document review"))
				},
			}
		)
	}

	return (
		<Dialog open={open} onOpenChange={handleOpenChange} disablePointerDismissal>
			<DialogTrigger
				render={
					<Button type="button" variant="default" size="lg" className="h-10 shrink-0 rounded-xl" />
				}
			>
				<HugeiconsIcon icon={File01Icon} className="mr-1.5 size-4" />
				Upload for client
			</DialogTrigger>
			<DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
				<DialogHeader>
					<DialogTitle>Upload for client</DialogTitle>
					<DialogDescription>
						Attach documents on behalf of a firm client under an assigned ENP. The request lands in
						Needs quote until the ENP sends a quote to that client.
					</DialogDescription>
				</DialogHeader>

				<div className="space-y-4 py-1">
					<div className="space-y-2">
						<Label htmlFor="secretary-upload-enp">ENP</Label>
						<Select
							value={enpUserId}
							onValueChange={value => {
								setEnpUserId(value ?? "")
								setUploadedDocs([])
							}}
						>
							<SelectTrigger id="secretary-upload-enp" className="w-full">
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
																<p className="text-muted-foreground truncate text-xs">
																	{client.email}
																</p>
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
					</div>

					<div className="space-y-2">
						<Label htmlFor="secretary-upload-session-mode">Session mode</Label>
						<Select
							value={sessionMode}
							onValueChange={value => {
								const next = (value ?? "remote") as WizardSessionMode
								setSessionMode(next)
								if (!sessionModeUsesVideo(next)) {
									setSignerAdmissionMode("shared_room")
								}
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
						<div className="space-y-2">
							<Label htmlFor="secretary-upload-signer-admission">Signer admission (REN)</Label>
							<Select
								value={signerAdmissionMode}
								onValueChange={value => {
									if (value === "shared_room" || value === "queued_1to1") {
										setSignerAdmissionMode(value)
									}
								}}
							>
								<SelectTrigger id="secretary-upload-signer-admission" className="w-full">
									<SelectValue />
								</SelectTrigger>
								<SelectContent>
									<SelectItem value="shared_room">Shared room (all signers together)</SelectItem>
									<SelectItem value="queued_1to1">
										Queued one-at-a-time (one ENP, many signers)
									</SelectItem>
								</SelectContent>
							</Select>
							<p className="text-muted-foreground text-xs">
								Queued mode keeps waiting signers out of LiveKit until the ENP calls them.
							</p>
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
					</div>

					{enpUserId && clientUserId ? (
						<DocumentsUploadStep
							notaryId={enpUserId}
							uploaded={uploadedDocs}
							onChange={setUploadedDocs}
							onUploadingChange={setDocsUploading}
							uploadFile={file =>
								uploadDocumentReviewFileOnBehalf({
									file,
									notaryId: enpUserId,
									clientUserId,
								})
							}
						/>
					) : (
						<p className="text-muted-foreground text-xs">
							Select an ENP and client before attaching documents.
						</p>
					)}
				</div>

				<DialogFooter>
					<Button type="button" variant="outline" onClick={() => handleOpenChange(false)}>
						Cancel
					</Button>
					<Button type="button" disabled={!canSubmit} onClick={handleSubmit}>
						{createMutation.isPending ? "Creating…" : "Create request"}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	)
}
