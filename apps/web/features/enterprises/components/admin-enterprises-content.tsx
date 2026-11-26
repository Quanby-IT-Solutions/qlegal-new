"use client"

import * as React from "react"
import { MoreHorizontalCircle01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import type { Enterprise } from "@repo/contracts"

import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "@/core/components/ui/alert-dialog"
import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
import {
	Dialog,
	DialogContent,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "@/core/components/ui/dropdown-menu"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/core/components/ui/select"
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/core/components/ui/table"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { validateOrgLogoFile } from "@/features/admin/lib/upload-org-logo"
import { MeetingPaymentQrCanvas } from "@/features/appointments/components/meeting/meeting-payment-qr"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import {
	useCreateEnterpriseMutation,
	useEnsureEnterpriseEnpInviteMutation,
	useEnterpriseMembersQuery,
	useEnterprisesQuery,
	useRemoveEnterpriseMemberMutation,
	useResendEnterpriseAdminInviteMutation,
	useSetEnterpriseStatusMutation,
	useTransferEnterpriseMemberMutation,
} from "@/features/enterprises/api/enterprises.hooks"
import { EnterpriseClientsPanel } from "@/features/enterprises/components/enterprise-clients-panel"
import {
	AddDepartmentDialog,
	ChangeParentDialog,
	ParentBanner,
	PendingDepartmentInvitesCard,
	UnlinkEnterpriseDialog,
	type UnlinkMode,
} from "@/features/enterprises/components/enterprise-link-dialogs"

const ENTERPRISE_TAGS = ["department", "client", "partner", "company"] as const
const PAGE_SIZE = 20

function fileToBase64(file: File): Promise<string> {
	return new Promise((resolve, reject) => {
		const reader = new FileReader()
		reader.onload = () => {
			const result = typeof reader.result === "string" ? reader.result : ""
			const comma = result.indexOf(",")
			resolve(comma >= 0 ? result.slice(comma + 1) : result)
		}
		reader.onerror = () => reject(reader.error ?? new Error("Could not read the logo"))
		reader.readAsDataURL(file)
	})
}

function tagLabel(tag: Enterprise["tag"]): string {
	if (!tag) return "—"
	return tag.charAt(0).toUpperCase() + tag.slice(1)
}

/** Type chip: Company uses the primary tint (contrast pair 33); others are outline. */
function TagChip({ tag }: { tag: Enterprise["tag"] }) {
	if (!tag) return <span className="text-muted-foreground">—</span>
	if (tag === "company") {
		return (
			<Badge
				variant="outline"
				className="bg-primary/12 text-primary dark:text-foreground border-transparent"
			>
				{tagLabel(tag)}
			</Badge>
		)
	}
	return <Badge variant="outline">{tagLabel(tag)}</Badge>
}

function statusVariant(status: Enterprise["status"]): "default" | "secondary" | "destructive" {
	if (status === "active") return "default"
	if (status === "archived") return "destructive"
	return "secondary"
}

function visibleEnterprises(enterprises: Enterprise[], expanded: Set<string>, search: string) {
	const byId = new Map(enterprises.map(enterprise => [enterprise.id, enterprise]))
	const children = new Map<string | null, Enterprise[]>()
	for (const enterprise of enterprises) {
		const parentKey =
			enterprise.parentId && byId.has(enterprise.parentId) ? enterprise.parentId : null
		const list = children.get(parentKey) ?? []
		list.push(enterprise)
		children.set(parentKey, list)
	}

	const query = search.trim().toLowerCase()
	const matched = new Set<string>()
	if (query) {
		for (const enterprise of enterprises) {
			const haystack = [
				enterprise.name,
				enterprise.address,
				enterprise.tag,
				enterprise.adminName,
				enterprise.adminEmail,
				enterprise.status,
			]
				.filter(Boolean)
				.join(" ")
				.toLowerCase()
			if (!haystack.includes(query)) continue
			matched.add(enterprise.id)
			let parentId = enterprise.parentId
			while (parentId && byId.has(parentId)) {
				matched.add(parentId)
				parentId = byId.get(parentId)?.parentId ?? null
			}
		}
	}

	const rows: Enterprise[] = []
	function walk(parentId: string | null) {
		for (const enterprise of children.get(parentId) ?? []) {
			if (query && !matched.has(enterprise.id)) continue
			rows.push(enterprise)
			if (query || expanded.has(enterprise.id)) walk(enterprise.id)
		}
	}
	walk(null)
	return rows
}

export function AdminEnterprisesContent() {
	const profileQ = useAuthProfileMeQuery()
	const canCreateRoot = profileQ.data?.role === "admin" || profileQ.data?.role === "super_admin"
	const enterprisesQ = useEnterprisesQuery()
	const enterprises = enterprisesQ.data ?? []
	const createEnterprise = useCreateEnterpriseMutation()
	const setStatus = useSetEnterpriseStatusMutation()
	const resendInvite = useResendEnterpriseAdminInviteMutation()
	const transferMember = useTransferEnterpriseMemberMutation()
	const removeMember = useRemoveEnterpriseMemberMutation()
	const ensureInvite = useEnsureEnterpriseEnpInviteMutation()

	const [search, setSearch] = React.useState("")
	const deferredSearch = React.useDeferredValue(search)
	const [page, setPage] = React.useState(0)
	const [expanded, setExpanded] = React.useState<Set<string>>(new Set())
	const seeded = React.useRef(false)
	React.useEffect(() => {
		if (seeded.current || enterprises.length === 0) return
		seeded.current = true
		setExpanded(new Set(enterprises.filter(enterprise => enterprise.childCount > 0).map(e => e.id)))
	}, [enterprises])

	const rows = visibleEnterprises(enterprises, expanded, deferredSearch)
	const pageCount = Math.max(1, Math.ceil(rows.length / PAGE_SIZE))
	const safePage = Math.min(page, pageCount - 1)
	const pageRows = rows.slice(safePage * PAGE_SIZE, safePage * PAGE_SIZE + PAGE_SIZE)
	const rangeStart = rows.length === 0 ? 0 : safePage * PAGE_SIZE + 1
	const rangeEnd = Math.min(rows.length, (safePage + 1) * PAGE_SIZE)

	React.useEffect(() => {
		if (page !== safePage) setPage(safePage)
	}, [page, safePage])

	const [createOpen, setCreateOpen] = React.useState(false)
	const [createParent, setCreateParent] = React.useState<Enterprise | null>(null)
	const [createName, setCreateName] = React.useState("")
	const [createTag, setCreateTag] = React.useState<(typeof ENTERPRISE_TAGS)[number] | "">("")
	const [createAddress, setCreateAddress] = React.useState("")
	const [createAdminName, setCreateAdminName] = React.useState("")
	const [createAdminEmail, setCreateAdminEmail] = React.useState("")
	const [createLogo, setCreateLogo] = React.useState<File | null>(null)
	const [createLogoPreview, setCreateLogoPreview] = React.useState<string | null>(null)
	const logoInputRef = React.useRef<HTMLInputElement>(null)

	const [membersTarget, setMembersTarget] = React.useState<Enterprise | null>(null)
	const [memberEmail, setMemberEmail] = React.useState("")
	const membersQ = useEnterpriseMembersQuery(membersTarget?.id ?? null)

	const [changeParentTarget, setChangeParentTarget] = React.useState<Enterprise | null>(null)
	const [unlinkTarget, setUnlinkTarget] = React.useState<{
		enterprise: Enterprise
		mode: UnlinkMode
	} | null>(null)
	const [clientsTarget, setClientsTarget] = React.useState<Enterprise | null>(null)
	const [addDepartmentOpen, setAddDepartmentOpen] = React.useState(false)
	const [assignNotice, setAssignNotice] = React.useState<{
		email: string
		currentName: string | null
		kind: "consent" | "confirm" | "sent"
	} | null>(null)
	const myUserId = profileQ.data?.id ?? null
	const listedIds = new Set(enterprises.map(enterprise => enterprise.id))
	// Enterprise admin's own top enterprise (its parent, if any, is outside their scope).
	const topEnterprise = canCreateRoot
		? null
		: (enterprises.find(
				enterprise =>
					(!enterprise.parentId || !listedIds.has(enterprise.parentId)) &&
					enterprise.adminUserId === myUserId
			) ??
			enterprises.find(enterprise => !enterprise.parentId || !listedIds.has(enterprise.parentId)) ??
			null)

	function unlinkModeFor(enterprise: Enterprise): UnlinkMode {
		if (canCreateRoot) return "unlink"
		if (enterprise.parentId && listedIds.has(enterprise.parentId)) return "release"
		return "leave"
	}

	function unlinkLabel(enterprise: Enterprise): string {
		const mode = unlinkModeFor(enterprise)
		if (mode === "release") return `Release ${enterprise.name}`
		if (mode === "leave") return "Leave parent"
		return "Unlink"
	}

	function assignEnp(options: { sendConsentInvite?: boolean; confirm?: boolean } = {}) {
		if (!membersTarget || !memberEmail.trim()) return
		const email = memberEmail.trim()
		void transferMember
			.mutateAsync({
				id: membersTarget.id,
				email,
				sendConsentInvite: options.sendConsentInvite,
				confirmMoveFromOtherEnterprise: options.confirm,
			})
			.then(result => {
				if (result.outcome === "consent_required") {
					setAssignNotice({ email, currentName: result.currentEnterpriseName, kind: "consent" })
					return
				}
				if (result.outcome === "confirm_required") {
					setAssignNotice({ email, currentName: result.currentEnterpriseName, kind: "confirm" })
					return
				}
				if (result.outcome === "consent_sent") {
					setAssignNotice({ email, currentName: result.currentEnterpriseName, kind: "sent" })
					toast.success(`Consent invite sent to ${email}.`)
					setMemberEmail("")
					return
				}
				setAssignNotice(null)
				toast.success("ENP assigned.")
				setMemberEmail("")
				void membersQ.refetch()
			})
			.catch(error => toast.error(getOrpcMutationErrorMessage(error, "Failed to assign ENP")))
	}
	const [archiveTarget, setArchiveTarget] = React.useState<Enterprise | null>(null)
	const [inviteUrl, setInviteUrl] = React.useState<string | null>(null)
	const [inviteName, setInviteName] = React.useState("")

	function clearLogo() {
		setCreateLogoPreview(current => {
			if (current) URL.revokeObjectURL(current)
			return null
		})
		setCreateLogo(null)
		if (logoInputRef.current) logoInputRef.current.value = ""
	}

	function resetCreate() {
		setCreateName("")
		setCreateTag("")
		setCreateAddress("")
		setCreateAdminName("")
		setCreateAdminEmail("")
		setCreateParent(null)
		clearLogo()
	}

	function onLogoPick(file: File | undefined) {
		if (!file) return
		const error = validateOrgLogoFile(file)
		if (error) {
			toast.error(error)
			if (logoInputRef.current) logoInputRef.current.value = ""
			return
		}
		setCreateLogoPreview(current => {
			if (current) URL.revokeObjectURL(current)
			return URL.createObjectURL(file)
		})
		setCreateLogo(file)
	}

	function openCreate(parent: Enterprise | null) {
		resetCreate()
		setCreateParent(parent)
		setCreateOpen(true)
	}

	async function handleCreate() {
		if (!createName.trim() || !createAddress.trim() || !createAdminName.trim()) {
			toast.error("Name, address, and admin name are required")
			return
		}
		if (!createTag) {
			toast.error("Choose a type")
			return
		}
		if (!createAdminEmail.includes("@")) {
			toast.error("Enter a valid admin email")
			return
		}
		try {
			const logo = createLogo
				? {
						fileName: createLogo.name,
						mime: createLogo.type as "image/png" | "image/jpeg" | "image/webp" | "image/svg+xml",
						contentBase64: await fileToBase64(createLogo),
					}
				: undefined
			const created = await createEnterprise.mutateAsync({
				name: createName.trim(),
				address: createAddress.trim(),
				tag: createTag,
				adminName: createAdminName.trim(),
				adminEmail: createAdminEmail.trim(),
				parentId: createParent?.id ?? null,
				...(logo ? { logo } : {}),
			})
			toast.success(
				created.adminInvitePending
					? `Enterprise created. Invite sent to ${created.inviteEmail}`
					: `Enterprise created. ${created.inviteEmail} is the admin`
			)
			if (logo && !created.logoSaved) {
				toast.error("The enterprise was created, but the logo could not be saved.")
			}
			setCreateOpen(false)
			resetCreate()
		} catch (error) {
			toast.error(getOrpcMutationErrorMessage(error, "Failed to create enterprise"))
		}
	}

	async function handleArchive() {
		if (!archiveTarget) return
		try {
			const result = await setStatus.mutateAsync({ id: archiveTarget.id, status: "archived" })
			toast.success(result.removed ? "Enterprise removed" : "Enterprise archived")
			setArchiveTarget(null)
		} catch (error) {
			toast.error(getOrpcMutationErrorMessage(error, "Failed to archive enterprise"))
		}
	}

	async function handleInvite(enterprise: Enterprise) {
		try {
			const invite = await ensureInvite.mutateAsync(enterprise.id)
			setInviteName(invite.name)
			setInviteUrl(invite.inviteUrl)
		} catch (error) {
			toast.error(getOrpcMutationErrorMessage(error, "Failed to create ENP invite"))
		}
	}

	return (
		<>
			<Card>
				<CardHeader className="flex flex-row items-center justify-between gap-3 space-y-0">
					<div className="space-y-1">
						<CardTitle>Enterprises</CardTitle>
						<p className="text-muted-foreground text-sm">
							{canCreateRoot
								? "Create root enterprises and nest as many sub-enterprises as you need. Maximum depth is 3 levels."
								: "Your enterprise and every sub-enterprise under it."}
						</p>
					</div>
					{canCreateRoot ? (
						<Button size="sm" onClick={() => openCreate(null)}>
							Create enterprise
						</Button>
					) : topEnterprise ? (
						<Button
							size="sm"
							disabled={topEnterprise.status !== "active"}
							onClick={() => setAddDepartmentOpen(true)}
						>
							Add a department
						</Button>
					) : null}
				</CardHeader>
				<CardContent className="space-y-4">
					{topEnterprise?.parentId ? (
						<ParentBanner
							enterprise={topEnterprise}
							onLeave={() => setUnlinkTarget({ enterprise: topEnterprise, mode: "leave" })}
						/>
					) : null}
					{enterprisesQ.isError ? (
						<div className="bg-destructive/10 text-destructive flex flex-wrap items-center justify-between gap-2 rounded-lg p-3 text-sm">
							<span>
								{enterprisesQ.error instanceof Error
									? enterprisesQ.error.message
									: "Failed to load enterprises"}
							</span>
							<Button variant="outline" size="sm" onClick={() => enterprisesQ.refetch()}>
								Retry
							</Button>
						</div>
					) : null}

					<Input
						placeholder="Search by name, address, or admin…"
						value={search}
						onChange={event => {
							setSearch(event.target.value)
							setPage(0)
						}}
						className="max-w-sm"
						aria-label="Search enterprises"
					/>

					<Table>
						<TableHeader>
							<TableRow>
								<TableHead>Enterprise</TableHead>
								<TableHead>Type</TableHead>
								<TableHead>Admin</TableHead>
								<TableHead>Address</TableHead>
								<TableHead className="text-right tabular-nums">ENPs</TableHead>
								<TableHead className="text-right tabular-nums">ENP pool</TableHead>
								<TableHead className="text-right tabular-nums">Sub-enterprises</TableHead>
								<TableHead>Status</TableHead>
								<TableHead className="text-right">Actions</TableHead>
							</TableRow>
						</TableHeader>
						<TableBody>
							{enterprisesQ.isPending ? (
								<TableRow>
									<TableCell colSpan={9} className="text-muted-foreground text-center">
										Loading enterprises…
									</TableCell>
								</TableRow>
							) : null}
							{!enterprisesQ.isPending &&
								pageRows.map(enterprise => (
									<TableRow key={enterprise.id}>
										<TableCell>
											<div
												className="flex items-center gap-2"
												style={{ paddingLeft: enterprise.depth * 16 }}
											>
												{enterprise.childCount > 0 ? (
													<Button
														variant="ghost"
														size="sm"
														className="size-7 px-0"
														aria-label={
															expanded.has(enterprise.id)
																? `Collapse ${enterprise.name}`
																: `Expand ${enterprise.name}`
														}
														onClick={() =>
															setExpanded(current => {
																const next = new Set(current)
																if (next.has(enterprise.id)) next.delete(enterprise.id)
																else next.add(enterprise.id)
																return next
															})
														}
													>
														{expanded.has(enterprise.id) ? "–" : "+"}
													</Button>
												) : (
													<span className="size-7" />
												)}
												<div>
													<div className="font-medium">{enterprise.name}</div>
													{enterprise.vaultLinked ? (
														<p className="text-muted-foreground text-xs">Document vault linked</p>
													) : null}
												</div>
											</div>
										</TableCell>
										<TableCell className="text-sm">
											<TagChip tag={enterprise.tag} />
										</TableCell>
										<TableCell className="text-sm">
											{enterprise.adminName || enterprise.adminEmail ? (
												<div>
													<div className="font-medium">{enterprise.adminName ?? "—"}</div>
													{enterprise.adminEmail ? (
														<div className="text-muted-foreground text-xs">
															{enterprise.adminEmail}
														</div>
													) : null}
													{enterprise.adminInvitePending ? (
														<Badge variant="secondary" className="mt-1">
															Invite pending
														</Badge>
													) : null}
												</div>
											) : (
												<span className="text-muted-foreground">—</span>
											)}
										</TableCell>
										<TableCell className="text-sm">{enterprise.address ?? "—"}</TableCell>
										<TableCell className="text-right text-sm tabular-nums">
											{enterprise.directEnpCount}
										</TableCell>
										<TableCell className="text-right text-sm tabular-nums">
											{enterprise.poolEnpCount ?? enterprise.directEnpCount}
										</TableCell>
										<TableCell className="text-right text-sm tabular-nums">
											{enterprise.childCount}
										</TableCell>
										<TableCell>
											<Badge variant={statusVariant(enterprise.status)}>{enterprise.status}</Badge>
										</TableCell>
										<TableCell className="text-right">
											<DropdownMenu>
												<DropdownMenuTrigger
													render={
														<Button
															variant="outline"
															size="sm"
															className="size-8 p-0"
															aria-label={`Actions for ${enterprise.name}`}
														/>
													}
												>
													<HugeiconsIcon
														icon={MoreHorizontalCircle01Icon}
														strokeWidth={2}
														className="size-4"
													/>
												</DropdownMenuTrigger>
												<DropdownMenuContent align="end" className="w-52">
													<DropdownMenuItem
														disabled={enterprise.status !== "active"}
														onClick={() => openCreate(enterprise)}
													>
														Add sub-enterprise
													</DropdownMenuItem>
													<DropdownMenuItem onClick={() => setMembersTarget(enterprise)}>
														View ENPs
													</DropdownMenuItem>
													<DropdownMenuItem
														disabled={enterprise.status !== "active" || ensureInvite.isPending}
														onClick={() => void handleInvite(enterprise)}
													>
														ENP invite link
													</DropdownMenuItem>
													<DropdownMenuItem
														disabled={!enterprise.adminInvitePending || resendInvite.isPending}
														onClick={() =>
															void resendInvite
																.mutateAsync(enterprise.id)
																.then(result =>
																	toast.success(`Invite resent to ${result.inviteEmail}`)
																)
																.catch(error =>
																	toast.error(
																		getOrpcMutationErrorMessage(error, "Failed to resend invite")
																	)
																)
														}
													>
														Resend admin invite
													</DropdownMenuItem>
													{canCreateRoot ? (
														<DropdownMenuItem onClick={() => setChangeParentTarget(enterprise)}>
															Change parent
														</DropdownMenuItem>
													) : null}
													<DropdownMenuItem onClick={() => setClientsTarget(enterprise)}>
														Clients
													</DropdownMenuItem>
													{enterprise.status !== "active" ? (
														<DropdownMenuItem
															disabled={setStatus.isPending}
															onClick={() =>
																void setStatus
																	.mutateAsync({ id: enterprise.id, status: "active" })
																	.then(() => toast.success("Enterprise activated"))
																	.catch(error =>
																		toast.error(
																			getOrpcMutationErrorMessage(
																				error,
																				"Failed to activate enterprise"
																			)
																		)
																	)
															}
														>
															Activate
														</DropdownMenuItem>
													) : (
														<DropdownMenuItem
															disabled={setStatus.isPending}
															onClick={() =>
																void setStatus
																	.mutateAsync({ id: enterprise.id, status: "suspended" })
																	.then(() => toast.success("Enterprise suspended"))
																	.catch(error =>
																		toast.error(
																			getOrpcMutationErrorMessage(
																				error,
																				"Failed to suspend enterprise"
																			)
																		)
																	)
															}
														>
															Suspend
														</DropdownMenuItem>
													)}
													<DropdownMenuSeparator />
													{enterprise.parentId ? (
														<DropdownMenuItem
															variant="destructive"
															onClick={() =>
																setUnlinkTarget({ enterprise, mode: unlinkModeFor(enterprise) })
															}
														>
															{unlinkLabel(enterprise)}
														</DropdownMenuItem>
													) : null}
													<DropdownMenuItem
														variant="destructive"
														onClick={() => setArchiveTarget(enterprise)}
													>
														Archive
													</DropdownMenuItem>
												</DropdownMenuContent>
											</DropdownMenu>
										</TableCell>
									</TableRow>
								))}
							{!enterprisesQ.isPending && !enterprisesQ.isError && enterprises.length === 0 ? (
								<TableRow>
									<TableCell colSpan={9} className="text-muted-foreground text-center">
										No enterprises yet. Create one to get started.
									</TableCell>
								</TableRow>
							) : null}
							{!enterprisesQ.isPending && enterprises.length > 0 && rows.length === 0 ? (
								<TableRow>
									<TableCell colSpan={9} className="text-muted-foreground text-center">
										No enterprises match your search.
									</TableCell>
								</TableRow>
							) : null}
						</TableBody>
					</Table>
					{rows.length > 0 ? (
						<div className="flex flex-wrap items-center justify-between gap-2">
							<p className="text-muted-foreground text-xs">
								Showing {rangeStart}-{rangeEnd} of {rows.length}
							</p>
							<div className="flex gap-2">
								<Button
									type="button"
									variant="outline"
									size="sm"
									disabled={safePage === 0}
									onClick={() => setPage(current => Math.max(0, current - 1))}
								>
									Previous
								</Button>
								<Button
									type="button"
									variant="outline"
									size="sm"
									disabled={safePage >= pageCount - 1}
									onClick={() => setPage(current => current + 1)}
								>
									Next
								</Button>
							</div>
						</div>
					) : null}
				</CardContent>
			</Card>

			{topEnterprise ? <PendingDepartmentInvitesCard parent={topEnterprise} /> : null}

			<Dialog
				open={createOpen}
				onOpenChange={open => {
					setCreateOpen(open)
					if (!open) resetCreate()
				}}
			>
				<DialogContent>
					<DialogHeader>
						<DialogTitle>
							{createParent ? `Add sub-enterprise under ${createParent.name}` : "Create enterprise"}
						</DialogTitle>
					</DialogHeader>
					<div className="space-y-4 py-2">
						<div className="space-y-2">
							<Label htmlFor="enterprise-name">Name</Label>
							<Input
								id="enterprise-name"
								value={createName}
								onChange={event => setCreateName(event.target.value)}
								placeholder="e.g. Quezon City Branch"
							/>
						</div>
						<div className="space-y-2">
							<Label htmlFor="enterprise-logo">Logo</Label>
							<input
								ref={logoInputRef}
								id="enterprise-logo"
								type="file"
								accept="image/png,image/jpeg,image/webp,image/svg+xml"
								className="hidden"
								onChange={event => onLogoPick(event.target.files?.[0])}
							/>
							<div className="flex items-center gap-3">
								{createLogoPreview ? (
									<img
										src={createLogoPreview}
										alt=""
										className="border-input size-10 shrink-0 rounded-md border object-contain"
									/>
								) : null}
								<div className="min-w-0 space-y-1">
									<div className="flex flex-wrap items-center gap-2">
										<Button
											type="button"
											variant="outline"
											size="sm"
											onClick={() => logoInputRef.current?.click()}
										>
											{createLogo ? "Change logo" : "Upload logo"}
										</Button>
										{createLogo ? (
											<Button type="button" variant="ghost" size="sm" onClick={clearLogo}>
												Remove
											</Button>
										) : null}
									</div>
									<p className="text-muted-foreground text-xs">
										PNG, JPEG, WebP, or SVG. Max 2MB. Shown beside the enterprise name in the ENP
										sidebar.
									</p>
								</div>
							</div>
						</div>
						<div className="space-y-2">
							<Label htmlFor="enterprise-tag">Type</Label>
							<Select
								value={createTag}
								onValueChange={value =>
									setCreateTag(
										ENTERPRISE_TAGS.includes(value as (typeof ENTERPRISE_TAGS)[number])
											? (value as (typeof ENTERPRISE_TAGS)[number])
											: ""
									)
								}
							>
								<SelectTrigger id="enterprise-tag" className="w-full">
									<SelectValue>{createTag ? tagLabel(createTag) : "Select a type"}</SelectValue>
								</SelectTrigger>
								<SelectContent>
									{ENTERPRISE_TAGS.map(tag => (
										<SelectItem key={tag} value={tag}>
											{tagLabel(tag)}
										</SelectItem>
									))}
								</SelectContent>
							</Select>
						</div>
						<div className="space-y-2">
							<Label htmlFor="enterprise-address">Address</Label>
							<Input
								id="enterprise-address"
								value={createAddress}
								onChange={event => setCreateAddress(event.target.value)}
							/>
						</div>
						<div className="space-y-2">
							<Label htmlFor="enterprise-admin-name">Admin name</Label>
							<Input
								id="enterprise-admin-name"
								value={createAdminName}
								onChange={event => setCreateAdminName(event.target.value)}
							/>
						</div>
						<div className="space-y-2">
							<Label htmlFor="enterprise-admin-email">Admin email</Label>
							<Input
								id="enterprise-admin-email"
								type="email"
								value={createAdminEmail}
								onChange={event => setCreateAdminEmail(event.target.value)}
							/>
							<p className="text-muted-foreground text-xs">
								They receive a set-password invite and become the admin of this enterprise. Use an
								email that does not already administer another enterprise.
							</p>
						</div>
					</div>
					<DialogFooter>
						<Button variant="outline" onClick={() => setCreateOpen(false)}>
							Cancel
						</Button>
						<Button onClick={() => void handleCreate()} disabled={createEnterprise.isPending}>
							Create
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>

			<Dialog open={Boolean(membersTarget)} onOpenChange={open => !open && setMembersTarget(null)}>
				<DialogContent className="max-w-lg">
					<DialogHeader>
						<DialogTitle>ENPs — {membersTarget?.name}</DialogTitle>
					</DialogHeader>
					<div className="space-y-4">
						<form
							className="flex gap-2"
							onSubmit={event => {
								event.preventDefault()
								setAssignNotice(null)
								assignEnp()
							}}
						>
							<Input
								type="email"
								value={memberEmail}
								onChange={event => setMemberEmail(event.target.value)}
								placeholder="Existing ENP email"
								aria-label="ENP email"
								disabled={membersTarget?.status !== "active"}
							/>
							<Button
								type="submit"
								disabled={transferMember.isPending || membersTarget?.status !== "active"}
							>
								Assign
							</Button>
						</form>
						{assignNotice?.kind === "consent" ? (
							<div className="space-y-3 rounded-lg bg-amber-500/10 p-3 text-sm">
								<p className="text-foreground">
									{assignNotice.email} is already in{" "}
									{assignNotice.currentName ?? "another enterprise"}. Enterprise admins can&apos;t
									move an ENP from another enterprise without their consent. Send a consent invite
									instead?
								</p>
								<div className="flex justify-end gap-2">
									<Button variant="outline" size="sm" onClick={() => setAssignNotice(null)}>
										Cancel
									</Button>
									<Button
										size="sm"
										disabled={transferMember.isPending}
										onClick={() => assignEnp({ sendConsentInvite: true })}
									>
										Send consent invite
									</Button>
								</div>
							</div>
						) : null}
						{assignNotice?.kind === "sent" ? (
							<p className="bg-muted/40 text-muted-foreground rounded-lg p-3 text-sm">
								Consent invite sent to {assignNotice.email}. They move to {membersTarget?.name} only
								after they accept.
							</p>
						) : null}
						{membersQ.isPending ? (
							<p className="text-muted-foreground text-sm">Loading ENPs…</p>
						) : null}
						{membersQ.isError ? (
							<p className="text-destructive text-sm">Failed to load ENPs</p>
						) : null}
						<div className="max-h-72 space-y-2 overflow-y-auto">
							{(membersQ.data ?? []).map(member => (
								<div
									key={member.userId}
									className="flex items-center justify-between gap-3 text-sm"
								>
									<div>
										<div className="font-medium">{member.name}</div>
										<div className="text-muted-foreground text-xs">{member.email}</div>
									</div>
									<Button
										variant="outline"
										size="sm"
										disabled={removeMember.isPending}
										onClick={() => {
											if (!membersTarget) return
											void removeMember
												.mutateAsync({ id: membersTarget.id, email: member.email })
												.then(() => {
													toast.success("ENP removed")
													void membersQ.refetch()
												})
												.catch(error =>
													toast.error(getOrpcMutationErrorMessage(error, "Failed to remove ENP"))
												)
										}}
									>
										Remove
									</Button>
								</div>
							))}
							{!membersQ.isPending && (membersQ.data?.length ?? 0) === 0 ? (
								<p className="text-muted-foreground text-sm">No ENPs assigned yet.</p>
							) : null}
						</div>
					</div>
				</DialogContent>
			</Dialog>

			<ChangeParentDialog
				target={changeParentTarget}
				enterprises={enterprises}
				canChooseRoot={canCreateRoot}
				onClose={() => setChangeParentTarget(null)}
			/>

			<UnlinkEnterpriseDialog
				target={unlinkTarget?.enterprise ?? null}
				mode={unlinkTarget?.mode ?? "unlink"}
				onClose={() => setUnlinkTarget(null)}
			/>

			<AddDepartmentDialog
				parent={topEnterprise}
				open={addDepartmentOpen}
				onOpenChange={setAddDepartmentOpen}
			/>

			<Dialog open={Boolean(clientsTarget)} onOpenChange={open => !open && setClientsTarget(null)}>
				<DialogContent className="sm:max-w-3xl">
					<DialogHeader>
						<DialogTitle className="sr-only">Clients — {clientsTarget?.name}</DialogTitle>
					</DialogHeader>
					{clientsTarget ? (
						<EnterpriseClientsPanel
							enterpriseId={clientsTarget.id}
							enterpriseName={clientsTarget.name}
							bare
						/>
					) : null}
				</DialogContent>
			</Dialog>

			<AlertDialog
				open={assignNotice?.kind === "confirm"}
				onOpenChange={open => !open && setAssignNotice(null)}
			>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>Assign anyway?</AlertDialogTitle>
						<AlertDialogDescription>
							{assignNotice?.email} is currently in{" "}
							{assignNotice?.currentName ?? "another enterprise"}. Assigning them to{" "}
							{membersTarget?.name} will move them out of{" "}
							{assignNotice?.currentName ?? "that enterprise"}.
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel>Cancel</AlertDialogCancel>
						<AlertDialogAction
							disabled={transferMember.isPending}
							onClick={() => assignEnp({ confirm: true })}
						>
							Assign anyway
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>

			<Dialog open={Boolean(inviteUrl)} onOpenChange={open => !open && setInviteUrl(null)}>
				<DialogContent>
					<DialogHeader>
						<DialogTitle>ENP invite — {inviteName}</DialogTitle>
					</DialogHeader>
					{inviteUrl ? (
						<div className="space-y-4">
							<p className="text-muted-foreground text-sm">
								A signed-in electronic notary can open this link to join the enterprise.
							</p>
							<div className="flex justify-center">
								<MeetingPaymentQrCanvas
									payload={inviteUrl}
									label="ENP invite QR code"
									width={220}
								/>
							</div>
							<Input readOnly value={inviteUrl} aria-label="ENP invite link" />
							<Button
								variant="outline"
								onClick={() => {
									void navigator.clipboard
										.writeText(inviteUrl)
										.then(() => toast.success("Link copied"))
								}}
							>
								Copy link
							</Button>
						</div>
					) : null}
				</DialogContent>
			</Dialog>

			<AlertDialog
				open={Boolean(archiveTarget)}
				onOpenChange={open => !open && setArchiveTarget(null)}
			>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>Archive {archiveTarget?.name}?</AlertDialogTitle>
						<AlertDialogDescription>
							An empty enterprise is removed. One that still has ENPs or sub-enterprises stays in
							the list as archived, and those records stay in place.
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel>Cancel</AlertDialogCancel>
						<AlertDialogAction onClick={() => void handleArchive()} disabled={setStatus.isPending}>
							Archive
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</>
	)
}
