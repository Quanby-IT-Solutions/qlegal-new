"use client"

import * as React from "react"
import { File01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import { PERSONAL_TEMPLATE_LIMIT, type PersonalTemplateSummary } from "@repo/contracts"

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
	useDeletePersonalTemplateMutation,
	usePersonalTemplatesQuery,
	useUpdatePersonalTemplateMutation,
} from "@/features/legal-templates/api/personal-templates.hooks"
import { SavedDocumentTitleDialog } from "@/features/legal-templates/components/saved-document"

const updatedFormat = new Intl.DateTimeFormat("en-PH", { dateStyle: "medium", timeStyle: "short" })

/** The ENP's uploaded Word documents, to open in the editor, rename or delete. */
export function PersonalTemplatesSection({
	onOpen,
	onUpload,
}: {
	onOpen: (id: string) => void
	onUpload: () => void
}) {
	const templatesQuery = usePersonalTemplatesQuery()
	const updateMutation = useUpdatePersonalTemplateMutation()
	const deleteMutation = useDeletePersonalTemplateMutation()
	const [renaming, setRenaming] = React.useState<PersonalTemplateSummary | null>(null)
	const [deleting, setDeleting] = React.useState<PersonalTemplateSummary | null>(null)
	const templates = templatesQuery.data ?? []

	const rename = async (title: string) => {
		if (!renaming) return
		try {
			await updateMutation.mutateAsync({ id: renaming.id, title })
			setRenaming(null)
		} catch (error) {
			toast.error(error instanceof Error ? error.message : "Could not rename the template.")
		}
	}

	const remove = async () => {
		if (!deleting) return
		try {
			await deleteMutation.mutateAsync({ id: deleting.id })
			toast.success(`Deleted "${deleting.title}".`)
			setDeleting(null)
		} catch (error) {
			toast.error(error instanceof Error ? error.message : "Could not delete the template.")
		}
	}

	return (
		<div className="space-y-3">
			<div>
				<div className="flex items-center gap-2">
					<h2 className="text-muted-foreground text-sm font-semibold tracking-wide uppercase">
						Personal Templates
					</h2>
					<span className="bg-muted text-muted-foreground rounded-full px-2 py-0.5 text-[10px] font-medium">
						{templates.length} / {PERSONAL_TEMPLATE_LIMIT}
					</span>
				</div>
				<p className="text-muted-foreground mt-0.5 text-xs">
					Your own Word documents, editable here like a word processor.
				</p>
			</div>

			{templatesQuery.isLoading ? null : templates.length === 0 ? (
				<button
					type="button"
					onClick={onUpload}
					className="text-muted-foreground hover:border-primary/50 hover:text-foreground focus-visible:ring-primary flex w-full flex-col items-center gap-1 rounded-xl border border-dashed p-6 text-center text-xs transition-colors focus-visible:ring-2 focus-visible:outline-none"
				>
					<span className="text-foreground text-sm font-medium">No personal templates yet</span>
					Upload a .docx to edit it and export it as PDF.
				</button>
			) : (
				<div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
					{templates.map(template => (
						<div
							key={template.id}
							className="bg-card hover:border-primary/40 flex flex-col gap-3 rounded-xl border p-4 transition-colors"
						>
							<button
								type="button"
								onClick={() => onOpen(template.id)}
								className="focus-visible:ring-primary flex items-start gap-3 rounded text-left focus-visible:ring-2 focus-visible:outline-none"
							>
								<span className="bg-primary/10 text-primary flex size-9 shrink-0 items-center justify-center rounded-lg">
									<HugeiconsIcon icon={File01Icon} className="size-4.5" />
								</span>
								<span className="min-w-0">
									<span className="flex items-center gap-2">
										<span className="truncate text-sm leading-snug font-semibold">
											{template.title}
										</span>
										<span className="bg-primary/10 text-primary shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium">
											Personal
										</span>
									</span>
									{template.description ? (
										<span className="text-muted-foreground mt-1 line-clamp-2 block text-xs">
											{template.description}
										</span>
									) : null}
									<span className="text-muted-foreground mt-0.5 block text-[11px]">
										Edited {updatedFormat.format(new Date(template.updatedAt))}
									</span>
								</span>
							</button>
							<div className="flex gap-1.5">
								<Button size="sm" className="h-7 text-xs" onClick={() => onOpen(template.id)}>
									Edit
								</Button>
								<Button
									size="sm"
									variant="outline"
									className="h-7 text-xs"
									onClick={() => setRenaming(template)}
								>
									Rename
								</Button>
								<Button
									size="sm"
									variant="ghost"
									className="text-muted-foreground hover:text-destructive h-7 text-xs"
									onClick={() => setDeleting(template)}
								>
									Delete
								</Button>
							</div>
						</div>
					))}
				</div>
			)}

			<SavedDocumentTitleDialog
				open={renaming !== null}
				onOpenChange={open => {
					if (!open) setRenaming(null)
				}}
				heading="Rename template"
				description="Change the name shown in Personal Templates."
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
				<DialogContent className="sm:max-w-md">
					<DialogHeader>
						<DialogTitle>Delete this template?</DialogTitle>
						<DialogDescription>
							&ldquo;{deleting?.title}&rdquo; and all your edits to it will be removed. This
							can&apos;t be undone.
						</DialogDescription>
					</DialogHeader>
					<DialogFooter>
						<Button variant="outline" onClick={() => setDeleting(null)}>
							Cancel
						</Button>
						<Button
							variant="destructive"
							onClick={() => void remove()}
							disabled={deleteMutation.isPending}
						>
							{deleteMutation.isPending ? "Deleting…" : "Delete"}
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>
		</div>
	)
}
