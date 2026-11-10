"use client"

import { useState } from "react"
import { Loader2 } from "lucide-react"

import type { Recipient } from "./field-model.js"
import {
	Button,
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
	Input,
	Label,
} from "./ui.js"

/**
 * Prop surface — Phase 6 wiring notes
 *
 * | prop           | wired to                                                      |
 * | -------------- | ------------------------------------------------------------- |
 * | `open`         | local UI state in the canvas                                  |
 * | `onOpenChange` | local UI state in the canvas                                  |
 * | `recipients`   | the document's recipients, in display order                   |
 * | `fieldCount`   | the canvas's current working-copy field count                 |
 * | `isSaving`     | pending flag of the "save layout" mutation                    |
 * | `onSave`       | POST a named layout (`{ name, roleLabels }` + measured page)   |
 * | `categories`   | distinct categories from the document-template list           |
 */
type Props = {
	/**
	 * What is being saved.
	 *
	 * A layout and a template ask for exactly the same two things — a name and
	 * a label per signer role — and differ only in what that produces. One
	 * dialog with two sets of copy beats a near-identical second file that has
	 * to be kept in step with this one.
	 */
	variant?: "layout" | "template"
	open: boolean
	onOpenChange: (open: boolean) => void
	recipients: Recipient[]
	fieldCount: number
	isSaving: boolean
	/**
	 * The categories already in use, offered as suggestions.
	 *
	 * Suggestions rather than a closed list: the set of document types is the
	 * business's to extend, but matching is verbatim, so without them "Affidavit"
	 * and "affidavits" become two headings for one kind of document. Only read
	 * in the template variant — layouts have no category.
	 */
	categories?: readonly string[]
	onSave: (input: { name: string; roleLabels: string[]; category?: string }) => void
}

/**
 * Names a layout and the signer slots inside it.
 *
 * The role labels are the point of the dialog: a layout is reused on documents
 * signed by different people, so "Lawyer" and "Client" are what carry meaning
 * across, not the names of whoever happens to be on this document.
 */
export function SaveLayoutDialog({
	variant = "layout",
	open,
	onOpenChange,
	recipients,
	fieldCount,
	isSaving,
	categories = [],
	onSave,
}: Props) {
	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="z-[120] sm:max-w-md" overlayClassName="z-[120]">
				{/* Mounted only while open, so each visit starts from a clean form
				    via state initialisers rather than an effect that resets it. */}
				{open && (
					<SaveLayoutForm
						recipients={recipients}
						fieldCount={fieldCount}
						isSaving={isSaving}
						onSave={onSave}
						variant={variant}
						categories={categories}
						onCancel={() => onOpenChange(false)}
					/>
				)}
			</DialogContent>
		</Dialog>
	)
}

function SaveLayoutForm({
	recipients,
	fieldCount,
	isSaving,
	onSave,
	onCancel,
	variant,
	categories,
}: Pick<Props, "recipients" | "fieldCount" | "isSaving" | "onSave"> & {
	variant: "layout" | "template"
	categories: readonly string[]
	onCancel: () => void
}) {
	const [name, setName] = useState("")
	const [category, setCategory] = useState("")
	const [labels, setLabels] = useState<string[]>(() =>
		recipients.map((recipient, index) => recipient.name || `Recipient ${index + 1}`)
	)

	const canSave = name.trim().length > 0 && !isSaving
	const isTemplate = variant === "template"

	return (
		<>
			<DialogHeader>
				<DialogTitle>{isTemplate ? "Save as a template" : "Save this layout"}</DialogTitle>
				<DialogDescription>
					{isTemplate
						? `Saves this document itself — the file and its ${fieldCount} ${fieldCount === 1 ? "field" : "fields"} — so anyone can issue it again without preparing it from scratch.`
						: `Saves the ${fieldCount} ${fieldCount === 1 ? "field" : "fields"} currently on this document so you can drop them onto another document in one click.`}
				</DialogDescription>
			</DialogHeader>

			<div className="space-y-4">
				<div className="space-y-2">
					<Label htmlFor="layout-name">{isTemplate ? "Template name" : "Layout name"}</Label>
					<Input
						id="layout-name"
						value={name}
						onChange={event => setName(event.target.value)}
						placeholder={isTemplate ? "Affidavit of Loss" : "Lawyer + client contract"}
						autoFocus
					/>
					<p className="text-muted-foreground text-xs">
						{isTemplate
							? "Everyone can use this template, so name it after the document rather than the people on it."
							: "Saving under a name you have used before replaces that layout."}
					</p>
				</div>

				{isTemplate && (
					<div className="space-y-2">
						<Label htmlFor="template-category">Document type (optional)</Label>
						{/* A plain input with a datalist rather than a select: the list is
						    only ever a suggestion, and a new kind of document must not
						    need a code change to become selectable. */}
						<Input
							id="template-category"
							list="template-category-options"
							value={category}
							onChange={event => setCategory(event.target.value)}
							placeholder="Affidavit"
						/>
						<datalist id="template-category-options">
							{categories.map(option => (
								<option key={option} value={option} />
							))}
						</datalist>
						<p className="text-muted-foreground text-xs">
							Groups this template in the picker. Pick an existing type where one fits.
						</p>
					</div>
				)}

				{recipients.length > 0 && (
					<div className="space-y-2">
						<Label>Who is each signer, by role?</Label>
						<p className="text-muted-foreground text-xs">
							{isTemplate
								? 'These become the template\'s roles. Name the part — "Affiant", "Notary" — not whoever happens to be signing this copy.'
								: "These names travel with the layout. On another document, signer 1 gets the fields you placed for signer 1 here."}
						</p>
						<div className="space-y-2">
							{recipients.map((recipient, index) => (
								<div key={recipient.id} className="flex items-center gap-2">
									<span className="text-muted-foreground w-16 shrink-0 text-xs">
										Signer {index + 1}
									</span>
									<Input
										value={labels[index] ?? ""}
										onChange={event =>
											setLabels(current =>
												current.map((label, i) => (i === index ? event.target.value : label))
											)
										}
										placeholder={`Recipient ${index + 1}`}
									/>
								</div>
							))}
						</div>
					</div>
				)}
			</div>

			<DialogFooter>
				<Button variant="outline" onClick={onCancel} disabled={isSaving}>
					Cancel
				</Button>
				<Button
					onClick={() =>
						onSave({
							name: name.trim(),
							roleLabels: labels,
							category: isTemplate ? category.trim() || undefined : undefined,
						})
					}
					disabled={!canSave}
				>
					{isSaving && <Loader2 className="mr-2 size-4 animate-spin" />}
					{isTemplate ? "Save template" : "Save layout"}
				</Button>
			</DialogFooter>
		</>
	)
}
