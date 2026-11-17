"use client"

import * as React from "react"
import { ComputerIcon, SmartPhone01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import type { AccountSession } from "@repo/contracts"

import {
	AlertDialog,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "@/core/components/ui/alert-dialog"
import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { readOrpcErrorInfo } from "@/features/enp-commission-certificate/lib/orpc-error-info"
import {
	useAccountSessionsQuery,
	useRevokeAccountSessionMutation,
	useRevokeOtherAccountSessionsMutation,
} from "@/features/settings/api/settings.hooks"

import {
	formatRelativeShort,
	SecurityCardSkeleton,
	SecurityLoadError,
	SecuritySection,
} from "./security-parts"

function sessionMeta(session: AccountSession): string {
	return [
		session.location,
		session.ipMasked || null,
		`Last active ${formatRelativeShort(session.lastActiveAt)}`,
	]
		.filter(Boolean)
		.join(" · ")
}

function plural(n: number, word: string): string {
	return `${n} ${word}${n === 1 ? "" : "s"}`
}

/** T-008 design §4A.4 card 3: the caller's own sessions. */
export function SessionsCard() {
	const sessionsQ = useAccountSessionsQuery()
	const revoke = useRevokeAccountSessionMutation()
	const revokeOthers = useRevokeOtherAccountSessionsMutation()
	const [target, setTarget] = React.useState<AccountSession | null>(null)
	const [confirmAll, setConfirmAll] = React.useState(false)

	const items = sessionsQ.data?.items ?? []
	const others = items.filter(s => !s.current)

	const signOutOne = (session: AccountSession) => {
		setTarget(null)
		revoke.mutate(session.id, {
			onSuccess: () => toast.success(`Signed out ${session.device}`),
			onError: error => {
				if (readOrpcErrorInfo(error).code === "NOT_FOUND") {
					toast.success(`Signed out ${session.device}`)
					return
				}
				toast.error("Couldn't sign out that session")
			},
		})
	}

	const signOutOthers = () => {
		setConfirmAll(false)
		revokeOthers.mutate(undefined, {
			onSuccess: result =>
				toast.success(`Signed out ${plural(result.revoked, "other session")}`, {
					description: "Only this device is signed in now.",
				}),
			onError: () => toast.error("Couldn't sign out your other sessions"),
		})
	}

	return (
		<SecuritySection
			id="security-sessions"
			icon={ComputerIcon}
			title="Where you're signed in"
			description="Sessions on other devices. Sign out any you don't recognise."
		>
			{sessionsQ.isPending ? (
				<SecurityCardSkeleton label="Loading your security settings" />
			) : sessionsQ.isError ? (
				<SecurityLoadError
					title="Couldn't load your sessions."
					onRetry={() => void sessionsQ.refetch()}
				/>
			) : (
				<div className="space-y-3">
					<ul className="divide-y rounded-lg border">
						{items.map(session => {
							const pendingRow = revoke.isPending && revoke.variables === session.id
							const relative = formatRelativeShort(session.lastActiveAt)
							return (
								<li
									key={session.id}
									className={
										session.current
											? "bg-primary/5 flex items-center gap-3 p-3 shadow-[inset_3px_0_0_var(--primary)]"
											: "flex items-center gap-3 p-3"
									}
								>
									<span className="bg-muted text-muted-foreground grid size-9 shrink-0 place-items-center rounded-lg">
										<HugeiconsIcon
											icon={session.kind === "mobile" ? SmartPhone01Icon : ComputerIcon}
											strokeWidth={2}
											className="size-4.5"
											aria-hidden
										/>
									</span>
									<div className="min-w-0 flex-1">
										<p className="flex flex-wrap items-center gap-2 text-sm font-medium">
											{session.device}
											{session.current ? (
												<>
													<Badge>This device</Badge>
													<span className="sr-only">(this device)</span>
												</>
											) : null}
										</p>
										<p className="text-muted-foreground text-xs break-words">
											{session.current ? (
												<span className="hidden sm:inline">Current session · </span>
											) : null}
											{sessionMeta(session)}
										</p>
									</div>
									{session.current ? null : (
										<Button
											type="button"
											size="sm"
											variant="ghost"
											className="text-destructive hover:bg-destructive/10 shrink-0"
											aria-label={`Sign out ${session.device}, last active ${relative}`}
											disabled={pendingRow}
											onClick={() => setTarget(session)}
										>
											{pendingRow ? "Signing out…" : "Sign out"}
										</Button>
									)}
								</li>
							)
						})}
					</ul>
					{others.length === 0 ? (
						<p className="text-muted-foreground text-sm">
							You&apos;re only signed in on this device.
						</p>
					) : (
						<div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
							<p className="text-muted-foreground text-sm">
								{plural(others.length, "other session")}
							</p>
							<Button
								type="button"
								variant="outline"
								className="h-11 w-full sm:h-9 sm:w-auto"
								disabled={revokeOthers.isPending}
								onClick={() => setConfirmAll(true)}
							>
								{revokeOthers.isPending ? "Signing out…" : "Sign out all other sessions"}
							</Button>
						</div>
					)}
				</div>
			)}

			<AlertDialog open={target !== null} onOpenChange={open => !open && setTarget(null)}>
				<AlertDialogContent>
					{target ? (
						<>
							<AlertDialogHeader>
								<AlertDialogTitle>Sign out {target.device}?</AlertDialogTitle>
								<AlertDialogDescription>
									That device goes back to the sign-in page on its next request. Last active{" "}
									{formatRelativeShort(target.lastActiveAt)}
									{target.location ? ` in ${target.location}` : ""}.
								</AlertDialogDescription>
							</AlertDialogHeader>
							<AlertDialogFooter>
								<AlertDialogCancel>Cancel</AlertDialogCancel>
								<Button type="button" variant="destructive" onClick={() => signOutOne(target)}>
									Sign out device
								</Button>
							</AlertDialogFooter>
						</>
					) : null}
				</AlertDialogContent>
			</AlertDialog>

			<AlertDialog open={confirmAll} onOpenChange={setConfirmAll}>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>Sign out all other sessions?</AlertDialogTitle>
						<AlertDialogDescription>
							{plural(others.length, "other device")} will be signed out. You stay signed in here.
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel>Cancel</AlertDialogCancel>
						<Button type="button" variant="destructive" onClick={signOutOthers}>
							Sign out {plural(others.length, "session")}
						</Button>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</SecuritySection>
	)
}
