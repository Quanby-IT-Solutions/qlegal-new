"use client"

import * as React from "react"
import { MoreHorizontalCircle01Icon, ViewIcon, ViewOffIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import type {
	AdminDoconchainSubOrg,
	AdminDoconchainSubOrgInvite,
	AdminDoconchainSubOrgMember,
} from "@repo/contracts"

import { brand } from "@/core/brand/brand"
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
import {
	useAdminDoconchainParentOrgQuery,
	useAdminDoconchainSubOrgCredentialsQuery,
	useAdminDoconchainSubOrgMembersQuery,
	useAdminDoconchainSubOrgsQuery,
	useAdminDoconchainSubOrgTypesQuery,
	useCreateAdminDoconchainSubOrgMutation,
	useDeleteAdminDoconchainSubOrgMemberMutation,
	useDeleteAdminDoconchainSubOrgMutation,
	useEnsureAdminDoconchainSubOrgInviteMutation,
	useMoveAdminDoconchainOrgMemberMutation,
	useResendAdminSubOrgAdminInviteMutation,
	useRevealAdminDoconchainSubOrgSecretMutation,
	useTransferAdminDoconchainCreditsToSubOrgMutation,
} from "@/features/admin/api/admin.hooks"
import { MeetingPaymentQrCanvas } from "@/features/appointments/components/meeting/meeting-payment-qr"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import { env } from "@/env"

import { AdminSubOrgAdobeSignCredentials } from "./admin-sub-org-adobe-sign-credentials"

function formatIsoDate(value: string | null | undefined): string {
	if (!value) return "—"
	const d = new Date(value)
	if (Number.isNaN(d.getTime())) return value.slice(0, 10)
	return d.toISOString().slice(0, 10)
}

function ParentOrgCreditsCard() {
	const { data, isPending, isError, error, refetch } = useAdminDoconchainParentOrgQuery()
	const org = data?.organization ?? null
	const credits = data?.credits ?? null
	const usedPct =
		credits && credits.total > 0
			? Math.min(100, Math.round((credits.used / credits.total) * 100))
			: 0

	return (
		<Card>
			<CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0">
				<div className="space-y-1">
					<CardTitle>Parent organization</CardTitle>
					<p className="text-muted-foreground text-sm">
						Document Vault main organization and credit balance
					</p>
				</div>
				<Button variant="outline" size="sm" onClick={() => refetch()} disabled={isPending}>
					Refresh
				</Button>
			</CardHeader>
			<CardContent className="space-y-4">
				{isPending && <p className="text-muted-foreground text-sm">Loading parent organization…</p>}

				{(isError || (data?.error && !credits)) && (
					<div className="bg-destructive/10 text-destructive flex flex-wrap items-center justify-between gap-2 rounded-lg p-3 text-sm">
						<span>
							{isError
								? error instanceof Error
									? error.message
									: "Failed to load Document Vault parent organization"
								: data?.error}
						</span>
						<Button variant="outline" size="sm" onClick={() => refetch()}>
							Retry
						</Button>
					</div>
				)}

				{!isError && data?.error && credits ? (
					<p className="text-muted-foreground text-sm">{data.error}</p>
				) : null}

				{!isPending && org && (
					<div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
						<div>
							<p className="text-muted-foreground text-xs tracking-wide uppercase">Name</p>
							<p className="mt-1 font-medium">{org.name}</p>
						</div>
						<div>
							<p className="text-muted-foreground text-xs tracking-wide uppercase">ID</p>
							<p className="mt-1 font-mono text-sm">{org.id}</p>
						</div>
						<div>
							<p className="text-muted-foreground text-xs tracking-wide uppercase">Type</p>
							<p className="mt-1 text-sm">{org.type ?? "—"}</p>
						</div>
						<div>
							<p className="text-muted-foreground text-xs tracking-wide uppercase">Updated</p>
							<p className="mt-1 text-sm">{formatIsoDate(org.updatedAt ?? org.createdAt)}</p>
						</div>
					</div>
				)}

				{!isPending && !org && !isError && !data?.error && (
					<p className="text-muted-foreground text-sm">
						No Document Vault parent organization found.
					</p>
				)}

				{credits && (
					<div className="space-y-2">
						<div className="flex flex-wrap items-end justify-between gap-2">
							<div>
								<p className="text-muted-foreground text-xs tracking-wide uppercase">Credits</p>
								<p className="mt-1 text-sm">
									<span className="font-semibold tabular-nums">{credits.remaining}</span>
									<span className="text-muted-foreground"> remaining of </span>
									<span className="font-semibold tabular-nums">{credits.total}</span>
								</p>
							</div>
							<p className="text-muted-foreground text-sm tabular-nums">
								{credits.used} used ({usedPct}%)
							</p>
						</div>
						<div className="bg-muted h-2 overflow-hidden rounded-full">
							<div
								className="bg-primary h-full rounded-full transition-[width]"
								style={{ width: `${usedPct}%` }}
							/>
						</div>
					</div>
				)}
			</CardContent>
		</Card>
	)
}

function statusVariant(status: string | null): "default" | "secondary" | "destructive" {
	const lower = (status ?? "").toLowerCase()
	if (lower === "active") return "default"
	if (lower.includes("inactive") || lower.includes("deleted")) return "destructive"
	return "secondary"
}

export function AdminSubOrgsContent() {
	const profileQ = useAuthProfileMeQuery()
	const viewerRole = profileQ.data?.role
	const isSubOrgAdmin = viewerRole === "sub_org_admin"
	const canManagePlatformOrgs = viewerRole === "admin" || viewerRole === "super_admin"
	const [createOpen, setCreateOpen] = React.useState(false)
	const { data: orgs = [], isPending, isError, error, refetch } = useAdminDoconchainSubOrgsQuery()
	/** Types are only needed for the create dialog — list already embeds type names. */
	const typesQ = useAdminDoconchainSubOrgTypesQuery(canManagePlatformOrgs && createOpen)
	const createSubOrg = useCreateAdminDoconchainSubOrgMutation()
	const revealSubOrgSecret = useRevealAdminDoconchainSubOrgSecretMutation()
	const moveMember = useMoveAdminDoconchainOrgMemberMutation()
	const deleteMember = useDeleteAdminDoconchainSubOrgMemberMutation()
	const deleteSubOrg = useDeleteAdminDoconchainSubOrgMutation()
	const transferCredits = useTransferAdminDoconchainCreditsToSubOrgMutation()
	const ensureInvite = useEnsureAdminDoconchainSubOrgInviteMutation()
	const resendAdminInvite = useResendAdminSubOrgAdminInviteMutation()
	const parentOrgQ = useAdminDoconchainParentOrgQuery(canManagePlatformOrgs)
	const parentRemainingCredits = parentOrgQ.data?.credits?.remaining ?? null

	const [search, setSearch] = React.useState("")
	const deferredSearch = React.useDeferredValue(search)
	const searchQuery = deferredSearch.trim().toLowerCase()
	const filteredOrgs = !searchQuery
		? orgs
		: orgs.filter((org: AdminDoconchainSubOrg) => {
				const haystack = [
					org.name,
					org.uuid,
					org.id,
					org.type,
					org.address,
					org.status,
					org.adminName,
					org.adminEmail,
				]
					.filter(Boolean)
					.join(" ")
					.toLowerCase()
				return haystack.includes(searchQuery)
			})

	const [createName, setCreateName] = React.useState("")
	const [createAddress, setCreateAddress] = React.useState("")
	const [createType, setCreateType] = React.useState("Department")
	const [createPhoto, setCreatePhoto] = React.useState<{
		filename: string
		contentType: string
		base64: string
	} | null>(null)
	const [createPhotoLabel, setCreatePhotoLabel] = React.useState("")
	const [createAdminName, setCreateAdminName] = React.useState("")
	const [createAdminEmail, setCreateAdminEmail] = React.useState("")

	const [memberTarget, setMemberTarget] = React.useState<AdminDoconchainSubOrg | null>(null)
	const [memberEmail, setMemberEmail] = React.useState("")
	const [membersTarget, setMembersTarget] = React.useState<AdminDoconchainSubOrg | null>(null)
	const [deleteTarget, setDeleteTarget] = React.useState<AdminDoconchainSubOrg | null>(null)
	const [transferTarget, setTransferTarget] = React.useState<AdminDoconchainSubOrg | null>(null)
	const [transferCreditsAmount, setTransferCreditsAmount] = React.useState("")
	const [inviteTarget, setInviteTarget] = React.useState<AdminDoconchainSubOrg | null>(null)
	const [inviteData, setInviteData] = React.useState<AdminDoconchainSubOrgInvite | null>(null)
	const [credentialsTarget, setCredentialsTarget] = React.useState<AdminDoconchainSubOrg | null>(
		null
	)
	const [credentialsOverride, setCredentialsOverride] = React.useState<{
		clientKey: string
		clientSecretMasked: string | null
		hasClientSecret: boolean
	} | null>(null)
	const [revealedClientSecret, setRevealedClientSecret] = React.useState<string | null>(null)
	const [showClientKey, setShowClientKey] = React.useState(false)
	const [showClientSecret, setShowClientSecret] = React.useState(false)

	const credentialsQ = useAdminDoconchainSubOrgCredentialsQuery(
		credentialsOverride ? null : (credentialsTarget?.uuid ?? credentialsTarget?.id ?? null)
	)
	const credentials =
		credentialsOverride ??
		(credentialsQ.data
			? {
					clientKey: credentialsQ.data.clientKey,
					clientSecretMasked: credentialsQ.data.clientSecretMasked,
					hasClientSecret: credentialsQ.data.hasClientSecret,
				}
			: null)

	const membersQ = useAdminDoconchainSubOrgMembersQuery(membersTarget?.uuid ?? null)
	const subOrgMembers = (membersQ.data ?? []) as AdminDoconchainSubOrgMember[]

	const deleteMembersQ = useAdminDoconchainSubOrgMembersQuery(deleteTarget?.uuid ?? null)
	const deleteMemberCount = deleteMembersQ.data?.length ?? 0
	const deleteBlockedByMembers =
		deleteMembersQ.isPending || deleteMembersQ.isFetching || deleteMemberCount > 0
	const canConfirmDelete =
		Boolean(deleteTarget?.uuid) &&
		!deleteSubOrg.isPending &&
		!deleteMembersQ.isPending &&
		!deleteMembersQ.isFetching &&
		!deleteMembersQ.isError &&
		deleteMemberCount === 0

	const typeOptions = typesQ.data ?? []

	React.useEffect(() => {
		if (!createOpen) return
		if (typeOptions.length === 0) return
		const stillValid = typeOptions.some(t => t.name === createType)
		if (!stillValid) setCreateType(typeOptions[0]?.name ?? "Department")
	}, [createOpen, createType, typeOptions])

	function resetCreateForm() {
		setCreateName("")
		setCreateAddress("")
		setCreateType(typeOptions[0]?.name ?? "Department")
		setCreatePhoto(null)
		setCreatePhotoLabel("")
		setCreateAdminName("")
		setCreateAdminEmail("")
	}

	function openMemberDialog(org: AdminDoconchainSubOrg) {
		setMemberEmail("")
		setMemberTarget(org)
	}

	async function readPhotoFile(file: File) {
		const allowed = ["image/png", "image/jpeg", "image/jpg", "image/gif", "image/webp"]
		if (!allowed.includes(file.type)) {
			toast.error("Photo must be PNG, JPEG, GIF, or WebP")
			return
		}
		if (file.size > 5 * 1024 * 1024) {
			toast.error("Photo must be 5MB or smaller")
			return
		}
		const buffer = await file.arrayBuffer()
		const bytes = new Uint8Array(buffer)
		let binary = ""
		for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]!)
		const base64 = btoa(binary)
		setCreatePhoto({
			filename: file.name,
			contentType: file.type || "image/png",
			base64,
		})
		setCreatePhotoLabel(file.name)
	}

	async function copyText(label: string, value: string) {
		try {
			await navigator.clipboard.writeText(value)
			toast.success(`${label} copied`)
		} catch {
			toast.error(`Failed to copy ${label.toLowerCase()}`)
		}
	}

	async function revealClientSecret() {
		const id = credentialsTarget?.uuid?.trim() || credentialsTarget?.id?.trim()
		if (!id) {
			toast.error("Missing sub-organization id")
			return
		}
		try {
			const revealed = await revealSubOrgSecret.mutateAsync({ id })
			setRevealedClientSecret(revealed.clientSecret)
			setShowClientSecret(true)
			toast.success("Client secret revealed")
		} catch (err) {
			toast.error(getOrpcMutationErrorMessage(err, "Failed to reveal client secret"))
		}
	}

	async function handleCreate() {
		const name = createName.trim()
		const address = createAddress.trim()
		const adminName = createAdminName.trim()
		const adminEmail = createAdminEmail.trim()
		if (!name || !address || !createType || !adminName || !adminEmail) {
			toast.error("Name, address, type, admin name, and admin email are required")
			return
		}
		try {
			const created = await createSubOrg.mutateAsync({
				name,
				address,
				subOrganizationTypeName: createType,
				adminName,
				adminEmail,
				photo: createPhoto ?? undefined,
			})
			toast.success(`Invite sent to ${created.inviteEmail}`)
			setCreateOpen(false)
			resetCreateForm()
			setShowClientKey(false)
			setShowClientSecret(false)
			setRevealedClientSecret(null)
			if (created.clientId) {
				setCredentialsOverride({
					clientKey: created.clientId,
					clientSecretMasked: created.clientSecretMasked,
					hasClientSecret: created.hasClientSecret,
				})
			}
			setCredentialsTarget(created)
		} catch (err) {
			toast.error(
				getOrpcMutationErrorMessage(err, "Failed to create Document Vault sub-organization")
			)
		}
	}

	function openCredentials(org: AdminDoconchainSubOrg) {
		setShowClientKey(false)
		setShowClientSecret(false)
		setRevealedClientSecret(null)
		setCredentialsOverride(null)
		setCredentialsTarget(org)
	}

	function openTransferCredits(org: AdminDoconchainSubOrg) {
		setTransferCreditsAmount("")
		setTransferTarget(org)
	}

	async function handleResendAdminInvite(org: AdminDoconchainSubOrg) {
		if (!org.uuid) {
			toast.error("Missing sub-organization id")
			return
		}
		try {
			const result = await resendAdminInvite.mutateAsync({ subOrganizationUuid: org.uuid })
			toast.success(`Invite sent to ${result.inviteEmail}`)
		} catch (err) {
			toast.error(getOrpcMutationErrorMessage(err, "Failed to resend admin invite"))
		}
	}

	async function openInviteQr(org: AdminDoconchainSubOrg) {
		if (!org.uuid || !org.id) {
			toast.error("Missing sub-organization id")
			return
		}
		setInviteTarget(org)
		setInviteData(null)
		try {
			const invite = await ensureInvite.mutateAsync({
				subOrganizationUuid: org.uuid,
				doconchainOrganizationId: org.id,
				name: org.name,
			})
			const inviteUrl =
				invite.inviteUrl || `${env.NEXT_PUBLIC_APP_URL.replace(/\/$/, "")}/join/dc/${invite.token}`
			setInviteData({ ...invite, inviteUrl })
		} catch (err) {
			setInviteTarget(null)
			toast.error(getOrpcMutationErrorMessage(err, "Failed to load invite QR"))
		}
	}

	async function handleTransferCredits() {
		if (!transferTarget?.uuid) {
			toast.error("Missing sub-organization UUID")
			return
		}
		const credits = Number(transferCreditsAmount)
		if (!Number.isInteger(credits) || credits < 1) {
			toast.error("Enter a whole number of credits greater than 0")
			return
		}
		if (parentRemainingCredits !== null && credits > parentRemainingCredits) {
			toast.error(`Parent org only has ${parentRemainingCredits} credits remaining`)
			return
		}
		try {
			const result = await transferCredits.mutateAsync({
				subOrganizationUuid: transferTarget.uuid,
				credits,
			})
			toast.success(
				result.message ??
					`Transferred ${result.transferredCredits ?? credits} credits to ${transferTarget.name}`
			)
			setTransferTarget(null)
			setTransferCreditsAmount("")
		} catch (err) {
			toast.error(getOrpcMutationErrorMessage(err, "Failed to transfer credits"))
		}
	}

	async function handleTransferMember() {
		if (!memberTarget) return
		const email = memberEmail.trim()
		if (!email) {
			toast.error("Email is required")
			return
		}
		try {
			await moveMember.mutateAsync({
				email,
				organizationId: memberTarget.uuid || memberTarget.id,
				role: "Member",
			})
			toast.success(`Moved ${email} to ${memberTarget.name}`)
			setMemberTarget(null)
			setMemberEmail("")
		} catch (err) {
			toast.error(getOrpcMutationErrorMessage(err, "Failed to transfer member"))
		}
	}

	async function handleDeleteMember(member: AdminDoconchainSubOrgMember) {
		if (!membersTarget?.uuid || !member.id) {
			toast.error("Missing member id")
			return
		}
		const label = member.email || member.name
		if (
			!window.confirm(
				`Delete member ${label} from ${membersTarget.name}? They will lose this firm's access in ${brand.shortName} and be moved back to the parent organization.`
			)
		) {
			return
		}
		try {
			await deleteMember.mutateAsync({
				subOrganizationUuid: membersTarget.uuid,
				subOrgMemberId: member.id,
			})
			toast.success(`Deleted ${label} (returned to parent org)`)
		} catch (err) {
			toast.error(getOrpcMutationErrorMessage(err, "Failed to delete member"))
		}
	}

	async function handleDeleteSubOrg() {
		if (!deleteTarget?.uuid) {
			toast.error("Missing sub-organization UUID")
			return
		}
		try {
			const result = await deleteSubOrg.mutateAsync({
				subOrganizationUuid: deleteTarget.uuid,
			})
			toast.success(result.message ?? `Deleted ${deleteTarget.name}`)
			setDeleteTarget(null)
		} catch (err) {
			toast.error(getOrpcMutationErrorMessage(err, "Failed to delete sub-organization"))
		}
	}

	return (
		<>
			{canManagePlatformOrgs ? <ParentOrgCreditsCard /> : null}

			<Card>
				<CardHeader className="flex flex-row items-center justify-between gap-3 space-y-0">
					<div className="space-y-1">
						<CardTitle>Document Vault sub-organizations</CardTitle>
						<p className="text-muted-foreground text-sm">
							{isSubOrgAdmin
								? "Your Document Vault-linked sub-organization"
								: "Created under the parent organization via Document Vault"}
						</p>
					</div>
					{canManagePlatformOrgs ? (
						<Button size="sm" onClick={() => setCreateOpen(true)}>
							Create sub-org
						</Button>
					) : null}
				</CardHeader>
				<CardContent className="space-y-4">
					{isError && (
						<div className="bg-destructive/10 text-destructive flex flex-wrap items-center justify-between gap-2 rounded-lg p-3 text-sm">
							<span>
								{error instanceof Error
									? error.message
									: "Failed to load Document Vault sub-organizations"}
							</span>
							<Button variant="outline" size="sm" onClick={() => refetch()}>
								Retry
							</Button>
						</div>
					)}

					<div className="flex flex-wrap items-center gap-3">
						<Input
							placeholder="Search by name, UUID, type, address, or status…"
							value={search}
							onChange={e => setSearch(e.target.value)}
							className="max-w-sm"
							aria-label="Search sub-organizations"
						/>
						{search.trim() && !isPending ? (
							<p className="text-muted-foreground text-sm">
								{filteredOrgs.length} of {orgs.length}
							</p>
						) : null}
					</div>

					<Table>
						<TableHeader>
							<TableRow>
								<TableHead>Name</TableHead>
								<TableHead>Sub-org admin</TableHead>
								<TableHead>Type</TableHead>
								<TableHead>Address</TableHead>
								<TableHead>Credits</TableHead>
								<TableHead className="text-right tabular-nums">ENP signups</TableHead>
								<TableHead className="text-right tabular-nums">Applications</TableHead>
								<TableHead>Status</TableHead>
								<TableHead>Created</TableHead>
								<TableHead className="text-right">Actions</TableHead>
							</TableRow>
						</TableHeader>
						<TableBody>
							{isPending && (
								<TableRow>
									<TableCell colSpan={10} className="text-muted-foreground text-center">
										Loading Document Vault sub-organizations…
									</TableCell>
								</TableRow>
							)}
							{!isPending &&
								filteredOrgs.map((org: AdminDoconchainSubOrg) => (
									<TableRow key={org.uuid || org.id}>
										<TableCell>
											<div className="font-medium">{org.name}</div>
											<div className="text-muted-foreground font-mono text-xs">{org.uuid}</div>
										</TableCell>
										<TableCell className="text-sm">
											{org.adminName || org.adminEmail ? (
												<div className="min-w-40">
													<div className="font-medium">{org.adminName ?? "—"}</div>
													{org.adminEmail ? (
														<div className="text-muted-foreground text-xs">{org.adminEmail}</div>
													) : null}
													{org.adminInvitePending ? (
														<Badge variant="secondary" className="mt-1">
															Invite pending
														</Badge>
													) : null}
												</div>
											) : (
												<span className="text-muted-foreground">—</span>
											)}
										</TableCell>
										<TableCell className="text-muted-foreground text-sm">
											{org.type ?? "—"}
										</TableCell>
										<TableCell className="text-sm">{org.address ?? "—"}</TableCell>
										<TableCell className="text-sm tabular-nums">
											{org.remainingCredits !== null && org.totalCredits !== null
												? `${org.remainingCredits} / ${org.totalCredits}`
												: "—"}
										</TableCell>
										<TableCell className="text-right text-sm tabular-nums">
											{org.enpSignupCount ?? 0}
										</TableCell>
										<TableCell className="text-right text-sm tabular-nums">
											{org.enpPartnerApplicationCount ?? 0}
										</TableCell>
										<TableCell>
											<Badge variant={statusVariant(org.status)}>
												{(org.status ?? "unknown").toLowerCase()}
											</Badge>
										</TableCell>
										<TableCell className="text-muted-foreground text-sm">
											{formatIsoDate(org.createdAt)}
										</TableCell>
										<TableCell className="text-right">
											<DropdownMenu>
												<DropdownMenuTrigger
													render={
														<Button
															variant="outline"
															size="sm"
															className="size-8 p-0"
															aria-label={`Actions for ${org.name}`}
															disabled={!org.uuid && !org.id}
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
														disabled={!org.uuid}
														onClick={() => setMembersTarget(org)}
													>
														View members
													</DropdownMenuItem>
													<DropdownMenuItem
														disabled={!org.id}
														onClick={() => openMemberDialog(org)}
													>
														Transfer member
													</DropdownMenuItem>
													<DropdownMenuItem
														disabled={!(org.uuid || org.id) || !org.hasCredentials}
														onClick={() => openCredentials(org)}
													>
														View credentials
													</DropdownMenuItem>
													{canManagePlatformOrgs ? (
														<DropdownMenuItem
															disabled={!org.uuid || transferCredits.isPending}
															onClick={() => openTransferCredits(org)}
														>
															Transfer credits
														</DropdownMenuItem>
													) : null}
													<DropdownMenuItem
														disabled={!org.uuid || !org.id || ensureInvite.isPending}
														onClick={() => void openInviteQr(org)}
													>
														Invite QR
													</DropdownMenuItem>
													<DropdownMenuItem
														disabled={!org.uuid || resendAdminInvite.isPending}
														onClick={() => void handleResendAdminInvite(org)}
													>
														Resend admin invite
													</DropdownMenuItem>
													{canManagePlatformOrgs ? (
														<>
															<DropdownMenuSeparator />
															<DropdownMenuItem
																variant="destructive"
																disabled={!org.uuid || deleteSubOrg.isPending}
																onClick={() => setDeleteTarget(org)}
															>
																Delete sub-organization
															</DropdownMenuItem>
														</>
													) : null}
												</DropdownMenuContent>
											</DropdownMenu>
										</TableCell>
									</TableRow>
								))}
							{!isPending && !isError && orgs.length === 0 && (
								<TableRow>
									<TableCell colSpan={10} className="text-muted-foreground text-center">
										No Document Vault sub-organizations yet. Create one to get started.
									</TableCell>
								</TableRow>
							)}
							{!isPending && !isError && orgs.length > 0 && filteredOrgs.length === 0 && (
								<TableRow>
									<TableCell colSpan={10} className="text-muted-foreground text-center">
										No sub-organizations match “{search.trim()}”.
									</TableCell>
								</TableRow>
							)}
						</TableBody>
					</Table>
				</CardContent>
			</Card>

			<Dialog
				open={createOpen}
				onOpenChange={open => {
					setCreateOpen(open)
					if (!open) resetCreateForm()
				}}
			>
				<DialogContent>
					<DialogHeader>
						<DialogTitle>Create sub-organization</DialogTitle>
					</DialogHeader>
					<div className="space-y-4 py-2">
						<div className="space-y-2">
							<Label htmlFor="dc-sub-org-name">Name</Label>
							<Input
								id="dc-sub-org-name"
								value={createName}
								onChange={e => setCreateName(e.target.value)}
								placeholder="e.g. Quezon City Branch"
							/>
						</div>
						<div className="space-y-2">
							<Label htmlFor="dc-sub-org-address">Address</Label>
							<Input
								id="dc-sub-org-address"
								value={createAddress}
								onChange={e => setCreateAddress(e.target.value)}
								placeholder="Address or contact details"
							/>
						</div>
						<div className="space-y-2">
							<Label>Type</Label>
							<Select
								value={createType}
								onValueChange={value => {
									if (typeof value === "string" && value) setCreateType(value)
								}}
							>
								<SelectTrigger>
									<SelectValue>{createType || "Select type"}</SelectValue>
								</SelectTrigger>
								<SelectContent>
									{(typeOptions.length > 0
										? typeOptions
										: [
												{ id: "Department", name: "Department", description: null },
												{ id: "Client", name: "Client", description: null },
												{ id: "Partner", name: "Partner", description: null },
												{ id: "Company", name: "Company", description: null },
											]
									).map(t => (
										<SelectItem key={t.id} value={t.name}>
											{t.name}
										</SelectItem>
									))}
								</SelectContent>
							</Select>
						</div>
						<div className="space-y-2">
							<Label htmlFor="dc-sub-org-photo">Photo (optional)</Label>
							<Input
								id="dc-sub-org-photo"
								type="file"
								accept="image/png,image/jpeg,image/gif,image/webp"
								onChange={e => {
									const file = e.target.files?.[0]
									if (file) void readPhotoFile(file)
									else {
										setCreatePhoto(null)
										setCreatePhotoLabel("")
									}
								}}
							/>
							{createPhotoLabel ? (
								<p className="text-muted-foreground text-xs">{createPhotoLabel}</p>
							) : (
								<p className="text-muted-foreground text-xs">
									Branding image used on emails and the signing page
								</p>
							)}
						</div>
						<div className="space-y-2">
							<Label htmlFor="dc-sub-org-admin-name">Admin name</Label>
							<Input
								id="dc-sub-org-admin-name"
								value={createAdminName}
								onChange={e => setCreateAdminName(e.target.value)}
								placeholder="e.g. Maria Santos"
							/>
						</div>
						<div className="space-y-2">
							<Label htmlFor="dc-sub-org-admin-email">Admin email</Label>
							<Input
								id="dc-sub-org-admin-email"
								type="email"
								autoComplete="email"
								value={createAdminEmail}
								onChange={e => setCreateAdminEmail(e.target.value)}
								placeholder="admin@firm.com"
							/>
							<p className="text-muted-foreground text-xs">
								They can sign up with this email on the public register page to become the sub-org
								admin. Use a unique work email.
							</p>
						</div>
					</div>
					<DialogFooter>
						<Button variant="outline" onClick={() => setCreateOpen(false)}>
							Cancel
						</Button>
						<Button
							onClick={() => void handleCreate()}
							disabled={
								createSubOrg.isPending ||
								!createName.trim() ||
								!createAddress.trim() ||
								!createType ||
								!createAdminName.trim() ||
								!createAdminEmail.trim()
							}
						>
							{createSubOrg.isPending ? "Creating…" : "Create"}
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>

			<Dialog
				open={Boolean(memberTarget)}
				onOpenChange={open => {
					if (!open) {
						setMemberTarget(null)
						setMemberEmail("")
					}
				}}
			>
				<DialogContent className="sm:max-w-md">
					<DialogHeader>
						<DialogTitle>Transfer member to {memberTarget?.name ?? "sub-org"}</DialogTitle>
					</DialogHeader>
					<div className="space-y-2 py-2">
						<Label htmlFor="dc-transfer-email">Email</Label>
						<Input
							id="dc-transfer-email"
							type="email"
							autoComplete="email"
							value={memberEmail}
							onChange={e => setMemberEmail(e.target.value)}
							placeholder="user@gmail.com"
						/>
						<p className="text-muted-foreground text-xs">
							The email must already belong to a {brand.shortName} Electronic Notary. New emails and
							client accounts are not allowed — only a firm notary can invite a client.
						</p>
					</div>
					<DialogFooter>
						<Button
							variant="outline"
							onClick={() => {
								setMemberTarget(null)
								setMemberEmail("")
							}}
						>
							Cancel
						</Button>
						<Button
							onClick={() => void handleTransferMember()}
							disabled={moveMember.isPending || !memberEmail.trim()}
						>
							{moveMember.isPending ? "Transferring…" : "Transfer member"}
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>

			<Dialog
				open={Boolean(inviteTarget)}
				onOpenChange={open => {
					if (!open && !ensureInvite.isPending) {
						setInviteTarget(null)
						setInviteData(null)
					}
				}}
			>
				<DialogContent className="sm:max-w-md">
					<DialogHeader>
						<DialogTitle>Invite QR — {inviteTarget?.name ?? "sub-org"}</DialogTitle>
					</DialogHeader>
					<div className="space-y-4 py-1">
						<p className="text-muted-foreground text-sm">
							Reusable invite for existing Electronic Notaries only. New emails and client accounts
							cannot join with this link — a firm notary must invite clients separately.
						</p>
						{ensureInvite.isPending || !inviteData ? (
							<p className="text-muted-foreground text-sm">Generating invite…</p>
						) : (
							<div className="flex flex-col items-center gap-4">
								<MeetingPaymentQrCanvas
									payload={inviteData.inviteUrl}
									label={`Invite QR for ${inviteData.name}`}
									width={220}
								/>
								<div className="w-full space-y-2">
									<Label htmlFor="dc-invite-url">Invite link</Label>
									<div className="flex gap-2">
										<Input
											id="dc-invite-url"
											readOnly
											value={inviteData.inviteUrl}
											className="font-mono text-xs"
										/>
										<Button
											type="button"
											variant="outline"
											size="sm"
											onClick={() => void copyText("Invite link", inviteData.inviteUrl)}
										>
											Copy
										</Button>
									</div>
								</div>
							</div>
						)}
					</div>
					<DialogFooter>
						<Button
							variant="outline"
							onClick={() => {
								setInviteTarget(null)
								setInviteData(null)
							}}
						>
							Close
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>

			<Dialog
				open={Boolean(transferTarget)}
				onOpenChange={open => {
					if (!open && !transferCredits.isPending) {
						setTransferTarget(null)
						setTransferCreditsAmount("")
					}
				}}
			>
				<DialogContent className="sm:max-w-md">
					<DialogHeader>
						<DialogTitle>Transfer credits to {transferTarget?.name ?? "sub-org"}</DialogTitle>
					</DialogHeader>
					<div className="space-y-2 py-2">
						<Label htmlFor="dc-transfer-credits">Credits</Label>
						<Input
							id="dc-transfer-credits"
							type="number"
							inputMode="numeric"
							min={1}
							step={1}
							value={transferCreditsAmount}
							onChange={e => setTransferCreditsAmount(e.target.value)}
							placeholder="e.g. 20"
						/>
						<p className="text-muted-foreground text-xs">
							Moves credits from the parent organization to this sub-organization.
							{parentRemainingCredits !== null
								? ` Parent remaining: ${parentRemainingCredits}.`
								: null}
						</p>
					</div>
					<DialogFooter>
						<Button
							variant="outline"
							disabled={transferCredits.isPending}
							onClick={() => {
								setTransferTarget(null)
								setTransferCreditsAmount("")
							}}
						>
							Cancel
						</Button>
						<Button
							onClick={() => void handleTransferCredits()}
							disabled={transferCredits.isPending || !transferCreditsAmount.trim()}
						>
							{transferCredits.isPending ? "Transferring…" : "Transfer credits"}
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>

			<Dialog
				open={Boolean(membersTarget)}
				onOpenChange={open => {
					if (!open) setMembersTarget(null)
				}}
			>
				<DialogContent className="sm:max-w-3xl">
					<DialogHeader className="pr-8">
						<DialogTitle>Members — {membersTarget?.name ?? "sub-org"}</DialogTitle>
					</DialogHeader>
					<div className="min-w-0 py-1">
						{membersQ.isPending ? (
							<p className="text-muted-foreground text-sm">Loading members…</p>
						) : null}
						{membersQ.isError ? (
							<div className="space-y-2">
								<p className="text-destructive text-sm">
									{membersQ.error instanceof Error
										? membersQ.error.message
										: "Failed to load sub-organization members"}
								</p>
								<Button variant="outline" size="sm" onClick={() => void membersQ.refetch()}>
									Retry
								</Button>
							</div>
						) : null}
						{!membersQ.isPending && !membersQ.isError ? (
							subOrgMembers.length === 0 ? (
								<p className="text-muted-foreground text-sm">
									No members in this sub-organization.
								</p>
							) : (
								<div className="overflow-hidden rounded-lg border">
									<Table className="table-fixed">
										<TableHeader>
											<TableRow className="hover:bg-transparent">
												<TableHead className="w-[18%] px-3">Name</TableHead>
												<TableHead className="w-[28%] px-3">Email</TableHead>
												<TableHead className="w-[12%] px-3">Role</TableHead>
												<TableHead className="w-[12%] px-3">Status</TableHead>
												<TableHead className="w-[12%] px-3">{brand.shortName}</TableHead>
												<TableHead className="w-[18%] px-3 text-right">Actions</TableHead>
											</TableRow>
										</TableHeader>
										<TableBody>
											{subOrgMembers.map((m, index) => (
												<TableRow key={m.id ?? `${m.email}-${index}`}>
													<TableCell className="truncate px-3 font-medium" title={m.name}>
														{m.name}
													</TableCell>
													<TableCell className="truncate px-3 text-sm" title={m.email || undefined}>
														{m.email || "—"}
													</TableCell>
													<TableCell className="truncate px-3 text-sm">{m.role ?? "—"}</TableCell>
													<TableCell className="text-muted-foreground truncate px-3 text-sm">
														{m.status ?? "—"}
													</TableCell>
													<TableCell className="px-3">
														{m.qlegalMember ? (
															<Badge variant="secondary" className="font-normal">
																ENP member
															</Badge>
														) : (
															<span className="text-muted-foreground text-sm">—</span>
														)}
													</TableCell>
													<TableCell className="px-3 text-right">
														<Button
															variant="outline"
															size="sm"
															className="whitespace-nowrap"
															onClick={() => void handleDeleteMember(m)}
															disabled={!m.id || deleteMember.isPending}
														>
															Delete Member
														</Button>
													</TableCell>
												</TableRow>
											))}
										</TableBody>
									</Table>
								</div>
							)
						) : null}
					</div>
					<DialogFooter>
						<Button variant="outline" onClick={() => setMembersTarget(null)}>
							Close
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>

			<Dialog
				open={Boolean(credentialsTarget)}
				onOpenChange={open => {
					if (!open) {
						setCredentialsTarget(null)
						setCredentialsOverride(null)
						setRevealedClientSecret(null)
						setShowClientKey(false)
						setShowClientSecret(false)
					}
				}}
			>
				<DialogContent className="sm:max-w-lg">
					<DialogHeader>
						<DialogTitle>API credentials — {credentialsTarget?.name ?? "sub-org"}</DialogTitle>
					</DialogHeader>
					<div className="space-y-4 py-1">
						<p className="text-muted-foreground text-sm">
							Client key and masked secret for this Document Vault sub-organization.
						</p>
						{!credentialsOverride && credentialsQ.isPending ? (
							<p className="text-muted-foreground text-sm">Loading credentials…</p>
						) : null}
						{!credentialsOverride && credentialsQ.isError ? (
							<div className="space-y-2">
								<p className="text-destructive text-sm">
									{credentialsQ.error instanceof Error
										? credentialsQ.error.message
										: "Failed to load credentials"}
								</p>
								<Button variant="outline" size="sm" onClick={() => void credentialsQ.refetch()}>
									Retry
								</Button>
							</div>
						) : null}
						{credentials ? (
							<div className="space-y-3">
								<div className="space-y-2">
									<Label htmlFor="dc-client-key">Client key</Label>
									<div className="flex gap-2">
										<div className="relative min-w-0 flex-1">
											<Input
												id="dc-client-key"
												readOnly
												type={showClientKey ? "text" : "password"}
												value={credentials.clientKey}
												className="pr-9 font-mono text-xs"
											/>
											<Button
												type="button"
												variant="ghost"
												size="sm"
												className="absolute top-1/2 right-0 size-8 -translate-y-1/2 p-0 hover:bg-transparent!"
												aria-label={showClientKey ? "Hide client key" : "Show client key"}
												onClick={() => setShowClientKey(v => !v)}
											>
												<HugeiconsIcon
													icon={showClientKey ? ViewOffIcon : ViewIcon}
													strokeWidth={2}
													className="size-4"
												/>
											</Button>
										</div>
										<Button
											type="button"
											variant="outline"
											size="sm"
											onClick={() => void copyText("Client key", credentials.clientKey)}
										>
											Copy
										</Button>
									</div>
								</div>
								<div className="space-y-2">
									<Label htmlFor="dc-client-secret">Client secret</Label>
									<div className="flex gap-2">
										<div className="relative min-w-0 flex-1">
											<Input
												id="dc-client-secret"
												readOnly
												type={revealedClientSecret && !showClientSecret ? "password" : "text"}
												value={revealedClientSecret ?? credentials.clientSecretMasked ?? ""}
												className="pr-9 font-mono text-xs"
											/>
											{revealedClientSecret ? (
												<Button
													type="button"
													variant="ghost"
													size="sm"
													className="absolute top-1/2 right-0 size-8 -translate-y-1/2 p-0 hover:bg-transparent!"
													aria-label={
														showClientSecret ? "Hide client secret" : "Show client secret"
													}
													onClick={() => setShowClientSecret(v => !v)}
												>
													<HugeiconsIcon
														icon={showClientSecret ? ViewOffIcon : ViewIcon}
														strokeWidth={2}
														className="size-4"
													/>
												</Button>
											) : null}
										</div>
										<Button
											type="button"
											variant="outline"
											size="sm"
											disabled={!revealedClientSecret}
											onClick={() => {
												if (revealedClientSecret) {
													void copyText("Client secret", revealedClientSecret)
												}
											}}
										>
											Copy
										</Button>
										{canManagePlatformOrgs ? (
											<Button
												type="button"
												variant="outline"
												size="sm"
												disabled={!credentials.hasClientSecret || revealSubOrgSecret.isPending}
												onClick={() => void revealClientSecret()}
											>
												{revealSubOrgSecret.isPending ? "Revealing..." : "Reveal"}
											</Button>
										) : null}
									</div>
								</div>
							</div>
						) : null}
						{canManagePlatformOrgs && credentialsTarget?.qlegalSubOrgId ? (
							<AdminSubOrgAdobeSignCredentials
								subOrgId={credentialsTarget.qlegalSubOrgId}
								subOrgName={credentialsTarget.name}
							/>
						) : null}
					</div>
					<DialogFooter>
						<Button
							onClick={() => {
								setCredentialsTarget(null)
								setCredentialsOverride(null)
								setRevealedClientSecret(null)
							}}
						>
							Done
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>

			<AlertDialog
				open={Boolean(deleteTarget)}
				onOpenChange={open => {
					if (!open && !deleteSubOrg.isPending) setDeleteTarget(null)
				}}
			>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>Delete sub-organization?</AlertDialogTitle>
						<AlertDialogDescription>
							This permanently deletes{" "}
							<span className="text-foreground font-medium">{deleteTarget?.name}</span> in Document
							Vault. This cannot be undone.
							{deleteMembersQ.isPending || deleteMembersQ.isFetching ? (
								<> Checking members…</>
							) : null}
							{deleteMembersQ.isError ? (
								<> Could not verify members. Close and try again, or open View members first.</>
							) : null}
							{!deleteMembersQ.isPending &&
							!deleteMembersQ.isFetching &&
							!deleteMembersQ.isError &&
							deleteBlockedByMembers ? (
								<>
									{" "}
									It still has {deleteMemberCount} member
									{deleteMemberCount === 1 ? "" : "s"}. Remove them first via View members.
								</>
							) : null}
							{canConfirmDelete ? (
								<> The sub-organization has no removable members and can be deleted.</>
							) : null}
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel disabled={deleteSubOrg.isPending}>Cancel</AlertDialogCancel>
						<AlertDialogAction
							variant="destructive"
							disabled={!canConfirmDelete}
							onClick={e => {
								e.preventDefault()
								if (!canConfirmDelete) return
								void handleDeleteSubOrg()
							}}
						>
							{deleteSubOrg.isPending
								? "Deleting…"
								: deleteMembersQ.isPending || deleteMembersQ.isFetching
									? "Checking…"
									: "Delete"}
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</>
	)
}
