"use client"

import {
	HYBRID_MODE_LABEL,
	MAX_HYBRID_PARTICIPANTS,
	newHybridParticipant,
	type HybridParticipant,
	type SignerAppearanceMode,
} from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import { Input } from "@/core/components/ui/input"
import { NativeSelect, NativeSelectOption } from "@/core/components/ui/native-select"

const MODES: SignerAppearanceMode[] = ["remote", "in_person"]

/**
 * Hybrid upload: the client lists extra principals/witnesses and sets each one's
 * IEN/REN mode. New rows default to the opposite of the client's own mode; the
 * participants themselves never choose their mode.
 */
export function HybridParticipantsEditor({
	value,
	onChange,
	clientMode,
	disabled,
}: {
	value: HybridParticipant[]
	onChange: (next: HybridParticipant[]) => void
	clientMode: SignerAppearanceMode
	disabled?: boolean
}) {
	function update(index: number, patch: Partial<HybridParticipant>) {
		onChange(value.map((row, i) => (i === index ? { ...row, ...patch } : row)))
	}
	function add(role: HybridParticipant["role"]) {
		onChange([...value, newHybridParticipant({ role, email: "", clientMode })])
	}
	const full = value.length >= MAX_HYBRID_PARTICIPANTS

	return (
		<div className="space-y-3">
			<div className="space-y-1">
				<p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
					Other participants
				</p>
				<p className="text-muted-foreground text-xs leading-relaxed">
					Add witnesses or other principals. Each defaults to the opposite of your appearance;
					change it if needed. Participants cannot change it themselves.
				</p>
			</div>
			{value.length > 0 ? (
				<ul className="space-y-2">
					{value.map((row, index) => (
						<li
							key={index}
							className="border-border/80 grid gap-2 rounded-xl border p-3 sm:grid-cols-[5.5rem_1fr_9.5rem_auto] sm:items-center"
						>
							<span className="text-sm font-medium capitalize">{row.role}</span>
							<Input
								type="email"
								value={row.email}
								placeholder="participant@example.com"
								aria-label={`Participant ${index + 1} email`}
								disabled={disabled}
								onChange={e => update(index, { email: e.target.value })}
							/>
							<NativeSelect
								aria-label={`Participant ${index + 1} mode`}
								className="w-full"
								value={row.appearanceMode}
								disabled={disabled}
								onChange={e =>
									update(index, {
										appearanceMode: e.target.value as SignerAppearanceMode,
										modeEdited: true,
									})
								}
							>
								{MODES.map(mode => (
									<NativeSelectOption key={mode} value={mode}>
										{HYBRID_MODE_LABEL[mode]}
									</NativeSelectOption>
								))}
							</NativeSelect>
							<Button
								type="button"
								variant="ghost"
								size="sm"
								aria-label={`Remove participant ${index + 1}`}
								disabled={disabled}
								onClick={() => onChange(value.filter((_, i) => i !== index))}
							>
								Remove
							</Button>
						</li>
					))}
				</ul>
			) : null}
			<div className="flex flex-wrap gap-2">
				<Button
					type="button"
					size="sm"
					variant="outline"
					disabled={disabled || full}
					onClick={() => add("witness")}
				>
					Add witness
				</Button>
				<Button
					type="button"
					size="sm"
					variant="outline"
					disabled={disabled || full}
					onClick={() => add("principal")}
				>
					Add principal
				</Button>
			</div>
			{full ? (
				<p className="text-muted-foreground text-xs">
					You can add up to {MAX_HYBRID_PARTICIPANTS} participants.
				</p>
			) : null}
		</div>
	)
}
