"use client"

import * as React from "react"
import {
	ArrowDown01Icon,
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

import { IenDocumentPreview } from "../ien-document-preview"

export type IenMobileSheetDocument = {
	key: string
	title: string
	documentFileId: string | null | undefined
}

/**
 * Mobile Parties sign: the document preview lives in a bottom Documents sheet. The peek row sits
 * at the top of the step footer; tapping it raises the sheet. Several documents get a switcher.
 */
export function IenMobileDocumentsSheet({
	documents,
	activeKey,
}: {
	documents: IenMobileSheetDocument[]
	activeKey: string
}) {
	const [open, setOpen] = React.useState(false)
	const [selectedKey, setSelectedKey] = React.useState(activeKey)
	const selected =
		documents.find(document => document.key === selectedKey) ??
		documents.find(document => document.key === activeKey) ??
		documents[0]
	const count = documents.length
	const meta = `${count} document${count === 1 ? "" : "s"}${count === 1 && selected ? ` · ${selected.title}` : ""}`

	React.useEffect(() => {
		if (!open) setSelectedKey(activeKey)
	}, [activeKey, open])

	if (!selected) return null

	return (
		<>
			<button
				type="button"
				data-testid="ien-mobile-documents-peek"
				aria-haspopup="dialog"
				aria-expanded={open}
				className="flex w-full min-w-0 items-center gap-3 rounded-xl text-left"
				onClick={() => setOpen(true)}
			>
				<span className="bg-background text-destructive flex size-10 shrink-0 items-center justify-center rounded-lg border">
					<HugeiconsIcon icon={File01Icon} strokeWidth={2} className="size-5" />
				</span>
				<span className="min-w-0 flex-1">
					<span className="block text-sm font-semibold">Documents</span>
					<span className="text-muted-foreground block truncate text-xs">{meta}</span>
				</span>
				<HugeiconsIcon
					icon={ArrowUp01Icon}
					strokeWidth={2}
					className="text-muted-foreground size-5 shrink-0"
				/>
			</button>
			<Sheet open={open} onOpenChange={setOpen} disablePointerDismissal={false}>
				<SheetContent
					side="bottom"
					showCloseButton={false}
					className="h-[85dvh] max-h-[85dvh] gap-0 overflow-hidden rounded-t-2xl p-0 sm:max-w-none"
					data-testid="ien-mobile-documents-sheet"
				>
					<div aria-hidden className="flex justify-center pt-2">
						<span className="bg-muted-foreground/60 h-1.5 w-10 rounded-full" />
					</div>
					<SheetHeader className="shrink-0 px-4 pt-2 pb-3">
						<button
							type="button"
							className="flex w-full min-w-0 items-center gap-3 text-left"
							onClick={() => setOpen(false)}
						>
							<span className="bg-background text-destructive flex size-10 shrink-0 items-center justify-center rounded-lg border">
								<HugeiconsIcon icon={File01Icon} strokeWidth={2} className="size-5" />
							</span>
							<span className="min-w-0 flex-1">
								<SheetTitle className="text-sm font-semibold">Documents</SheetTitle>
								<SheetDescription className="truncate text-xs">{meta}</SheetDescription>
							</span>
							<HugeiconsIcon
								icon={ArrowDown01Icon}
								strokeWidth={2}
								aria-label="Collapse documents"
								className="text-muted-foreground size-5 shrink-0"
							/>
						</button>
					</SheetHeader>
					{count > 1 ? (
						<div
							role="tablist"
							aria-label="Choose a document"
							className="flex shrink-0 gap-2 overflow-x-auto px-4 pb-3"
						>
							{documents.map((document, index) => (
								<button
									key={document.key}
									type="button"
									role="tab"
									aria-selected={document.key === selected.key}
									className={cn(
										"max-w-[14rem] shrink-0 truncate rounded-full border px-3 py-1.5 text-xs font-medium",
										document.key === selected.key
											? "bg-primary text-primary-foreground border-transparent"
											: "bg-background"
									)}
									title={document.title}
									onClick={() => setSelectedKey(document.key)}
								>
									{index + 1}. {document.title}
								</button>
							))}
						</div>
					) : null}
					<div className="flex min-h-0 flex-1 flex-col px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
						<IenDocumentPreview
							key={selected.key}
							documentFileId={selected.documentFileId}
							documentName={selected.title}
							mobile
							className="h-full min-h-0 flex-1"
						/>
					</div>
				</SheetContent>
			</Sheet>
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
