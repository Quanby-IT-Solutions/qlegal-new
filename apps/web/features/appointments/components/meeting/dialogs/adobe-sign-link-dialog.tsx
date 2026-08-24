"use client"

import { Copy01Icon, Loading03Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import { Button } from "@/core/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"

/**
 * Adobe Sign only: signing the same agreement in the same browser as another
 * party (e.g. principal signed first, ENP goes next) leaves Adobe's identity
 * cookie set to the previous signer, so opening the link directly in this tab
 * shows Adobe's "log in as authorized signer" page instead of the signing view.
 * Hand the link over for the user to open in a private/incognito window or a
 * different browser instead of auto-opening it here.
 */
export function AdobeSignLinkDialog({
	open,
	onOpenChange,
	link,
	isConfirming,
	onConfirmSigned,
}: {
	open: boolean
	onOpenChange: (open: boolean) => void
	link: string | null
	isConfirming: boolean
	onConfirmSigned: () => void
}) {
	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="z-[200] max-w-md">
				<DialogHeader>
					<DialogTitle className="text-sm">Open signing link</DialogTitle>
					<DialogDescription className="text-xs leading-relaxed">
						Copy this link and open it in a <strong>new Incognito/Private window</strong> or a{" "}
						<strong>different browser</strong>.
						<br />
						<br />
						<strong>Do not paste it into this tab</strong> — it will navigate away from this
						meeting. Once you finish signing there, come back to this tab and click{" "}
						<strong>I&apos;ve finished signing</strong> below.
					</DialogDescription>
				</DialogHeader>

				<div className="bg-muted/40 flex min-w-0 items-center gap-2 rounded-md border px-2.5 py-1.5">
					<p className="min-w-0 flex-1 truncate font-mono text-xs" title={link ?? undefined}>
						{link}
					</p>
					<Button
						type="button"
						variant="outline"
						size="sm"
						className="h-7 shrink-0 gap-1.5 px-2 text-xs"
						aria-label="Copy signing link"
						disabled={!link}
						onClick={() => {
							if (!link) return
							void navigator.clipboard.writeText(link).then(
								() => toast.success("Link copied"),
								() => toast.error("Could not copy link")
							)
						}}
					>
						<HugeiconsIcon icon={Copy01Icon} className="size-3.5" strokeWidth={2} />
						Copy
					</Button>
				</div>

				<DialogFooter className="gap-2 sm:justify-end">
					<Button
						type="button"
						variant="outline"
						size="sm"
						className="text-xs"
						disabled={isConfirming}
						onClick={() => onOpenChange(false)}
					>
						Close
					</Button>
					<Button
						type="button"
						size="sm"
						className="text-xs"
						disabled={isConfirming}
						onClick={onConfirmSigned}
					>
						{isConfirming ? (
							<>
								<HugeiconsIcon
									icon={Loading03Icon}
									className="mr-1.5 size-4 animate-spin"
									strokeWidth={2}
								/>
								Marking…
							</>
						) : (
							"I've finished signing"
						)}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	)
}
