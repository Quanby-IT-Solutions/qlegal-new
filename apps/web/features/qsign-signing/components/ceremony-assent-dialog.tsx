"use client"

import * as React from "react"
import { Loading03Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { Button } from "@/core/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { cn } from "@/core/lib/utils"

import { QSIGN_ASSENT_VERSION_ID, QSIGN_ASSENT_WORDING } from "../lib/assent"

/**
 * One-time Review and accept step, shown when signing opens and before the
 * first signature. The server refuses every field signature until consent is
 * recorded (`requireRecordedAssent`), so consent cannot move to the end; this
 * step replaces the checkbox that sat hidden in the phone bottom sheet.
 *
 * Accept calls `onAccept`, which records consent exactly as before (same
 * endpoint, payload and `assent_accepted` audit event). Layered above the
 * mobile ceremony shell (`z-[100]` / dock `z-[110]`), like the signature dialog.
 */
export function CeremonyAssentDialog({
	open,
	recording,
	onOpenChange,
	onAccept,
}: {
	open: boolean
	recording: boolean
	onOpenChange: (open: boolean) => void
	onAccept: () => void
}) {
	const [checked, setChecked] = React.useState(false)

	React.useEffect(() => {
		if (!open) setChecked(false)
	}, [open])

	return (
		<Dialog
			open={open}
			onOpenChange={next => {
				if (recording) return
				onOpenChange(next)
			}}
		>
			<DialogContent
				overlayClassName="z-[120]"
				className={cn(
					"z-[120] flex w-[min(100vw-1.5rem,32rem)] max-w-lg flex-col gap-0 overflow-hidden p-0 sm:max-w-lg",
					"max-h-[min(90dvh,36rem)]"
				)}
			>
				<DialogHeader className="shrink-0 gap-1 border-b px-4 py-3 pr-12 sm:px-5 sm:py-4">
					<DialogTitle className="text-base font-semibold sm:text-lg">
						Review and accept
					</DialogTitle>
					<DialogDescription className="text-muted-foreground text-xs sm:text-sm">
						Before you sign, accept the electronic signing terms. You do this once for this
						document, then you can tap any of your fields to sign.
					</DialogDescription>
				</DialogHeader>
				<div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 py-4 sm:px-5">
					<label className="flex items-start gap-2.5 text-sm leading-snug">
						<input
							type="checkbox"
							className="mt-0.5 size-5 shrink-0"
							checked={checked}
							disabled={recording}
							onChange={event => setChecked(event.target.checked)}
						/>
						<span>{QSIGN_ASSENT_WORDING}</span>
					</label>
					<p className="text-muted-foreground text-xs">Assent version {QSIGN_ASSENT_VERSION_ID}</p>
				</div>
				<DialogFooter className="mx-0 mb-0 w-full flex-row gap-2 px-4 py-3 sm:px-5">
					<Button
						type="button"
						variant="outline"
						className="flex-1 sm:flex-none"
						disabled={recording}
						onClick={() => onOpenChange(false)}
					>
						Not now
					</Button>
					<Button
						type="button"
						className="flex-1 gap-1.5 sm:flex-none"
						disabled={!checked || recording}
						onClick={onAccept}
					>
						{recording ? (
							<HugeiconsIcon icon={Loading03Icon} className="size-4 animate-spin" strokeWidth={2} />
						) : null}
						{recording ? "Saving…" : "Accept and continue"}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	)
}
