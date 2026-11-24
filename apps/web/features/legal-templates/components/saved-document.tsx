"use client"

import * as React from "react"
import { toast } from "sonner"

import {
	LEGAL_TEMPLATE_SAVED_DOCUMENT_LIMIT,
	LEGAL_TEMPLATE_SAVED_DOCUMENT_TITLE_MAX,
	type TemplateId,
} from "@repo/contracts"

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
import {
	useCreateLegalTemplateSavedDocumentMutation,
	useLegalTemplateSavedDocumentsQuery,
	useUpdateLegalTemplateSavedDocumentMutation,
	type LegalTemplateSavedDocument,
} from "@/features/legal-templates/api/legal-templates.hooks"

/** Where every built-in editor keeps its working draft in the browser. */
export const templateDraftKey = (templateId: TemplateId) => `qlegal:legal-template:${templateId}`

type SavedDocumentContextValue = {
	/** The saved document the editor was opened from, if any. */
	document: LegalTemplateSavedDocument | null
	/** Set after Clear: the editor starts from a blank form, even with a saved document open. */
	startBlank: boolean
	/** Records the editor's latest form state, read when the user saves. */
	reportData: (data: Record<string, unknown>) => void
}

const SavedDocumentContext = React.createContext<SavedDocumentContextValue | null>(null)

type SavedDocumentToolbarValue = {
	document: LegalTemplateSavedDocument | null
	/** Saving to My Saved Documents is for ENPs; clients only get Save Draft and Clear. */
	canSave: boolean
	/** All saved-document slots are used, so Save as… cannot add another. */
	atLimit: boolean
	saving: boolean
	pending: boolean
	openSaveAs: () => void
	saveChanges: () => void
	openClear: () => void
}

/** Kept apart from the editor context so toolbar state (e.g. saving) never re-renders the form. */
const SavedDocumentToolbarContext = React.createContext<SavedDocumentToolbarValue | null>(null)

/**
 * The saved document an editor should start from, as the JSON string editors already parse
 * from their localStorage draft — so `openedDocument ?? localStorage.getItem(key)` is all an
 * editor needs to open saved work.
 */
export function useOpenedDocumentJson(): string | null {
	const context = React.useContext(SavedDocumentContext)
	if (!context?.document || context.startBlank) return null
	return JSON.stringify(context.document.data)
}

/** Whether the editor is showing a saved document rather than its working draft. */
export function useIsSavedDocumentOpen(): boolean {
	return Boolean(React.useContext(SavedDocumentContext)?.document)
}

/** Editors call this with their form state so the Save bar can store it. */
export function useReportDocumentData(data: object) {
	const reportData = React.useContext(SavedDocumentContext)?.reportData
	React.useEffect(() => {
		reportData?.(data as Record<string, unknown>)
	}, [reportData, data])
}

function TitleDialog({
	open,
	onOpenChange,
	heading,
	description,
	initialTitle,
	confirmLabel,
	pending,
	onConfirm,
}: {
	open: boolean
	onOpenChange: (open: boolean) => void
	heading: string
	description: string
	initialTitle: string
	confirmLabel: string
	pending: boolean
	onConfirm: (title: string) => void
}) {
	const [title, setTitle] = React.useState(initialTitle)
	React.useEffect(() => {
		if (open) setTitle(initialTitle)
	}, [open, initialTitle])
	const trimmed = title.trim()

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="sm:max-w-md" showCloseButton={!pending}>
				<form
					onSubmit={event => {
						event.preventDefault()
						if (trimmed) onConfirm(trimmed)
					}}
					className="space-y-4"
				>
					<DialogHeader>
						<DialogTitle>{heading}</DialogTitle>
						<DialogDescription>{description}</DialogDescription>
					</DialogHeader>
					<div className="space-y-1.5">
						<Label htmlFor="saved-document-title" className="text-xs font-medium">
							Title
						</Label>
						<Input
							id="saved-document-title"
							value={title}
							onChange={event => setTitle(event.target.value)}
							maxLength={LEGAL_TEMPLATE_SAVED_DOCUMENT_TITLE_MAX}
							placeholder="e.g. Villanueva to Bautista — Lot 12"
							autoFocus
						/>
					</div>
					<DialogFooter>
						<Button
							type="button"
							variant="outline"
							onClick={() => onOpenChange(false)}
							disabled={pending}
						>
							Cancel
						</Button>
						<Button type="submit" disabled={!trimmed || pending}>
							{pending ? "Saving…" : confirmLabel}
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	)
}

