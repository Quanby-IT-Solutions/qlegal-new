import type { Route } from "next"
import Link from "next/link"
import { Message01Icon, SquareLock02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { Button } from "@/core/components/ui/button"
import { Card, CardContent } from "@/core/components/ui/card"

/**
 * T-008 design §4 (F-1): neutral denied page. No status code, role name or path in the copy.
 * Staff with QChat go back to QChat; everyone else to their dashboard.
 */
export function AdminAccessDenied({ canUseQchat }: { canUseQchat: boolean }) {
	return (
		<div className="flex min-h-[60vh] items-center justify-center">
			<title>No access</title>
			<Card className="w-full max-w-md">
				<CardContent className="flex flex-col items-center py-12 text-center">
					<span className="bg-muted text-muted-foreground mb-4 flex size-12 items-center justify-center rounded-xl">
						<HugeiconsIcon icon={SquareLock02Icon} strokeWidth={2} aria-hidden />
					</span>
					<h2 className="text-lg font-semibold">You don&apos;t have access to this page</h2>
					<p className="text-muted-foreground mt-2 text-sm">
						Your account can&apos;t open this part of the admin area. If you need it, ask a super
						admin.
					</p>
					<div className="mt-6 w-full sm:w-auto">
						<Button
							variant="outline"
							className="h-11 w-full sm:h-9 sm:w-auto"
							nativeButton={false}
							render={<Link href={(canUseQchat ? "/admin/messages" : "/dashboard") as Route} />}
						>
							{canUseQchat ? (
								<HugeiconsIcon icon={Message01Icon} strokeWidth={2} data-icon="inline-start" />
							) : null}
							{canUseQchat ? "Go to QChat" : "Go to dashboard"}
						</Button>
					</div>
				</CardContent>
			</Card>
		</div>
	)
}
