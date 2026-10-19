import {
	defaultDeedOfAbsoluteSale,
	emptyDeedSaleParty,
	type DeedOfAbsoluteSaleData,
	type DeedSaleParty,
} from "../types"
import { partySeparator } from "./motor-vehicle-deed-wording"
import { asNotarizationType } from "./notarial-venue"

const blank = (value: string, fallback = "_____________") => (value.trim() ? value : fallback)

/** "married to ELENA S. VILLANUEVA" for a married party with a spouse named, else the status. */
export function civilStatusPhrase(party: DeedSaleParty): string {
	if (party.civilStatus === "married" && party.spouseName.trim()) {
		return `married to ${party.spouseName.trim().toUpperCase()}`
	}
	return blank(party.civilStatus)
}

/** One party's description, exactly as it reads in the deed. */
export function salePartyClause(party: DeedSaleParty): string {
	return `${blank(party.name).toUpperCase()}, of legal age, ${blank(party.citizenship)}, ${civilStatusPhrase(party)}, with residence and postal address at ${blank(party.address)}`
}

export function salePartiesClause(parties: DeedSaleParty[]): string {
	return parties
		.map((party, index) => `${partySeparator(index, parties.length)}${salePartyClause(party)}`)
		.join("")
}

/** Married sellers whose spouse must sign the marital consent. */
export function consentingSpouses(data: DeedOfAbsoluteSaleData) {
	return data.sellers
		.map((party, index) => ({ party, index }))
		.filter(({ party }) => party.civilStatus === "married" && party.spouseName.trim())
}

/** Margin signatures stack up one column; signer 11 onward starts the next column. */
export const MARGIN_SIGNATURES_PER_COLUMN = 10

/** Splits margin signers into columns of up to ten, each filled from the bottom up. */
export function marginColumns<T>(signers: T[]): T[][] {
	const columns: T[][] = []
	for (let i = 0; i < signers.length; i += MARGIN_SIGNATURES_PER_COLUMN) {
		columns.push(signers.slice(i, i + MARGIN_SIGNATURES_PER_COLUMN))
	}
	return columns
}

/**
 * The left-margin signature slots on each page, bottom to top: sellers, their consenting
 * spouses, buyers, then witnesses. Only the role is printed; each party signs on its line.
 */
export function marginSigners(data: DeedOfAbsoluteSaleData) {
	return [
		...data.sellers.map((_, index) => ({ role: "Seller", key: `seller-${index}` })),
		...consentingSpouses(data).map(({ index }) => ({ role: "Spouse", key: `spouse-${index}` })),
		...data.buyers.map((_, index) => ({ role: "Buyer", key: `buyer-${index}` })),
		...data.witnesses.map((_, index) => ({ role: "Witness", key: `witness-${index}` })),
	]
}

/** Singular/plural wording of the deed, shared by the preview and the PDF so they never drift. */
export function absoluteSaleTerms(data: DeedOfAbsoluteSaleData) {
	const manySellers = data.sellers.length > 1
	const manyBuyers = data.buyers.length > 1
	const seller = manySellers ? "SELLERS" : "SELLER"
	const buyer = manyBuyers ? "BUYERS" : "BUYER"
	const sellerPronoun = manySellers ? "their" : data.sellerPronoun.trim() || "his/her"
	const buyerPronoun = manyBuyers ? "their" : data.buyerPronoun.trim() || "his/her"
	return {
		seller,
		buyer,
		sellerPronoun,
		buyerPronoun,
		sellerReferredTo: manySellers
			? "hereinafter collectively referred to as the"
			: "hereinafter referred to as the",
		buyerReferredTo: manyBuyers
			? "hereinafter collectively referred to as the"
			: "hereinafter referred to as the",
		registeredOwner: manySellers
			? `the ${seller} are the registered owners`
			: `the ${seller} is the registered owner`,
		offer: `WHEREAS, the ${buyer} ${manyBuyers ? "have" : "has"} offered to buy and the ${seller} ${manySellers ? "have" : "has"} agreed to sell the above-described property for the price and under the terms and conditions hereinafter set forth;`,
		conveys: manySellers ? "do hereby" : "does hereby",
		warranty: `The ${seller} hereby ${manySellers ? "warrant" : "warrants"} valid title to, and peaceful possession of, the property herein sold, and ${manySellers ? "declare" : "declares"} that the same is free from all liens and encumbrances of whatever kind and nature;`,
		acceptance: `The ${buyer} hereby ${manyBuyers ? "accept" : "accepts"} this sale and ${manyBuyers ? "agree" : "agrees"} to all the terms and conditions provided herein.`,
		consentHeading:
			consentingSpouses(data).length > 1 ? "WITH OUR MARITAL CONSENT:" : "WITH MY MARITAL CONSENT:",
	}
}

function asString(value: unknown, fallback = ""): string {
	return typeof value === "string" ? value : fallback
}

function asSaleParty(value: unknown): DeedSaleParty {
	const record = (value && typeof value === "object" ? value : {}) as Record<string, unknown>
	return {
		name: asString(record.name),
		civilStatus: asString(record.civilStatus, emptyDeedSaleParty.civilStatus),
		citizenship: asString(record.citizenship, emptyDeedSaleParty.citizenship),
		address: asString(record.address),
		spouseName: asString(record.spouseName),
	}
}

/**
 * Restores a saved draft, including drafts from the earlier single-seller template
 * (flat `sellerName`, `propertyTCT`, `witness1Name` … fields).
 */
export function restoreAbsoluteSaleDraft(saved: unknown): DeedOfAbsoluteSaleData {
	const draft = (saved && typeof saved === "object" ? saved : {}) as Record<string, unknown>
	const legacyParty = (prefix: "seller" | "buyer") =>
		asSaleParty({
			name: draft[`${prefix}Name`],
			civilStatus: draft[`${prefix}MaritalStatus`],
			address: draft[`${prefix}Address`],
		})
	const parties = (key: "sellers" | "buyers", prefix: "seller" | "buyer") =>
		Array.isArray(draft[key]) && draft[key].length > 0
			? (draft[key] as unknown[]).map(asSaleParty)
			: [legacyParty(prefix)]

	const restored = { ...defaultDeedOfAbsoluteSale }
	for (const key of Object.keys(restored) as Array<keyof DeedOfAbsoluteSaleData>) {
		const value = draft[key]
		if (typeof value === "string" && typeof restored[key] === "string") {
			;(restored as Record<string, unknown>)[key] = value
		}
	}
	const legacy = (key: string) => asString(draft[key])
	return {
		...restored,
		notarizationType: asNotarizationType(draft.notarizationType),
		tctNo: restored.tctNo || legacy("propertyTCT"),
		propertyLocation: restored.propertyLocation || legacy("propertyLocation"),
		areaInFigures: restored.areaInFigures || legacy("propertyArea"),
		technicalDescription: restored.technicalDescription || legacy("propertyImprovements"),
		priceInFigures: restored.priceInFigures || legacy("price"),
		sellers: parties("sellers", "seller"),
		buyers: parties("buyers", "buyer"),
		witnesses: Array.isArray(draft.witnesses)
			? (draft.witnesses as unknown[]).map(witness => asString(witness))
			: [legacy("witness1Name"), legacy("witness2Name")],
	}
}
