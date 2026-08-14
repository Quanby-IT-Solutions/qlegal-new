"use client"

import * as React from "react"
import { CheckmarkCircle02Icon, Copy01Icon, Delete02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogMedia,
	AlertDialogTitle,
} from "@/core/components/ui/alert-dialog"
import { Button } from "@/core/components/ui/button"
import { Input } from "@/core/components/ui/input"

const CONFIRMATION_WORD = "CONFIRM"

export function TicketingTypedConfirmDialog({
	open,
	onOpenChange,
	title,
	description,
	actionLabel,
	onConfirm,
	isPending = false,
	destructive = false,
}: {
	open: boolean
	onOpenChange: (open: boolean) => void
	title: string
	description: string
	actionLabel: string
	onConfirm: () => void | Promise<void>
	isPending?: boolean
	destructive?: boolean
}) {
	const [value, setValue] = React.useState("")
	const [copied, setCopied] = React.useState(false)

	React.useEffect(() => {
		if (!open) {
			setValue("")
			setCopied(false)
		}
	}, [open])

	return (
		<AlertDialog open={open} onOpenChange={onOpenChange}>
			<AlertDialogContent size="sm">
				<AlertDialogHeader>
					<AlertDialogMedia
						className={
							destructive
								? "bg-destructive/10 text-destructive"
								: "bg-emerald-500/10 text-emerald-600"
						}
					>
						<HugeiconsIcon
							icon={destructive ? Delete02Icon : CheckmarkCircle02Icon}
							className="size-6"
							strokeWidth={2}
						/>
					</AlertDialogMedia>
					<AlertDialogTitle>{title}</AlertDialogTitle>
					<AlertDialogDescription>
						{description} Type <strong>{CONFIRMATION_WORD}</strong> to continue.
					</AlertDialogDescription>
				</AlertDialogHeader>
				<div className="space-y-2">
					<div className="flex gap-2">
						<Input
							autoFocus
							aria-label={`Type ${CONFIRMATION_WORD} to confirm`}
							value={value}
							onChange={event => setValue(event.target.value)}
							placeholder={`Type ${CONFIRMATION_WORD}`}
							disabled={isPending}
						/>
						<Button
							type="button"
							variant="outline"
							size="icon"
							aria-label={`Copy ${CONFIRMATION_WORD}`}
							disabled={isPending}
							onClick={() => {
								void navigator.clipboard.writeText(CONFIRMATION_WORD).then(() => setCopied(true))
							}}
						>
							<HugeiconsIcon
								icon={copied ? CheckmarkCircle02Icon : Copy01Icon}
								className="size-4"
								strokeWidth={2}
							/>
						</Button>
					</div>
					<p className="text-muted-foreground text-xs">Copy and paste is supported.</p>
				</div>
				<AlertDialogFooter>
					<AlertDialogCancel disabled={isPending}>Cancel</AlertDialogCancel>
					<AlertDialogAction
						variant={destructive ? "destructive" : "default"}
						disabled={value !== CONFIRMATION_WORD || isPending}
						onClick={() => void onConfirm()}
					>
						{isPending ? "Working…" : actionLabel}
					</AlertDialogAction>
				</AlertDialogFooter>
			</AlertDialogContent>
		</AlertDialog>
	)
}
