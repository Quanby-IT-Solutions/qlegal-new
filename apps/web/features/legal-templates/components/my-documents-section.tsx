"use client"

import * as React from "react"
import {
	Add01Icon,
	ArrowRight02Icon,
	CloudUploadIcon,
	Delete02Icon,
	Doc01Icon,
	File01Icon,
	FileAddIcon,
	FolderLibraryIcon,
	MoreVerticalIcon,
	PencilEdit02Icon,
	Search01Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react"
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
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/core/components/ui/input-group"
import { NativeSelect, NativeSelectOption } from "@/core/components/ui/native-select"
import { cn } from "@/core/lib/utils"
import {
	useDeleteLegalTemplateSavedDocumentMutation,
	useLegalTemplateSavedDocumentsQuery,
	useUpdateLegalTemplateSavedDocumentMutation,
	type LegalTemplateSavedDocument,
} from "@/features/legal-templates/api/legal-templates.hooks"
import {
	useCreateBlankPersonalTemplateMutation,
	useDeletePersonalTemplateMutation,
	usePersonalTemplatesQuery,
	useUpdatePersonalTemplateMutation,
} from "@/features/legal-templates/api/personal-templates.hooks"
import { SavedDocumentTitleDialog } from "@/features/legal-templates/components/saved-document"
import { LEGAL_TEMPLATES } from "@/features/legal-templates/types"

const TEMPLATE_TITLES = new Map(LEGAL_TEMPLATES.map(template => [template.id, template.title]))
const dateFormat = new Intl.DateTimeFormat("en-PH", { dateStyle: "medium" })

/** Rows shown before "View all". */
const PREVIEW_ROWS = 3

type Row = { id: string; title: string; detail: string; updatedAt: string }
type SortOrder = "recent" | "name"

/** A small search box with a magnifier, shared by the panels and the template list. */
export function SearchField({
	value,
	onChange,
	placeholder,
	label,
	className,
}: {
	value: string
	onChange: (value: string) => void
	placeholder: string
	label: string
	className?: string
}) {
	return (
		<InputGroup className={cn("bg-background h-8", className)}>
			<InputGroupAddon aria-hidden>
				<HugeiconsIcon icon={Search01Icon} className="size-4" />
			</InputGroupAddon>
			<InputGroupInput
				type="search"
				value={value}
				onChange={event => onChange(event.target.value)}
				placeholder={placeholder}
				aria-label={label}
			/>
		</InputGroup>
	)
}

/** One side of My Documents: a searchable, sortable list of the user's own items. */
function DocumentPanel({
	title,
	subtitle,
	icon,
	tone,
	kindLabel,
	rows,
	limit,
	emptyText,
	action,
	onOpen,
	onRename,
	onDelete,
}: {
	title: string
	subtitle: string
	icon: IconSvgElement
	tone: "primary" | "emerald"
	kindLabel: string
	rows: Row[]
	limit: number
	emptyText: string
	action?: React.ReactNode
	onOpen: (row: Row) => void
	onRename: (row: Row) => void
	onDelete: (row: Row) => void
}) {
	const [query, setQuery] = React.useState("")
	const [sort, setSort] = React.useState<SortOrder>("recent")
	const [showAll, setShowAll] = React.useState(false)
	const headingId = React.useId()

	const needle = query.trim().toLowerCase()
	const filtered = rows
		.filter(row => !needle || `${row.title} ${row.detail}`.toLowerCase().includes(needle))
		.sort((a, b) =>
			sort === "name" ? a.title.localeCompare(b.title) : b.updatedAt.localeCompare(a.updatedAt)
		)
	const visible = showAll ? filtered : filtered.slice(0, PREVIEW_ROWS)
	const tint =
		tone === "primary"
			? { panel: "border-primary/15 bg-primary/[0.03]", tile: "bg-primary/10 text-primary" }
			: {
					panel: "border-emerald-500/20 bg-emerald-500/[0.04]",
					tile: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
				}

	return (
		<section
			aria-labelledby={headingId}
			className={cn("flex min-w-0 flex-col gap-3 rounded-xl border p-4", tint.panel)}
		>
			<div className="flex items-start gap-3">
				<span
					className={cn("flex size-10 shrink-0 items-center justify-center rounded-lg", tint.tile)}
				>
					<HugeiconsIcon icon={icon} className="size-5" />
				</span>
				<div className="min-w-0 flex-1">
					<h3 id={headingId} className="text-sm font-semibold">
						{title}{" "}
						<span className="text-muted-foreground font-normal">
							· {rows.length} of {limit}
						</span>
					</h3>
					<p className="text-muted-foreground text-xs">{subtitle}</p>
				</div>
				{action}
			</div>

			{rows.length > 0 ? (
				<div className="flex flex-wrap items-center gap-2">
					<SearchField
						value={query}
						onChange={setQuery}
						placeholder={`Search ${title.toLowerCase()}…`}
						label={`Search ${title.toLowerCase()}`}
						className="min-w-40 flex-1"
					/>
					<NativeSelect
						size="sm"
						value={sort}
						onChange={event => setSort(event.target.value as SortOrder)}
						aria-label={`Sort ${title.toLowerCase()}`}
						className="bg-background rounded-lg"
					>
						<NativeSelectOption value="recent">Recently updated</NativeSelectOption>
						<NativeSelectOption value="name">Name A–Z</NativeSelectOption>
					</NativeSelect>
				</div>
			) : null}

			{rows.length === 0 ? (
				<p className="text-muted-foreground bg-background rounded-lg border border-dashed px-3 py-4 text-center text-xs">
					{emptyText}
				</p>
			) : filtered.length === 0 ? (
				<p className="text-muted-foreground bg-background rounded-lg border px-3 py-4 text-center text-xs">
					No matches for &ldquo;{query.trim()}&rdquo;.
				</p>
			) : (
				<ul className="bg-background divide-y overflow-hidden rounded-lg border">
					{visible.map(row => (
						<li
							key={row.id}
							className="hover:bg-muted/40 relative flex items-center gap-3 px-3 py-2.5"
						>
							<span
								className={cn(
									"flex size-8 shrink-0 items-center justify-center rounded-md",
									tint.tile
								)}
								aria-hidden
							>
								<HugeiconsIcon icon={icon} className="size-4" />
							</span>
							<button
								type="button"
								onClick={() => onOpen(row)}
								className="focus-visible:after:ring-primary min-w-0 flex-1 text-left after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-inset"
							>
								<span className="block truncate text-sm font-medium">{row.title}</span>
								<span className="text-muted-foreground block truncate text-xs">
									{kindLabel} · {row.detail} · {dateFormat.format(new Date(row.updatedAt))}
								</span>
							</button>
							<DropdownMenu>
								<DropdownMenuTrigger
									render={
										<Button
											variant="ghost"
											size="icon"
											className="relative z-10 size-7 shrink-0"
											aria-label={`Actions for ${row.title}`}
										/>
									}
								>
									<HugeiconsIcon icon={MoreVerticalIcon} className="size-4" />
								</DropdownMenuTrigger>
								<DropdownMenuContent align="end">
									<DropdownMenuItem onClick={() => onOpen(row)}>Open</DropdownMenuItem>
									<DropdownMenuItem onClick={() => onRename(row)}>
										<HugeiconsIcon icon={PencilEdit02Icon} />
										Rename
									</DropdownMenuItem>
									<DropdownMenuSeparator />
									<DropdownMenuItem variant="destructive" onClick={() => onDelete(row)}>
										<HugeiconsIcon icon={Delete02Icon} />
										Delete
									</DropdownMenuItem>
								</DropdownMenuContent>
							</DropdownMenu>
						</li>
					))}
				</ul>
			)}

			{filtered.length > PREVIEW_ROWS ? (
				<button
					type="button"
					onClick={() => setShowAll(current => !current)}
					className="text-primary inline-flex items-center gap-1 self-start text-xs font-medium hover:underline"
				>
					{showAll ? "Show less" : `View all ${filtered.length}`}
					<HugeiconsIcon
						icon={ArrowRight02Icon}
						className={cn("size-3.5 transition-transform", showAll && "-rotate-90")}
					/>
				</button>
			) : null}
		</section>
	)
}

type Pending = { kind: "saved" | "personal"; row: Row }

/**
 * Everything the ENP keeps: their own Word documents (My Templates) beside the filled-in
 * templates they saved under a title (Saved Documents).
 */
export function MyDocumentsSection({
	onOpenSaved,
	onOpenPersonal,
	onUpload,
	uploadDisabled,
}: {
	onOpenSaved: (document: LegalTemplateSavedDocument) => void
	onOpenPersonal: (id: string) => void
	onUpload: () => void
	uploadDisabled?: boolean
}) {
	const savedQuery = useLegalTemplateSavedDocumentsQuery()
	const personalQuery = usePersonalTemplatesQuery()
	const updateSaved = useUpdateLegalTemplateSavedDocumentMutation()
	const deleteSaved = useDeleteLegalTemplateSavedDocumentMutation()
	const updatePersonal = useUpdatePersonalTemplateMutation()
	const deletePersonal = useDeletePersonalTemplateMutation()
	const [renaming, setRenaming] = React.useState<Pending | null>(null)
	const [deleting, setDeleting] = React.useState<Pending | null>(null)
	const [namingBlank, setNamingBlank] = React.useState(false)
	const createBlank = useCreateBlankPersonalTemplateMutation()

	const startBlank = async (title: string) => {
		try {
			const created = await createBlank.mutateAsync({ title })
			setNamingBlank(false)
			onOpenPersonal(created.id)
		} catch (error) {
			toast.error(error instanceof Error ? error.message : "Could not create the document.")
		}
	}

	const savedDocuments = savedQuery.data ?? []
	const savedRows: Row[] = savedDocuments.map(document => ({
		id: document.id,
		title: document.title,
		detail: TEMPLATE_TITLES.get(document.templateId) ?? "Template",
		updatedAt: document.updatedAt,
	}))
	const personalRows: Row[] = (personalQuery.data ?? []).map(template => ({
		id: template.id,
		title: template.title,
		detail: template.description || "Word document",
		updatedAt: template.updatedAt,
	}))

	const rename = async (title: string) => {
		if (!renaming) return
		try {
			if (renaming.kind === "saved") await updateSaved.mutateAsync({ id: renaming.row.id, title })
			else await updatePersonal.mutateAsync({ id: renaming.row.id, title })
			setRenaming(null)
		} catch (error) {
			toast.error(error instanceof Error ? error.message : "Could not rename.")
		}
	}

	const remove = async () => {
		if (!deleting) return
		try {
			if (deleting.kind === "saved") await deleteSaved.mutateAsync({ id: deleting.row.id })
			else await deletePersonal.mutateAsync({ id: deleting.row.id })
			toast.success(`Deleted "${deleting.row.title}".`)
			setDeleting(null)
		} catch (error) {
			toast.error(error instanceof Error ? error.message : "Could not delete.")
		}
	}

	return (
		<section
			aria-labelledby="my-documents-heading"
			className="bg-muted/30 space-y-4 rounded-2xl border p-4 sm:p-5"
		>
			<div className="flex items-center gap-3">
				<span className="bg-primary/10 text-primary flex size-10 items-center justify-center rounded-lg">
					<HugeiconsIcon icon={FolderLibraryIcon} className="size-5" />
				</span>
				<div>
					<h2 id="my-documents-heading" className="text-base font-semibold">
						My Documents
					</h2>
					<p className="text-muted-foreground text-xs">
						Your personal templates and saved documents.
					</p>
				</div>
			</div>

			<div className="grid gap-4 lg:grid-cols-2">
				<DocumentPanel
					title="My Templates"
					subtitle="Your own documents, uploaded or written here, to reuse."
					icon={Doc01Icon}
					tone="primary"
					kindLabel="Personal"
					rows={personalRows}
					limit={PERSONAL_TEMPLATE_LIMIT}
					emptyText="No templates yet. Use New template to upload a Word document or start a blank one."
					action={
						<DropdownMenu>
							<DropdownMenuTrigger
								render={
									<Button
										variant="outline"
										size="sm"
										disabled={uploadDisabled}
										className="bg-background shrink-0"
									/>
								}
							>
								<HugeiconsIcon icon={Add01Icon} className="size-4" />
								New template
							</DropdownMenuTrigger>
							<DropdownMenuContent align="end" className="w-64">
								<DropdownMenuItem onClick={onUpload} className="items-start py-2">
									<HugeiconsIcon icon={CloudUploadIcon} className="mt-0.5" />
									<span>
										<span className="block font-medium">Upload Word document</span>
										<span className="text-muted-foreground block text-xs">
											Edit a .docx you already have
										</span>
									</span>
								</DropdownMenuItem>
								<DropdownMenuItem onClick={() => setNamingBlank(true)} className="items-start py-2">
									<HugeiconsIcon icon={FileAddIcon} className="mt-0.5" />
									<span>
										<span className="block font-medium">Blank document</span>
										<span className="text-muted-foreground block text-xs">
											Start from an empty page
										</span>
									</span>
								</DropdownMenuItem>
							</DropdownMenuContent>
						</DropdownMenu>
					}
					onOpen={row => onOpenPersonal(row.id)}
					onRename={row => setRenaming({ kind: "personal", row })}
					onDelete={row => setDeleting({ kind: "personal", row })}
				/>
				<DocumentPanel
					title="Saved Documents"
					subtitle="Templates you filled in and saved under a title."
					icon={File01Icon}
					tone="emerald"
					kindLabel="Saved"
					rows={savedRows}
					limit={LEGAL_TEMPLATE_SAVED_DOCUMENT_LIMIT}
					emptyText="Nothing saved yet. Open a template and use Save as… to keep it here."
					onOpen={row => {
						const document = savedDocuments.find(saved => saved.id === row.id)
						if (document) onOpenSaved(document)
					}}
					onRename={row => setRenaming({ kind: "saved", row })}
					onDelete={row => setDeleting({ kind: "saved", row })}
				/>
			</div>

			<SavedDocumentTitleDialog
				open={namingBlank}
				onOpenChange={setNamingBlank}
				heading="New blank document"
				description="Name it; you can change the name later."
				initialTitle="Untitled document"
				confirmLabel="Create"
				pending={createBlank.isPending}
				onConfirm={startBlank}
			/>

			<SavedDocumentTitleDialog
				open={renaming !== null}
				onOpenChange={next => {
					if (!next) setRenaming(null)
				}}
				heading="Rename"
				description="Change the name shown in My Documents."
				initialTitle={renaming?.row.title ?? ""}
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
						<DialogTitle>Delete &ldquo;{deleting?.row.title}&rdquo;?</DialogTitle>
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
