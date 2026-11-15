"use client"

import * as React from "react"
import {
	Alert02Icon,
	Cancel01Icon,
	CheckmarkCircle02Icon,
	Copy01Icon,
	HelpCircleIcon,
	SearchRemoveIcon,
	Shield01Icon,
	Time04Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import { Alert, AlertDescription, AlertTitle } from "@/core/components/ui/alert"
import { Button } from "@/core/components/ui/button"
import { Popover, PopoverContent, PopoverTrigger } from "@/core/components/ui/popover"
import { cn } from "@/core/lib/utils"
import { env } from "@/env"

/**
 * Shared building blocks for the public verification results (`/verify/document/{code}`
 * and the pre-#1011 upload match), so both read the same way: a status hero, labelled
 * sections, copyable identifiers and the same trust cues.
 */

export type VerificationStatus = "verified" | "voided" | "not_found" | "rate_limited" | "error"

const STATUS: Record<
	VerificationStatus,
	{ label: string; icon: typeof CheckmarkCircle02Icon; chip: string; panel: string }
> = {
	verified: {
		label: "VERIFIED",
		icon: CheckmarkCircle02Icon,
		chip: "bg-emerald-600 text-white dark:bg-emerald-500 dark:text-emerald-950",
		panel:
			"border-emerald-600/30 bg-emerald-600/5 dark:border-emerald-400/30 dark:bg-emerald-400/10",
	},
	voided: {
		label: "VOIDED",
		icon: Cancel01Icon,
		chip: "bg-destructive text-white",
		panel: "border-destructive/40 bg-destructive/5 dark:bg-destructive/15",
	},
	not_found: {
		label: "NOT FOUND",
		icon: SearchRemoveIcon,
		chip: "bg-destructive text-white",
		panel: "border-destructive/30 bg-destructive/5 dark:bg-destructive/10",
	},
	rate_limited: {
		label: "TOO MANY CHECKS",
		icon: Time04Icon,
		chip: "bg-amber-500 text-amber-950 dark:bg-amber-400",
		panel: "border-amber-500/40 bg-amber-500/5 dark:border-amber-400/30 dark:bg-amber-400/10",
	},
	error: {
		label: "UNAVAILABLE",
		icon: Alert02Icon,
		chip: "bg-muted text-foreground ring-1 ring-border",
		panel: "border-border bg-muted/40",
	},
}

/**
 * The page's status hero: the status is the first thing read (icon plus text, never colour
 * alone) and lives in the heading, so screen-reader users hear it with the title.
 */
export function VerificationStatusHero({
	status,
	title,
	headingLevel = 1,
	aside,
	children,
	className,
}: {
	status: VerificationStatus
	title: React.ReactNode
	/** `2` where the page already has its own `h1` (the upload page). */
	headingLevel?: 1 | 2
	/** Shown next to the status chip, e.g. the QS code with its copy button. */
	aside?: React.ReactNode
	children?: React.ReactNode
	className?: string
}) {
	const meta = STATUS[status]
	const Heading = headingLevel === 1 ? "h1" : "h2"
	return (
		<div
			role="status"
			aria-live="polite"
			className={cn(
				"flex flex-col gap-3 rounded-xl border p-4 sm:p-6 print:rounded-none print:border-x-0 print:border-t-0 print:bg-transparent print:px-0",
				meta.panel,
				className
			)}
		>
			<Heading className="flex flex-col gap-2">
				<span className="flex flex-wrap items-center gap-2">
					<span
						className={cn(
							"inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-semibold tracking-wide print:border print:border-current print:bg-transparent print:text-black",
							meta.chip
						)}
					>
						<HugeiconsIcon icon={meta.icon} strokeWidth={2} className="size-4" aria-hidden />
						{meta.label}
					</span>
					{aside ? <span className="contents">{aside}</span> : null}
				</span>
				<span className="text-foreground text-xl leading-tight font-semibold break-words sm:text-2xl">
					{title}
				</span>
			</Heading>
			{children ? (
				<div className="text-muted-foreground flex flex-col gap-3 text-sm leading-relaxed">
					{children}
				</div>
			) : null}
		</div>
	)
}

/** A labelled record section: an `h2` and a definition list. */
export function RecordSection({
	id,
	title,
	children,
	className,
}: {
	id: string
	title: string
	children: React.ReactNode
	className?: string
}) {
	const headingId = `${id}-heading`
	return (
		<section
			aria-labelledby={headingId}
			className={cn(
				"rounded-xl border p-4 print:break-inside-avoid print:rounded-none print:p-3",
				className
			)}
		>
			<h2
				id={headingId}
				className="text-muted-foreground mb-1 text-xs font-semibold tracking-wider uppercase"
			>
				{title}
			</h2>
			<dl>{children}</dl>
		</section>
	)
}

export function RecordRow({ label, children }: { label: string; children: React.ReactNode }) {
	return (
		<div className="grid gap-1 border-b py-2.5 last:border-b-0 sm:grid-cols-[11rem_1fr] sm:gap-4 print:break-inside-avoid">
			<dt className="text-muted-foreground text-sm">{label}</dt>
			<dd className="min-w-0 text-sm font-medium break-words">{children}</dd>
		</div>
	)
}

/**
 * Copy an identifier (QS code, session ID, NRID). Confirms with a toast for sighted users
 * and a polite live region for screen readers; hidden on paper.
 */
export function CopyValueButton({ value, label }: { value: string; label: string }) {
	const [announcement, setAnnouncement] = React.useState("")
	const copy = React.useCallback(async () => {
		try {
			await navigator.clipboard.writeText(value)
			toast.success(`${label} copied`)
			setAnnouncement(`${label} copied to the clipboard`)
		} catch {
			toast.error(`Could not copy the ${label.toLowerCase()}. Select it and copy it instead.`)
			setAnnouncement(`Could not copy the ${label.toLowerCase()}`)
		}
	}, [label, value])
	return (
		<>
			<Button
				type="button"
				variant="ghost"
				size="icon-sm"
				className="text-muted-foreground hover:text-foreground align-middle print:hidden"
				onClick={() => void copy()}
				aria-label={`Copy ${label.toLowerCase()}`}
				title={`Copy ${label.toLowerCase()}`}
			>
				<HugeiconsIcon icon={Copy01Icon} strokeWidth={2} aria-hidden />
			</Button>
			<span className="sr-only" aria-live="polite">
				{announcement}
			</span>
		</>
	)
}

/** A monospace identifier with its copy button; wraps on narrow screens. */
export function CopyableValue({ value, label }: { value: string; label: string }) {
	return (
		<span className="inline-flex max-w-full items-center gap-1">
			<span className="font-mono break-all">{value}</span>
			<CopyValueButton value={value} label={label} />
		</span>
	)
}

export const PENDING_SC_SYNC_TEXT =
	"The notary's entry hasn't been confirmed in the Supreme Court's Central Notarial Database yet. The seal check above is unaffected."

/** "Pending SC sync" with its explanation: a popover on screen, a plain line on paper. */
export function PendingScSyncHelp() {
	return (
		<span className="flex flex-col gap-1">
			<span className="inline-flex flex-wrap items-center gap-1">
				<span className="text-amber-700 dark:text-amber-400">Pending SC sync</span>
				<Popover>
					<PopoverTrigger
						className="text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 inline-flex size-6 items-center justify-center rounded-full outline-none focus-visible:ring-3 print:hidden"
						aria-label="What does Pending SC sync mean?"
					>
						<HugeiconsIcon icon={HelpCircleIcon} strokeWidth={2} className="size-4" aria-hidden />
					</PopoverTrigger>
					<PopoverContent className="text-sm leading-relaxed">
						<p className="font-medium">Pending SC sync</p>
						<p className="text-muted-foreground">{PENDING_SC_SYNC_TEXT}</p>
					</PopoverContent>
				</Popover>
			</span>
			<span className="text-muted-foreground text-xs font-normal">{PENDING_SC_SYNC_TEXT}</span>
		</span>
	)
}

/** NRID when synced (copyable), otherwise the pending-sync explanation. */
export function NotarialRegistryIdValue({ nrid }: { nrid: string | null }) {
	return nrid ? <CopyableValue value={nrid} label="NRID" /> : <PendingScSyncHelp />
}

function officialHost(): string | null {
	try {
		return new URL(env.NEXT_PUBLIC_APP_URL).host
	} catch {
		return null
	}
}

/** The verify URL for a code on the official site (for print and the QR). */
export function officialVerifyUrl(code: string): string {
	return `${env.NEXT_PUBLIC_APP_URL.replace(/\/$/, "")}/verify/document/${encodeURIComponent(code)}`
}

/**
 * Names the official verification site and warns when this page is served from any other
 * host (a look-alike page could fake every detail above). The host is read after mount so
 * server and client render the same markup.
 */
export function OfficialDomainNotice() {
	const official = officialHost()
	const [current, setCurrent] = React.useState<string | null>(null)
	React.useEffect(() => {
		setCurrent(window.location.host)
	}, [])
	if (!official) return null
	const mismatch = current !== null && current !== official
	if (mismatch) {
		return (
			<Alert variant="destructive" className="print:hidden">
				<HugeiconsIcon icon={Alert02Icon} strokeWidth={2} />
				<AlertTitle>This is not the official verification site</AlertTitle>
				<AlertDescription>
					Results are only trustworthy on <span className="font-mono font-medium">{official}</span>.
					This page is on <span className="font-mono font-medium">{current}</span>. Type{" "}
					<span className="font-mono">{official}</span> into your browser and check the code there.
				</AlertDescription>
			</Alert>
		)
	}
	return (
		<p className="text-muted-foreground flex items-start gap-2 text-xs">
			<HugeiconsIcon
				icon={Shield01Icon}
				strokeWidth={2}
				className="mt-px size-4 shrink-0"
				aria-hidden
			/>
			<span>
				Official verification site:{" "}
				<span className="text-foreground font-mono font-medium">{official}</span>. Check the address
				bar shows this domain.
			</span>
		</p>
	)
}

/** "What we checked": the checks behind the status, each with icon plus text. */
export function WhatWeChecked({
	items,
}: {
	items: ReadonlyArray<{ ok: boolean; pending?: boolean; text: React.ReactNode }>
}) {
	return (
		<div className="flex flex-col gap-2">
			<h3 className="text-sm font-medium">What we checked</h3>
			<ul className="flex flex-col gap-1.5 text-sm">
				{items.map((item, index) => (
					<li key={index} className="flex items-start gap-2">
						<HugeiconsIcon
							icon={item.ok ? CheckmarkCircle02Icon : item.pending ? Time04Icon : Alert02Icon}
							strokeWidth={2}
							aria-hidden
							className={cn(
								"mt-0.5 size-4 shrink-0",
								item.ok
									? "text-emerald-600 dark:text-emerald-400"
									: item.pending
										? "text-amber-600 dark:text-amber-400"
										: "text-destructive"
							)}
						/>
						<span>
							<span className="sr-only">
								{item.ok ? "Passed: " : item.pending ? "Pending: " : "Failed: "}
							</span>
							{item.text}
						</span>
					</li>
				))}
			</ul>
		</div>
	)
}

/** Text only on purpose: we do not link to an SC address we cannot vouch for. */
export function ScLastResortNote() {
	return (
		<p className="text-muted-foreground text-xs leading-relaxed">
			As a last resort, check the document against the Supreme Court Central Notarial Database
			through the Supreme Court&apos;s Electronic Notary Services, quoting the verification session
			ID shown here.
		</p>
	)
}

/**
 * "Something doesn't match?": the notary first (they hold the record), then what to do, then
 * the SC note. The only contact link is the site footer's existing contact section (`#contact`).
 */
export function MismatchHelp({
	notary,
	sessionId,
}: {
	notary: { name: string; rollNumber: string | null }
	sessionId: string
}) {
	return (
		<section aria-labelledby="mismatch-help-heading" className="flex flex-col gap-3 text-sm">
			<h2 id="mismatch-help-heading" className="text-base font-semibold">
				Something doesn&apos;t match?
			</h2>
			<p>
				Contact the notary public who notarized it:{" "}
				<span className="font-medium">{notary.name}</span>
				{notary.rollNumber ? (
					<span className="text-muted-foreground"> (Roll No. {notary.rollNumber})</span>
				) : null}
				.
			</p>
			<ol className="text-muted-foreground list-decimal space-y-1.5 pl-5">
				<li>
					Compare the details above with your copy: title, date of notarization, parties and notary.
				</li>
				<li>
					When you contact the notary, quote the verification session ID{" "}
					<span className="text-foreground font-mono break-all">{sessionId}</span>.
				</li>
				<li>Do not rely on the document until the difference is explained.</li>
			</ol>
			<p className="print:hidden">
				Problem with this verification page?{" "}
				<a href="#contact" className="text-primary font-medium underline underline-offset-4">
					Contact us
				</a>
				.
			</p>
			<ScLastResortNote />
		</section>
	)
}
