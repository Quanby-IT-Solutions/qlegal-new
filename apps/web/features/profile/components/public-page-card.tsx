"use client"

import * as React from "react"
import { ArrowUpRight01Icon, Copy01Icon, Globe02Icon, Tick02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { useQuery } from "@tanstack/react-query"
import { toast } from "sonner"

import { Button, buttonVariants } from "@/core/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
import { cn } from "@/core/lib/utils"
import { orpcClient } from "@/services/orpc/client"
import {
	publicProfileAbsoluteUrl,
	publicProfilePath,
} from "@/features/public-profile/lib/public-profile-links"
import { env } from "@/env"

export const PUBLIC_PAGE_BIONOTE_ANCHOR = "profile-bionote"
const COPIED_RESET_MS = 2_000

const SHOWN = [
	"Name and photo",
	"Role (ENP or Lawyer)",
	"Commission validity and status",
	"Bio, city and online status",
]
const NEVER_SHOWN = ["Commission number", "Email", "Phone", "Address"]

const ELIGIBILITY_STALE_MS = 5 * 60_000

/**
 * Whether `/u/{userId}` exists right now. It asks the public endpoint itself, so the answer is the
 * backend's own eligibility rule (firm scope, course, services offered, not deleted) and can never
 * drift from it, and it reveals nothing the page would not show anyone. Only a successful read
 * counts: a 404, a 429 or a network error all mean "do not show the card".
 */
function usePublicPageExists(userId: string): boolean {
	const query = useQuery({
		queryKey: ["public-profile", "exists", userId],
		// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC client inference gap vs contract router, as in the appointments hooks
		queryFn: () => (orpcClient as any).publicProfile.get({ id: userId }) as Promise<{ id: string }>,
		staleTime: ELIGIBILITY_STALE_MS,
		retry: false,
		refetchOnWindowFocus: false,
	})
	return query.isSuccess
}

/**
 * `/profile` card for ENPs and lawyers: the link to their public page, a Copy link button, and a
 * plain list of what that page shows. The list mirrors the page's allow-list. It renders only when
 * the page exists: for a firm ENP or an incomplete course the View link would be a 404.
 */
export function PublicPageCard({ userId }: { userId: string }) {
	const exists = usePublicPageExists(userId)
	if (!exists) return null
	return <PublicPageCardBody userId={userId} />
}

function PublicPageCardBody({ userId }: { userId: string }) {
	const url = publicProfileAbsoluteUrl(env.NEXT_PUBLIC_APP_URL, userId)
	const urlRef = React.useRef<HTMLParagraphElement>(null)
	const [copied, setCopied] = React.useState(false)

	React.useEffect(() => {
		if (!copied) return
		const timer = setTimeout(() => setCopied(false), COPIED_RESET_MS)
		return () => clearTimeout(timer)
	}, [copied])

	async function copyLink() {
		try {
			await navigator.clipboard.writeText(url)
			setCopied(true)
		} catch {
			toast.error("Couldn't copy. Select the link and copy it manually.")
			const node = urlRef.current
			const selection = window.getSelection()
			if (node && selection) {
				const range = document.createRange()
				range.selectNodeContents(node)
				selection.removeAllRanges()
				selection.addRange(range)
			}
		}
	}

	return (
		<Card aria-labelledby="public-page-card-heading" role="region">
			<CardHeader>
				<CardTitle id="public-page-card-heading" className="flex items-center gap-2 text-base">
					<HugeiconsIcon icon={Globe02Icon} size={18} aria-hidden="true" />
					Public page
				</CardTitle>
			</CardHeader>
			<CardContent className="space-y-4">
				<p className="text-muted-foreground text-sm leading-relaxed">
					Let clients view your profile and book online.
				</p>
				<p
					ref={urlRef}
					className="bg-muted/50 rounded-lg px-3 py-2 font-mono text-xs [overflow-wrap:anywhere]"
				>
					{url}
				</p>
				<div className="flex flex-wrap gap-2">
					<Button type="button" variant="outline" className="h-11 gap-2 px-4" onClick={copyLink}>
						<HugeiconsIcon
							icon={copied ? Tick02Icon : Copy01Icon}
							size={16}
							aria-hidden="true"
							className={copied ? "text-emerald-700 dark:text-emerald-300" : undefined}
						/>
						<span className={copied ? "text-emerald-700 dark:text-emerald-300" : undefined}>
							{copied ? "Copied" : "Copy link"}
						</span>
					</Button>
					<a
						href={publicProfilePath(userId)}
						target="_blank"
						rel="noopener noreferrer"
						className={cn(buttonVariants(), "h-11 gap-2 px-4")}
					>
						View
						<HugeiconsIcon icon={ArrowUpRight01Icon} size={16} aria-hidden="true" />
						<span className="sr-only">(opens in a new tab)</span>
					</a>
				</div>
				<p aria-live="polite" className="sr-only">
					{copied ? "Link copied to clipboard" : ""}
				</p>
				<details className="rounded-lg border p-3">
					<summary className="cursor-pointer text-sm font-medium">What clients can see</summary>
					<div className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
						<div>
							<p className="mb-1 font-medium">Shown</p>
							<ul className="text-muted-foreground list-disc space-y-0.5 pl-4">
								{SHOWN.map(item => (
									<li key={item}>{item}</li>
								))}
							</ul>
						</div>
						<div>
							<p className="mb-1 font-medium">Never shown</p>
							<ul className="text-muted-foreground list-disc space-y-0.5 pl-4">
								{NEVER_SHOWN.map(item => (
									<li key={item}>{item}</li>
								))}
							</ul>
						</div>
					</div>
				</details>
				<a
					href={`#${PUBLIC_PAGE_BIONOTE_ANCHOR}`}
					className="text-primary text-sm font-medium underline-offset-4 hover:underline"
				>
					Edit your bio and services
				</a>
			</CardContent>
		</Card>
	)
}
