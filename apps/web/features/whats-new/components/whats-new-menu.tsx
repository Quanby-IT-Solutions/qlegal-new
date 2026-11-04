"use client"

import * as React from "react"
import Link from "next/link"
import { Megaphone01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { format } from "date-fns"

import { Popover, PopoverContent, PopoverTrigger } from "@/core/components/ui/popover"
import { cn } from "@/core/lib/utils"

import { latestWhatsNewId, WHATS_NEW_ENTRIES, whatsNewReleases } from "../lib/whats-new-entries"
import { lastSeenWhatsNewId, markWhatsNewSeen } from "../lib/whats-new-seen"

/**
 * The release-notes door: a megaphone beside the notification bell, with a dot when
 * something shipped since this device last looked.
 *
 * Opening marks everything seen — the same semantics as the dashboard tour launchers: a
 * glance counts, and the reader is never chased. The seen-state is a per-device localStorage
 * watermark rather than another server table, deliberately: for a short hand-written list,
 * showing the dot once per device is the right amount of insistence.
 */
export function WhatsNewMenu({ triggerClassName }: { triggerClassName?: string }) {
	// Read after mount: the server render has no localStorage, and a dot that flashes on and
	// off during hydration reads as a bug.
	const [hasUnseen, setHasUnseen] = React.useState(false)
	React.useEffect(() => {
		const latest = latestWhatsNewId()
		setHasUnseen(latest !== null && lastSeenWhatsNewId() !== latest)
	}, [])

	if (WHATS_NEW_ENTRIES.length === 0) return null

	function handleOpenChange(open: boolean) {
		if (!open) return
		const latest = latestWhatsNewId()
		if (latest) markWhatsNewSeen(latest)
		setHasUnseen(false)
	}

	return (
		<Popover onOpenChange={handleOpenChange}>
			{/* Labelled on desktop, icon-only on phones: a bare megaphone is ambiguous, and
			    discoverability is this feature's whole job — but header width is scarce on mobile. */}
			<PopoverTrigger
				className={cn(
					"ring-ring hover:bg-muted text-foreground relative flex h-9 min-w-9 items-center justify-center gap-1.5 rounded-md px-2 outline-hidden transition-colors sm:px-2.5",
					"focus-visible:ring-2",
					triggerClassName
				)}
				aria-label={hasUnseen ? "What's new, unread updates" : "What's new"}
			>
				<HugeiconsIcon icon={Megaphone01Icon} className="size-4 shrink-0" strokeWidth={2} />
				<span className="hidden text-sm font-medium sm:inline">What’s new</span>
				{hasUnseen ? (
					<span
						className="bg-primary ring-background absolute top-1 right-1 size-2 rounded-full ring-2"
						aria-hidden
					/>
				) : null}
			</PopoverTrigger>
			<PopoverContent
				side="bottom"
				align="end"
				className="w-[min(22rem,calc(100vw-2rem))] gap-0 overflow-hidden p-0"
			>
				<header className="px-4 pt-3.5 pb-2">
					<h2 className="text-sm font-semibold">What’s new</h2>
				</header>
				<ul className="max-h-96 overflow-y-auto">
					{whatsNewReleases().map(release => (
						<li key={release.date} className="border-border border-t px-4 py-3">
							{/* The release label is the ship date — the platform "version" users can reason about. */}
							<p className="text-muted-foreground text-[0.6875rem] font-medium tracking-wide uppercase">
								Release · {format(new Date(release.date), "MMM d, yyyy")}
							</p>
							<ul className="mt-0.5 space-y-3">
								{release.entries.map(entry => (
									<li key={entry.id}>
										<p className="text-sm font-semibold">{entry.title}</p>
										<p className="text-muted-foreground mt-1 text-sm leading-relaxed">
											{entry.body}
										</p>
										{entry.href ? (
											<Link
												href={entry.href}
												className="text-primary mt-1.5 inline-block text-sm font-medium underline-offset-2 hover:underline"
											>
												{entry.linkLabel ?? "Take a look"}
											</Link>
										) : null}
									</li>
								))}
							</ul>
						</li>
					))}
				</ul>
			</PopoverContent>
		</Popover>
	)
}
