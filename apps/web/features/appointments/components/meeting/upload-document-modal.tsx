"use client"

import * as React from "react"

import type { UserProfile } from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogFooter,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
} from "@/core/components/ui/dialog"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { Textarea } from "@/core/components/ui/textarea"
import { cn } from "@/core/lib/utils"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import { toast } from "sonner"

import { useEnsureDocoChainTokenMutation, useUploadMeetingDocumentMutation } from "../../api/meeting.hooks"

type NotarizationType = "ACKNOWLEDGMENT" | "AFFIRMATION" | "JURAT" | "SIGNATURE_WITNESSING"

export interface MeetingDocumentUploadResult {
	fileObjectId: string
	documentName?: string
	notarizationType?: NotarizationType
	fees?: number
	sizeBytes?: number
	/** Internal id for this **meeting** signing project row (oRPC field name; not the standalone QuickSign product). */
	quicksignProjectId: string | null
	docoChainProjectUuid: string | null
	docoChain: { projectCreated: boolean; pendingManual: boolean }
}

const NOTARIZATION_OPTIONS: NotarizationType[] = [
	"ACKNOWLEDGMENT",
	"AFFIRMATION",
	"JURAT",
	"SIGNATURE_WITNESSING",
]

function isPdf(file: File): boolean {
	return file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf")
}

function fileTooLarge(file: File): boolean {
	return file.size > 10 * 1024 * 1024
}

/** Default document label from uploaded filename (strip .pdf). */
function defaultDocumentNameFromFile(file: File): string {
	const base = file.name.replace(/\\/g, "/").split("/").pop()?.trim() ?? file.name.trim()
	const lower = base.toLowerCase()
	if (lower.endsWith(".pdf")) {
		return base.slice(0, -4).trim() || base
	}
	return base
}

async function fileToBase64(file: File): Promise<string> {
	const buffer = await file.arrayBuffer()
	const bytes = new Uint8Array(buffer)
	let binary = ""
	for (let i = 0; i < bytes.length; i += 1) {
		binary += String.fromCharCode(bytes[i]!)
	}
	return btoa(binary)
}

