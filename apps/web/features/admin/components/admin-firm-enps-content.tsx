"use client"

import * as React from "react"
import { UserAdd01Icon, UserGroupIcon, UserRemove01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import type { DoconchainSubOrgMember } from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/core/components/ui/select"
import { Skeleton } from "@/core/components/ui/skeleton"
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/core/components/ui/table"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/core/components/ui/tooltip"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import {
	useAddDoconchainMemberMutation,
	useAdminFirmDashboardQuery,
	useAdminFirmEnpsQuery,
	useAdminUsersQuery,
	useDoconchainSubOrgMembersQuery,
	useMoveDoconchainMemberToParentMutation,
} from "@/features/admin/api/admin.hooks"

const MEMBERSHIP_LABELS = {
	invited: "Invited",
	joined: "Member",
	moved: "Moved",
} as const

export function AdminFirmEnpsContent() {
	const enps = useAdminFirmEnpsQuery()
	const firm = useAdminFirmDashboardQuery()
	const users = useAdminUsersQuery()
	const addEnp = useAddDoconchainMemberMutation()
	const moveToParent = useMoveDoconchainMemberToParentMutation()
	const [addOpen, setAddOpen] = React.useState(false)
	const [membersOpen, setMembersOpen] = React.useState(false)
	const [email, setEmail] = React.useState("")
	const [emailFocused, setEmailFocused] = React.useState(false)
	const [firstName, setFirstName] = React.useState("")
	const [lastName, setLastName] = React.useState("")
	const [role, setRole] = React.useState<"Member" | "Admin">("Member")

	const rows = enps.data ?? []
	const existingUsers = React.useMemo(() => {
		return (users.data ?? [])
			.filter(user => user.isActive && user.role === "enp")
			.sort((a, b) => a.email.localeCompare(b.email))
	}, [users.data])
	const normalizedEmail = email.trim().toLowerCase()
	const matchedUser =
		normalizedEmail.length > 0
			? (existingUsers.find(user => user.email.trim().toLowerCase() === normalizedEmail) ?? null)
			: null
	const emailSuggestions = React.useMemo(() => {
		if (normalizedEmail.length < 2 || matchedUser) return []
		return existingUsers
			.filter(user => {
				const haystack = `${user.name} ${user.email}`.toLowerCase()
				return haystack.includes(normalizedEmail)
			})
			.slice(0, 5)
	}, [existingUsers, matchedUser, normalizedEmail])
	const showEmailSuggestions = emailFocused && emailSuggestions.length > 0
	const existingFirmEmails = React.useMemo(() => {
		return new Set(rows.map(row => row.email.trim().toLowerCase()))
	}, [rows])
	const emailAlreadyInFirm = normalizedEmail.length > 0 && existingFirmEmails.has(normalizedEmail)
	const firmName = firm.data?.subOrgName ?? "the billing firm"
	const firmSubOrgId = firm.data?.subOrgId ?? null
	const canAdd = Boolean(firmSubOrgId)
	const membersQ = useDoconchainSubOrgMembersQuery(membersOpen ? firmSubOrgId : null)
	const members = membersQ.data?.members ?? []

	function splitDisplayName(name: string): { firstName: string; lastName: string } {
		const parts = name.trim().split(/\s+/).filter(Boolean)
		if (parts.length === 0) return { firstName: "", lastName: "" }
		if (parts.length === 1) return { firstName: parts[0]!, lastName: parts[0]! }
		return {
			firstName: parts[0]!,
			lastName: parts.slice(1).join(" "),
		}
	}

	function clearAddForm() {
		setEmail("")
		setEmailFocused(false)
		setFirstName("")
		setLastName("")
		setRole("Member")
	}

	function applyEmailValue(value: string) {
		const user = existingUsers.find(
			row => row.email.trim().toLowerCase() === value.trim().toLowerCase()
		)
		setEmail(value)
		if (user) {
			const names = splitDisplayName(user.name)
			setFirstName(names.firstName)
			setLastName(names.lastName)
		} else if (matchedUser) {
			setFirstName("")
			setLastName("")
		}
	}

	function onEmailChange(value: string) {
		applyEmailValue(value)
	}

	function onSelectEmailSuggestion(user: (typeof existingUsers)[number]) {
		applyEmailValue(user.email)
		setEmailFocused(false)
	}

	async function onAddEnp() {
		const subOrgId = firm.data?.subOrgId
		if (!subOrgId) {
			toast.error("No firm billing organization is configured.")
			return
		}
		if (emailAlreadyInFirm) {
			toast.error("This email is already assigned to the firm.")
			return
		}
		if (!email.trim() || !firstName.trim() || !lastName.trim()) {
			toast.error("Email, first name, and last name are required.")
			return
		}

		try {
			const result = await addEnp.mutateAsync({
				subOrgId,
				email: email.trim(),
				firstName: firstName.trim(),
				lastName: lastName.trim(),
				role,
			})
			const qlegalNote =
				result.qlegalMembership === "updated"
					? "QLegal ENP profile moved into this firm."
					: result.qlegalMembership === "already_in_sub_org"
						? "QLegal ENP profile was already in this firm."
						: "DocOnChain invitation sent. QLegal firm routing starts after this email has an ENP profile."
			toast.success(result.message ?? qlegalNote)
			setAddOpen(false)
			clearAddForm()
		} catch (e) {
			toast.error(getOrpcMutationErrorMessage(e) ?? "Could not add ENP.")
		}
	}

	if (enps.isLoading) {
		return <Skeleton className="h-48 w-full rounded-xl" />
	}

	if (enps.isError) {
		return (
			<p className="text-destructive text-sm">
				{enps.error instanceof Error ? enps.error.message : "Could not load firm ENPs."}
			</p>
		)
	}

	async function onMoveMemberToParent(member: DoconchainSubOrgMember) {
		if (!firmSubOrgId) return
		if (!member.id?.trim()) {
			toast.error("This member has no DocOnChain member id.")
			return
		}
		const normalized = member.role.trim().toLowerCase()
		const role: "Member" | "Admin" | "Owner" =
			normalized === "owner" ? "Owner" : normalized === "admin" ? "Admin" : "Member"
		try {
			const result = await moveToParent.mutateAsync({
				subOrgId: firmSubOrgId,
				memberId: member.id.trim(),
				email: member.email.trim() || undefined,
				role,
			})
			const restored =
				result.qlegalMembership === "restored_previous_sub_org"
					? " QLegal firm routing was removed."
					: ""
			toast.success(
				result.message ??
					`Moved ${member.email || member.name} back to the parent organization.${restored}`
			)
		} catch (e) {
			toast.error(getOrpcMutationErrorMessage(e) ?? "Could not move member to parent.")
		}
	}

	return (
		<div className="space-y-4">
			<div className="flex flex-wrap items-center justify-between gap-3">
				<div className="space-y-1">
					<p className="text-sm font-medium">Firm routing</p>
					<p className="text-muted-foreground text-sm">
						Completed firm appointments debit platform credits from {firmName}.
					</p>
				</div>
				<div className="flex flex-wrap items-center gap-2">
					<Button
						type="button"
						variant="outline"
						onClick={() => setMembersOpen(true)}
						disabled={!canAdd || firm.isLoading}
					>
						<HugeiconsIcon icon={UserGroupIcon} className="size-4" strokeWidth={2} />
						View members
					</Button>
					<Button
						type="button"
						onClick={() => setAddOpen(true)}
						disabled={!canAdd || firm.isLoading}
					>
						<HugeiconsIcon icon={UserAdd01Icon} className="size-4" strokeWidth={2} />
						Add ENP
					</Button>
				</div>
			</div>

			{!canAdd && !firm.isLoading ? (
				<p className="text-destructive text-sm">
					No billing firm is configured. Set ENTERPRISE_FIRM_BILLING_SUB_ORG_ID before adding firm
					ENPs.
				</p>
			) : null}

			{rows.length === 0 ? (
				<div className="text-muted-foreground rounded-lg border p-6 text-sm">
					No ENPs are assigned to this firm yet.
				</div>
			) : (
				<div className="overflow-x-auto rounded-xl border">
					<Table>
						<TableHeader>
							<TableRow>
								<TableHead>ENP</TableHead>
								<TableHead>Email</TableHead>
								<TableHead>QLegal profile</TableHead>
								<TableHead>DocOnChain</TableHead>
								<TableHead>Platform billing</TableHead>
								<TableHead className="text-right">Appointments</TableHead>
								<TableHead className="text-right">Registry</TableHead>
							</TableRow>
						</TableHeader>
						<TableBody>
							{rows.map(row => (
								<TableRow key={row.id}>
									<TableCell className="font-medium">{row.name}</TableCell>
									<TableCell>{row.email}</TableCell>
									<TableCell>
										<Badge variant="default">Linked</Badge>
									</TableCell>
									<TableCell>
										<Badge variant="secondary">{MEMBERSHIP_LABELS[row.membershipEvent]}</Badge>
									</TableCell>
									<TableCell className="text-muted-foreground text-sm">{firmName}</TableCell>
									<TableCell className="text-right">{row.appointmentCount}</TableCell>
									<TableCell className="text-right">{row.registryActCount}</TableCell>
								</TableRow>
							))}
						</TableBody>
					</Table>
				</div>
			)}

			<Dialog
				open={addOpen}
				onOpenChange={open => {
					setAddOpen(open)
					if (!open) clearAddForm()
				}}
			>
				<DialogContent className="sm:max-w-md">
					<DialogHeader>
						<DialogTitle>Add ENP</DialogTitle>
						<DialogDescription>
							Enter the ENP email. If it matches an existing QLegal ENP account, the account name is
							used automatically.
						</DialogDescription>
					</DialogHeader>
					<div className="space-y-4 py-1">
						<div className="bg-muted/40 text-muted-foreground rounded-lg border p-3 text-xs leading-relaxed">
							Platform-credit billing stays on {firmName}. DocOnChain membership is synced during
							this add step.
						</div>
						<div className="relative space-y-2">
							<Label htmlFor="firm-enp-email">Email</Label>
							<Input
								id="firm-enp-email"
								type="email"
								value={email}
								onChange={e => onEmailChange(e.target.value)}
								onFocus={() => setEmailFocused(true)}
								onBlur={() => setEmailFocused(false)}
								placeholder="enp@example.com"
								autoComplete="email"
							/>
							{showEmailSuggestions ? (
								<div className="bg-popover text-popover-foreground absolute top-full right-0 left-0 z-50 mt-1 overflow-hidden rounded-md border shadow-md">
									{emailSuggestions.map(user => (
										<button
											key={user.id}
											type="button"
											className="hover:bg-accent hover:text-accent-foreground focus:bg-accent focus:text-accent-foreground flex w-full flex-col items-start px-3 py-2 text-left text-sm outline-none"
											onMouseDown={event => event.preventDefault()}
											onClick={() => onSelectEmailSuggestion(user)}
										>
											<span className="font-medium">{user.email}</span>
											<span className="text-muted-foreground text-xs">{user.name}</span>
										</button>
									))}
								</div>
							) : null}
							{emailAlreadyInFirm ? (
								<p className="text-destructive text-xs">
									This email is already assigned to the firm.
								</p>
							) : matchedUser ? (
								<p className="text-muted-foreground text-xs">
									Matched existing ENP account: {matchedUser.name}
								</p>
							) : normalizedEmail ? (
								<p className="text-muted-foreground text-xs">
									No existing ENP account found for this email. This will send a new invite.
								</p>
							) : null}
						</div>
						<div className="grid gap-3 sm:grid-cols-2">
							<div className="space-y-2">
								<Label htmlFor="firm-enp-first-name">First name</Label>
								<Input
									id="firm-enp-first-name"
									value={firstName}
									onChange={e => setFirstName(e.target.value)}
									autoComplete="given-name"
									readOnly={Boolean(matchedUser)}
								/>
							</div>
							<div className="space-y-2">
								<Label htmlFor="firm-enp-last-name">Last name</Label>
								<Input
									id="firm-enp-last-name"
									value={lastName}
									onChange={e => setLastName(e.target.value)}
									autoComplete="family-name"
									readOnly={Boolean(matchedUser)}
								/>
							</div>
						</div>
						<div className="space-y-2">
							<Label>DocOnChain role</Label>
							<Select value={role} onValueChange={value => setRole(value as "Member" | "Admin")}>
								<SelectTrigger>
									<SelectValue />
								</SelectTrigger>
								<SelectContent>
									<SelectItem value="Member">Member</SelectItem>
									<SelectItem value="Admin">Admin</SelectItem>
								</SelectContent>
							</Select>
						</div>
					</div>
					<DialogFooter>
						<Button type="button" variant="outline" onClick={() => setAddOpen(false)}>
							Cancel
						</Button>
						<Button
							type="button"
							onClick={() => void onAddEnp()}
							disabled={addEnp.isPending || emailAlreadyInFirm}
						>
							{addEnp.isPending ? "Adding…" : "Add ENP"}
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>

			<Dialog open={membersOpen} onOpenChange={setMembersOpen}>
				<DialogContent className="flex max-h-[min(90dvh,36rem)] w-full flex-col gap-3 overflow-hidden sm:max-w-2xl">
					<DialogHeader className="min-w-0 shrink-0 pr-8">
						<DialogTitle>Firm members</DialogTitle>
						<DialogDescription className="text-balance">
							DocOnChain members currently in <strong>{firmName}</strong>. Move someone to the
							parent organization to remove them from this firm.
						</DialogDescription>
					</DialogHeader>
					<div className="min-h-0 min-w-0 flex-1 overflow-hidden py-0">
						{membersQ.isLoading ? <Skeleton className="h-28 w-full" /> : null}
						{membersQ.isError ? (
							<p className="text-destructive text-sm">
								{getOrpcMutationErrorMessage(membersQ.error) ??
									"Could not load DocOnChain members."}
							</p>
						) : null}
						{!membersQ.isLoading && !membersQ.isError ? (
							members.length === 0 ? (
								<p className="text-muted-foreground text-sm">No members yet on this firm.</p>
							) : (
								<div className="border-border max-h-72 min-w-0 overflow-x-auto overflow-y-auto rounded-md border">
									<Table className="w-full min-w-[36rem] table-fixed">
										<TableHeader>
											<TableRow>
												<TableHead className="w-[22%]">Name</TableHead>
												<TableHead className="w-[36%]">Email</TableHead>
												<TableHead className="w-[14%]">Role</TableHead>
												<TableHead className="w-[14%]">Status</TableHead>
												<TableHead className="w-[14%] text-right">Actions</TableHead>
											</TableRow>
										</TableHeader>
										<TableBody>
											{members.map(member => (
												<TableRow key={member.id ?? `${member.email}-${member.role}`}>
													<TableCell className="truncate font-medium" title={member.name}>
														{member.name}
													</TableCell>
													<TableCell
														className="text-muted-foreground truncate text-sm"
														title={member.email}
													>
														{member.email}
													</TableCell>
													<TableCell>
														<Badge variant="outline" className="text-[10px] capitalize">
															{member.role}
														</Badge>
													</TableCell>
													<TableCell className="text-muted-foreground truncate text-sm">
														{member.status ?? "-"}
													</TableCell>
													<TableCell className="text-right">
														<Tooltip>
															<TooltipTrigger
																render={
																	<Button
																		type="button"
																		variant="ghost"
																		size="icon-sm"
																		disabled={!member.id || moveToParent.isPending}
																		aria-label={`Remove ${member.email || member.name} from firm`}
																		onClick={() => void onMoveMemberToParent(member)}
																	/>
																}
															>
																<HugeiconsIcon
																	icon={UserRemove01Icon}
																	className="size-4"
																	strokeWidth={2}
																/>
															</TooltipTrigger>
															<TooltipContent>Remove from firm</TooltipContent>
														</Tooltip>
													</TableCell>
												</TableRow>
											))}
										</TableBody>
									</Table>
								</div>
							)
						) : null}
					</div>
					<DialogFooter className="mx-0 mb-0 w-full min-w-0 shrink-0">
						<Button type="button" variant="outline" onClick={() => setMembersOpen(false)}>
							Close
						</Button>
						<Button
							type="button"
							onClick={() => {
								setMembersOpen(false)
								setAddOpen(true)
							}}
						>
							Add ENP
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>
		</div>
	)
}
