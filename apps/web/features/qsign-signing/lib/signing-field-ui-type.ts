import type { SigningField } from "@repo/contracts"

/**
 * Placement tools Name / Text / Email all persist as API `text`. Recover the
 * palette type from the default placement label ("Name", "Name 2", …) so the
 * ceremony and editor can treat them differently.
 */
export function signingUiTypeFromApiField(
	field: Pick<SigningField, "type" | "label">
): "SIGNATURE" | "INITIAL" | "DATE" | "NAME" | "TEXT" | "EMAIL" {
	if (field.type === "signature") return "SIGNATURE"
	if (field.type === "initials") return "INITIAL"
	if (field.type === "date") return "DATE"
	const label = field.label?.trim() ?? ""
	if (/^Name(?:\s+\d+)?$/i.test(label)) return "NAME"
	if (/^Email(?:\s+\d+)?$/i.test(label)) return "EMAIL"
	return "TEXT"
}