export function UploadDocumentModal({
	appointmentId,
	onCreated,
	triggerLabel = "Upload document",
}: {
	appointmentId: string
	onCreated?: (project: MeetingDocumentUploadResult) => void
	triggerLabel?: string
}) {
	const profileQ = useAuthProfileMeQuery()
	const profile = profileQ.data as UserProfile | undefined
	const uploadMeetingDocument = useUploadMeetingDocumentMutation()
	const ensureToken = useEnsureDocoChainTokenMutation()

	const [open, setOpen] = React.useState(false)
	const [file, setFile] = React.useState<File | null>(null)
	const [documentName, setDocumentName] = React.useState("")
	const [description, setDescription] = React.useState("")
	const [notarizationType, setNotarizationType] = React.useState<NotarizationType | "">("")
	const [error, setError] = React.useState<string | null>(null)
	const warmedTokenMeetingIdRef = React.useRef<string | null>(null)
	const fileInputId = React.useId()

	const role = profile?.role
	const busy = uploadMeetingDocument.isPending

	React.useEffect(() => {
		if (!open) {
			warmedTokenMeetingIdRef.current = null
			return
		}
		if (warmedTokenMeetingIdRef.current === appointmentId) return
		warmedTokenMeetingIdRef.current = appointmentId
		void ensureToken.mutateAsync({ meetingId: appointmentId }).catch(() => undefined)
	}, [open, ensureToken, appointmentId])

	function validateCommonFields(): { feesValue: number; type: NotarizationType } | null {
		if (!notarizationType) {
			setError("Notarization type is required.")
			return null
		}
		// Server contract currently requires fees; keep a sensible default
		// while the modal focuses on the requested fields.
		return { feesValue: 250, type: notarizationType }
	}

	async function onSubmit(e: React.FormEvent) {
		e.preventDefault()
		const common = validateCommonFields()
		if (!common) return
		if (!file) {
			setError("Please choose a PDF file.")
			return
		}
		if (!isPdf(file)) {
			setError("Only PDF files are allowed.")
			return
		}
		if (fileTooLarge(file)) {
			setError("File size must be 10MB or less.")
			return
		}
		if (!documentName.trim()) {
			setError("Document name is required.")
			return
		}
		setError(null)
		try {
			const base64 = await fileToBase64(file)
			const project = await uploadMeetingDocument.mutateAsync({
				meetingId: appointmentId,
				name: documentName.trim(),
				file: base64,
				mimeType: "application/pdf",
				size: file.size,
				description: description.trim() || undefined,
				notarizationType: common.type,
				fees: common.feesValue,
			})
			toast.success("Document uploaded and Doconchain project created.")
			onCreated?.(project)
			setOpen(false)
			setFile(null)
			setDocumentName("")
			setDescription("")
			setNotarizationType("")
		} catch (err) {
			const message = err instanceof Error ? err.message : "Could not upload document."
			setError(message)
			toast.error(message)
		}
	}

	return (
		<Dialog open={open} onOpenChange={setOpen}>
			<DialogTrigger
				render={<Button size="sm" variant="secondary" className="w-full sm:w-auto" />}
				disabled={role !== "enp"}
				title={
					role !== "enp"
						? "Only ENP can upload and create signing projects in this session."
						: "Upload a PDF and auto-create its Doconchain project"
				}
			>
				{triggerLabel}
			</DialogTrigger>
			<DialogContent className="sm:max-w-xl">
				<DialogHeader>
					<DialogTitle className="text-lg">Upload Document for Notarization</DialogTitle>
				</DialogHeader>

				<form className="space-y-4" onSubmit={onSubmit}>
					<div className="space-y-1.5">
						<Label className="text-xs font-semibold tracking-wide">DOCUMENT FILE *</Label>
						<label
							htmlFor={fileInputId}
							className={cn(
								"border-primary/40 hover:border-primary/70 bg-muted/10 flex cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed px-4 py-9 text-center transition-colors",
								busy && "pointer-events-none opacity-60"
							)}
						>
							<div className="text-muted-foreground mb-3 text-3xl leading-none">📄</div>
							<p className="text-sm font-medium">Click to select or drag & drop a file</p>
							<p className="text-muted-foreground text-xs">PDF only - max 10MB</p>
						</label>
						<Input
							id={fileInputId}
							type="file"
							accept="application/pdf"
							onChange={e => {
								const next = e.currentTarget.files?.[0] ?? null
								setFile(next)
								if (next) {
									setDocumentName(defaultDocumentNameFromFile(next))
								}
							}}
							disabled={busy}
							className="hidden"
						/>
						{file && <p className="text-muted-foreground truncate text-xs">{file.name}</p>}
					</div>

					<div className="space-y-1.5">
						<Label className="text-xs font-semibold tracking-wide">DOCUMENT NAME *</Label>
						<Input
							value={documentName}
							onChange={e => setDocumentName(e.target.value)}
							placeholder="e.g. Deed of Sale, Affidavit of Loss..."
							maxLength={255}
							disabled={busy}
						/>
					</div>

					<div className="space-y-1.5">
						<Label className="text-xs font-semibold tracking-wide">NOTARIZATION TYPE *</Label>
						<select
							className="border-input bg-background flex h-10 w-full rounded-md border px-3 text-sm"
							value={notarizationType}
							onChange={e => setNotarizationType(e.target.value as NotarizationType)}
							disabled={busy}
						>
							<option value="">- Select type -</option>
							{NOTARIZATION_OPTIONS.map(option => (
								<option key={option} value={option}>
									{option}
								</option>
							))}
						</select>
					</div>

					<div className="space-y-1.5">
						<Label className="text-xs font-semibold tracking-wide">DESCRIPTION / PURPOSE</Label>
						<Textarea
							value={description}
							onChange={e => setDescription(e.target.value)}
							placeholder="Brief description of the document and its intended use..."
							disabled={busy}
							rows={4}
						/>
					</div>
					{error && <p className="text-destructive text-xs">{error}</p>}
					<DialogFooter className="grid grid-cols-2 gap-2">
						<Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={busy}>
							Cancel
						</Button>
						<Button type="submit" disabled={busy || role !== "enp"}>
							{busy ? "Submitting..." : "Submit Document"}
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	)
}
