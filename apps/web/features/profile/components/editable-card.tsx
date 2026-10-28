"use client"

import * as React from "react"

import { Button } from "@/core/components/ui/button"
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
import { cn } from "@/core/lib/utils"

interface EditableCardProps {
	title: string
	children: (editing: boolean) => React.ReactNode
	/** Return `false` to keep edit mode open (e.g. validation failed). */
	onSave?: () => boolean | void | Promise<boolean | void>
	onCancel?: () => void
	className?: string
	saveDisabled?: boolean
	/** Controlled edit mode — use with `onEditingChange` from a parent CTA. */
	editing?: boolean
	onEditingChange?: (editing: boolean) => void
}

export function EditableCard({
	title,
	children,
	onSave,
	onCancel,
	className,
	saveDisabled = false,
	editing: editingProp,
	onEditingChange,
}: EditableCardProps) {
	const [internalEditing, setInternalEditing] = React.useState(false)
	const [isSaving, setIsSaving] = React.useState(false)
	const isControlled = editingProp !== undefined
	const editing = isControlled ? editingProp : internalEditing

	function setEditing(next: boolean) {
		if (isControlled) onEditingChange?.(next)
		else setInternalEditing(next)
	}

	async function handleSave() {
		if (saveDisabled || isSaving) return
		setIsSaving(true)
		try {
			const shouldClose = await onSave?.()
			if (shouldClose === false) return
			setEditing(false)
		} finally {
			setIsSaving(false)
		}
	}

	return (
		<Card className={cn(className)}>
			<CardHeader>
				<CardTitle>{title}</CardTitle>
				<CardAction>
					{editing ? (
						<div className="flex gap-1.5">
							<Button
								variant="outline"
								size="xs"
								onClick={() => {
									onCancel?.()
									setEditing(false)
								}}
								disabled={isSaving}
							>
								Cancel
							</Button>
							<Button
								size="xs"
								onClick={() => void handleSave()}
								disabled={saveDisabled || isSaving}
							>
								{isSaving ? "Saving…" : "Save"}
							</Button>
						</div>
					) : (
						<Button variant="outline" size="xs" onClick={() => setEditing(true)}>
							Edit
						</Button>
					)}
				</CardAction>
			</CardHeader>
			<CardContent>{children(editing)}</CardContent>
		</Card>
	)
}

/** Read-only label and value. Contact details uses this instead of the edit action. */
export function ReadOnlyDetail({ label, value }: { label: string; value: string }) {
	return (
		<div className="min-w-0 space-y-1">
			<p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">{label}</p>
			<p className="text-sm font-medium whitespace-pre-wrap">{value.trim() || "—"}</p>
		</div>
	)
}
