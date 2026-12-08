"use client"

import type { EnbAccessRequest } from "@repo/contracts"

import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { cn } from "@/core/lib/utils"

import { displayEntryNumber, type RegistryAct } from "../lib/fixtures"
import { scNotarialActLabel } from "../lib/sc-notarial-act-labels"
import { RegistryExpandPanel } from "./registry-expand-panel"

interface RegistryActDetailDialogProps {
	act: RegistryAct | null
	acts?: readonly RegistryAct[]
	open: boolean
	onOpenChange: (open: boolean) => void
	accessRequests?: EnbAccessRequest[]
	onReviewAccessRequest?: (request: EnbAccessRequest) => void
}

export function RegistryActDetailDialog({
	act,
	acts = [],
	open,
	onOpenChange,
	accessRequests = [],
	onReviewAccessRequest,
}: RegistryActDetailDialogProps) {
	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent
				className={cn(
					"flex max-h-[min(90vh,52rem)] w-[calc(100%-1.5rem)] flex-col gap-0 overflow-hidden p-0",
					"sm:max-w-3xl"
				)}
			>
				{act ? (
					<>
						<DialogHeader className="gap-1.5 border-b px-5 py-4 pr-12 text-left">
							<DialogTitle className="text-base leading-snug wrap-break-word">
								{act.documentTitle}
							</DialogTitle>
							<DialogDescription className="font-mono text-xs">
								{displayEntryNumber(act)} · {scNotarialActLabel(act.actType)}
							</DialogDescription>
						</DialogHeader>
						<div
							className={cn(
								"min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain",
								"[scrollbar-color:color-mix(in_oklab,var(--muted-foreground)_35%,transparent)_transparent] [scrollbar-width:thin]",
								"[&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:rounded-full",
								"[&::-webkit-scrollbar-thumb]:bg-foreground/20 [&::-webkit-scrollbar-track]:bg-transparent"
							)}
						>
							<RegistryExpandPanel
								act={act}
								acts={acts}
								accessRequests={accessRequests}
								onReviewAccessRequest={request => {
									onOpenChange(false)
									onReviewAccessRequest?.(request)
								}}
								onClose={() => onOpenChange(false)}
								variant="dialog"
							/>
						</div>
					</>
				) : null}
			</DialogContent>
		</Dialog>
	)
}
