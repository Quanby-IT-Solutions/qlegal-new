/**
 * Turning field positions into a reusable layout, and back again.
 *
 * This is the one geometry helper. The backend field service, the web
 * prepare page and `@repo/signing-ui` all call it. Coordinates stay in PDF
 * points (page, x, y, width, height, rotation). An equal page size scales by
 * exactly 1, so a save and a reload copy the layout verbatim.
 */

export type PageSize = {
	width: number
	height: number
}

export type FieldRotation = 0 | 90 | 180 | 270

/** The field types a layout can place. Same union the document field column uses. */
export type PlacementFieldType =
	| "SIGNATURE"
	| "INITIAL"
	| "NAME"
	| "DATE"
	| "TEXT"
	| "EMAIL"
	| "CHECKBOX"
	| "RADIO"

export type LayoutRole = {
	index: number
	label: string
}

export type LayoutField = {
	type: string
	label: string
	placeholder?: string | undefined
	required: boolean
	options: string[]
	roleIndex: number
	pageNumber: number
	x: number
	y: number
	width: number
	height: number
	rotation?: FieldRotation
}

export type FieldLayout = {
	roles: LayoutRole[]
	fields: LayoutField[]
	sourcePage: PageSize
}

export type LayoutSourceField = {
	type: string
	label: string
	placeholder?: string | undefined
	required: boolean
	options?: string[] | undefined
	position: { x: number; y: number; pageNumber: number }
	size: { width: number; height: number }
	rotation?: FieldRotation | undefined
	recipientId: string
}

export type LayoutSourceRecipient = {
	id: string
	name?: string | null
}

export type SkipReason = "PAGE_MISSING" | "ROLE_UNFILLED"

export type AppliedField = Omit<LayoutSourceField, "type" | "options"> & {
	id: string
	type: PlacementFieldType
	options: string[]
}

export type ApplyResult = {
	fields: AppliedField[]
	skipped: { reason: SkipReason; count: number }[]
	unfilledRoles: string[]
}

export function buildLayout(input: {
	fields: LayoutSourceField[]
	recipients: LayoutSourceRecipient[]
	pageSize: PageSize
	roleLabels?: string[]
}): FieldLayout {
	const { fields, recipients, pageSize, roleLabels } = input
	const roleIndexById = new Map(recipients.map((recipient, index) => [recipient.id, index]))

	const roles: LayoutRole[] = recipients.map((recipient, index) => ({
		index,
		label: roleLabels?.[index]?.trim() || recipient.name || `Recipient ${index + 1}`,
	}))

	const layoutFields: LayoutField[] = []
	for (const field of fields) {
		const roleIndex = roleIndexById.get(field.recipientId)
		if (roleIndex === undefined) continue
		layoutFields.push({
			type: field.type,
			label: field.label,
			placeholder: field.placeholder,
			required: field.required,
			options: field.options ?? [],
			roleIndex,
			pageNumber: field.position.pageNumber,
			x: field.position.x,
			y: field.position.y,
			width: field.size.width,
			height: field.size.height,
			...(field.rotation ? { rotation: field.rotation } : {}),
		})
	}

	return { roles, fields: layoutFields, sourcePage: pageSize }
}

export function applyLayout(input: {
	layout: FieldLayout
	recipients: LayoutSourceRecipient[]
	pageSize: PageSize
	pageCount: number
	makeId?: (index: number) => string
}): ApplyResult {
	const { layout, recipients, pageSize, pageCount, makeId } = input
	const scaleX = layout.sourcePage.width > 0 ? pageSize.width / layout.sourcePage.width : 1
	const scaleY = layout.sourcePage.height > 0 ? pageSize.height / layout.sourcePage.height : 1

	const fields: AppliedField[] = []
	const unfilled = new Set<number>()
	let pageMissing = 0

	for (const field of layout.fields) {
		if (field.pageNumber > pageCount) {
			pageMissing += 1
			continue
		}
		const recipient = recipients[field.roleIndex]
		if (!recipient) {
			unfilled.add(field.roleIndex)
			continue
		}
		const width = field.width * scaleX
		const height = field.height * scaleY
		fields.push({
			id: makeId?.(fields.length) ?? `layout-${fields.length}`,
			type: field.type as PlacementFieldType,
			label: field.label,
			placeholder: field.placeholder,
			required: field.required,
			options: field.options,
			position: {
				x: clamp(field.x * scaleX, 0, Math.max(0, pageSize.width - width)),
				y: clamp(field.y * scaleY, 0, Math.max(0, pageSize.height - height)),
				pageNumber: field.pageNumber,
			},
			size: { width, height },
			rotation: field.rotation ?? 0,
			recipientId: recipient.id,
		})
	}

	const skipped: ApplyResult["skipped"] = []
	if (pageMissing > 0) skipped.push({ reason: "PAGE_MISSING", count: pageMissing })
	const unfilledCount = layout.fields.filter(field => unfilled.has(field.roleIndex)).length
	if (unfilledCount > 0) skipped.push({ reason: "ROLE_UNFILLED", count: unfilledCount })

	return {
		fields,
		skipped,
		unfilledRoles: [...unfilled]
			.sort((a, b) => a - b)
			.map(index => layout.roles[index]?.label ?? `Recipient ${index + 1}`),
	}
}

export function requiredRecipientCount(layout: FieldLayout): number {
	return layout.fields.reduce((highest, field) => Math.max(highest, field.roleIndex + 1), 0)
}

/**
 * Save and reload on the same page size.
 *
 * Runs the field through {@link buildLayout} and {@link applyLayout} so the
 * coordinates that leave the editor are the helper's, not a second copy of
 * the arithmetic. Ids and any extra host fields are kept.
 */
export function roundTripPlacement<T extends LayoutSourceField & { id: string }>(input: {
	fields: T[]
	recipients: LayoutSourceRecipient[]
	pageSize: PageSize
	pageCount: number
}): T[] {
	const known = new Set(input.recipients.map(recipient => recipient.id))
	const included = input.fields.filter(field => known.has(field.recipientId))
	const layout = buildLayout({
		fields: included,
		recipients: input.recipients,
		pageSize: input.pageSize,
	})
	const applied = applyLayout({
		layout,
		recipients: input.recipients,
		pageSize: input.pageSize,
		pageCount: input.pageCount,
		makeId: index => included[index]?.id ?? `layout-${index}`,
	})
	const placed = new Map(
		applied.fields.map((field, index) => {
			const source = included[index]!
			return [
				source.id,
				{
					...source,
					position: field.position,
					size: field.size,
					rotation: field.rotation,
					recipientId: field.recipientId,
					options: field.options,
				},
			] as const
		})
	)
	// A field whose signer is not in this list still belongs on the document.
	// Add signer replaces the recipient array; dropping the field here would
	// erase it on the next autosave.
	return input.fields.map(field => placed.get(field.id) ?? field)
}

function clamp(value: number, min: number, max: number): number {
	return Math.min(Math.max(value, min), max)
}