/**
 * Wraps a template editor: gives it the saved document to start from, and the dialogs and
 * actions behind the toolbar's Save as… / Save changes / Clear buttons.
 */
export function SavedDocumentProvider({
	templateId,
	templateTitle,
	canSave,
	document,
	onDocumentChange,
	children,
}: {
	templateId: TemplateId
	templateTitle: string
	canSave: boolean
	document: LegalTemplateSavedDocument | null
	onDocumentChange: (document: LegalTemplateSavedDocument) => void
	children: React.ReactNode
}) {
	const dataRef = React.useRef<Record<string, unknown> | null>(null)
	const reportData = React.useCallback(
		(data: Record<string, unknown>) => {
			dataRef.current = data
			if (document) return

			try {
				localStorage.setItem(templateDraftKey(templateId), JSON.stringify(data))
			} catch {
				/* storage full or unavailable */
			}
		},
		[document, templateId]
	)
	const [startBlank, setStartBlank] = React.useState(false)
	// Remounts the editor so it re-reads its (now empty) starting data.
	const [resetCount, setResetCount] = React.useState(0)
	const [clearOpen, setClearOpen] = React.useState(false)
	const value = React.useMemo(
		() => ({ document, startBlank, reportData }),
		[document, startBlank, reportData]
	)

	// Leaving the editor — back to the templates, another page, or closing the tab — keeps the
	// working draft, as Save Draft would. A saved document only changes through Save changes.
	React.useEffect(() => {
		if (document) return
		const draftKey = templateDraftKey(templateId)
		const persist = () => {
			if (!dataRef.current) return
			try {
				localStorage.setItem(draftKey, JSON.stringify(dataRef.current))
			} catch {
				/* storage full or unavailable */
			}
		}
		window.addEventListener("pagehide", persist)
		return () => {
			window.removeEventListener("pagehide", persist)
			persist()
		}
	}, [document, templateId])

	const clearForm = () => {
		try {
			localStorage.removeItem(templateDraftKey(templateId))
		} catch {
			/* storage unavailable */
		}
		dataRef.current = null
		setStartBlank(true)
		setResetCount(count => count + 1)
		setClearOpen(false)
	}
	const createMutation = useCreateLegalTemplateSavedDocumentMutation()
	const updateMutation = useUpdateLegalTemplateSavedDocumentMutation()
	const [dialogOpen, setDialogOpen] = React.useState(false)
	const pending = createMutation.isPending || updateMutation.isPending

	const currentData = () => dataRef.current ?? {}
	const savedCount = useLegalTemplateSavedDocumentsQuery({ enabled: canSave }).data?.length ?? 0
	const atLimit = savedCount >= LEGAL_TEMPLATE_SAVED_DOCUMENT_LIMIT

	const saveAsNew = async (title: string) => {
		try {
			const created = await createMutation.mutateAsync({ templateId, title, data: currentData() })
			setDialogOpen(false)
			onDocumentChange(created)
			toast.success(`Saved "${created.title}" to My Saved Documents.`)
		} catch (error) {
			toast.error(error instanceof Error ? error.message : "Could not save the document.")
		}
	}

	const saveChanges = async () => {
		if (!document) return
		try {
			const updated = await updateMutation.mutateAsync({ id: document.id, data: currentData() })
			onDocumentChange(updated)
			toast.success(`Saved changes to "${updated.title}".`)
		} catch (error) {
			toast.error(error instanceof Error ? error.message : "Could not save the document.")
		}
	}

	const toolbar: SavedDocumentToolbarValue = {
		document,
		canSave,
		atLimit,
		saving: updateMutation.isPending,
		pending,
		openSaveAs: () => setDialogOpen(true),
		saveChanges: () => void saveChanges(),
		openClear: () => setClearOpen(true),
	}

	return (
		<SavedDocumentContext.Provider value={value}>
			<Dialog open={clearOpen} onOpenChange={setClearOpen}>
				<DialogContent className="sm:max-w-md">
					<DialogHeader>
						<DialogTitle>Clear all fields?</DialogTitle>
						<DialogDescription>
							{document
								? `This empties the form. "${document.title}" in My Saved Documents stays as it is unless you click Save changes afterwards.`
								: "This empties the form and discards the working draft for this template."}
						</DialogDescription>
					</DialogHeader>
					<DialogFooter>
						<Button variant="outline" onClick={() => setClearOpen(false)}>
							Cancel
						</Button>
						<Button variant="destructive" onClick={clearForm}>
							Clear
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>
			<TitleDialog
				open={dialogOpen}
				onOpenChange={setDialogOpen}
				heading={document ? "Save as a new document" : "Save document"}
				description="Give it a title you'll recognise in My Saved Documents."
				initialTitle={document ? `${document.title} (copy)` : templateTitle}
				confirmLabel="Save"
				pending={createMutation.isPending}
				onConfirm={saveAsNew}
			/>
			<SavedDocumentToolbarContext.Provider value={toolbar}>
				<React.Fragment key={resetCount}>{children}</React.Fragment>
			</SavedDocumentToolbarContext.Provider>
		</SavedDocumentContext.Provider>
	)
}

