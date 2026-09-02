"use client"

import {
	clampPreSignedSessionSignerCount,
	defaultPreSignedSessionSignerRoles,
	defaultSessionSignerRoles,
	EXPECTED_SESSION_SIGNER_COUNT_MAX,
	EXPECTED_SESSION_SIGNER_COUNT_MIN,
	PRE_SIGNED_SESSION_SIGNER_COUNT_MIN,
	resizeSessionSignerRoles,
	validatePreSignedSessionSignerRoles,
	validateSessionSignerRoles,
	type SessionSignerRole,
	type SessionSigningMode,
} from "@repo/contracts"

import { Label } from "@/core/components/ui/label"
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/core/components/ui/select"

const LIVE_SIGNER_COUNT_OPTIONS = Array.from(
	{ length: EXPECTED_SESSION_SIGNER_COUNT_MAX - EXPECTED_SESSION_SIGNER_COUNT_MIN + 1 },
	(_, index) => EXPECTED_SESSION_SIGNER_COUNT_MIN + index
)

const PRE_SIGNED_SIGNER_COUNT_OPTIONS = Array.from(
	{ length: EXPECTED_SESSION_SIGNER_COUNT_MAX - PRE_SIGNED_SESSION_SIGNER_COUNT_MIN + 1 },
	(_, index) => PRE_SIGNED_SESSION_SIGNER_COUNT_MIN + index
)

const LIVE_ROLE_OPTIONS: { value: SessionSignerRole; label: string }[] = [
	{ value: "enp", label: "ENP (you)" },
	{ value: "principal", label: "Client (principal)" },
	{ value: "witness", label: "Witness" },
]

const PRE_SIGNED_ROLE_OPTIONS: { value: SessionSignerRole; label: string }[] = [
	{ value: "enp", label: "ENP (you)" },
	{ value: "witness", label: "Witness" },
]

function liveSignerOptionLabel(count: number): string {
	if (count === 2) return "2 — you and the principal only"
	return `${count} signers`
}

function preSignedSignerOptionLabel(count: number): string {
	if (count === 1) return "1 — ENP only (client already signed)"
	if (count === 2) return "2 — ENP and 1 witness"
	return `${count} signers during session`
}

function roleLabel(role: SessionSignerRole, signingMode: SessionSigningMode): string {
	const options = signingMode === "pre_signed" ? PRE_SIGNED_ROLE_OPTIONS : LIVE_ROLE_OPTIONS
	return options.find(option => option.value === role)?.label ?? role
}

function withFixedEnpRole(roles: SessionSignerRole[]): SessionSignerRole[] {
	if (roles.length === 0) return roles
	return roles.map((role, index) => (index === 0 ? "enp" : role))
}

function defaultRolesForMode(signingMode: SessionSigningMode): SessionSignerRole[] {
	return signingMode === "pre_signed"
		? defaultPreSignedSessionSignerRoles()
		: defaultSessionSignerRoles()
}

function resizeRolesForMode(
	current: SessionSignerRole[] | undefined,
	count: number,
	signingMode: SessionSigningMode
): SessionSignerRole[] {
	if (signingMode === "pre_signed") {
		const target = clampPreSignedSessionSignerCount(count)
		const base =
			current?.length && current[0] === "enp"
				? current.filter(role => role !== "principal")
				: defaultPreSignedSessionSignerRoles(target)
		if (base.length === target) return base
		if (base.length < target) {
			return [
				...base,
				...Array.from({ length: target - base.length }, () => "witness" as SessionSignerRole),
			]
		}
		return base.slice(0, target)
	}
	return withFixedEnpRole(resizeSessionSignerRoles(current, count))
}

export function SessionSignerRolesField({
	id = "session-signer-roles",
	value,
	onChange,
	disabled,
	signingMode = "live",
}: {
	id?: string
	value: SessionSignerRole[]
	onChange: (next: SessionSignerRole[]) => void
	disabled?: boolean
	signingMode?: SessionSigningMode
}) {
	const isPreSigned = signingMode === "pre_signed"
	const minCount = isPreSigned
		? PRE_SIGNED_SESSION_SIGNER_COUNT_MIN
		: EXPECTED_SESSION_SIGNER_COUNT_MIN
	const roles =
		value.length >= minCount
			? value.filter(role => !isPreSigned || role !== "principal")
			: defaultRolesForMode(signingMode)
	const validationMessage = isPreSigned
		? validatePreSignedSessionSignerRoles(roles)
		: validateSessionSignerRoles(roles)
	const countOptions = isPreSigned ? PRE_SIGNED_SIGNER_COUNT_OPTIONS : LIVE_SIGNER_COUNT_OPTIONS
	const roleOptions = isPreSigned ? PRE_SIGNED_ROLE_OPTIONS : LIVE_ROLE_OPTIONS
	const signerOptionLabel = isPreSigned ? preSignedSignerOptionLabel : liveSignerOptionLabel

	return (
		<div className="space-y-3">
			<div className="space-y-2">
				<Label htmlFor={`${id}-count`}>
					{isPreSigned
						? "How many people will sign during this session?"
						: "How many people will sign this document, including you and the principal?"}
				</Label>
				<Select
					value={String(roles.length)}
					disabled={disabled}
					onValueChange={next => {
						if (!next) return
						onChange(resizeRolesForMode(roles, Number.parseInt(next, 10), signingMode))
					}}
				>
					<SelectTrigger id={`${id}-count`} className="w-full max-w-xs">
						<SelectValue>{signerOptionLabel(roles.length)}</SelectValue>
					</SelectTrigger>
					<SelectContent>
						{countOptions.map(count => (
							<SelectItem key={count} value={String(count)}>
								{signerOptionLabel(count)}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
				<p className="text-muted-foreground text-xs leading-relaxed">
					{isPreSigned
						? "The client's signature is already on the document. Assign ENP and any witnesses who still need to sign during the session."
						: "Assign each signer as ENP, client (principal), or witness. Exactly one ENP and at least one client are required."}
				</p>
			</div>

			{roles.length > 1 ? (
				<div className="space-y-2">
					<p className="text-sm font-medium">Signer roles</p>
					<ul className="space-y-2">
						{roles.map((role, index) => (
							<li
								key={`${id}-signer-${index}`}
								className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,220px)] sm:items-center"
							>
								<Label htmlFor={`${id}-role-${index}`} className="text-muted-foreground text-xs">
									Signer {index + 1}
								</Label>
								<Select
									value={index === 0 ? "enp" : role}
									disabled={disabled || index === 0}
									onValueChange={next =>
										onChange(
											withFixedEnpRole(
												roles.map((currentRole, roleIndex) =>
													roleIndex === index ? (next as SessionSignerRole) : currentRole
												)
											)
										)
									}
								>
									<SelectTrigger id={`${id}-role-${index}`} className="w-full">
										<SelectValue>{roleLabel(index === 0 ? "enp" : role, signingMode)}</SelectValue>
									</SelectTrigger>
									<SelectContent>
										{roleOptions.map(option => (
											<SelectItem key={option.value} value={option.value}>
												{option.label}
											</SelectItem>
										))}
									</SelectContent>
								</Select>
							</li>
						))}
					</ul>
				</div>
			) : null}
			{validationMessage ? (
				<p className="text-destructive text-xs leading-relaxed">{validationMessage}</p>
			) : null}
		</div>
	)
}

export { validateSessionSignerRoles }
