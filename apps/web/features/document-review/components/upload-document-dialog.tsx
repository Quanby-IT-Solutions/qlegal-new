"use client"

import * as React from "react"
import { Upload04Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { Button } from "@/core/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { registerUploadDocumentTourHandlers } from "@/features/guided-tours/lib/upload-document-tour-bridge"

import { PrincipalUploadDocumentForm } from "./principal-upload-document-form"

interface UploadDocumentDialogProps {
	open: boolean
	onOpenChange: (open: boolean) => void
}

export function UploadDocumentDialog({ open, onOpenChange }: UploadDocumentDialogProps) {
	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
				<DialogHeader>
					<DialogTitle>Upload a Document</DialogTitle>
					<DialogDescription>
						Upload your document for notarization. You do not need to choose a notary — certified
						lawyers on NotarioPH can review your upload and contact you when they are available.
					</DialogDescription>
				</DialogHeader>
				<PrincipalUploadDocumentForm
					onCancel={() => onOpenChange(false)}
					onSubmitted={() => onOpenChange(false)}
				/>
			</DialogContent>
		</Dialog>
	)
}

export function UploadDocumentDialogTrigger() {
	const [open, setOpen] = React.useState(false)

	React.useEffect(() => {
		return registerUploadDocumentTourHandlers({
			open: () => setOpen(true),
			close: () => setOpen(false),
		})
	}, [])

	return (
		<>
			<Button onClick={() => setOpen(true)}>
				<HugeiconsIcon icon={Upload04Icon} className="size-4" />
				Upload a Document
			</Button>
			<UploadDocumentDialog open={open} onOpenChange={setOpen} />
		</>
	)
}
