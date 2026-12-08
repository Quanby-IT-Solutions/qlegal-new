"use client"

import * as React from "react"
import {
	ArrowDown01Icon,
	ArrowRight01Icon,
	ArrowUp01Icon,
	CheckmarkCircle02Icon,
	Copy01Icon,
	File01Icon,
	QrCodeIcon,
	SquareLock02Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import {
	Collapsible,
	CollapsibleContent,
	CollapsibleTrigger,
} from "@/core/components/ui/collapsible"
import { Input } from "@/core/components/ui/input"
import {
	Sheet,
	SheetContent,
	SheetDescription,
	SheetHeader,
	SheetTitle,
} from "@/core/components/ui/sheet"
import { cn } from "@/core/lib/utils"
import { EnbPrincipalHandoffPanel } from "@/features/appointments/components/meeting/enb-principal-handoff-panel"
import { MobileFullscreenDocumentViewer } from "@/features/document-review/components/mobile/mobile-fullscreen-document-viewer"

export type IenMobileSheetDocument = {
	key: string
	title: string
	documentFileId: string | null | undefined
}

/**
 * Mobile Parties sign: the peeking Documents bar opens the same full-screen document
 * viewer used on appointment and review pages. One document opens it directly; several
 * documents first show a list, and tapping a row opens that file. No embedded PDF sheet.
 */
export function IenMobileDocumentsSheet({
	documents,
	activeKey,
}: {
	documents: IenMobileSheetDocument[]
	activeKey: string
}) {
	const [listOpen, setListOpen] = React.useState(false)
	const [viewer, setViewer] = React.useState<{ fileObjectId: string; title: string } | null>(null)
	const selected = documents.find(document => document.key === activeKey) ?? documents[0]
	const count = documents.length
	const meta = `${count} document${count === 1 ? "" : "s"}${count === 1 && selected ? ` · ${selected.title}` : ""}`

	function openDocument(document: IenMobileSheetDocument) {
		const fileObjectId = document.documentFileId?.trim()
		if (!fileObjectId) return
		setViewer({ fileObjectId, title: document.title })
	}

	function handlePeekClick() {
		if (count <= 1) {
			if (selected) openDocument(selected)
			return
		}
		setListOpen(true)
	}

	if (!selected) return null

	const peekOpensList = count > 1
	const selectedReady = Boolean(selected.documentFileId?.trim())

	return (
		<>
			<button
				type="button"
				data-testid="ien-mobile-documents-peek"
				aria-haspopup="dialog"
				aria-expanded={peekOpensList ? listOpen : Boolean(viewer)}
				aria-label={
					peekOpensList
						? "Choose a document to view"
						: selectedReady
							? `View document: ${selected.title}`
							: "The document preview is not available yet."
				}
				disabled={!peekOpensList && !selectedReady}
				className="flex w-full min-w-0 items-center gap-3 rounded-xl text-left disabled:opacity-60"
				onClick={handlePeekClick}
			>
				<span className="bg-background text-destructive flex size-10 shrink-0 items-center justify-center rounded-lg border">
					<HugeiconsIcon icon={File01Icon} strokeWidth={2} className="size-5" />
				</span>
				<span className="min-w-0 flex-1">
					<span className="block text-sm font-semibold">Documents</span>
					<span className="text-muted-foreground block truncate text-xs">{meta}</span>
				</span>
				<HugeiconsIcon
					icon={peekOpensList ? ArrowUp01Icon : ArrowRight01Icon}
					strokeWidth={2}
					className="text-muted-foreground size-5 shrink-0"
				/>
			</button>
			{peekOpensList ? (
				<Sheet open={listOpen} onOpenChange={setListOpen} disablePointerDismissal={false}>
					<SheetContent
						side="bottom"
						showCloseButton={false}
						className="gap-0 overflow-hidden rounded-t-2xl p-0 sm:max-w-none"
						data-testid="ien-mobile-documents-sheet"
					>
						<div aria-hidden className="flex justify-center pt-2">
							<span className="bg-muted-foreground/60 h-1.5 w-10 rounded-full" />
						</div>
						<SheetHeader className="shrink-0 px-4 pt-2 pb-3">
							<div className="flex w-full min-w-0 items-center gap-3">
								<span className="bg-background text-destructive flex size-10 shrink-0 items-center justify-center rounded-lg border">
									<HugeiconsIcon icon={File01Icon} strokeWidth={2} className="size-5" />
								</span>
								<span className="min-w-0 flex-1">
									<SheetTitle className="text-sm font-semibold">Documents</SheetTitle>
									<SheetDescription className="truncate text-xs">{meta}</SheetDescription>
								</span>
							</div>
						</SheetHeader>
						<ul className="flex flex-col gap-1 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
							{documents.map((document, index) => {
								const ready = Boolean(document.documentFileId?.trim())
								return (
									<li key={document.key}>
										<button
											type="button"
											disabled={!ready}
											className={cn(
												"flex w-full min-w-0 items-center gap-3 rounded-xl border px-3 py-3 text-left",
												document.key === selected.key && ready && "border-primary/40 bg-muted/40",
												!ready && "opacity-60"
											)}
											onClick={() => openDocument(document)}
										>
											<span className="min-w-0 flex-1">
												<span className="block truncate text-sm font-medium">
													{index + 1}. {document.title}
												</span>
												{!ready ? (
													<span className="text-muted-foreground block text-xs">
														The document preview is not available yet.
													</span>
												) : null}
											</span>
											<HugeiconsIcon
												icon={ArrowRight01Icon}
												strokeWidth={2}
												className="text-muted-foreground size-5 shrink-0"
											/>
										</button>
									</li>
								)
							})}
						</ul>
					</SheetContent>
				</Sheet>
			) : null}
			<MobileFullscreenDocumentViewer
				open={Boolean(viewer)}
				onOpenChange={open => {
					if (!open) setViewer(null)
				}}
				fileObjectId={viewer?.fileObjectId ?? ""}
				displayName={viewer?.title ?? "Document"}
			/>
		</>
	)
}

export type IenMobilePartyStatus = "waiting" | "signed" | "locked"

const PARTY_STATUS_LABEL: Record<IenMobilePartyStatus, string> = {
	waiting: "Waiting",
	signed: "Signed",
	locked: "Locked",
}

/**
 * Mobile party row: name, status chip, then (while waiting) the signing link, copy and a QR
 * button that opens the in-person handoff (big QR + copy link) in a small sheet.
 */
export function IenMobilePartyLinkRow({
	roleLabel,
	name,
	status,
	signUrl,
	qrLabel,
}: {
	roleLabel: string
	name: string
	status: IenMobilePartyStatus
	signUrl: string
	qrLabel: string
}) {
	const [qrOpen, setQrOpen] = React.useState(false)
	const [copied, setCopied] = React.useState(false)
	const label = `${roleLabel}: ${name}`

	function handleCopy() {
		if (!signUrl) return
		void navigator.clipboard
			.writeText(signUrl)
			.then(() => {
				setCopied(true)
				setTimeout(() => setCopied(false), 2000)
			})
			.catch(() => {})
	}

	return (
		<div
			data-testid="ien-mobile-party-row"
			className={cn("space-y-2 rounded-xl border p-3", status === "locked" && "bg-muted/30")}
		>
			<div className="flex items-center justify-between gap-2">
				<p className="min-w-0 truncate text-sm font-medium">{label}</p>
				<Badge
					variant={status === "signed" ? "default" : "outline"}
					className={cn(
						"shrink-0 gap-1 text-[0.6875rem] font-medium",
						status === "locked" && "bg-muted text-muted-foreground"
					)}
				>
					{status === "signed" ? (
						<HugeiconsIcon icon={CheckmarkCircle02Icon} className="size-3" strokeWidth={2} />
					) : status === "locked" ? (
						<HugeiconsIcon icon={SquareLock02Icon} className="size-3" strokeWidth={2} />
					) : null}
					{PARTY_STATUS_LABEL[status]}
				</Badge>
			</div>
			{status === "locked" ? (
				<p className="text-muted-foreground text-xs leading-snug">
					Unlocks after the principal finishes
				</p>
			) : null}
			{status === "waiting" && signUrl ? (
				<div className="flex w-full min-w-0 items-center">
					<Input
						readOnly
						value={signUrl}
						title={signUrl}
						className="h-10 w-0 min-w-0 flex-1 truncate rounded-r-none border-r-0 text-xs"
						aria-label="Signing link"
					/>
					<Button
						type="button"
						size="icon"
						variant="outline"
						className="size-10 shrink-0 rounded-none border-r-0"
						onClick={handleCopy}
						aria-label={copied ? "Signing link copied" : "Copy signing link"}
						title={copied ? "Copied" : "Copy signing link"}
					>
						<HugeiconsIcon icon={Copy01Icon} strokeWidth={2} className="size-4" aria-hidden />
					</Button>
					<Button
						type="button"
						size="icon"
						variant="outline"
						className="size-10 shrink-0 rounded-l-none"
						onClick={() => setQrOpen(true)}
						aria-label={`Show QR code for ${name}`}
						title="Show QR code"
					>
						<HugeiconsIcon icon={QrCodeIcon} strokeWidth={2} className="size-4" aria-hidden />
					</Button>
				</div>
			) : null}
			{status === "waiting" && signUrl ? (
				<Sheet open={qrOpen} onOpenChange={setQrOpen} disablePointerDismissal={false}>
					<SheetContent
						side="bottom"
						className="max-h-[90dvh] gap-0 overflow-y-auto rounded-t-2xl p-0 sm:max-w-none"
						data-testid="ien-mobile-qr-sheet"
					>
						<SheetHeader className="shrink-0 border-b px-4 pt-4 pb-3">
							<SheetTitle className="pr-10 text-base font-semibold">{label}</SheetTitle>
							<SheetDescription className="sr-only">
								Signing QR code and link for {name}.
							</SheetDescription>
						</SheetHeader>
						<div className="p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
							<EnbPrincipalHandoffPanel
								signUrl={signUrl}
								principalLabel={name}
								qrLabel={qrLabel}
								showOpenButton={false}
							/>
						</div>
					</SheetContent>
				</Sheet>
			) : null}
		</div>
	)
}

/** Mobile: the signing order / ENB explainer folded into a small disclosure. */
export function IenMobileHowSigningWorks({ children }: { children: React.ReactNode }) {
	return (
		<Collapsible className="rounded-xl border">
			<CollapsibleTrigger className="group flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left text-sm font-medium">
				How signing works
				<HugeiconsIcon
					icon={ArrowDown01Icon}
					strokeWidth={2}
					className="text-muted-foreground size-4 shrink-0 transition-transform duration-200 group-data-panel-open:rotate-180"
				/>
			</CollapsibleTrigger>
			<CollapsibleContent className="space-y-2 px-3 pb-3">{children}</CollapsibleContent>
		</Collapsible>
	)
}
