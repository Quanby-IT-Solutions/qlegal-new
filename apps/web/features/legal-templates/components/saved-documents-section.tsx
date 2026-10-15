"use client"

import * as React from "react"
import { toast } from "sonner"

import { LEGAL_TEMPLATE_SAVED_DOCUMENT_LIMIT } from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import {
	useDeleteLegalTemplateSavedDocumentMutation,
	useLegalTemplateSavedDocumentsQuery,
	useUpdateLegalTemplateSavedDocumentMutation,
	type LegalTemplateSavedDocument,
} from "@/features/legal-templates/api/legal-templates.hooks"
import { SavedDocumentTitleDialog } from "@/features/legal-templates/components/saved-document"
import { LEGAL_TEMPLATES } from "@/features/legal-templates/types"

const TEMPLATE_TITLES = new Map(LEGAL_TEMPLATES.map(template => [template.id, template.title]))

const updatedFormat = new Intl.DateTimeFormat("en-PH", { dateStyle: "medium", timeStyle: "short" })

/** The user's titled saves of filled-in templates, to reopen, rename or delete. */
export function SavedDocumentsSection({
	onOpen,
}: {
	onOpen: (document: LegalTemplateSavedDocument) => void
}) {
	const documentsQuery = useLegalTemplateSavedDocumentsQuery()
	const updateMutation = useUpdateLegalTemplateSavedDocumentMutation()
	const deleteMutation = useDeleteLegalTemplateSavedDocumentMutation()
	const [renaming, setRenaming] = React.useState<LegalTemplateSavedDocument | null>(null)
	const [deleting, setDeleting] = React.useState<LegalTemplateSavedDocument | null>(null)
	const documents = documentsQuery.data ?? []

	if (documents.length === 0) return null

	const rename = async (title: string) => {
		if (!renaming) return
		try {
			await updateMutation.mutateAsync({ id: renaming.id, title })
			setRenaming(null)
		} catch (error) {
			toast.error(error instanceof Error ? error.message : "Could not rename the document.")
		}
	}

	const remove = async () => {
		if (!deleting) return
		try {
			await deleteMutation.mutateAsync({ id: deleting.id })
			toast.success(`Deleted "${deleting.title}".`)
			setDeleting(null)
		} catch (error) {
			toast.error(error instanceof Error ? error.message : "Could not delete the document.")
		}
	}

	return (
		<div className="space-y-3">
			<div className="flex items-center gap-2">
				<h2 className="text-muted-foreground text-sm font-semibold tracking-wide uppercase">
					My Saved Documents
				</h2>
				<span className="bg-muted text-muted-foreground rounded-full px-2 py-0.5 text-[10px] font-medium">
					{documents.length} / {LEGAL_TEMPLATE_SAVED_DOCUMENT_LIMIT}
				</span>
			</div>
			{documents.length >= LEGAL_TEMPLATE_SAVED_DOCUMENT_LIMIT ? (
				<p className="text-muted-foreground -mt-1 text-xs">
					You&apos;ve used all {LEGAL_TEMPLATE_SAVED_DOCUMENT_LIMIT} slots. Delete a document to
					save another.
				</p>
			) : null}
			<div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
				{documents.map(document => (
					<div
						key={document.id}
						className="bg-card hover:border-primary/40 flex flex-col gap-3 rounded-xl border p-4 transition-colors"
					>
						<button
							type="button"
							onClick={() => onOpen(document)}
							className="focus-visible:ring-primary rounded text-left focus-visible:ring-2 focus-visible:outline-none"
						>
							<div className="text-sm leading-snug font-semibold">{document.title}</div>
							<div className="text-muted-foreground mt-1 text-xs">
								{TEMPLATE_TITLES.get(document.templateId) ?? document.templateId}
							</div>
							<div className="text-muted-foreground mt-0.5 text-[11px]">
								Updated {updatedFormat.format(new Date(document.updatedAt))}
							</div>
						</button>
						<div className="flex gap-1.5">
							<Button size="sm" className="h-7 text-xs" onClick={() => onOpen(document)}>
								Open
							</Button>
							<Button
								size="sm"
								variant="outline"
								className="h-7 text-xs"
								onClick={() => setRenaming(document)}
							>
								Rename
							</Button>
							<Button
								size="sm"
								variant="ghost"
								className="text-muted-foreground hover:text-destructive h-7 text-xs"
								onClick={() => setDeleting(document)}
							>
								Delete
							</Button>
						</div>
					</div>
				))}
			</div>

			<SavedDocumentTitleDialog
				open={renaming !== null}
				onOpenChange={open => {
					if (!open) setRenaming(null)
				}}
				heading="Rename document"
				description="Change the title shown in My Saved Documents."
				initialTitle={renaming?.title ?? ""}
				confirmLabel="Rename"
				pending={updateMutation.isPending}
				onConfirm={rename}
			/>

			<Dialog
				open={deleting !== null}
				onOpenChange={open => {
					if (!open) setDeleting(null)
				}}
			>
				<DialogContent className="sm:max-w-md" showCloseButton={!deleteMutation.isPending}>
					<DialogHeader>
						<DialogTitle>Delete saved document?</DialogTitle>
						<DialogDescription>
							&quot;{deleting?.title}&quot; will be removed from My Saved Documents. This cannot be
							undone.
						</DialogDescription>
					</DialogHeader>
					<DialogFooter>
						<Button
							variant="outline"
							onClick={() => setDeleting(null)}
							disabled={deleteMutation.isPending}
						>
							Cancel
						</Button>
						<Button variant="destructive" onClick={remove} disabled={deleteMutation.isPending}>
							{deleteMutation.isPending ? "Deleting…" : "Delete"}
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>
		</div>
	)
}
