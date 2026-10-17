"use client"

import * as React from "react"
import {
	Delete02Icon,
	File01Icon,
	FileEditIcon,
	MoreHorizontalIcon,
	PencilEdit02Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import { LEGAL_TEMPLATE_SAVED_DOCUMENT_LIMIT, PERSONAL_TEMPLATE_LIMIT } from "@repo/contracts"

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
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "@/core/components/ui/dropdown-menu"
import { cn } from "@/core/lib/utils"
import {
	useDeleteLegalTemplateSavedDocumentMutation,
	useLegalTemplateSavedDocumentsQuery,
	useUpdateLegalTemplateSavedDocumentMutation,
	type LegalTemplateSavedDocument,
} from "@/features/legal-templates/api/legal-templates.hooks"
import {
	useDeletePersonalTemplateMutation,
	usePersonalTemplatesQuery,
	useUpdatePersonalTemplateMutation,
} from "@/features/legal-templates/api/personal-templates.hooks"
import { SavedDocumentTitleDialog } from "@/features/legal-templates/components/saved-document"
import { LEGAL_TEMPLATES } from "@/features/legal-templates/types"

const TEMPLATE_TITLES = new Map(LEGAL_TEMPLATES.map(template => [template.id, template.title]))

const editedFormat = new Intl.DateTimeFormat("en-PH", { month: "short", day: "numeric" })

/** One card in My documents: a filled-in template the user saved, or their own Word document. */
type DocumentItem =
	| {
			kind: "saved"
			id: string
			title: string
			detail: string
			updatedAt: string
			saved: LegalTemplateSavedDocument
	  }
	| { kind: "personal"; id: string; title: string; detail: string; updatedAt: string }

const KIND_LABEL: Record<DocumentItem["kind"], string> = {
	saved: "Saved",
	personal: "Personal",
}

/**
 * Everything the ENP has kept, newest first: filled-in templates saved under a title, and
 * their own uploaded Word documents. Each opens in its editor; renaming and deleting sit in
 * the card's ⋯ menu.
 */
export function MyDocumentsSection({
	onOpenSaved,
	onOpenPersonal,
	onUpload,
}: {
	onOpenSaved: (document: LegalTemplateSavedDocument) => void
	onOpenPersonal: (id: string) => void
	onUpload: () => void
}) {
	const savedQuery = useLegalTemplateSavedDocumentsQuery()
	const personalQuery = usePersonalTemplatesQuery()
	const updateSaved = useUpdateLegalTemplateSavedDocumentMutation()
	const deleteSaved = useDeleteLegalTemplateSavedDocumentMutation()
	const updatePersonal = useUpdatePersonalTemplateMutation()
	const deletePersonal = useDeletePersonalTemplateMutation()
	const [renaming, setRenaming] = React.useState<DocumentItem | null>(null)
	const [deleting, setDeleting] = React.useState<DocumentItem | null>(null)

	const saved = savedQuery.data ?? []
	const personal = personalQuery.data ?? []
	const items: DocumentItem[] = [
		...saved.map(document => ({
			kind: "saved" as const,
			id: document.id,
			title: document.title,
			detail: TEMPLATE_TITLES.get(document.templateId) ?? "Template",
			updatedAt: document.updatedAt,
			saved: document,
		})),
		...personal.map(template => ({
			kind: "personal" as const,
			id: template.id,
			title: template.title,
			detail: template.description || "Word document",
			updatedAt: template.updatedAt,
		})),
	].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))

	const open = (item: DocumentItem) =>
		item.kind === "saved" ? onOpenSaved(item.saved) : onOpenPersonal(item.id)

	const rename = async (title: string) => {
		if (!renaming) return
		try {
			if (renaming.kind === "saved") await updateSaved.mutateAsync({ id: renaming.id, title })
			else await updatePersonal.mutateAsync({ id: renaming.id, title })
			setRenaming(null)
		} catch (error) {
			toast.error(error instanceof Error ? error.message : "Could not rename.")
		}
	}

	const remove = async () => {
		if (!deleting) return
		try {
			if (deleting.kind === "saved") await deleteSaved.mutateAsync({ id: deleting.id })
			else await deletePersonal.mutateAsync({ id: deleting.id })
			toast.success(`Deleted "${deleting.title}".`)
			setDeleting(null)
		} catch (error) {
			toast.error(error instanceof Error ? error.message : "Could not delete.")
		}
	}

	if (savedQuery.isLoading && personalQuery.isLoading) return null

	return (
		<section className="space-y-3" aria-labelledby="my-documents-heading">
			<div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
				<h2 id="my-documents-heading" className="text-base font-semibold">
					My documents
				</h2>
				<p className="text-muted-foreground text-xs">
					Saved {saved.length} of {LEGAL_TEMPLATE_SAVED_DOCUMENT_LIMIT}
					<span className="mx-1.5" aria-hidden>
						·
					</span>
					Personal {personal.length} of {PERSONAL_TEMPLATE_LIMIT}
				</p>
			</div>

			{items.length === 0 ? (
				<div className="text-muted-foreground flex flex-wrap items-center justify-between gap-3 rounded-lg border border-dashed px-4 py-3 text-sm">
					<span>
						Nothing here yet. Save a filled-in template, or upload your own Word document.
					</span>
					<Button variant="outline" size="sm" onClick={onUpload}>
						Upload template
					</Button>
				</div>
			) : (
				<ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
					{items.map(item => (
						<li
							key={`${item.kind}-${item.id}`}
							className="bg-card hover:border-primary/40 group relative flex items-center gap-3 rounded-lg border p-3 transition-colors"
						>
							<span
								className={cn(
									"flex size-9 shrink-0 items-center justify-center rounded-md",
									item.kind === "personal"
										? "bg-muted text-foreground/70"
										: "bg-primary/10 text-primary"
								)}
								aria-hidden
							>
								<HugeiconsIcon
									icon={item.kind === "personal" ? FileEditIcon : File01Icon}
									className="size-4.5"
								/>
							</span>
							<button
								type="button"
								onClick={() => open(item)}
								className="focus-visible:after:ring-primary min-w-0 flex-1 text-left after:absolute after:inset-0 after:rounded-lg focus-visible:outline-none focus-visible:after:ring-2"
							>
								<span className="block truncate text-sm font-medium">{item.title}</span>
								<span className="text-muted-foreground block truncate text-xs">
									{KIND_LABEL[item.kind]} · {item.detail} ·{" "}
									{editedFormat.format(new Date(item.updatedAt))}
								</span>
							</button>
							<DropdownMenu>
								<DropdownMenuTrigger
									render={
										<Button
											variant="ghost"
											size="icon"
											className="relative z-10 size-8 shrink-0"
											aria-label={`Actions for ${item.title}`}
										/>
									}
								>
									<HugeiconsIcon icon={MoreHorizontalIcon} className="size-4" />
								</DropdownMenuTrigger>
								<DropdownMenuContent align="end">
									<DropdownMenuItem onClick={() => open(item)}>Open</DropdownMenuItem>
									<DropdownMenuItem onClick={() => setRenaming(item)}>
										<HugeiconsIcon icon={PencilEdit02Icon} />
										Rename
									</DropdownMenuItem>
									<DropdownMenuSeparator />
									<DropdownMenuItem variant="destructive" onClick={() => setDeleting(item)}>
										<HugeiconsIcon icon={Delete02Icon} />
										Delete
									</DropdownMenuItem>
								</DropdownMenuContent>
							</DropdownMenu>
						</li>
					))}
				</ul>
			)}

			<SavedDocumentTitleDialog
				open={renaming !== null}
				onOpenChange={next => {
					if (!next) setRenaming(null)
				}}
				heading="Rename"
				description="Change the name shown in My documents."
				initialTitle={renaming?.title ?? ""}
				confirmLabel="Rename"
				pending={updateSaved.isPending || updatePersonal.isPending}
				onConfirm={rename}
			/>

			<Dialog
				open={deleting !== null}
				onOpenChange={next => {
					if (!next) setDeleting(null)
				}}
			>
				<DialogContent className="sm:max-w-md">
					<DialogHeader>
						<DialogTitle>Delete &ldquo;{deleting?.title}&rdquo;?</DialogTitle>
						<DialogDescription>This can&apos;t be undone.</DialogDescription>
					</DialogHeader>
					<DialogFooter>
						<Button variant="outline" onClick={() => setDeleting(null)}>
							Cancel
						</Button>
						<Button
							variant="destructive"
							onClick={() => void remove()}
							disabled={deleteSaved.isPending || deletePersonal.isPending}
						>
							Delete
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>
		</section>
	)
}
