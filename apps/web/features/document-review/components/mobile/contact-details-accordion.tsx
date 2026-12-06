"use client"

import * as React from "react"
import { ArrowDown01Icon, Call02Icon, Mail01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { cn } from "@/core/lib/utils"

type ContactPerson = {
	/** Chip text: Client, ENP or Secretary. */
	role: string
	name: string | null
	phone?: string | null
	email?: string | null
	/** Adds a "You" chip beside the name. */
	isViewer?: boolean
}

function RoleChip({ children }: { children: React.ReactNode }) {
	return (
		<span className="bg-secondary text-secondary-foreground border-border inline-flex h-6 shrink-0 items-center rounded-full border px-2.5 text-[11.5px] font-semibold">
			{children}
		</span>
	)
}

function ContactLine({ icon, value }: { icon: typeof Call02Icon; value: string }) {
	return (
		<p className="flex min-h-9 items-center gap-2.5 text-sm break-all">
			<HugeiconsIcon
				icon={icon}
				className="text-muted-foreground size-[18px] shrink-0"
				aria-hidden
			/>
			{value}
		</p>
	)
}

/**
 * Mobile ENP detail page: Contact details as one collapsed row ("Client, ENP and
 * Secretary") that opens to the three contact groups.
 */
export function ContactDetailsAccordion({
	people,
	defaultOpen = false,
}: {
	people: ContactPerson[]
	defaultOpen?: boolean
}) {
	const [open, setOpen] = React.useState(defaultOpen)
	const bodyId = React.useId()
	return (
		<section
			aria-label="Contact details"
			className="bg-card text-card-foreground rounded-2xl border shadow-xs"
		>
			<button
				type="button"
				aria-expanded={open}
				aria-controls={bodyId}
				onClick={() => setOpen(value => !value)}
				className="focus-visible:ring-ring flex min-h-15 w-full items-center gap-2.5 rounded-2xl py-2 pr-2 pl-3.5 text-left outline-none focus-visible:ring-2"
			>
				<span className="min-w-0 flex-1">
					<span className="block text-[15px] font-semibold tracking-[-0.01em]">
						Contact details
					</span>
					<span className="text-muted-foreground mt-px block text-[12.5px]">
						{people
							.map(person => person.role)
							.join(", ")
							.replace(/, ([^,]*)$/, " and $1")}
					</span>
				</span>
				<span className="text-muted-foreground flex size-11 shrink-0 items-center justify-center">
					<HugeiconsIcon
						icon={ArrowDown01Icon}
						className={cn("size-5", open && "rotate-180")}
						aria-hidden
					/>
				</span>
			</button>
			<div id={bodyId} hidden={!open} className="border-t px-3.5 pt-1 pb-1.5">
				{people.map(person => (
					<div
						key={person.role}
						className="border-t py-3 first:border-t-0"
						data-testid={`contact-group-${person.role.toLowerCase()}`}
					>
						<div className="mb-1.5 flex min-w-0 items-center gap-2">
							<RoleChip>{person.role}</RoleChip>
							{person.name ? (
								<span className="min-w-0 truncate text-sm font-semibold">{person.name}</span>
							) : null}
							{person.isViewer ? <RoleChip>You</RoleChip> : null}
						</div>
						{person.name ? (
							<>
								{person.phone ? <ContactLine icon={Call02Icon} value={person.phone} /> : null}
								{person.email ? <ContactLine icon={Mail01Icon} value={person.email} /> : null}
							</>
						) : (
							<p className="text-muted-foreground text-sm">Not assigned</p>
						)}
					</div>
				))}
			</div>
		</section>
	)
}
