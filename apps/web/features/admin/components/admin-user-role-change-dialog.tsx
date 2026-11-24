"use client"

import * as React from "react"
import {
	Alert02Icon,
	AlertCircleIcon,
	RefreshIcon,
	UserEdit01Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import { roleLabel, type AdminRoleOption, type AdminUser } from "@repo/contracts"

import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogMedia,
	AlertDialogTitle,
} from "@/core/components/ui/alert-dialog"
import { Spinner } from "@/core/components/ui/spinner"
import { useRefreshAdminUsers, useUpdateUserRoleMutation } from "@/features/admin/api/admin.hooks"
import {
	newRoleDetail,
	newRoleLabel,
	roleChangeConsequences,
	roleChangedToast,
} from "@/features/admin/lib/role-change-copy"
import { readOrpcErrorInfo } from "@/features/enp-commission-certificate/lib/orpc-error-info"

type DialogState =
	| { kind: "confirm" }
	| { kind: "conflict"; nowLabel: string | null }
	| { kind: "last_super_admin" }
	| { kind: "error"; message: string | null }

export const ROLE_CONFLICT_MESSAGE = "This user's role changed since you loaded the page — refresh."

/**
 * T-008 design §5.2: confirm a role change. Sends `expectedCurrentRole`; a 409 keeps the dialog
 * open with a Refresh action, a 403 closes it with a toast, the last super admin is explained.
 */
export function AdminUserRoleChangeDialog({
	user,
	option,
	onClose,
}: {
	user: AdminUser | null
	option: AdminRoleOption | null
	onClose: () => void
}) {
	const refreshUsers = useRefreshAdminUsers()
	const mutation = useUpdateUserRoleMutation()
	const [state, setState] = React.useState<DialogState>({ kind: "confirm" })
	const open = Boolean(user && option)

	React.useEffect(() => {
		if (open) setState({ kind: "confirm" })
	}, [open, user?.id, option?.value])

	if (!user || !option) {
		return <AlertDialog open={false} />
	}

	const currentLabel = user.roleLabel
	const nextLabel = newRoleLabel(option)
	const consequences = roleChangeConsequences({ currentRole: user.role, option })
	const pending = mutation.isPending

	const refresh = async () => {
		await refreshUsers()
		onClose()
	}

	const submit = () => {
		mutation.mutate(
			{ userId: user.id, role: option.value, expectedCurrentRole: user.role },
			{
				onSuccess: () => {
					toast.success("Role changed", { description: roleChangedToast(user.name, option) })
					onClose()
				},
				onError: error => {
					const { code, data } = readOrpcErrorInfo(error)
					if (code === "CONFLICT") {
						const now = typeof data?.currentRole === "string" ? data.currentRole : null
						setState({ kind: "conflict", nowLabel: now ? roleLabel(now) : null })
						return
					}
					if (code === "FORBIDDEN") {
						toast.error("You can't make this change", {
							description: "Your access may have changed. Refresh the page.",
						})
						onClose()
						return
					}
					if (code === "PRECONDITION_FAILED" && data?.reason === "last_super_admin") {
						setState({ kind: "last_super_admin" })
						return
					}
					if (code === "BAD_REQUEST") {
						setState({
							kind: "error",
							message: error instanceof Error ? error.message : null,
						})
						return
					}
					setState({ kind: "error", message: null })
				},
			}
		)
	}

	const conflict = state.kind === "conflict"
	return (
		<AlertDialog
			open={open}
			onOpenChange={next => {
				if (!next && !pending) onClose()
			}}
		>
			<AlertDialogContent className="sm:max-w-lg">
				<AlertDialogHeader>
					<AlertDialogMedia>
						<HugeiconsIcon icon={UserEdit01Icon} strokeWidth={2} />
					</AlertDialogMedia>
					<AlertDialogTitle>
						Change {user.name} from {currentLabel} to {nextLabel}?
					</AlertDialogTitle>
					<AlertDialogDescription>
						This takes effect on their next request. It&apos;s recorded in the audit log with your
						name.
					</AlertDialogDescription>
				</AlertDialogHeader>

				<dl className="bg-muted/50 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 rounded-lg border p-3 text-sm">
					<dt className="text-muted-foreground">User</dt>
					<dd className="min-w-0 break-words">
						{user.name} · {user.email}
					</dd>
					<dt className="text-muted-foreground">{conflict ? "You loaded" : "Current role"}</dt>
					<dd>{currentLabel}</dd>
					{conflict ? (
						<>
							<dt className="text-muted-foreground">Now</dt>
							<dd>{state.nowLabel ?? "Refresh to see"}</dd>
						</>
					) : (
						<>
							<dt className="text-muted-foreground">New role</dt>
							<dd>{newRoleDetail(option)}</dd>
						</>
					)}
				</dl>

				{!conflict && consequences.length > 0 ? (
					<div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100">
						<p className="flex items-center gap-2 font-medium">
							<HugeiconsIcon icon={Alert02Icon} strokeWidth={2} aria-hidden />
							What changes
						</p>
						<ul className="mt-1 list-disc space-y-0.5 pl-9">
							{consequences.map(line => (
								<li key={line}>{line}</li>
							))}
						</ul>
					</div>
				) : null}

				{state.kind === "conflict" ? (
					<ErrorBox
						title={ROLE_CONFLICT_MESSAGE}
						body="Nothing was changed. Refresh to see the current role, then decide again."
					/>
				) : null}
				{state.kind === "last_super_admin" ? (
					<ErrorBox
						title="They're the last super admin."
						body="Make someone else a super admin first. Nothing was changed."
					/>
				) : null}
				{state.kind === "error" ? (
					<ErrorBox
						title="Couldn't change the role."
						body={state.message ?? "Check your connection and try again. Nothing was changed."}
					/>
				) : null}

				<AlertDialogFooter>
					<AlertDialogCancel disabled={pending} autoFocus>
						Cancel
					</AlertDialogCancel>
					{conflict ? (
						<AlertDialogAction onClick={() => void refresh()}>
							<HugeiconsIcon icon={RefreshIcon} strokeWidth={2} data-icon="inline-start" />
							Refresh
						</AlertDialogAction>
					) : state.kind === "last_super_admin" ? null : (
						<AlertDialogAction disabled={pending} onClick={submit}>
							{pending ? (
								<>
									<Spinner data-icon="inline-start" />
									Changing…
								</>
							) : state.kind === "error" ? (
								<>
									<HugeiconsIcon icon={RefreshIcon} strokeWidth={2} data-icon="inline-start" />
									Try again
								</>
							) : (
								"Change role"
							)}
						</AlertDialogAction>
					)}
				</AlertDialogFooter>
			</AlertDialogContent>
		</AlertDialog>
	)
}

function ErrorBox({ title, body }: { title: string; body: string }) {
	return (
		<div
			role="alert"
			className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300"
		>
			<p className="flex items-center gap-2 font-medium">
				<HugeiconsIcon icon={AlertCircleIcon} strokeWidth={2} aria-hidden />
				{title}
			</p>
			<p className="mt-0.5 pl-6">{body}</p>
		</div>
	)
}
