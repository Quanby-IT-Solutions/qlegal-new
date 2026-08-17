"use client"

import * as React from "react"
import {
	ArrowLeft01Icon,
	Calendar03FreeIcons,
	FileValidationIcon,
	SecurityCheckIcon,
	Upload04Icon,
	ZapIcon,
} from "@hugeicons/core-free-icons"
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
import { UploadDocumentWizard } from "./upload-document-wizard"

interface UploadDocumentDialogProps {
	open: boolean
	onOpenChange: (open: boolean) => void
}

const TRUST_POINTS = [
	{ icon: Upload04Icon, label: "PDF upload" },
	{ icon: SecurityCheckIcon, label: "Verified review" },
	{ icon: FileValidationIcon, label: "REN or IEN" },
] as const

type UploadDocumentMode = "appointment" | "immediate"

const MODE_COPY = {
	choice: {
		title: "Upload a Document",
		description: "Choose how this upload should be routed before sending the PDF for review.",
	},
	appointment: {
		title: "Set Appointment",
		description:
			"Choose a specific ENP, upload the PDF, and send the request to that ENP for review and quote scheduling.",
	},
	immediate: {
		title: "Immediate Notarization",
		description:
			"Upload without choosing a specific ENP. The request goes to the open pool for a certified notary to claim.",
	},
} as const

export function UploadDocumentDialog({ open, onOpenChange }: UploadDocumentDialogProps) {
	const [mode, setMode] = React.useState<UploadDocumentMode | null>(null)
	const headerCopy = mode ? MODE_COPY[mode] : MODE_COPY.choice

	function closeDialog() {
		onOpenChange(false)
	}

	React.useEffect(() => {
		if (!open) setMode(null)
	}, [open])

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="flex max-h-[min(92vh,48rem)] w-full max-w-[calc(100%-1.5rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-3xl">
				<div className="border-border/70 from-primary/[0.08] via-background to-background relative shrink-0 overflow-hidden border-b bg-linear-to-br px-5 pt-5 pb-4 sm:px-6">
					<DialogHeader className="relative gap-3 text-left">
						<div className="flex items-start gap-3 pr-8">
							<div className="border-primary/25 bg-primary/10 text-primary flex size-11 shrink-0 items-center justify-center rounded-xl border shadow-sm">
								<HugeiconsIcon icon={Upload04Icon} strokeWidth={1.75} className="size-5" />
							</div>
							<div className="min-w-0 space-y-1">
								<DialogTitle className="text-lg tracking-tight sm:text-xl">
									{headerCopy.title}
								</DialogTitle>
								<DialogDescription className="text-muted-foreground text-sm leading-relaxed">
									{headerCopy.description}
								</DialogDescription>
							</div>
						</div>
						<ul className="flex flex-wrap gap-2">
							{TRUST_POINTS.map(point => (
								<li
									key={point.label}
									className="border-border/80 bg-background/80 text-muted-foreground inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium backdrop-blur-sm"
								>
									<HugeiconsIcon
										icon={point.icon}
										strokeWidth={2}
										className="text-primary size-3.5"
									/>
									{point.label}
								</li>
							))}
						</ul>
					</DialogHeader>
				</div>

				<div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-6">
					{mode === null ? (
						<UploadDocumentModePicker onSelect={setMode} />
					) : mode === "appointment" ? (
						<UploadDocumentWizard
							onCancel={() => setMode(null)}
							onSubmitted={closeDialog}
						/>
					) : (
						<div className="space-y-5">
							<Button type="button" variant="ghost" size="sm" onClick={() => setMode(null)}>
								<HugeiconsIcon icon={ArrowLeft01Icon} className="size-4" strokeWidth={2} />
								Choose another option
							</Button>
							<PrincipalUploadDocumentForm onCancel={closeDialog} onSubmitted={closeDialog} />
						</div>
					)}
				</div>
			</DialogContent>
		</Dialog>
	)
}

function UploadDocumentModePicker({ onSelect }: { onSelect: (mode: UploadDocumentMode) => void }) {
	return (
		<div className="grid gap-3 sm:grid-cols-2">
			<UploadModeButton
				icon={Calendar03FreeIcons}
				title="Set appointment"
				description="Select a specific ENP first. This request will appear for that ENP and their secretary."
				action="Choose ENP"
				onClick={() => onSelect("appointment")}
			/>
			<UploadModeButton
				icon={ZapIcon}
				title="Immediate notarization"
				description="Do not pick an ENP. Certified notaries can claim the upload from the open queue."
				action="Upload now"
				onClick={() => onSelect("immediate")}
			/>
		</div>
	)
}

function UploadModeButton({
	icon,
	title,
	description,
	action,
	onClick,
}: {
	icon: typeof Upload04Icon
	title: string
	description: string
	action: string
	onClick: () => void
}) {
	return (
		<button
			type="button"
			onClick={onClick}
			className="border-border hover:border-primary/40 hover:bg-muted/40 focus-visible:ring-ring flex min-h-44 flex-col items-start justify-between rounded-lg border bg-background p-4 text-left transition-colors outline-none focus-visible:ring-2"
		>
			<span className="space-y-3">
				<span className="border-primary/20 bg-primary/10 text-primary inline-flex size-10 items-center justify-center rounded-lg border">
					<HugeiconsIcon icon={icon} className="size-5" strokeWidth={1.75} />
				</span>
				<span className="block space-y-1">
					<span className="block text-sm font-semibold">{title}</span>
					<span className="text-muted-foreground block text-sm leading-relaxed">{description}</span>
				</span>
			</span>
			<span className="text-primary mt-4 text-sm font-medium">{action}</span>
		</button>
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
