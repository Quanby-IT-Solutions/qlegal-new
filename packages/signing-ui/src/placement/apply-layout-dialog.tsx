"use client"

import { useMemo, useState } from "react"
import { AlertTriangle, Loader2, Trash2 } from "lucide-react"

import { requiredRecipientCount, type FieldLayout } from "@repo/qsign-contracts/field-geometry"

import { cn } from "../cn.js"
import type { Recipient } from "./field-model.js"
import {
	Alert,
	AlertDescription,
	Button,
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
	Label,
} from "./ui.js"

export type SavedLayout = {
	id: string
	name: string
	layout: FieldLayout
}

/**
 * Prop surface — Phase 6 wiring notes
 *
 * | prop           | wired to                                                     |
 * | -------------- | ------------------------------------------------------------ |
 * | `open`         | local UI state in the canvas                                 |
 * | `onOpenChange` | local UI state in the canvas                                 |
 * | `layouts`      | GET the signed-in user's saved field layouts                 |
 * | `isLoading`    | pending flag of that list query                              |
 * | `recipients`   | the document's recipients, in display order                  |
 * | `isApplying`   | the canvas's own "applying a layout" flag                    |
 * | `onApply`      | handled in the canvas (pure maths + `onSaveFields`)          |
 * | `onDelete`     | DELETE a saved layout by id                                  |
 */
type Props = {
	open: boolean
	onOpenChange: (open: boolean) => void
	layouts: SavedLayout[]
	isLoading: boolean
	recipients: Recipient[]
	isApplying: boolean
	onApply: (input: { layout: SavedLayout; createMissing: boolean }) => void
	onDelete: (templateId: string) => void
}

/**
 * Picks a saved layout and shows what applying it will do.
 *
 * The preview matters more than it looks: a layout carries signer slots, and
 * the document being prepared usually has fewer recipients than the layout
 * needs — often none at all. Showing the gap, and offering to fill it, is what
 * turns this from "fields appear, half of them unassigned" into one click.
 */
export function ApplyLayoutDialog({
	open,
	onOpenChange,
	layouts,
	isLoading,
	recipients,
	isApplying,
	onApply,
	onDelete,
}: Props) {
	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="z-[120] sm:max-w-lg" overlayClassName="z-[120]">
				<DialogHeader>
					<DialogTitle>Apply a saved layout</DialogTitle>
					<DialogDescription>
						Places the fields from a layout onto this document. You can undo it with Ctrl+Z.
					</DialogDescription>
				</DialogHeader>

				{/* Mounted only while open, so the selection resets per visit via a
				    state initialiser rather than an effect. */}
				{open && (
					<ApplyLayoutBody
						layouts={layouts}
						isLoading={isLoading}
						recipients={recipients}
						isApplying={isApplying}
						onApply={onApply}
						onDelete={onDelete}
						onCancel={() => onOpenChange(false)}
					/>
				)}
			</DialogContent>
		</Dialog>
	)
}

function ApplyLayoutBody({
	layouts,
	isLoading,
	recipients,
	isApplying,
	onApply,
	onDelete,
	onCancel,
}: Omit<Props, "open" | "onOpenChange"> & { onCancel: () => void }) {
	const [selectedId, setSelectedId] = useState<string | null>(() => layouts[0]?.id ?? null)

	const selected = useMemo(
		() => layouts.find(layout => layout.id === selectedId) ?? layouts[0] ?? null,
		[layouts, selectedId]
	)

	const needed = selected ? requiredRecipientCount(selected.layout) : 0
	const missing = Math.max(0, needed - recipients.length)

	return (
		<>
			{isLoading ? (
				<div className="flex items-center justify-center py-8">
					<Loader2 className="text-muted-foreground size-6 animate-spin" />
				</div>
			) : layouts.length === 0 ? (
				<p className="text-muted-foreground py-6 text-center text-sm">
					No saved layouts yet. Place your fields, then use &ldquo;Save this layout&rdquo;.
				</p>
			) : (
				<div className="space-y-4">
					<div className="max-h-56 space-y-2 overflow-y-auto">
						{layouts.map(layout => (
							<div
								key={layout.id}
								className={cn(
									"flex items-center gap-2 rounded-xl border p-3 transition-colors",
									layout.id === selected?.id ? "border-primary bg-primary/5" : "hover:bg-muted/50"
								)}
							>
								<button
									type="button"
									className="min-w-0 flex-1 text-left"
									onClick={() => setSelectedId(layout.id)}
								>
									<p className="truncate text-sm font-medium">{layout.name}</p>
									<p className="text-muted-foreground text-xs">
										{layout.layout.fields.length}{" "}
										{layout.layout.fields.length === 1 ? "field" : "fields"} ·{" "}
										{layout.layout.roles.map(role => role.label).join(", ")}
									</p>
								</button>
								<Button
									variant="ghost"
									size="sm"
									className="size-7 shrink-0 p-0 text-red-500 hover:text-red-700"
									onClick={() => onDelete(layout.id)}
									title={`Delete ${layout.name}`}
									disabled={isApplying}
								>
									<Trash2 className="size-3.5" />
								</Button>
							</div>
						))}
					</div>

					{selected && (
						<div className="space-y-2 rounded-xl border p-3">
							<Label className="text-xs">What will happen</Label>
							<ul className="space-y-1 text-sm">
								{selected.layout.roles.slice(0, needed).map((role, index) => (
									<li key={role.index} className="flex flex-wrap items-center gap-2">
										<span className="font-medium">{role.label}</span>
										<span className="text-muted-foreground">→</span>
										<span className={cn(!recipients[index] && "text-amber-600")}>
											{recipients[index]
												? recipients[index]!.name || recipients[index]!.email
												: "will be created"}
										</span>
									</li>
								))}
							</ul>
						</div>
					)}

					{missing > 0 && (
						<Alert>
							<AlertTriangle className="size-4" />
							<AlertDescription>
								This document has {recipients.length}{" "}
								{recipients.length === 1 ? "recipient" : "recipients"} but the layout needs {needed}
								. Applying will add {missing} placeholder{" "}
								{missing === 1 ? "recipient" : "recipients"}, named after the roles above.
							</AlertDescription>
						</Alert>
					)}
				</div>
			)}

			<DialogFooter>
				<Button variant="outline" onClick={onCancel} disabled={isApplying}>
					Cancel
				</Button>
				<Button
					onClick={() => selected && onApply({ layout: selected, createMissing: missing > 0 })}
					disabled={!selected || isApplying}
				>
					{isApplying && <Loader2 className="mr-2 size-4 animate-spin" />}
					Apply layout
				</Button>
			</DialogFooter>
		</>
	)
}
