import {
	defaultDeedOfAbsoluteSaleMotorVehicle,
	emptyDeedParty,
	type DeedOfAbsoluteSaleMotorVehicleData,
	type DeedParty,
} from "../types"
import { asNotarizationType } from "./notarial-venue"

/** Singular/plural wording of the deed, shared by the preview and the PDF so they never drift. */
export function motorVehicleDeedTerms(data: DeedOfAbsoluteSaleMotorVehicleData) {
	const manySellers = data.sellers.length > 1
	const manyBuyers = data.buyers.length > 1
	const buyer = manyBuyers ? "BUYERS" : "BUYER"
	return {
		sellerSubject: manySellers ? "we" : "I",
		seller: manySellers ? "SELLERS" : "SELLER",
		sellerReferredTo: manySellers
			? "hereinafter collectively referred to as the"
			: "hereinafter referred to as the",
		buyer,
		buyerReferredTo: manyBuyers
			? "hereinafter collectively referred to as the"
			: "hereinafter referred to as the",
		heirsPronoun: manyBuyers ? "their" : data.buyerPronoun.trim() || "his/her",
		warranty: manySellers
			? `That we hereby warrant that we are the absolute owners of the said motor vehicle; that the same is free from all liens and encumbrances; and that we will defend the title and rights of the ${buyer} against any claims of whatever kind or nature from third persons.`
			: `That I hereby warrant that I am the absolute owner of the said motor vehicle; that the same is free from all liens and encumbrances; and that I will defend the title and rights of the ${buyer} against any claims of whatever kind or nature from third persons.`,
		registration: `That the ${buyer} shall cause the registration of the transfer of ownership with the Land Transportation Office (LTO), and shall assume all liabilities arising from the use and operation of the said motor vehicle from the date of this deed.`,
	}
}

/** Separator before the party at `index`: "; " between parties and "; and " before the last. */
export function partySeparator(index: number, count: number): string {
	if (index === 0) return ""
	return index === count - 1 ? "; and " : "; "
}

function asString(value: unknown, fallback: string): string {
	return typeof value === "string" ? value : fallback
}

function asParty(value: unknown): DeedParty {
	const record = (value && typeof value === "object" ? value : {}) as Record<string, unknown>
	return {
		name: asString(record.name, emptyDeedParty.name),
		civilStatus: asString(record.civilStatus, emptyDeedParty.civilStatus),
		citizenship: asString(record.citizenship, emptyDeedParty.citizenship),
		address: asString(record.address, emptyDeedParty.address),
	}
}

/**
 * Restores a saved draft, including drafts from before multiple parties were supported
 * (flat `sellerName`, `buyerName`, `witness1Name` … fields).
 */
export function restoreMotorVehicleDeedDraft(saved: unknown): DeedOfAbsoluteSaleMotorVehicleData {
	const draft = (saved && typeof saved === "object" ? saved : {}) as Record<string, unknown>
	const legacyParty = (prefix: "seller" | "buyer") =>
		asParty({
			name: draft[`${prefix}Name`],
			civilStatus: draft[`${prefix}CivilStatus`],
			citizenship: draft[`${prefix}Citizenship`],
			address: draft[`${prefix}Address`],
		})
	const parties = (key: "sellers" | "buyers", prefix: "seller" | "buyer") =>
		Array.isArray(draft[key]) && draft[key].length > 0
			? (draft[key] as unknown[]).map(asParty)
			: [legacyParty(prefix)]
	const witnesses = Array.isArray(draft.witnesses)
		? (draft.witnesses as unknown[]).map(witness => asString(witness, ""))
		: [asString(draft.witness1Name, ""), asString(draft.witness2Name, "")]

	const restored = { ...defaultDeedOfAbsoluteSaleMotorVehicle }
	for (const key of Object.keys(restored) as Array<keyof DeedOfAbsoluteSaleMotorVehicleData>) {
		const value = draft[key]
		if (typeof value === "string" && typeof restored[key] === "string") {
			;(restored as Record<string, unknown>)[key] = value
		}
	}
	return {
		...restored,
		notarizationType: asNotarizationType(draft.notarizationType),
		sellers: parties("sellers", "seller"),
		buyers: parties("buyers", "buyer"),
		witnesses,
	}
}
