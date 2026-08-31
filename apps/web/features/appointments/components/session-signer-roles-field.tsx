"use client"

import {
	defaultSessionSignerRoles,
	EXPECTED_SESSION_SIGNER_COUNT_MAX,
	EXPECTED_SESSION_SIGNER_COUNT_MIN,
	resizeSessionSignerRoles,
	type SessionSignerRole,
	validateSessionSignerRoles,
} from "@repo/contracts"

import { Label } from "@/core/components/ui/label"
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/core/components/ui/select"

const SIGNER_COUNT_OPTIONS = Array.from(
	{ length: EXPECTED_SESSION_SIGNER_COUNT_MAX - EXPECTED_SESSION_SIGNER_COUNT_MIN + 1 },
	(_, index) => EXPECTED_SESSION_SIGNER_COUNT_MIN + index
)

const ROLE_OPTIONS: { value: SessionSignerRole; label: string }[] = [
	{ value: "enp", label: "ENP (you)" },
	{ value: "principal", label: "Client (principal)" },
	{ value: "witness", label: "Witness" },
]

function signerOptionLabel(count: number): string {
	if (count === 2) return "2 — you and the principal only"
	return `${count} signers`
}

function roleLabel(role: SessionSignerRole): string {
	return ROLE_OPTIONS.find(option => option.value === role)?.label ?? role
}

function withFixedEnpRole(roles: SessionSignerRole[]): SessionSignerRole[] {
	if (roles.length === 0) return roles
	return roles.map((role, index) => (index === 0 ? "enp" : role))
}

export function SessionSignerRolesField({
	id = "session-signer-roles",
	value,
	onChange,
	disabled,
}: {
	id?: string
	value: SessionSignerRole[]
	onChange: (next: SessionSignerRole[]) => void
	disabled?: boolean
}) {
	const roles = value.length >= EXPECTED_SESSION_SIGNER_COUNT_MIN ? value : defaultSessionSignerRoles()
	const validationMessage = validateSessionSignerRoles(roles)

	return (
		<div className="space-y-3">
			<div className="space-y-2">
				<Label htmlFor={`${id}-count`}>
					How many people will sign this document, including you and the principal?
				</Label>
				<Select
					value={String(roles.length)}
					disabled={disabled}
					onValueChange={next => {
						if (!next) return
						onChange(
							withFixedEnpRole(resizeSessionSignerRoles(roles, Number.parseInt(next, 10)))
						)
					}}
				>
					<SelectTrigger id={`${id}-count`} className="w-full max-w-xs">
						<SelectValue>{signerOptionLabel(roles.length)}</SelectValue>
					</SelectTrigger>
					<SelectContent>
						{SIGNER_COUNT_OPTIONS.map(count => (
							<SelectItem key={count} value={String(count)}>
								{signerOptionLabel(count)}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
				<p className="text-muted-foreground text-xs leading-relaxed">
					Assign each signer as ENP, client (principal), or witness. Exactly one ENP and at least one
					client are required.
				</p>
			</div>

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
									<SelectValue>{roleLabel(index === 0 ? "enp" : role)}</SelectValue>
								</SelectTrigger>
								<SelectContent>
									{ROLE_OPTIONS.map(option => (
										<SelectItem key={option.value} value={option.value}>
											{option.label}
										</SelectItem>
									))}
								</SelectContent>
							</Select>
						</li>
					))}
				</ul>
				{validationMessage ? (
					<p className="text-destructive text-xs leading-relaxed">{validationMessage}</p>
				) : null}
			</div>
		</div>
	)
}

export { validateSessionSignerRoles }