/** Shows the saved document title or confirms the working draft is cached in this browser. */
export function SavedDocumentStatus() {
	const toolbar = React.useContext(SavedDocumentToolbarContext)
	if (!toolbar) return null
	if (!toolbar.document) {
		return <span className="text-muted-foreground text-xs">Auto-saved in this browser</span>
	}
	const document = toolbar.document
	return (
		<span
			className="bg-primary/10 text-primary inline-flex max-w-xs items-center gap-1.5 truncate rounded-full px-2.5 py-1 text-xs font-medium"
			title={document.title}
		>
			<span className="bg-primary size-1.5 shrink-0 rounded-full" aria-hidden />
			<span className="truncate">{document.title}</span>
		</span>
	)
}

/**
 * Shows its children only for the working draft. With a saved document open, Save changes
 * stores the work, so a separate Save Draft would just be a second save button.
 */
export function WorkingDraftOnly({ children }: { children: React.ReactNode }) {
	const document = React.useContext(SavedDocumentToolbarContext)?.document
	return document ? null : <>{children}</>
}

/** Empties the form, after a confirmation. Sits apart from the save buttons. */
export function SavedDocumentClearButton({ label = "Clear" }: { label?: string }) {
	const toolbar = React.useContext(SavedDocumentToolbarContext)
	if (!toolbar) return null
	return (
		<Button
			variant="outline"
			size="sm"
			className="text-muted-foreground rounded-full"
			aria-label="Clear"
			onClick={toolbar.openClear}
			disabled={toolbar.pending}
		>
			{label}
		</Button>
	)
}

/** Save as… for a new document; Save changes and Save as new… for an open one. */
export function SavedDocumentSaveButtons() {
	const toolbar = React.useContext(SavedDocumentToolbarContext)
	if (!toolbar?.canSave) return null
	// A disabled button shows no tooltip, so the reason sits on a wrapper around it.
	const saveAs = (
		<span
			title={
				toolbar.atLimit
					? `You can keep up to ${LEGAL_TEMPLATE_SAVED_DOCUMENT_LIMIT} saved documents. Delete one from My Saved Documents to save another.`
					: undefined
			}
		>
			<Button
				variant="outline"
				size="sm"
				onClick={toolbar.openSaveAs}
				disabled={toolbar.pending || toolbar.atLimit}
			>
				{toolbar.document ? "Save as new…" : "Save as…"}
			</Button>
		</span>
	)
	if (!toolbar.document) return saveAs
	return (
		<>
			<Button variant="outline" size="sm" onClick={toolbar.saveChanges} disabled={toolbar.pending}>
				{toolbar.saving ? "Saving…" : "Save changes"}
			</Button>
			{saveAs}
		</>
	)
}

export { TitleDialog as SavedDocumentTitleDialog }
