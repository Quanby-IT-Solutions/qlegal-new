"use client"

import * as React from "react"
import {
	ArrowDown01Icon,
	ArrowRight01Icon,
	File01Icon,
	Shield01Icon,
	SignatureIcon,
	StampFreeIcons,
	Upload04Icon,
	UserMultiple02Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import {
	flatCardBodyClass,
	flatCardClass,
	FlatCardIcon,
	flatCardTitleClass,
} from "@/core/components/flat-accent-card"
import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import {
	Sheet,
	SheetContent,
	SheetDescription,
	SheetHeader,
	SheetTitle,
} from "@/core/components/ui/sheet"
import type { SurfaceTone } from "@/core/lib/surface-palette"
import { cn } from "@/core/lib/utils"

type HugeIcon = React.ComponentProps<typeof HugeiconsIcon>["icon"]

/**
 * Mobile Transactions (< 768px) only. Desktop keeps its own markup in the page components;
 * nothing here renders above the breakpoint.
 */

export type TransactionPolicyItem = {
	icon: HugeIcon
	tone: SurfaceTone
	title: string
	body: React.ReactNode
}

/** Payment and Cancellation policies folded into one row, collapsed until tapped. */
export function TransactionPolicyDisclosure({
	id,
	items,
}: {
	id?: string
	items: TransactionPolicyItem[]
}) {
	const [open, setOpen] = React.useState(false)
	const panelId = React.useId()
	return (
		<section id={id} className={cn(flatCardClass, "overflow-hidden")}>
			<button
				type="button"
				aria-expanded={open}
				aria-controls={panelId}
				onClick={() => setOpen(current => !current)}
				className="flex min-h-14 w-full items-center gap-3 px-3 py-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-[var(--flat-blue)] focus-visible:ring-inset"
			>
				<FlatCardIcon icon={Shield01Icon} tone="navy" size="sm" />
				<span className={cn(flatCardTitleClass, "min-w-0 flex-1 font-semibold")}>
					Payment &amp; cancellation policy
				</span>
				<HugeiconsIcon
					icon={ArrowDown01Icon}
					className={cn(
						"size-5 shrink-0 text-[var(--flat-muted)] transition-transform",
						open && "rotate-180"
					)}
					aria-hidden
				/>
			</button>
			<div id={panelId} hidden={!open} className="border-t border-[var(--flat-border)] px-3">
				{items.map(item => (
					<div
						key={item.title}
						className="flex gap-3 border-b border-[var(--flat-border)] py-3.5 last:border-b-0"
					>
						<FlatCardIcon icon={item.icon} tone={item.tone} size="sm" />
						<div className="min-w-0 space-y-1">
							<p className={cn(flatCardTitleClass, "font-semibold")}>{item.title}</p>
							<p className={flatCardBodyClass}>{item.body}</p>
						</div>
					</div>
				))}
			</div>
		</section>
	)
}

/** One of the equal booking tiles under the client's Upload button. */
export function TransactionActionTile({
	icon,
	label,
	onClick,
	current = false,
}: {
	icon: HugeIcon
	label: string
	onClick: () => void
	current?: boolean
}) {
	return (
		<button
			type="button"
			onClick={onClick}
			aria-current={current ? "page" : undefined}
			className={cn(
				"flex min-h-[5.5rem] min-w-0 flex-col items-center justify-center gap-2 rounded-xl border px-1.5 py-2.5 text-center text-[13px] leading-tight font-semibold transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[var(--flat-blue)]",
				"bg-card border-[color-mix(in_srgb,var(--brand-navy,#0b2a68)_20%,transparent)] dark:border-[color-mix(in_srgb,var(--brand-royal-soft,#6b93ff)_35%,transparent)]",
				"text-[#0047ff] dark:text-[#60a5fa]",
				current ? "bg-blue-50 dark:bg-blue-950" : "hover:bg-blue-50/60 dark:hover:bg-blue-950/60"
			)}
		>
			<span
				className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-[color-mix(in_srgb,#0047ff_8%,transparent)] dark:bg-[color-mix(in_srgb,#60a5fa_14%,transparent)]"
				aria-hidden
			>
				<HugeiconsIcon icon={icon} className="size-[18px]" />
			</span>
			<span className="break-words">{label}</span>
		</button>
	)
}

export type EnpUploadChoice = {
	key: "client" | "self" | "signing"
	label: string
	description: string
	onSelect: () => void
	badge?: number
	active?: boolean
}

const UPLOAD_CHOICE_ICON: Record<EnpUploadChoice["key"], HugeIcon> = {
	client: File01Icon,
	self: Upload04Icon,
	signing: SignatureIcon,
}

/**
 * ENP mobile: one Upload button that opens a bottom sheet with the page's upload actions.
 * Each choice runs the action the desktop button runs, after the sheet has closed so the
 * dialog it opens gets focus.
 */
export function EnpUploadSheet({
	choices,
	buttonClassName,
}: {
	choices: EnpUploadChoice[]
	buttonClassName?: string
}) {
	const [open, setOpen] = React.useState(false)
	const pending = React.useRef<(() => void) | null>(null)

	function choose(choice: EnpUploadChoice) {
		pending.current = choice.onSelect
		setOpen(false)
	}

	return (
		<>
			<Button
				type="button"
				aria-haspopup="dialog"
				aria-expanded={open}
				onClick={() => setOpen(true)}
				className={cn("h-12 w-full gap-2 rounded-xl text-base font-semibold", buttonClassName)}
			>
				<HugeiconsIcon icon={Upload04Icon} className="size-5" aria-hidden />
				Upload
				<HugeiconsIcon icon={ArrowDown01Icon} className="size-4" aria-hidden />
			</Button>
			<Sheet
				open={open}
				onOpenChange={setOpen}
				disablePointerDismissal={false}
				onOpenChangeComplete={isOpen => {
					if (isOpen) return
					const run = pending.current
					pending.current = null
					run?.()
				}}
			>
				<SheetContent
					side="bottom"
					className="max-h-[85dvh] gap-0 overflow-y-auto rounded-t-3xl pb-[max(1rem,env(safe-area-inset-bottom))]"
				>
					<div
						className="bg-muted-foreground/25 mx-auto mt-2.5 h-1 w-10 rounded-full"
						aria-hidden
					/>
					<SheetHeader className="px-4 pt-3 pb-3">
						<SheetTitle className="text-xl font-semibold">Upload</SheetTitle>
						<SheetDescription className="sr-only">Choose what you want to upload.</SheetDescription>
					</SheetHeader>
					<ul className="space-y-2.5 px-4">
						{choices.map(choice => (
							<li key={choice.key}>
								<button
									type="button"
									onClick={() => choose(choice)}
									aria-current={choice.active ? "page" : undefined}
									className={cn(
										"bg-card flex min-h-16 w-full items-center gap-3 rounded-2xl border p-3 text-left transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[var(--flat-blue,#2f6bff)]",
										choice.active ? "border-primary bg-primary/5" : "hover:bg-muted/50"
									)}
								>
									<span
										className="bg-primary/10 text-primary flex size-11 shrink-0 items-center justify-center rounded-xl"
										aria-hidden
									>
										<HugeiconsIcon icon={UPLOAD_CHOICE_ICON[choice.key]} className="size-5" />
									</span>
									<span className="min-w-0 flex-1">
										<span className="flex items-center gap-2 text-base font-semibold">
											{choice.label}
											{choice.badge ? <Badge variant="secondary">{choice.badge}</Badge> : null}
										</span>
										<span className="text-muted-foreground block text-sm leading-snug">
											{choice.description}
										</span>
									</span>
									<HugeiconsIcon
										icon={ArrowRight01Icon}
										className="text-muted-foreground size-4 shrink-0"
										aria-hidden
									/>
								</button>
							</li>
						))}
					</ul>
				</SheetContent>
			</Sheet>
		</>
	)
}

/** ENP mobile: Book a Notarization and Book a Consultation side by side, equal width. */
export function EnpBookButtons({
	current,
	onOpen,
}: {
	current: "notary" | "lawyer" | null
	onOpen: (directory: "notary" | "lawyer") => void
}) {
	return (
		<div className="grid grid-cols-2 gap-2">
			{(
				[
					{ key: "notary", label: "Book a Notarization", icon: StampFreeIcons },
					{ key: "lawyer", label: "Book a Consultation", icon: UserMultiple02Icon },
				] as const
			).map(option => (
				<Button
					key={option.key}
					type="button"
					variant="outline"
					aria-current={current === option.key ? "page" : undefined}
					className={cn(
						"h-auto min-h-11 w-full min-w-0 gap-1.5 rounded-xl px-2 py-2 text-[13px] leading-tight whitespace-normal",
						current === option.key && "bg-primary/10 text-primary"
					)}
					onClick={() => onOpen(option.key)}
				>
					<HugeiconsIcon icon={option.icon} className="size-4 shrink-0" aria-hidden />
					{option.label}
				</Button>
			))}
		</div>
	)
}
