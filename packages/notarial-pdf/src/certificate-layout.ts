import {
	certificateClauseSections,
	clauseHasMarginSignatures,
	hasNotarialCertificate,
	NOTARIAL_LAYOUTS,
	type CertificateClauseKey,
} from "@repo/qsign-contracts/jurat-layout"

import { layoutV11, withMarginSignatureStrip } from "./certificate-layout-v11.js"
import {
	A4_PAGE_HEIGHT,
	A4_PAGE_WIDTH,
	FRAME_MARGIN,
	LOGO_HEIGHT,
	LOGO_TOP,
	SEAL_CARD_BOTTOM,
	SEAL_CARD_HEIGHT,
} from "./frame-geometry.js"
import { RULE_I_SEAL_HEIGHT_PT, RULE_I_SEAL_WIDTH_PT } from "./rule-i-seal.js"

/** A rectangle in PDF points, origin bottom-left. */
export type Rect = { x: number; y: number; width: number; height: number }

/**
 * The composed certificate page, as fixed geometry.
 *
 * ## Why this exists, and why it is STATIC
 *
 * The certificate is composed into the document at registration, showing
 * pending fields, and RESOLVED at notarization by painting the real values
 * over those same boxes. That only works if the two moments agree on where
 * every box is, to the point — a white-out that misses by two points either
 * leaves a sliver of "assigned at notarization" showing under the real ENB
 * number, or erases part of the frame around it.
 *
 * The obvious way to guarantee agreement is to store the rectangles in the
 * database at registration. This module takes the other route: make the
 * geometry a pure function of NOTHING, so both moments compute the same
 * answer without needing to have communicated.
 *
 * That constrains the design, deliberately:
 *
 *  - the signer table reserves {@link CERTIFICATE_SIGNER_CAPACITY} rows of
 *    FIXED height, rather than growing with the signer list. A table that
 *    sized itself to its contents would move every rect below it the moment a
 *    signer was added between registration and notarization;
 *  - the notary block is a fixed height, so a notary editing their display
 *    name or roll number after registration cannot reflow the page under a
 *    document that is already hashed;
 *  - nothing here reads a snapshot. Text is drawn INTO these rects by the
 *    renderers; the rects themselves never depend on it.
 *
 * ## Versioning
 *
 * A later release that moves a box would orphan every document already
 * registered against the old one — their bytes have the old boxes, and the
 * overlay would white out the wrong places. So the layout is versioned, and a
 * document records which version composed it. Today there is one version and
 * {@link CERTIFICATE_LAYOUT_VERSION} is 1; adding v2 means adding a branch
 * here and leaving v1 untouched, never editing v1 in place.
 *
 * ### One strictly additive amendment to v1
 *
 * `signerRows[].name` was added after v1 shipped, and v1 was NOT bumped. The
 * reason the version exists is that MOVING a box orphans documents already
 * registered against the old geometry: their bytes carry the old boxes, so the
 * overlay whites out the wrong place. Nothing moved here. The name cell was
 * already drawn by the template and already reserved by
 * {@link CERTIFICATE_SIGNER_COLUMNS}[0] — it simply had no rect, so the
 * affiant's name had nowhere to be printed and every sealed certificate came
 * out with a blank "NAME OF SIGNERS" column.
 *
 * On a document composed BEFORE the amendment that cell is blank paper, so the
 * new white-out erases nothing and the name is drawn into it correctly. On one
 * composed after, the cell carries a pending caption which the same white-out
 * removes. Both end up right, which is the property the version exists to
 * protect — so bumping it would have orphaned exactly the documents it was
 * meant to protect.
 *
 * ## v2, and why there is one
 *
 * v1 is a working layout that reads wrong. Its pending boxes are sized for a
 * label stacked over a caption, so a certificate nobody has notarized yet is a
 * wall of large dashed rectangles — nothing like the finished page it becomes,
 * which is a compact bordered certificate with thin table rows and slim
 * fill-in slots beside printed labels. A signer is supposed to recognise the
 * document they are signing in the document they get back.
 *
 * v2 is that layout, measured against the sealed reference certificate: a
 * bordered sworn clause with the date slot INLINE in the sentence, a thin
 * single-line signer table, a two-part notary card (seal · name block · QR |
 * ink · two caption lines), per-row value slots beside the nine commission
 * labels instead of one block, and the ENB / eDST / verification column.
 *
 * v1 stays here verbatim, and {@link certificateLayout} dispatches. Every
 * composed document records the version it was composed with
 * (`documents.certificate_layout_version`), so a v1 document resolves, signs
 * and seals against v1 geometry for ever.
 *
 * ## v3: the same geometry, a different COMPOSITION
 *
 * v3's rects are v2's rects, to the point — {@link layoutV2} builds both and
 * the only difference in the returned value is `version`. That looks like a
 * version number wasted, and it is not: the version does not only say "where
 * are the boxes", it says "what is already IN them".
 *
 * v1 and v2 compose an UNFINISHED page. Everything the act will supply is
 * drawn as pending chrome — a dashed blue box captioned with the action that
 * fills it — and the overlay erases that chrome and writes the value.
 *
 * v3 composes a FINISHED-LOOKING page. At registration the initiator is known,
 * so their real name, roll number, nine commission values and commission seal
 * are PRINTED, the notarial frame is baked onto every page, and both QR
 * symbols carry the verification landing page. Only what the act genuinely
 * decides is left open — the sworn date, the digital-signature stamp, the IP
 * geolocation, eDST, the ENB entry, the notary's ink, and the coded QRs — and
 * those are left as clean blank space or a thin blank rule, the way a real
 * legal form leaves a blank, with NO pending chrome anywhere.
 *
 * Which makes the version number load-bearing in a way a geometry alias is
 * not. Reading a v3 page as v2 would be harmless for the white-outs (same
 * rects) and wrong for everything else: the seal path must not re-frame a page
 * that is already framed, and the composer must not draw pending chrome on a
 * page whose whole point is that it has none. {@link certificateIsPrefilled}
 * is the one predicate that answers "which kind of composition is this", and
 * every branch reads it rather than comparing version numbers.
 *
 * ### Why NO "composed with a notary" column
 *
 * A jurat can be registered UNCLAIMED, into a share pool, and then there is no
 * initiator and v3 composes the notary-dependent areas BLANK — structural
 * chrome only. It is tempting to record which of the two happened, so the act
 * knows whether it has blanks to fill.
 *
 * It is not needed, and that is a property of the design rather than an
 * omission. The act redraws EVERY notary-dependent region from the frozen
 * `notary_snapshot` unconditionally: `resolveCertificatePage` already whites
 * out and rewrites the identity block, the seal slot and all nine commission
 * slots, and `redrawNotarialSealCards` does the same for the per-page seal
 * cards. So a sealed v3 document is byte-for-byte the same act whether
 * composition prefilled or left blanks — and, more importantly, it matches the
 * snapshot even when the profile was edited in between. A marker would be a
 * second source of truth for a question nothing needs to ask.
 */
/**
 * ## v4: the layout stops reserving space nobody is using
 *
 * v3 inherited v2's single flaw. v2 had to reserve all six identity rows
 * whether or not they were filled, because a signer could be added after
 * registration and a table that grew would move every rect beneath it out from
 * under its own white-out. v3 closed the signer set at upload — the names are
 * printed into bytes that are hashed and sealed — which removed the reason, but
 * not the reserved space: a one-affiant jurat still pushed the notary card,
 * the commission table and the ENB column down past five empty rows, leaving a
 * hole most of a hand tall in the middle of the page.
 *
 * v4 makes the blocks below the table flow from the table's ACTUAL bottom. The
 * geometry is no longer a pure function of nothing — it is a pure function of
 * `(version, signerCount)`, which is the weakest thing it can depend on and
 * still close that hole. Both moments compute the same answer because the
 * count is STAMPED on the document (`documents.certificate_signer_count`), not
 * re-derived from live recipient rows: see {@link certificateLayout}.
 *
 * It also spends the space it recovered. v3's notary ink slot was 90x28 — the
 * size the legacy appended renderer happened to use — which is far smaller
 * than the 200x60 box the editor gives any other signature field, so the
 * notary was asked to sign into a slot a quarter the area of everybody else's.
 * v4's is 200x60 exactly, and the notary card grows from 72pt to 96pt to hold
 * it with the two status lines underneath, the way the reference card is laid
 * out. A one-affiant jurat frees 100pt and spends 24 of it.
 */
/**
 * ## v5: typography measured against the reference, not guessed
 *
 * v1-v4 picked their fonts and sizes by eye. Measuring the reference
 * (`src/testing/pdf-style.ts`, which interprets the content stream properly
 * because that page carries its sizes in the TEXT MATRIX and draws in a
 * scaled, y-flipped space) showed the certificate had drifted in almost every
 * block at once:
 *
 *  - the reference is set in TIMES throughout, with Helvetica reserved for
 *    four small captions. We were using Helvetica for the notary block, the
 *    table header, the commission rows, the status lines, the ENB heading and
 *    the eDST — six blocks in the wrong typeface;
 *  - its notary name block is CENTRED at 6.75pt. Ours was left-aligned at
 *    8-9pt, which is what pushed the roll number under the QR;
 *  - its table header, ENB heading, ENB caption, ENB value and eDST are all
 *    centred in their cells. Ours were left-aligned;
 *  - it draws TWO outer containers — one round the sworn clause, one round the
 *    signer table AND the notary card together — at 0.8pt. We drew each block
 *    in its own box and had no container at all;
 *  - it has no "NOTARY DETAILS" header band over the commission rows.
 *
 * So v5 is a style version. The geometry moves only where the typography
 * forces it, the ink slot stays 200x60 (a product decision, not a drift), and
 * {@link CERTIFICATE_STYLE} is where a block's font, size and alignment now
 * live — versioned, so v1-v4 documents keep rendering exactly as they sealed.
 */
/**
 * ## v6: the eDST box, re-measured, with the detail block it was missing
 *
 * Until v6 a PAID eDST printed two things: the header "eDST PAID" and the
 * reference number. The reference product prints FIVE lines under that header,
 * and they are the only thing on a notarial certificate a reader can check the
 * documentary-stamp payment against — the amount, the reference, the moment it
 * was paid, the BIR form code, and the instrument type it was paid for.
 *
 * So the box had to grow, and the geometry came out of the same instrument v5's
 * typography did (`src/testing/pdf-style.ts` over page 2 of the reference).
 * Measured there, in device points:
 *
 *  - the box is 56.6pt tall with a 0.75pt border;
 *  - a 0.75pt rule sits 21.1pt below its top, so the header band is 21.1pt and
 *    the detail area beneath it is 34.8pt;
 *  - the header is Times-Bold 9, centred — which is what v5 already drew.
 *
 * v5 guessed 20pt + a 26pt second box and wrote them as two independent boxes.
 * The reference draws ONE box with ONE rule across it, which is why v6 has a
 * `edstDetails` rect rather than a second container.
 *
 * ### Why this is v6 and not an edit to v5
 *
 * v5's boxes live in bytes that are already hashed and CAdES-signed, and the
 * act recomputes its white-out rectangles from the version column. Two changes
 * here would land on those bytes: the header band moves (20pt → 21.1pt), and
 * the act would erase a 34.8pt detail region v5's composition never reserved —
 * so part of the box would be erased and part of the old value left showing, on
 * a document nothing downstream can re-sign. There is a v5 document in the dev
 * database. A new version number is the cheap option and the honest one.
 *
 * v6 is otherwise v5 to the point: {@link CERTIFICATE_V6} is a spread of
 * {@link CERTIFICATE_V5} with the two measured eDST numbers overridden, and
 * {@link layoutV6} is `layoutV5`'s flow with the eDST block replaced. That is
 * safe precisely BECAUSE v5 is frozen — nobody may edit those numbers again, so
 * the spread cannot drift and the overrides stay visible as the only things v6
 * changes.
 */
export const CERTIFICATE_LAYOUT_VERSION = 6

/**
 * v7: every act other than the jurat.
 *
 * v6's page with the clause block sized to the act's own wording and resolved
 * as a whole at the act. Not the default — a jurat still composes at
 * {@link CERTIFICATE_LAYOUT_VERSION} — because a jurat composed at v7 would
 * look different from every jurat already sealed for no reason a reader could
 * see.
 */
export const CERTIFICATE_CLAUSE_LAYOUT_VERSION = 7

/**
 * v8: every act other than the jurat, as ONE framed certificate.
 *
 * Title, opening paragraph, signer table, closing paragraph(s) and the notary
 * card inside a single box, with the commission table, ENB, eDST and
 * verification QR below it as on v6. v7 put the whole clause in its own box
 * above the table, so an acknowledgment's "They are known to me…" and its
 * "IN WITNESS" attestation came before the persons were named.
 *
 * Documents composed at v8 keep this geometry. v9 adds the Rule I seal on
 * top of these rects and does not move them. v10, what a new composition
 * uses, drops the blocks the taller seal would otherwise cover. Documents
 * already composed at v7 keep their stamped version and resolve against v7
 * geometry.
 */
export const CERTIFICATE_SECTIONED_LAYOUT_VERSION = 8

/**
 * Rule I §4(h) electronic seal.
 *
 * New compositions use this. Documents already stamped at an earlier
 * version re-render against that version, so their bytes do not change.
 * v9 is the first Rule I page and keeps the geometry it was composed with.
 * v10 is that page with the 12 pt drop the taller seal needs.
 */
export const CERTIFICATE_RULE_I_LAYOUT_VERSION = 10

/**
 * The certificate page draws the DocOnChain header itself from this version.
 *
 * NotarioPH sits at the top left and Quanby Legal at the top right, in the
 * band the layout already leaves above the certificate box. v9 and earlier
 * leave that band empty, so an in-flight document keeps the bytes it was
 * composed with. The per-page frame paints the same two logos on documents
 * it frames; a v10 certificate already owns them, and the frame must not
 * paint that pair a second time.
 */
export const CERTIFICATE_PAGE_HEADER_VERSION = 10

/**
 * v11: the certificate page replicated from the owner's reference.
 *
 * `owner-reference.pdf` page 2, measured (see `certificate-layout-v11.ts`):
 * three separate outlined boxes (the clause, the signers with the notary
 * card, the commission details), a compact notary card (Supreme Court seal,
 * centred name block, QR, ink and the two status lines), and the ENB, eDST and
 * verification column beside the commission box. It keeps v10's header and
 * footer and has no Rule I 216 x 108 seal box.
 *
 * ## How a document gets, and keeps, a layout version
 *
 * A NEW composition takes {@link certificateLayoutVersionForClause}: v11, for
 * every act. The reference is a jurat, so v11 shares its LAYOUT with the other
 * acts and each act keeps its own template content in it (title, wording,
 * rows); a box whose content needs more height grows and moves what is under
 * it (see the growth rule in `certificate-layout-v11.ts`). The version is then
 * PINNED by the document: the
 * notary's locked certificate signature field is created on the composed
 * layout's `rects.signature`, and `certificateLayoutVersionForNotaryField`
 * reads the version back from that stored geometry at the act, trying v9, v10
 * and v11 in turn. v10's ink slot (200 x 60) and v11's (90 x 43.36) can never
 * match each other (for every act and signer count), so a document whose
 * field was created on v10 is sealed on v10 for ever, whatever the current
 * default is. v1–v10 are not edited.
 */
export const CERTIFICATE_REFERENCE_LAYOUT_VERSION = 11

/** Versions that draw the logo header themselves, and take the page frame. */
const HEADER_VERSIONS = new Set<number>([
	CERTIFICATE_PAGE_HEADER_VERSION,
	CERTIFICATE_REFERENCE_LAYOUT_VERSION,
])

export function certificatePageHasHeader(version: number): boolean {
	return HEADER_VERSIONS.has(version)
}

/**
 * The version a NEW composition of `clause` uses: v11, for every act.
 *
 * v11 is the owner's reference LAYOUT (header, three boxes, compact notary
 * card, commission/ENB/eDST, footer). Each act keeps its own template content
 * in it (title, wording, rows); only the layout is shared. `clause` is kept in
 * the signature so a caller states the act it is composing for, and so a
 * future act-specific version has a place to branch without touching callers.
 *
 * A document composed earlier is not re-laid out by this: its version is read
 * back from its stored notary field (see
 * `certificateLayoutVersionForNotaryField` in the backend).
 */
export function certificateLayoutVersionForClause(_clause: CertificateClauseKey = "JURAT"): number {
	return CERTIFICATE_REFERENCE_LAYOUT_VERSION
}

/** The version a NEW composition of `notarialLayout` uses. */
export function certificateLayoutVersionForLayout(
	notarialLayout: string | null | undefined
): number {
	return certificateLayoutVersionForClause(certificateClauseOf(notarialLayout))
}

/** The clause a layout key prints. Unknown or null reads as the jurat. */
export function certificateClauseOf(
	notarialLayout: string | null | undefined
): CertificateClauseKey {
	return hasNotarialCertificate(notarialLayout) ? NOTARIAL_LAYOUTS[notarialLayout].clause : "JURAT"
}

/** Every version {@link certificateLayout} can build. */
export const CERTIFICATE_LAYOUT_VERSIONS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] as const

/**
 * Whether this version composes a PREFILLED page rather than a pending one.
 *
 * The one predicate that distinguishes v3's composition semantics from v1/v2's
 * — see the note on v3 above. Read by the composer (draw values, not chrome),
 * by the registration-time framer (bake the frame) and by the seal path (do
 * not re-frame a page that is already framed).
 *
 * Expressed as a set rather than `version >= 3` so a future geometry-only v4
 * has to state which kind it is instead of inheriting an answer from its
 * number.
 */
const PREFILLED_VERSIONS = new Set<number>([3, 4, 5, 6, 7, 8, 9, 10, 11])

export function certificateIsPrefilled(version: number): boolean {
	return PREFILLED_VERSIONS.has(version)
}

/**
 * Versions whose geometry depends on how many affiants the document names.
 *
 * v1 through v3 reserve {@link CERTIFICATE_SIGNER_CAPACITY} rows whatever the
 * document holds, so their layout ignores the count entirely and a caller that
 * cannot supply one still gets the right answer. v4 flows the blocks below the
 * table from its real bottom, so for v4 the count is part of the geometry and a
 * wrong one puts every white-out below the table in the wrong place.
 *
 * Expressed as a set for the same reason {@link PREFILLED_VERSIONS} is: a
 * future version has to state which kind it is rather than inherit an answer
 * from being larger than some number.
 */
const SIGNER_COUNT_VERSIONS = new Set<number>([4, 5, 6, 7, 8, 9, 10, 11])

export function certificateUsesSignerCount(version: number): boolean {
	return SIGNER_COUNT_VERSIONS.has(version)
}

/**
 * The version a stored document was composed with.
 *
 * NULL means v1, and that is not a default so much as a FACT: the column was
 * added after v1 had already composed documents, so every row that predates it
 * carries v1 geometry in its bytes. Reading NULL as "the current version"
 * would paint v2's rectangles onto a v1 page — the exact orphaning the version
 * exists to prevent.
 */
export function certificateLayoutVersionOf(stored: number | null | undefined): number {
	return stored ?? 1
}

/** A document row's stamped geometry facts. */
export type StoredCertificateGeometry = {
	certificateLayoutVersion: number | null
	/**
	 * Affiants the certificate's table was drawn for.
	 *
	 * NULL for everything composed before v4, which reserved the full capacity
	 * and therefore does not care. {@link certificateLayout} falls back to the
	 * capacity, which is the same answer those versions already gave.
	 */
	certificateSignerCount?: number | null
	/**
	 * The document's notarial format. Read by v7 and v8, whose clause blocks are sized
	 * to the wording the format prints. The format cannot change once a
	 * certificate is composed (`layoutChangeRefused`), so it is as stamped as
	 * the two columns above.
	 */
	notarialLayout?: string | null
}

/**
 * The layout a STORED document was composed with.
 *
 * The one place that turns a document row into a geometry, so no caller has to
 * remember that NULL means v1, that v4 needs the signer count, or that the
 * count must come from the column rather than from the recipient rows.
 *
 * ## Why the count is a stamped column and not derived
 *
 * It could be counted from live `recipients` — the signer set on a composed
 * document is immutable, so it ought to be stable. "Ought to" is the problem.
 * The geometry decides where the act paints white rectangles onto bytes that
 * are already hashed and CAdES-sealed; if any future feature ever supersedes,
 * soft-deletes or reassigns one of those rows, every white-out below the table
 * silently moves and the symptom appears only on the sealed artifact.
 *
 * `documents.certificate_signer_count` is stamped at composition and records
 * what the BYTES contain, which is the same reason
 * `certificate_page_count` and `certificate_layout_version` are columns rather
 * than things recomputed from the file. Geometry depends on stamped facts, not
 * on mutable state.
 */
export function certificateLayoutFor(row: StoredCertificateGeometry): CertificateLayout {
	const version = certificateLayoutVersionOf(row.certificateLayoutVersion)
	return certificateLayout(
		version,
		row.certificateSignerCount ?? CERTIFICATE_SIGNER_CAPACITY,
		certificateClauseOf(row.notarialLayout)
	)
}

/**
 * Identity rows the composed certificate reserves.
 *
 * Fixed because the geometry must be: see above. Six is what the A4 page
 * holds comfortably once the sworn statement, the notary block and the
 * details column have taken their share — `certificate-layout.spec.ts`
 * asserts the whole thing fits between the frame's content bounds, so a
 * future change to any of those budgets fails there rather than by
 * overprinting the SC link box.
 *
 * A jurat with more affiants than this is refused when the signer is added,
 * naming the cap, rather than silently dropping a row from the certificate.
 */
export const CERTIFICATE_SIGNER_CAPACITY = 6

// ---------------------------------------------------------------- bounds ---

/** Left inset of certificate content. Matches `render-jurat`'s own margin. */
const LEFT = FRAME_MARGIN + 8
const RIGHT = A4_PAGE_WIDTH - FRAME_MARGIN - 8
const WIDTH = RIGHT - LEFT

/** Top of content: below the frame's logo band. */
const TOP = A4_PAGE_HEIGHT - LOGO_TOP - LOGO_HEIGHT - 16

/** Bottom of content: above the frame's seal card. */
const BOTTOM = SEAL_CARD_BOTTOM + SEAL_CARD_HEIGHT + 16

/** The SC verification-portals box sits on the bottom edge of the content. */
const SC_LINK_HEIGHT = 32
const SC_LINK_TOP = BOTTOM + SC_LINK_HEIGHT

// ------------------------------------------------------------- vertical ----

const SWORN_HEIGHT = 92
const BLOCK_GAP = 8
const TABLE_HEADER_HEIGHT = 18

/**
 * One identity row.
 *
 * Tall enough for a pending field's label over its caption, and the same
 * height once a real ID is printed in it — a row that shrank when filled
 * would move the rows under it.
 */
export const CERTIFICATE_SIGNER_ROW_HEIGHT = 30

/** The notary block: seal, name, roll lines, QR and the signature slot. */
const NOTARY_BLOCK_HEIGHT = 108

/** The details column and, beside it, the ENB / eDST / QR column. */
const DETAILS_HEIGHT = 170

// --------------------------------------------------------------- columns ---

/** Signer table columns, as fractions of the content width. */
export const CERTIFICATE_SIGNER_COLUMNS = [WIDTH * 0.32, WIDTH * 0.36, WIDTH * 0.32]

/** Inset of a pending field inside a table cell, clear of the cell rule. */
const CELL_INSET = 2.5

/** The ENB / eDST column starts here, leaving the details column the rest. */
const RIGHT_COLUMN_X = LEFT + WIDTH * 0.6
const RIGHT_COLUMN_WIDTH = RIGHT - RIGHT_COLUMN_X

const NOTARY_PAD = 8
const NOTARY_SEAL_SLOT = 46
const NOTARY_COLUMN_GAP = 8
const NOTARY_QR_SHIFT = 158
const NOTARY_QR_SIZE = 46
const NOTARY_SIGNATURE_GAP = 10

/** The notary's ink slot. Same 90x28 the legacy renderer uses. */
const SIGNATURE_WIDTH = 90
const SIGNATURE_HEIGHT = 28

/** Label column of the NOTARY DETAILS table; the rest is the value column. */
const DETAIL_LABEL_WIDTH = 118
const DETAIL_HEADER_HEIGHT = 18

/** The underlined date slot inside the sworn statement. */
const SWORN_DATE_WIDTH = 220

/** The large deep-link QR beside the eDST box. */
const VERIFY_QR_SIZE = 90

/**
 * The NOTARY DETAILS rows, in print order.
 *
 * Static chrome: the LABELS are part of the composed page, only the values
 * are pending. Shared so the template's labels and the overlay's values stay
 * in the same order — a mismatch would print the PTR number against the IBP
 * label on a sealed certificate.
 */
export const CERTIFICATE_DETAIL_LABELS = [
	"Notarial Commission No.",
	"Commission Validity",
	"PTR No.",
	"IBP Membership No.",
	"ENP's Email Address",
	"ENP's Business Address",
	"MCLE Compliance",
	"ULAS Compliance",
	"Mode of Notarization",
] as const

export type CertificateLayout = {
	version: number
	/**
	 * The Rule I §4(h) seal. v9 only.
	 *
	 * 216 × 108 pt. Absent on v1–v8, so those layouts have no rectangle to
	 * paint and their rendered bytes stay identical.
	 */
	electronicSeal?: Rect
	/**
	 * The wording the clause block was sized for. v7 and later only.
	 *
	 * Absent on v1-v6, which print the jurat sentence with its date slot at a
	 * measured offset. When present, `rects.swornDate` is the clause body the
	 * act redraws — the whole clause on v7 (`drawClauseBody`), the opening on
	 * v8, whose closing is `rects.clauseClosing`.
	 */
	clause?: CertificateClauseKey
	/** Pages the composed certificate occupies. One, by construction. */
	pageCount: number
	/** Rows the identity table reserves, filled or not. */
	signerCapacity: number
	/**
	 * Every rect the overlay may paint over, by name.
	 *
	 * ## Why the NOTARY's own details are in here
	 *
	 * It is tempting to print the notary's name, commission and PTR into the
	 * page at registration — they are known by then, at least for a document
	 * the uploader initiates. They must not be, for two independent reasons:
	 *
	 *  - the notarial snapshot is frozen at the ACT, not at upload
	 *    (`document_notarizations.notary_snapshot`, "later profile edits must
	 *    not change a sealed document"). A notary who renews their PTR between
	 *    upload and notarization would hold a certificate whose printed
	 *    details contradict the sealed record of the same act;
	 *  - a jurat can be registered UNCLAIMED, into a share pool. There is no
	 *    notary yet, and whoever claims it later is not knowable at upload.
	 *
	 * So the notary block is reserved, not filled. The page a signer sees says
	 * what will go there and who will put it there, which is the honest
	 * answer, and notarization resolves it from the frozen snapshot.
	 */
	rects: {
		/** The notary's ink. */
		signature: Rect
		/** The notary's seal image. Unknown at upload like everything else here. */
		notarySeal: Rect
		/** Their name and roll lines, beside the seal. */
		notaryIdentity: Rect
		/**
		 * The whole value column of the NOTARY DETAILS table.
		 *
		 * v1 paints this as ONE rectangle, which is why its template drew one
		 * pending box for nine values. v2 paints {@link notaryDetailRows}
		 * instead — a slim slot on each label's own baseline — and keeps this
		 * rect only as the column's extent, for a renderer that needs to know
		 * where the values live without iterating.
		 */
		notaryDetails: Rect
		/**
		 * Per-row value slots, on each commission label's baseline.
		 *
		 * EMPTY on v1, where the column is resolved as a single block. Non-empty
		 * on v2, and then it is these rects the overlay paints and not
		 * {@link notaryDetails} — see {@link certificateRects}, which is the one
		 * place that decides.
		 */
		notaryDetailRows: Rect[]
		/** `Doc - Page - Month - Year`. */
		enb: Rect
		/**
		 * The eDST header band: the status label, centred.
		 *
		 * On v1-v5 this is the whole eDST slot and the reference number is drawn
		 * inside it under the label. On v6 it is only the band above the rule,
		 * and the reference moves into {@link edstDetails} as line two of five.
		 */
		edst: Rect
		/**
		 * The five printed detail lines under the eDST rule. v6 and later.
		 *
		 * OPTIONAL, and that is the whole mechanism keeping v1-v5 byte-identical:
		 * a version that never reserved this region does not carry the rect, so
		 * the overlay has nothing to erase and the composer has nothing to draw.
		 * A required field here would mean inventing coordinates for five older
		 * layouts and then erasing them on documents that are already sealed.
		 */
		edstDetails?: Rect
		/** The underlined date inside the sworn statement, on its own line. */
		swornDate: Rect
		/**
		 * The clause's closing paragraphs, under the signer table. v8 only.
		 *
		 * Optional for the reason `edstDetails` is: no earlier version reserved
		 * this region, so it carries no rect and nothing erases or draws one.
		 * Its presence is what tells the renderers the clause is split.
		 */
		clauseClosing?: Rect
		/** `Digitally signed on …` — known only once the act has happened. */
		signedStamp: Rect
		/** `IP Geolocation: …` — captured at the act. */
		ipLocation: Rect
		/** Deep links carrying the verification code, which is chosen at the act. */
		verifyQr: Rect
		notaryQr: Rect
		/**
		 * One triple per reserved identity row.
		 *
		 * `name` is the affiant's, printed at NOTARIZATION from the frozen
		 * signers snapshot rather than at registration from the recipient list:
		 * a slot can be reassigned or renamed between upload and the act, and
		 * the certificate has to say who actually swore.
		 */
		signerRows: Array<{ name: Rect; identity: Rect; issuance: Rect }>
		/**
		 * QLegal host patch: the parties' ink slots down the left margin, top
		 * to bottom, one per reserved signer row. Only on a clause that carries
		 * them (the land acknowledgment); page space, like every rect here.
		 */
		marginSignatures?: Rect[]
	}
	/**
	 * QLegal host patch: present when the body is drawn scaled to free the left
	 * margin. `base` is the unmapped layout the renderers draw under the `cm`
	 * `[scale 0 0 scale dx dy]`; every other rect and bound is in page space.
	 */
	body?: { scale: number; dx: number; dy: number; base: CertificateLayout }
	/** Where the renderers draw non-resolvable chrome. Not overlay targets. */
	bounds: {
		left: number
		right: number
		top: number
		bottom: number
		contentWidth: number
		swornTop: number
		tableTop: number
		notaryTop: number
		detailsTop: number
		scLinkTop: number
		/**
		 * Outer frames drawn around whole groups of blocks.
		 *
		 * The reference's most visible structural feature: one container round
		 * the sworn clause and one round the signer table AND the notary card
		 * together, so the two read as a single record of who swore and before
		 * whom. v1-v4 drew every block in its own box and have none, which is
		 * why this is optional rather than part of every layout.
		 *
		 * Chrome, not overlay targets — the act never paints over a container,
		 * so they are bounds and not `rects`.
		 */
		containers?: Rect[]
		/**
		 * v11 only: how far each group sits below the reference's geometry, in
		 * pt. `top` moves everything under box A, `rows` everything under the
		 * signer table, `closing` everything under the clause's closing. The
		 * renderers read it so they never recompute what the layout decided.
		 */
		shifts?: { top: number; rows: number; closing: number }
	}
}

/**
 * The certificate's geometry. Pure, and the same every time it is called.
 *
 * Both the registration-time template and the notarization-time overlay read
 * their rectangles from here, which is the whole point: there is no path by
 * which they can disagree, because there is only one computation.
 */
export function certificateLayout(
	version: number = CERTIFICATE_LAYOUT_VERSION,
	/**
	 * Affiants the document names. Read by v4 and ignored by v1-v3.
	 *
	 * Defaulted to the capacity so a caller that has no count still gets a
	 * valid layout — the largest one, which is the safe direction: every rect
	 * stays inside the content bounds. It is NOT the right answer for a real
	 * document, which is why `certificateLayoutFor` exists and why every
	 * production path reads the stamped column instead of calling this bare.
	 */
	signerCount: number = CERTIFICATE_SIGNER_CAPACITY,
	/**
	 * The certificate wording. Read by v7, v8, v9, and v10 (non-jurat); v1-v6
	 * print the jurat sentence and ignore this.
	 */
	clause: CertificateClauseKey = "JURAT"
): CertificateLayout {
	if (version === 11) {
		const base = layoutV11(signerCount, CERTIFICATE_SIGNER_CAPACITY, clause)
		return clauseHasMarginSignatures(clause) ? withMarginSignatureStrip(base) : base
	}
	if (version === 10) return layoutV10(signerCount, clause)
	if (version === 9) return layoutV9(signerCount, clause)
	if (version === 8) return layoutV8(signerCount, clause)
	if (version === 7) return layoutV5(7, signerCount, clause)
	if (version === 1) return layoutV1()
	// v3 is v2's geometry under a different composition contract. Built by the
	// same function, so the two can never drift apart by a point: a v2 document
	// and a v3 document have their white-outs in exactly the same places, and
	// only what was drawn into them at registration differs.
	if (version === 2 || version === 3) return layoutV2(version)
	if (version === 4) return layoutV4(signerCount)
	// v6 is v5's flow with the eDST box re-measured. Built by the same function
	// so the rest of the page cannot drift between them by a point — exactly the
	// argument that makes v2 and v3 one computation.
	if (version === 5 || version === 6) return layoutV5(version, signerCount)
	throw new Error(`Unknown certificate layout version ${version}`)
}

/**
 * v1. Frozen: every document composed against it carries these boxes in its
 * bytes, and the overlay has to find them again months later.
 */
function layoutV1(): CertificateLayout {
	const version = 1
	const swornTop = TOP
	const tableTop = swornTop - SWORN_HEIGHT - BLOCK_GAP
	const rowsTop = tableTop - TABLE_HEADER_HEIGHT
	const tableBottom = rowsTop - CERTIFICATE_SIGNER_CAPACITY * CERTIFICATE_SIGNER_ROW_HEIGHT
	const notaryTop = tableBottom - BLOCK_GAP
	const notaryBottom = notaryTop - NOTARY_BLOCK_HEIGHT
	const detailsTop = notaryBottom - BLOCK_GAP

	// --- identity rows ----------------------------------------------------
	const identityX = LEFT + (CERTIFICATE_SIGNER_COLUMNS[0] ?? 0)
	const issuanceX = identityX + (CERTIFICATE_SIGNER_COLUMNS[1] ?? 0)
	const signerRows = Array.from({ length: CERTIFICATE_SIGNER_CAPACITY }, (_unused, index) => {
		const rowTop = rowsTop - index * CERTIFICATE_SIGNER_ROW_HEIGHT
		const inset = (x: number, width: number): Rect => ({
			x: x + CELL_INSET,
			y: rowTop - CERTIFICATE_SIGNER_ROW_HEIGHT + CELL_INSET,
			width: width - CELL_INSET * 2,
			height: CERTIFICATE_SIGNER_ROW_HEIGHT - CELL_INSET * 2,
		})
		return {
			name: inset(LEFT, CERTIFICATE_SIGNER_COLUMNS[0] ?? 0),
			identity: inset(identityX, CERTIFICATE_SIGNER_COLUMNS[1] ?? 0),
			issuance: inset(issuanceX, CERTIFICATE_SIGNER_COLUMNS[2] ?? 0),
		}
	})

	// --- the notary's ink slot -------------------------------------------
	// Measured from the block's own origin exactly as the legacy renderer
	// measures it, so a composed certificate and an appended one put the
	// signature in the same place on the page.
	const notaryTextX = LEFT + NOTARY_PAD + NOTARY_SEAL_SLOT + NOTARY_COLUMN_GAP
	const notaryQrX = notaryTextX + NOTARY_QR_SHIFT
	const signature: Rect = {
		x: notaryQrX + NOTARY_QR_SIZE + NOTARY_SIGNATURE_GAP,
		y: notaryBottom + 40,
		width: SIGNATURE_WIDTH,
		height: SIGNATURE_HEIGHT,
	}

	// --- the ENB / eDST column -------------------------------------------
	const enb: Rect = {
		x: RIGHT_COLUMN_X + 8,
		y: detailsTop - 50,
		width: RIGHT_COLUMN_WIDTH - 16,
		height: 20,
	}
	const edstHeight = 36
	const edst: Rect = {
		x: RIGHT_COLUMN_X,
		y: detailsTop - 64 - edstHeight,
		width: RIGHT_COLUMN_WIDTH * 0.48,
		height: edstHeight,
	}

	// --- the notary block's reserved text ---------------------------------
	const notarySeal: Rect = {
		x: LEFT + NOTARY_PAD,
		y: notaryBottom + (NOTARY_BLOCK_HEIGHT - NOTARY_SEAL_SLOT) / 2,
		width: NOTARY_SEAL_SLOT,
		height: NOTARY_SEAL_SLOT,
	}
	const notaryIdentity: Rect = {
		x: notaryTextX,
		y: notaryBottom + 34,
		width: NOTARY_QR_SHIFT - NOTARY_COLUMN_GAP,
		height: 60,
	}
	const notaryQr: Rect = {
		x: notaryQrX,
		y: notaryBottom + 16,
		width: NOTARY_QR_SIZE,
		height: NOTARY_QR_SIZE,
	}
	const metaX = signature.x
	const metaWidth = RIGHT - metaX
	const signedStamp: Rect = { x: metaX, y: notaryBottom + 23, width: metaWidth, height: 11 }
	const ipLocation: Rect = { x: metaX, y: notaryBottom + 11, width: metaWidth, height: 11 }

	// --- the details table's value column ---------------------------------
	const notaryDetails: Rect = {
		x: LEFT + DETAIL_LABEL_WIDTH,
		y: detailsTop - DETAILS_HEIGHT + 6,
		width: WIDTH * 0.56 - DETAIL_LABEL_WIDTH,
		height: DETAILS_HEIGHT - DETAIL_HEADER_HEIGHT - 6,
	}

	// --- the sworn statement's date ---------------------------------------
	// On its own centred line rather than inline in the sentence. Inline, the
	// rect would depend on where the surrounding words happened to wrap, and
	// the geometry has to be knowable without measuring text.
	const swornDate: Rect = {
		x: LEFT + (WIDTH - SWORN_DATE_WIDTH) / 2,
		y: swornTop - 60,
		width: SWORN_DATE_WIDTH,
		height: 16,
	}

	// --- the verification QR ----------------------------------------------
	const verifyQr: Rect = {
		x: RIGHT_COLUMN_X + RIGHT_COLUMN_WIDTH * 0.52,
		y: detailsTop - 82 - VERIFY_QR_SIZE,
		width: VERIFY_QR_SIZE,
		height: VERIFY_QR_SIZE,
	}

	return {
		version,
		pageCount: 1,
		signerCapacity: CERTIFICATE_SIGNER_CAPACITY,
		rects: {
			signature,
			notarySeal,
			notaryIdentity,
			notaryDetails,
			// One block, not nine slots: v1's template drew a single pending box
			// over the whole value column, so that is what the overlay erases.
			notaryDetailRows: [],
			enb,
			edst,
			swornDate,
			signedStamp,
			ipLocation,
			verifyQr,
			notaryQr,
			signerRows,
		},
		bounds: {
			left: LEFT,
			right: RIGHT,
			top: TOP,
			bottom: BOTTOM,
			contentWidth: WIDTH,
			swornTop,
			tableTop,
			notaryTop,
			detailsTop,
			scLinkTop: SC_LINK_TOP,
		},
	}
}

/**
 * Every resolvable rect, flattened — what the overlay iterates.
 *
 * The one place that decides whether the commission values are one block or
 * nine slots, so the template, the overlay and the spec cannot disagree about
 * it. A version with `notaryDetailRows` resolves the rows and NOT the column;
 * a version without resolves the column.
 */
export function certificateRects(layout: CertificateLayout): Rect[] {
	const { signerRows, notaryDetails, notaryDetailRows, ...rest } = layout.rects
	// The margin slots hold the parties' ink, merged before the act: never resolved.
	const named = Object.entries(rest).flatMap(([key, rect]) =>
		key === "marginSignatures" ? [] : [rect as Rect]
	)
	// v11 erases the whole inside of the commission box as one region and keeps
	// its rows only as the single-line slots values are drawn into.
	const wholeColumn =
		notaryDetailRows.length === 0 || layout.version === CERTIFICATE_REFERENCE_LAYOUT_VERSION
	return [
		...named,
		...(wholeColumn ? [notaryDetails] : notaryDetailRows),
		...signerRows.flatMap(row => [row.name, row.identity, row.issuance]),
	]
}

// ================================================================== v2 =====
//
// Measured against the sealed reference certificate (the Notario.PH jurat's
// page 2), then normalised onto this frame's content band. The reference uses
// two different left margins — its commission box pokes 18pt further left than
// its signer table — and v2 uses one, {@link CERTIFICATE_V2.left}, because a box that
// escapes the band it shares with the frame is a bug the reference happens to
// have shipped.
//
// Everything here is a constant. The rule from v1 is unchanged and is the
// reason v2 can exist at all: the geometry is a pure function of nothing, so
// composition and resolution reach the same rectangles without having
// communicated.

/**
 * v2's whole budget, exported because the TEMPLATE needs it too.
 *
 * The renderer draws the static chrome these rects sit in — the box borders,
 * the nine commission labels, the sworn sentence, the table headers — and it
 * has to place that chrome on the same grid the rects were derived from. Two
 * copies of "the header band is 18pt" would drift, and the symptom would be a
 * label printed half a line off its own value slot.
 */
export const CERTIFICATE_V2 = {
	left: LEFT,
	right: RIGHT,
	width: WIDTH,
	top: TOP,
	bottom: BOTTOM,

	/** Inset of content inside a bordered box. */
	pad: 8,
	/** Gap between the stacked blocks. */
	gap: 8,

	/** The sworn clause: title band, then the sentence, inline date and all. */
	swornHeight: 76,
	swornTitleDrop: 20,
	swornFirstBaselineDrop: 42,
	swornLeading: 13,
	swornSize: 11.25,
	/**
	 * Where the inline date slot starts, measured from the text's left edge.
	 *
	 * The one measured number in v2, and it has to be a constant for the same
	 * reason every other rect does: `certificateLayout` cannot embed a font.
	 * It is the width of "SUBSCRIBED AND SWORN" in Times-Bold plus " to before
	 * me through electronic means this " in Times-Roman at
	 * {@link CERTIFICATE_V2.swornSize} — 341.8pt — rounded up to leave a word space.
	 * `certificate-layout.spec.ts` measures the real lead and asserts it still
	 * fits, so a font change fails there rather than by printing the date on
	 * top of the sentence.
	 */
	swornDateOffset: 346,
	swornDateWidth: 150,
	swornDateHeight: 13,

	/** The signer table: one header rule, then thin single-line rows. */
	tableHeaderHeight: 18,
	signerRowHeight: 20,
	/** Inset of a slot inside a table cell, clear of the cell rule. */
	cellInset: 2,

	/** The notary card: seal · name block · QR on the left, ink on the right. */
	notaryCardHeight: 72,
	notarySealSize: 56,
	notaryQrSize: 55,
	notaryIdentityHeight: 40,
	signatureWidth: SIGNATURE_WIDTH,
	signatureHeight: SIGNATURE_HEIGHT,
	/** The two caption lines under the ink: "Digitally signed on …", "IP …". */
	notaryMetaHeight: 10,

	/** The commission table: a header band, then nine labelled rows. */
	detailsWidthFraction: 0.54,
	detailsHeaderHeight: 18,
	detailsRowHeight: 13.2,
	detailsLabelWidth: 92,
	detailsSlotHeight: 10.2,
	detailsBottomPad: 9.5,

	/** The right-hand column: ENB entry, eDST, verification QR. */
	rightColumnFraction: 0.57,
	enbBoxHeight: 58,
	enbSlotHeight: 20,
	/** Drop of the ENB value slot's TOP below the box top, clear of the caption. */
	enbSlotDrop: 32,
	edstHeight: 18,
	edstWidthFraction: 0.46,
	verifyQrSize: 70,
	verifyQrDrop: 76,
	verifyQrLeftFraction: 0.52,
} as const

/** The signer-table columns v2 uses, as fractions of the content width. */
export const CERTIFICATE_SIGNER_COLUMNS_V2 = [
	CERTIFICATE_V2.width * 0.34,
	CERTIFICATE_V2.width * 0.34,
	CERTIFICATE_V2.width * 0.32,
]

/**
 * v2: the compact certificate. Also v3, which is the same geometry.
 *
 * Laid out strictly top-down from {@link CERTIFICATE_V2.top}, each block's top derived
 * from the previous block's bottom and one gap, so moving a budget moves
 * everything below it coherently instead of leaving a hole or an overlap.
 *
 * `version` is stamped through rather than hard-coded, which is the whole
 * mechanism behind v3: one computation, two composition contracts. A second
 * copy of these numbers under a v3 name would be a copy that could drift, and
 * a drift of one point is a white-out that leaves a sliver of the old value
 * showing on a sealed certificate.
 */
function layoutV2(version: 2 | 3 = 2): CertificateLayout {
	const { left, right, width, top, bottom, pad, gap } = CERTIFICATE_V2

	// --- the sworn clause -------------------------------------------------
	const swornTop = top
	const swornBottom = swornTop - CERTIFICATE_V2.swornHeight
	// Line 1 carries the lead sentence and, at its end, the date. Putting the
	// slot ON the first line rather than under it is the whole point of v2's
	// sworn box: the reference reads as a sentence with a filled blank in it,
	// not as a sentence with a box parked beneath.
	const swornFirstBaseline = swornTop - CERTIFICATE_V2.swornFirstBaselineDrop
	const swornDate: Rect = {
		x: left + pad + CERTIFICATE_V2.swornDateOffset,
		y: swornFirstBaseline - 3,
		width: CERTIFICATE_V2.swornDateWidth,
		height: CERTIFICATE_V2.swornDateHeight,
	}

	// --- the signer table -------------------------------------------------
	const tableTop = swornBottom - gap
	const rowsTop = tableTop - CERTIFICATE_V2.tableHeaderHeight
	const tableBottom = rowsTop - CERTIFICATE_SIGNER_CAPACITY * CERTIFICATE_V2.signerRowHeight

	const nameX = left
	const identityX = left + (CERTIFICATE_SIGNER_COLUMNS_V2[0] ?? 0)
	const issuanceX = identityX + (CERTIFICATE_SIGNER_COLUMNS_V2[1] ?? 0)
	const signerRows = Array.from({ length: CERTIFICATE_SIGNER_CAPACITY }, (_unused, index) => {
		const rowTop = rowsTop - index * CERTIFICATE_V2.signerRowHeight
		const cell = (x: number, columnWidth: number): Rect => ({
			x: x + CERTIFICATE_V2.cellInset,
			y: rowTop - CERTIFICATE_V2.signerRowHeight + CERTIFICATE_V2.cellInset,
			width: columnWidth - CERTIFICATE_V2.cellInset * 2,
			height: CERTIFICATE_V2.signerRowHeight - CERTIFICATE_V2.cellInset * 2,
		})
		return {
			name: cell(nameX, CERTIFICATE_SIGNER_COLUMNS_V2[0] ?? 0),
			identity: cell(identityX, CERTIFICATE_SIGNER_COLUMNS_V2[1] ?? 0),
			issuance: cell(issuanceX, CERTIFICATE_SIGNER_COLUMNS_V2[2] ?? 0),
		}
	})

	// --- the notary card --------------------------------------------------
	const notaryTop = tableBottom - gap
	const notaryBottom = notaryTop - CERTIFICATE_V2.notaryCardHeight
	const notaryMiddle = left + width / 2
	const centred = (size: number) => notaryBottom + (CERTIFICATE_V2.notaryCardHeight - size) / 2

	const notarySeal: Rect = {
		x: left + pad,
		y: centred(CERTIFICATE_V2.notarySealSize),
		width: CERTIFICATE_V2.notarySealSize,
		height: CERTIFICATE_V2.notarySealSize,
	}
	const notaryQr: Rect = {
		x: notaryMiddle - pad - CERTIFICATE_V2.notaryQrSize,
		y: centred(CERTIFICATE_V2.notaryQrSize),
		width: CERTIFICATE_V2.notaryQrSize,
		height: CERTIFICATE_V2.notaryQrSize,
	}
	// The name block sits between the seal and the QR, which is what makes the
	// left half read as one unit: commission mark, who, verification mark.
	const notaryIdentityX = notarySeal.x + notarySeal.width + pad
	const notaryIdentity: Rect = {
		x: notaryIdentityX,
		y: centred(CERTIFICATE_V2.notaryIdentityHeight),
		width: notaryQr.x - pad - notaryIdentityX,
		height: CERTIFICATE_V2.notaryIdentityHeight,
	}

	const rightHalfWidth = right - notaryMiddle
	const signature: Rect = {
		x: notaryMiddle + (rightHalfWidth - CERTIFICATE_V2.signatureWidth) / 2,
		y: notaryBottom + 36,
		width: CERTIFICATE_V2.signatureWidth,
		height: CERTIFICATE_V2.signatureHeight,
	}
	const metaX = notaryMiddle + pad + 2
	const metaWidth = right - pad - metaX
	const signedStamp: Rect = {
		x: metaX,
		y: notaryBottom + 18,
		width: metaWidth,
		height: CERTIFICATE_V2.notaryMetaHeight,
	}
	const ipLocation: Rect = {
		x: metaX,
		y: notaryBottom + 6,
		width: metaWidth,
		height: CERTIFICATE_V2.notaryMetaHeight,
	}

	// --- the commission table ---------------------------------------------
	const detailsTop = notaryBottom - gap
	const detailsWidth = width * CERTIFICATE_V2.detailsWidthFraction
	const detailRowsTop = detailsTop - CERTIFICATE_V2.detailsHeaderHeight
	const detailSlotX = left + CERTIFICATE_V2.detailsLabelWidth
	const detailSlotWidth = detailsWidth - CERTIFICATE_V2.detailsLabelWidth - pad
	const notaryDetailRows = CERTIFICATE_DETAIL_LABELS.map((_label, index) => ({
		x: detailSlotX,
		y: detailRowsTop - (index + 1) * CERTIFICATE_V2.detailsRowHeight + 1.5,
		width: detailSlotWidth,
		height: CERTIFICATE_V2.detailsSlotHeight,
	}))
	const detailsBottom =
		detailRowsTop -
		CERTIFICATE_DETAIL_LABELS.length * CERTIFICATE_V2.detailsRowHeight -
		CERTIFICATE_V2.detailsBottomPad
	// Kept as the column's extent even though v2 resolves the rows: a renderer
	// that only needs "where do the values live" should not have to reduce nine
	// rectangles to find out.
	const notaryDetails: Rect = {
		x: detailSlotX,
		y: notaryDetailRows[notaryDetailRows.length - 1]?.y ?? detailsBottom,
		width: detailSlotWidth,
		height: CERTIFICATE_DETAIL_LABELS.length * CERTIFICATE_V2.detailsRowHeight,
	}

	// --- the right-hand column --------------------------------------------
	const columnX = left + width * CERTIFICATE_V2.rightColumnFraction
	const columnWidth = right - columnX
	const enb: Rect = {
		x: columnX + pad,
		y: detailsTop - CERTIFICATE_V2.enbSlotDrop - CERTIFICATE_V2.enbSlotHeight,
		width: columnWidth - pad * 2,
		height: CERTIFICATE_V2.enbSlotHeight,
	}
	const edst: Rect = {
		x: columnX,
		y: detailsTop - CERTIFICATE_V2.enbBoxHeight - gap - CERTIFICATE_V2.edstHeight,
		width: columnWidth * CERTIFICATE_V2.edstWidthFraction,
		height: CERTIFICATE_V2.edstHeight,
	}
	const verifyQr: Rect = {
		x: columnX + columnWidth * CERTIFICATE_V2.verifyQrLeftFraction,
		y: detailsTop - CERTIFICATE_V2.verifyQrDrop - CERTIFICATE_V2.verifyQrSize,
		width: CERTIFICATE_V2.verifyQrSize,
		height: CERTIFICATE_V2.verifyQrSize,
	}

	return {
		version,
		pageCount: 1,
		signerCapacity: CERTIFICATE_SIGNER_CAPACITY,
		rects: {
			signature,
			notarySeal,
			notaryIdentity,
			notaryDetails,
			notaryDetailRows,
			enb,
			edst,
			swornDate,
			signedStamp,
			ipLocation,
			verifyQr,
			notaryQr,
			signerRows,
		},
		bounds: {
			left,
			right,
			top,
			bottom,
			contentWidth: width,
			swornTop,
			tableTop,
			notaryTop,
			detailsTop,
			scLinkTop: SC_LINK_TOP,
		},
	}
}

// ================================================================== v4 =====

/**
 * v4's budget: v2's, with a real signature box and a card tall enough for it.
 *
 * Spread from {@link CERTIFICATE_V2} rather than restated, which is safe
 * precisely because v2 is FROZEN — documents carry its boxes in bytes that are
 * already hashed and sealed, so nobody may edit those numbers again. Spreading
 * therefore cannot drift, and it keeps the two overrides visible as the only
 * things v4 changes.
 */
export const CERTIFICATE_V4 = {
	...CERTIFICATE_V2,
	/**
	 * 72pt in v2/v3, which fit a 28pt-tall ink slot and two status lines.
	 * 96pt holds a 60pt one with the same two lines under it.
	 */
	notaryCardHeight: 96,
	/**
	 * The editor's default SIGNATURE size, in page points.
	 *
	 * `FIELD_TYPES` in `field-placement-canvas.tsx` gives every
	 * palette-placed signature field 200x60, and the editor divides client
	 * pixels by its page scale before storing — so its units are page points
	 * and these are 1:1 with PDF user space. v3 used 90x28 because that is what
	 * the legacy APPENDED renderer drew, which left the notary signing into a
	 * box a quarter the area of every affiant's.
	 */
	signatureWidth: 200,
	signatureHeight: 60,
	/** Baseline of the lower status line above the card floor. */
	metaBottomDrop: 6,
	/** And of the upper one. 12pt apart, as in v2. */
	metaTopDrop: 18,
	/** Ink box floor above the card floor, clear of both status lines. */
	signatureDrop: 32,
} as const

/**
 * v4: the compact certificate, sized to its contents.
 *
 * Identical to {@link layoutV2} down to the table, then everything below flows
 * from the table's real bottom instead of from the bottom of six reserved
 * rows. `signerRows` holds EXACTLY `rows` entries, which is the half that
 * matters for the overlay: a phantom seventh rect would sit on top of the
 * notary card, and the act's white-out would erase it.
 */
function layoutV4(signerCount: number): CertificateLayout {
	const version = 4
	const budget = CERTIFICATE_V4
	const { left, right, width, top, bottom, pad, gap } = budget

	// At least one row, never more than the page can hold. A document with no
	// affiants still draws a one-row table rather than collapsing the block —
	// the contract refuses such an upload, and a layout that returned an empty
	// `signerRows` would make `signerCapacity` zero and the overlay draw
	// nothing at all.
	const rows = Math.min(Math.max(1, Math.trunc(signerCount)), CERTIFICATE_SIGNER_CAPACITY)

	// --- the sworn clause (v2, unchanged) ---------------------------------
	const swornTop = top
	const swornBottom = swornTop - budget.swornHeight
	const swornFirstBaseline = swornTop - budget.swornFirstBaselineDrop
	const swornDate: Rect = {
		x: left + pad + budget.swornDateOffset,
		y: swornFirstBaseline - 3,
		width: budget.swornDateWidth,
		height: budget.swornDateHeight,
	}

	// --- the signer table, sized to its rows ------------------------------
	const tableTop = swornBottom - gap
	const rowsTop = tableTop - budget.tableHeaderHeight
	const tableBottom = rowsTop - rows * budget.signerRowHeight

	const identityX = left + (CERTIFICATE_SIGNER_COLUMNS_V2[0] ?? 0)
	const issuanceX = identityX + (CERTIFICATE_SIGNER_COLUMNS_V2[1] ?? 0)
	const signerRows = Array.from({ length: rows }, (_unused, index) => {
		const rowTop = rowsTop - index * budget.signerRowHeight
		const cell = (x: number, columnWidth: number): Rect => ({
			x: x + budget.cellInset,
			y: rowTop - budget.signerRowHeight + budget.cellInset,
			width: columnWidth - budget.cellInset * 2,
			height: budget.signerRowHeight - budget.cellInset * 2,
		})
		return {
			name: cell(left, CERTIFICATE_SIGNER_COLUMNS_V2[0] ?? 0),
			identity: cell(identityX, CERTIFICATE_SIGNER_COLUMNS_V2[1] ?? 0),
			issuance: cell(issuanceX, CERTIFICATE_SIGNER_COLUMNS_V2[2] ?? 0),
		}
	})

	// --- the notary card, flowing from the table --------------------------
	const notaryTop = tableBottom - gap
	const notaryBottom = notaryTop - budget.notaryCardHeight
	const notaryMiddle = left + width / 2
	const centred = (size: number) => notaryBottom + (budget.notaryCardHeight - size) / 2

	const notarySeal: Rect = {
		x: left + pad,
		y: centred(budget.notarySealSize),
		width: budget.notarySealSize,
		height: budget.notarySealSize,
	}
	const notaryQr: Rect = {
		x: notaryMiddle - pad - budget.notaryQrSize,
		y: centred(budget.notaryQrSize),
		width: budget.notaryQrSize,
		height: budget.notaryQrSize,
	}
	const notaryIdentityX = notarySeal.x + notarySeal.width + pad
	const notaryIdentity: Rect = {
		x: notaryIdentityX,
		y: centred(budget.notaryIdentityHeight),
		width: notaryQr.x - pad - notaryIdentityX,
		height: budget.notaryIdentityHeight,
	}

	// The ink box, and the two status lines beneath it — the reference card's
	// arrangement, which v2 could not have because its box was 28pt tall.
	const rightHalfWidth = right - notaryMiddle
	const signature: Rect = {
		x: notaryMiddle + (rightHalfWidth - budget.signatureWidth) / 2,
		y: notaryBottom + budget.signatureDrop,
		width: budget.signatureWidth,
		height: budget.signatureHeight,
	}
	const metaX = notaryMiddle + pad + 2
	const metaWidth = right - pad - metaX
	const signedStamp: Rect = {
		x: metaX,
		y: notaryBottom + budget.metaTopDrop,
		width: metaWidth,
		height: budget.notaryMetaHeight,
	}
	const ipLocation: Rect = {
		x: metaX,
		y: notaryBottom + budget.metaBottomDrop,
		width: metaWidth,
		height: budget.notaryMetaHeight,
	}

	// --- the commission table and the right column (v2, re-anchored) ------
	const detailsTop = notaryBottom - gap
	const detailsWidth = width * budget.detailsWidthFraction
	const detailRowsTop = detailsTop - budget.detailsHeaderHeight
	const detailSlotX = left + budget.detailsLabelWidth
	const detailSlotWidth = detailsWidth - budget.detailsLabelWidth - pad
	const notaryDetailRows = CERTIFICATE_DETAIL_LABELS.map((_label, index) => ({
		x: detailSlotX,
		y: detailRowsTop - (index + 1) * budget.detailsRowHeight + 1.5,
		width: detailSlotWidth,
		height: budget.detailsSlotHeight,
	}))
	const detailsBottom =
		detailRowsTop -
		CERTIFICATE_DETAIL_LABELS.length * budget.detailsRowHeight -
		budget.detailsBottomPad
	const notaryDetails: Rect = {
		x: detailSlotX,
		y: notaryDetailRows[notaryDetailRows.length - 1]?.y ?? detailsBottom,
		width: detailSlotWidth,
		height: CERTIFICATE_DETAIL_LABELS.length * budget.detailsRowHeight,
	}

	const columnX = left + width * budget.rightColumnFraction
	const columnWidth = right - columnX
	const enb: Rect = {
		x: columnX + pad,
		y: detailsTop - budget.enbSlotDrop - budget.enbSlotHeight,
		width: columnWidth - pad * 2,
		height: budget.enbSlotHeight,
	}
	const edst: Rect = {
		x: columnX,
		y: detailsTop - budget.enbBoxHeight - gap - budget.edstHeight,
		width: columnWidth * budget.edstWidthFraction,
		height: budget.edstHeight,
	}
	const verifyQr: Rect = {
		x: columnX + columnWidth * budget.verifyQrLeftFraction,
		y: detailsTop - budget.verifyQrDrop - budget.verifyQrSize,
		width: budget.verifyQrSize,
		height: budget.verifyQrSize,
	}

	return {
		version,
		pageCount: 1,
		// The table's real size. `resolvedCertificateValues` builds exactly this
		// many rows from the snapshot, and `certificateRects` erases exactly
		// this many — there is no reserved remainder to white out.
		signerCapacity: rows,
		rects: {
			signature,
			notarySeal,
			notaryIdentity,
			notaryDetails,
			notaryDetailRows,
			enb,
			edst,
			swornDate,
			signedStamp,
			ipLocation,
			verifyQr,
			notaryQr,
			signerRows,
		},
		bounds: {
			left,
			right,
			top,
			bottom,
			contentWidth: width,
			swornTop,
			tableTop,
			notaryTop,
			detailsTop,
			scLinkTop: SC_LINK_TOP,
		},
	}
}

// ================================================================== v5 =====

/**
 * How one block of text is set: typeface, weight, size, alignment.
 *
 * Extracted into data because the alternative had already failed. Until v5
 * every size and font was a literal at its draw site — spread across the
 * template renderer, the overlay's two value painters and the frame's card —
 * which is how the same block came to be drawn in Helvetica at registration
 * and Helvetica at the act while the reference used Times at both. A table
 * makes "composed equals sealed" checkable by reading one object, and makes a
 * measured correction a one-line change instead of a hunt.
 */
export type BlockStyle = {
	/** Times when true, Helvetica when false. */
	serif: boolean
	bold: boolean
	size: number
	align: "left" | "center"
}

export type CertificateStyle = {
	juratTitle: BlockStyle
	swornLead: BlockStyle
	swornBody: BlockStyle
	swornDate: BlockStyle
	tableHeader: BlockStyle
	signerCell: BlockStyle
	notaryName: BlockStyle
	notaryLine: BlockStyle
	metaLine: BlockStyle
	detailLabel: BlockStyle
	detailValue: BlockStyle
	enbHeading: BlockStyle
	enbCaption: BlockStyle
	enbValue: BlockStyle
	edst: BlockStyle
	edstReference: BlockStyle
	/**
	 * One of the five lines in the eDST detail block. v6 and later.
	 *
	 * Carried by every style record — including {@link LEGACY_STYLE}, which
	 * never draws it — because a `CertificateStyle` with an optional member
	 * would make every read site decide what to do about its absence. v1-v5 have
	 * no `edstDetails` rect, so nothing ever consults theirs.
	 */
	edstDetail: BlockStyle
	/** Leading between two detail lines. Tight: five lines in 34pt. */
	edstDetailLeading: number
	verifyLabel: BlockStyle
	scLabel: BlockStyle
	scUrl: BlockStyle
	/** Weight of a cell rule or a box border. */
	ruleWidth: number
	/** Weight of the outer containers, and of the SC footer box. */
	containerWidth: number
	/** Whether the commission table carries a "NOTARY DETAILS" header band. */
	detailsHeaderBand: boolean
}

/**
 * v1-v4's styling, captured exactly as those renderers hard-coded it.
 *
 * Not a design — a RECORD. Every number here was read back out of the code
 * paths v3/v4 take, so routing them through the table leaves their output
 * byte-identical. Documents composed against those versions carry their boxes
 * in bytes that are already hashed and CAdES-sealed, and they have to keep
 * resolving against exactly what sealed them.
 */
const LEGACY_STYLE: CertificateStyle = {
	juratTitle: { serif: true, bold: true, size: 13, align: "center" },
	swornLead: { serif: true, bold: true, size: 11.25, align: "left" },
	swornBody: { serif: true, bold: false, size: 11.25, align: "left" },
	swornDate: { serif: false, bold: true, size: 10, align: "center" },
	tableHeader: { serif: false, bold: true, size: 6.5, align: "left" },
	signerCell: { serif: false, bold: false, size: 8, align: "left" },
	notaryName: { serif: false, bold: true, size: 9, align: "left" },
	notaryLine: { serif: false, bold: false, size: 8, align: "left" },
	metaLine: { serif: false, bold: false, size: 6.5, align: "left" },
	detailLabel: { serif: false, bold: false, size: 6.5, align: "left" },
	detailValue: { serif: false, bold: false, size: 7, align: "left" },
	enbHeading: { serif: false, bold: true, size: 8, align: "left" },
	enbCaption: { serif: false, bold: false, size: 6.5, align: "left" },
	enbValue: { serif: false, bold: true, size: 12, align: "center" },
	edst: { serif: false, bold: true, size: 9, align: "left" },
	edstReference: { serif: false, bold: false, size: 7, align: "left" },
	// Never drawn on v1-v4: those layouts have no `edstDetails` rect. Present
	// so `CertificateStyle` has no optional members — see its own note.
	edstDetail: { serif: false, bold: true, size: 6.5, align: "left" },
	edstDetailLeading: 6.8,
	verifyLabel: { serif: false, bold: false, size: 6.5, align: "left" },
	scLabel: { serif: false, bold: false, size: 6.5, align: "left" },
	scUrl: { serif: false, bold: false, size: 5.5, align: "left" },
	ruleWidth: 0.4,
	containerWidth: 0.7,
	detailsHeaderBand: true,
}

/**
 * v5's styling: the reference's own, measured.
 *
 * Every size and typeface below came out of `measurePdfLines` over page 2 of
 * `affidavit of loss unencrypted.pdf`. The odd-looking numbers are the
 * measurements rather than roundings of them — 12.84 for the ENB entry and
 * 8.03 for the signer cell are what LibreOffice's text matrices work out to,
 * and rounding them to 13 and 8 is precisely the kind of drift this table
 * exists to stop.
 *
 * Times throughout, except four small captions the reference sets in
 * Helvetica: the ENB's "Doc No. · Page No. …" line, the "ENP Document
 * Verification" label, and the two SC footer lines.
 */
const REFERENCE_STYLE: CertificateStyle = {
	juratTitle: { serif: true, bold: true, size: 12.75, align: "center" },
	swornLead: { serif: true, bold: true, size: 11.25, align: "left" },
	swornBody: { serif: true, bold: false, size: 11.25, align: "left" },
	swornDate: { serif: true, bold: true, size: 11.25, align: "center" },
	tableHeader: { serif: true, bold: true, size: 7.5, align: "center" },
	signerCell: { serif: true, bold: false, size: 8, align: "left" },
	notaryName: { serif: true, bold: true, size: 6.75, align: "center" },
	notaryLine: { serif: true, bold: false, size: 6.75, align: "center" },
	// Centred like the reference card: the signed-on and geolocation lines sit
	// under the ink as a centred caption pair, not as left-anchored form rows.
	metaLine: { serif: true, bold: false, size: 8, align: "center" },
	detailLabel: { serif: true, bold: false, size: 7.5, align: "left" },
	detailValue: { serif: true, bold: false, size: 7.5, align: "left" },
	enbHeading: { serif: true, bold: true, size: 9, align: "center" },
	enbCaption: { serif: false, bold: false, size: 6.75, align: "center" },
	enbValue: { serif: true, bold: true, size: 12.84, align: "center" },
	edst: { serif: true, bold: true, size: 9, align: "center" },
	edstReference: { serif: true, bold: false, size: 7, align: "center" },
	/**
	 * The detail lines: BOLD, small, left, tight — as the product specifies them.
	 *
	 * Times rather than Helvetica because the eDST box is one box and its header
	 * is the Times-Bold 9 the reference measures at; setting the lines beneath it
	 * in a second family would make the box the only place on the page where two
	 * typefaces meet inside one border, for no reason the design states.
	 *
	 * 6.5pt at 6.6pt leading puts five lines in 33.9pt — a 1pt top pad, the
	 * first line's 6.5, and four 6.6pt steps — against the 34.8pt the reference
	 * leaves under its rule. The block fills its area with 0.9pt to spare and
	 * without touching the box's bottom border.
	 */
	edstDetail: { serif: true, bold: true, size: 6.5, align: "left" },
	edstDetailLeading: 6.6,
	verifyLabel: { serif: false, bold: true, size: 6.75, align: "center" },
	scLabel: { serif: false, bold: false, size: 5.5, align: "center" },
	scUrl: { serif: false, bold: false, size: 5.5, align: "center" },
	// LibreOffice draws its rules as 0.8pt filled strips rather than strokes;
	// a 0.8pt stroke is the same ink.
	ruleWidth: 0.8,
	containerWidth: 0.8,
	// The reference has no header band over the commission rows — the box's
	// own frame is the whole chrome.
	detailsHeaderBand: false,
}

/** The style a version is drawn with. */
export function certificateStyle(version: number): CertificateStyle {
	return version >= 5 ? REFERENCE_STYLE : LEGACY_STYLE
}

/**
 * v5's budget. v4's, with the room the reference's smaller type frees.
 *
 * The notary card keeps v4's 96pt because the ink slot is still 200x60 — a
 * product decision taken before the measurement and deliberately not
 * revisited by it, even though the reference's own card is 64pt with a much
 * smaller ink area.
 */
export const CERTIFICATE_V5 = {
	...CERTIFICATE_V4,
	/** Reference: 24.1pt header, 23.6pt body rows. */
	tableHeaderHeight: 24,
	signerRowHeight: 23.5,
	/** Nine rows at the reference's 13.2pt pitch, with no header band. */
	detailsHeaderHeight: 0,
	detailsRowHeight: 13.2,
	/** Wider label column: 7.5pt Times labels are longer than 6.5pt Helvetica. */
	detailsLabelWidth: 104,
	detailsSlotHeight: 10.2,
	detailsBottomPad: 10,
	/** The gap between a container's edge and the blocks inside it. */
	containerPad: 10,
	/** The eDST's own two stacked boxes, as the reference draws them. */
	edstHeight: 20,
	edstSecondBoxHeight: 26,
	/** Reference seal and QR are both ~46pt inside a 64pt card. */
	notarySealSize: 48,
	notaryQrSize: 46,
	notaryIdentityHeight: 36,
} as const

/**
 * v6's budget. v5's, with the eDST box as the reference actually draws it.
 *
 * A spread of {@link CERTIFICATE_V5} with two overrides, for the same reason
 * `CERTIFICATE_V4` is a spread of `CERTIFICATE_V2`: v5 is frozen, so nobody may
 * edit those numbers again, the spread therefore cannot drift, and the
 * overrides stay visible as the only things v6 changes.
 */
export const CERTIFICATE_V6 = {
	...CERTIFICATE_V5,
	/**
	 * The header band above the rule. Reference: a 0.75pt rule 21.09pt below
	 * the box top, so the band is 21.09pt including that top border.
	 */
	edstHeight: 21.1,
	/**
	 * The detail area below the rule. Reference: 34.77pt.
	 *
	 * v5 guessed 26pt and drew it as a SECOND box; the reference draws one box
	 * with one rule across it, which is why v6 carries this as a rect under the
	 * same border rather than as another container.
	 */
	edstDetailsHeight: 34.8,
	/**
	 * The rule between the header band and the detail area. Reference: 0.75pt.
	 *
	 * Here rather than only in `CERTIFICATE_STYLE` because it is GEOMETRY as
	 * well as ink: the header rect ends at the rule's top and the detail rect
	 * begins at its bottom, which is what lets the act erase both regions
	 * without erasing the rule between them. A rule straddling either boundary
	 * would be half-erased at the act and come back at half weight — the kind of
	 * defect only the sealed artifact shows.
	 *
	 * 0.8 and not 0.75 for the reason `REFERENCE_STYLE.ruleWidth` gives:
	 * LibreOffice draws its rules as 0.75pt filled strips and a 0.8pt stroke is
	 * the same ink. One number, so the two cannot disagree.
	 */
	edstRuleWidth: 0.8,
} as const

/**
 * v7's budget: v6 with a clause block sized to the act's wording.
 *
 * Every act other than the jurat composes at v7. The jurat stays on v6 so its
 * pages remain byte-identical to every jurat already sealed.
 *
 * The clause body is set smaller than the jurat's 11.25pt sentence because an
 * acknowledgment runs to three paragraphs, and a 10pt body on 12pt leading is
 * what lets the longest of them sit above a full six-row table without pushing
 * the commission block into the SC footer — `certificate-layout.spec.ts`
 * asserts that fit for every clause.
 */
export const CERTIFICATE_V7 = {
	...CERTIFICATE_V6,
	clauseSize: 10,
	clauseLeading: 12,
	/** Title baseline stays at v2's 20pt; the body starts closer under it. */
	clauseFirstBaselineDrop: 36,
	clauseParagraphGap: 3,
	clauseBottomPad: 6,
} as const

/**
 * Lines each clause is RESERVED, at {@link CERTIFICATE_V7}'s size and width.
 *
 * Measured with deliberately long facts — "23rd day of September, 2026",
 * seventy-seven pages and parcels — so a real document wraps to no more than
 * this. The renderer still shrinks the type if a freak value ever needs more,
 * so the reservation is a layout decision and never a clipping one.
 */
export const CERTIFICATE_CLAUSE_LINES = {
	JURAT: 3,
	ACKNOWLEDGMENT: 7,
	ACKNOWLEDGMENT_LAND: 8,
	OATH_AFFIRMATION: 4,
	SIGNATURE_WITNESSING: 4,
	COPY_CERTIFICATION: 4,
} as const satisfies Record<CertificateClauseKey, number>

/** Paragraphs per clause; each break adds {@link CERTIFICATE_V7.clauseParagraphGap}. */
const CERTIFICATE_CLAUSE_PARAGRAPHS = {
	JURAT: 1,
	ACKNOWLEDGMENT: 3,
	ACKNOWLEDGMENT_LAND: 3,
	OATH_AFFIRMATION: 1,
	SIGNATURE_WITNESSING: 2,
	COPY_CERTIFICATION: 1,
} as const satisfies Record<CertificateClauseKey, number>

/** Height of v7's clause block: title, reserved lines, paragraph gaps, pad. */
export function clauseHeight(clause: CertificateClauseKey): number {
	const v = CERTIFICATE_V7
	return (
		v.clauseFirstBaselineDrop +
		(CERTIFICATE_CLAUSE_LINES[clause] - 1) * v.clauseLeading +
		(CERTIFICATE_CLAUSE_PARAGRAPHS[clause] - 1) * v.clauseParagraphGap +
		v.clauseBottomPad
	)
}

/**
 * v5, v6 and v7: v4's flow, re-measured, inside the reference's two containers.
 *
 * `bounds` gains the two container rectangles. They are CHROME, not overlay
 * targets, which is why they live there and not in `rects`: the act never
 * paints over a container, and a rect the overlay owned would have to be
 * erased and redrawn for no reason.
 *
 * ## Why one function builds both
 *
 * The same reason `layoutV2(version)` builds v2 and v3. v6 differs from v5 in
 * the eDST block and nowhere else, and a second copy of v5's two hundred
 * numbers under a v6 name would be a copy that can drift — a drift of one point
 * is a white-out that leaves a sliver of a sealed value showing.
 * `certificate-layout.spec.ts` asserts the two layouts are equal everywhere
 * except the eDST rects and the version field, so the claim is checked rather
 * than asserted.
 */
function layoutV5(
	version: 5 | 6 | 7,
	signerCount: number,
	clause: CertificateClauseKey = "JURAT"
): CertificateLayout {
	const budget = version === 5 ? CERTIFICATE_V5 : CERTIFICATE_V6
	const { left, right, width, top, bottom, pad, gap } = budget
	const rows = Math.min(Math.max(1, Math.trunc(signerCount)), CERTIFICATE_SIGNER_CAPACITY)
	const cp = budget.containerPad

	// --- container A: the sworn clause ------------------------------------
	const swornTop = top - cp
	const swornBottom = swornTop - (version === 7 ? clauseHeight(clause) : budget.swornHeight)
	const containerATop = top
	const containerABottom = swornBottom - cp

	const swornFirstBaseline = swornTop - budget.swornFirstBaselineDrop
	// v7 resolves the WHOLE clause body at the act — its blanks move with the
	// wording, so there is no single date slot to measure — and this rect is
	// that body: below the title, down to the container's inner floor.
	const swornDate: Rect =
		version === 7
			? {
					x: left + pad,
					y: swornBottom + 2,
					width: width - pad * 2,
					height:
						swornTop -
						CERTIFICATE_V7.clauseFirstBaselineDrop +
						CERTIFICATE_V7.clauseSize -
						(swornBottom + 2),
				}
			: {
					x: left + pad + budget.swornDateOffset,
					y: swornFirstBaseline - 3,
					width: budget.swornDateWidth,
					height: budget.swornDateHeight,
				}

	// --- container B: the signer table AND the notary card, as one box ----
	//
	// The reference's single most visible structural feature, and the one we
	// had wrong: it frames the two together, so they read as one record of who
	// swore and before whom. We drew them as two unrelated boxes.
	const containerBTop = containerABottom - gap * 2
	const tableTop = containerBTop - cp
	const { signerRows, tableBottom } = signerTableV5(budget, tableTop, rows)

	const notaryTop = tableBottom - gap
	const card = notaryCardV5(budget, notaryTop)
	const containerBBottom = card.notaryBottom - cp

	// --- the commission table and the right-hand column -------------------
	const detailsTop = containerBBottom - gap * 2
	const lower = lowerBlocksV5(budget, detailsTop, version >= 6)

	return {
		version,
		pageCount: 1,
		signerCapacity: rows,
		...(version === 7 ? { clause } : {}),
		rects: {
			signature: card.signature,
			notarySeal: card.notarySeal,
			notaryIdentity: card.notaryIdentity,
			notaryDetails: lower.notaryDetails,
			notaryDetailRows: lower.notaryDetailRows,
			enb: lower.enb,
			edst: lower.edst,
			...(lower.edstDetails ? { edstDetails: lower.edstDetails } : {}),
			swornDate,
			signedStamp: card.signedStamp,
			ipLocation: card.ipLocation,
			verifyQr: lower.verifyQr,
			notaryQr: card.notaryQr,
			signerRows,
		},
		bounds: {
			left,
			right,
			top,
			bottom,
			contentWidth: width,
			swornTop,
			tableTop,
			notaryTop,
			detailsTop,
			scLinkTop: SC_LINK_TOP,
			containers: [
				{ x: left, y: containerABottom, width, height: containerATop - containerABottom },
				{ x: left, y: containerBBottom, width, height: containerBTop - containerBBottom },
			],
		},
	}
}

/** Every budget the v5 flow is built from. */
type V5Budget =
	| typeof CERTIFICATE_V5
	| typeof CERTIFICATE_V6
	| typeof CERTIFICATE_V7
	| typeof CERTIFICATE_V8

/**
 * The v5 signer table, header at `tableTop`, sized to its rows.
 *
 * Shared by v5-v8 so the table cannot drift between versions by a point. Pure
 * extraction: `certificate-layout.spec.ts` pins v5-v7 to their own numbers.
 */
function signerTableV5(budget: V5Budget, tableTop: number, rows: number) {
	const { left } = budget
	const rowsTop = tableTop - budget.tableHeaderHeight
	const tableBottom = rowsTop - rows * budget.signerRowHeight

	const identityX = left + (CERTIFICATE_SIGNER_COLUMNS_V2[0] ?? 0)
	const issuanceX = identityX + (CERTIFICATE_SIGNER_COLUMNS_V2[1] ?? 0)
	const signerRows = Array.from({ length: rows }, (_unused, index) => {
		const rowTop = rowsTop - index * budget.signerRowHeight
		const cell = (x: number, columnWidth: number): Rect => ({
			x: x + budget.cellInset,
			y: rowTop - budget.signerRowHeight + budget.cellInset,
			width: columnWidth - budget.cellInset * 2,
			height: budget.signerRowHeight - budget.cellInset * 2,
		})
		return {
			name: cell(left, CERTIFICATE_SIGNER_COLUMNS_V2[0] ?? 0),
			identity: cell(identityX, CERTIFICATE_SIGNER_COLUMNS_V2[1] ?? 0),
			issuance: cell(issuanceX, CERTIFICATE_SIGNER_COLUMNS_V2[2] ?? 0),
		}
	})
	return { signerRows, tableBottom }
}

/** The v5 notary card, its top edge at `notaryTop`. Shared by v5-v8. */
function notaryCardV5(budget: V5Budget, notaryTop: number) {
	const { left, right, width, pad } = budget
	const notaryBottom = notaryTop - budget.notaryCardHeight
	const notaryMiddle = left + width / 2
	const centred = (size: number) => notaryBottom + (budget.notaryCardHeight - size) / 2

	const notarySeal: Rect = {
		x: left + pad + 4,
		y: centred(budget.notarySealSize),
		width: budget.notarySealSize,
		height: budget.notarySealSize,
	}
	const notaryQr: Rect = {
		x: notaryMiddle - pad - budget.notaryQrSize,
		y: centred(budget.notaryQrSize),
		width: budget.notaryQrSize,
		height: budget.notaryQrSize,
	}
	// The name block sits between them with real clearance on both sides —
	// the v4 bug the user saw was a block that started at the seal's edge and
	// ran under the QR, because it was set 2pt larger and left-aligned.
	const notaryIdentityX = notarySeal.x + notarySeal.width + pad
	const notaryIdentity: Rect = {
		x: notaryIdentityX,
		y: centred(budget.notaryIdentityHeight),
		width: Math.max(40, notaryQr.x - pad - notaryIdentityX),
		height: budget.notaryIdentityHeight,
	}

	const rightHalfWidth = right - notaryMiddle
	const signature: Rect = {
		x: notaryMiddle + (rightHalfWidth - budget.signatureWidth) / 2,
		y: notaryBottom + budget.signatureDrop,
		width: budget.signatureWidth,
		height: budget.signatureHeight,
	}
	const metaX = notaryMiddle + pad + 2
	const metaWidth = right - pad - metaX
	const signedStamp: Rect = {
		x: metaX,
		y: notaryBottom + budget.metaTopDrop,
		width: metaWidth,
		height: budget.notaryMetaHeight,
	}
	const ipLocation: Rect = {
		x: metaX,
		y: notaryBottom + budget.metaBottomDrop,
		width: metaWidth,
		height: budget.notaryMetaHeight,
	}
	return { notaryBottom, notarySeal, notaryQr, notaryIdentity, signature, signedStamp, ipLocation }
}

/**
 * The commission table (no header band) and the ENB / eDST / QR column,
 * their tops at `detailsTop`. Shared by v5-v8.
 */
function lowerBlocksV5(budget: V5Budget, detailsTop: number, withEdstDetails: boolean) {
	const { left, right, width, pad, gap } = budget
	const cp = budget.containerPad

	const detailsWidth = width * budget.detailsWidthFraction
	const detailRowsTop = detailsTop - budget.detailsHeaderHeight - cp / 2
	const detailSlotX = left + budget.detailsLabelWidth
	const detailSlotWidth = detailsWidth - budget.detailsLabelWidth - pad
	const notaryDetailRows = CERTIFICATE_DETAIL_LABELS.map((_label, index) => ({
		x: detailSlotX,
		y: detailRowsTop - (index + 1) * budget.detailsRowHeight + 1.5,
		width: detailSlotWidth,
		height: budget.detailsSlotHeight,
	}))
	const detailsBottom =
		detailRowsTop -
		CERTIFICATE_DETAIL_LABELS.length * budget.detailsRowHeight -
		budget.detailsBottomPad
	const notaryDetails: Rect = {
		x: detailSlotX,
		y: notaryDetailRows[notaryDetailRows.length - 1]?.y ?? detailsBottom,
		width: detailSlotWidth,
		height: CERTIFICATE_DETAIL_LABELS.length * budget.detailsRowHeight,
	}

	// --- the right-hand column --------------------------------------------
	const columnX = left + width * budget.rightColumnFraction
	const columnWidth = right - columnX
	const enb: Rect = {
		x: columnX + pad,
		y: detailsTop - budget.enbSlotDrop - budget.enbSlotHeight,
		width: columnWidth - pad * 2,
		height: budget.enbSlotHeight,
	}
	// The header band. Its TOP is where v5 put it — the ENB box above anchors
	// it — so v6's extra 1.1pt and its detail area both grow downward, into
	// space the column had spare.
	const edst: Rect = {
		x: columnX,
		y: detailsTop - budget.enbBoxHeight - gap * 3 - budget.edstHeight,
		width: columnWidth * budget.edstWidthFraction,
		height: budget.edstHeight,
	}
	// v6 and later. v1-v5 reserve nothing here, so they carry no rect and
	// neither the composer nor the overlay has anything to do about one — see
	// the note on `rects.edstDetails`.
	//
	// Offset below the header band by the RULE's full width, so the three
	// regions tile without overlapping: the header rect ends at the rule's top
	// edge, the rule occupies the gap, and this begins at the rule's bottom
	// edge. The act erases the first and the third; the rule it draws between
	// them is the one piece of chrome inside the box that has to survive.
	const edstDetails: Rect | null = withEdstDetails
		? {
				x: edst.x,
				y: edst.y - CERTIFICATE_V6.edstRuleWidth - CERTIFICATE_V6.edstDetailsHeight,
				width: edst.width,
				height: CERTIFICATE_V6.edstDetailsHeight,
			}
		: null
	const verifyQr: Rect = {
		x: columnX + columnWidth * budget.verifyQrLeftFraction,
		y: detailsTop - budget.verifyQrDrop - budget.verifyQrSize,
		width: budget.verifyQrSize,
		height: budget.verifyQrSize,
	}
	return { notaryDetailRows, notaryDetails, enb, edst, edstDetails, verifyQr }
}

// ================================================================== v8 =====

/**
 * v8's budget: v7's type and the reference's style, laid out as ONE box.
 *
 * Every act other than the jurat composes at v8. v7 put the act's whole clause
 * in a box of its own ABOVE the signer table, which reads wrong for an
 * acknowledgment: "They are known to me to be the same persons…" and the
 * notary's "IN WITNESS" attestation came before the persons were named. v8
 * frames the certificate as one record, top to bottom:
 *
 *   title · opening paragraph · signer table · closing paragraph(s) · notary card
 *
 * with the commission table, ENB entry, eDST and verification QR below the box
 * exactly as v6 draws them. The wording comes from `certificateClauseSections`,
 * which splits each act's clause around the table.
 *
 * The clause type is v7's (10pt Times on 12pt leading), so the act's wording is
 * set the same size it was; only where it sits changes.
 */
export const CERTIFICATE_V8 = {
	...CERTIFICATE_V7,
	/** Between a clause section and the table or notary card beside it. */
	sectionGap: 8,
	/**
	 * Below a section's last baseline, inside its erased rect.
	 *
	 * Room for descenders and for the 1.6pt underline under a filled blank, so
	 * the act's white-out covers the whole of the composed section.
	 */
	sectionDescent: 3,
} as const

/**
 * Lines each clause section RESERVES at {@link CERTIFICATE_V8}'s size and width.
 *
 * Measured with the same deliberately long facts as
 * {@link CERTIFICATE_CLAUSE_LINES} ("23rd day of September, 2026", seventy-seven
 * pages and parcels); `certificate-clauses.spec.ts` sets every section at full
 * size inside its rect, so a wording change that needs another line fails
 * there. The renderer still shrinks the type if a freak value needs more.
 *
 * The jurat is never composed at v8; its entry exists so the table is total.
 */
export const CERTIFICATE_CLAUSE_SECTION_LINES = {
	JURAT: { opening: 3, closing: 0 },
	ACKNOWLEDGMENT: { opening: 3, closing: 5 },
	ACKNOWLEDGMENT_LAND: { opening: 3, closing: 6 },
	OATH_AFFIRMATION: { opening: 3, closing: 5 },
	SIGNATURE_WITNESSING: { opening: 3, closing: 5 },
	COPY_CERTIFICATION: { opening: 4, closing: 2 },
} as const satisfies Record<CertificateClauseKey, { opening: number; closing: number }>

/** Height of one v8 clause section's rect: its reserved lines, gaps and descent. */
export function clauseSectionHeight(
	clause: CertificateClauseKey,
	section: "opening" | "closing"
): number {
	const v = CERTIFICATE_V8
	const lines = CERTIFICATE_CLAUSE_SECTION_LINES[clause][section]
	if (lines === 0) return 0
	const paragraphs = certificateClauseSections(clause, { date: "", totalPages: 2, parcels: 1 })[
		section
	].length
	return (
		v.clauseSize +
		(lines - 1) * v.clauseLeading +
		Math.max(0, paragraphs - 1) * v.clauseParagraphGap +
		v.sectionDescent
	)
}

/**
 * v8: every act other than the jurat, as one framed certificate.
 *
 * The signer table, notary card and everything below the box are v5's own
 * blocks, built by the same helpers — only the order inside the box and the
 * number of boxes differ. The opening body is `rects.swornDate`, as on v7, and
 * the closing body is `rects.clauseClosing`; the act erases and redraws both,
 * because both carry the act's date.
 */
function layoutV8(signerCount: number, clause: CertificateClauseKey): CertificateLayout {
	const version = 8
	const budget = CERTIFICATE_V8
	const { left, right, width, top, bottom, pad, gap } = budget
	const rows = Math.min(Math.max(1, Math.trunc(signerCount)), CERTIFICATE_SIGNER_CAPACITY)
	const cp = budget.containerPad
	const textX = left + pad
	const textWidth = width - pad * 2

	// --- the one container: title and opening -----------------------------
	const containerTop = top
	const swornTop = top - cp
	const openingTop = swornTop - budget.clauseFirstBaselineDrop + budget.clauseSize
	const openingBottom = openingTop - clauseSectionHeight(clause, "opening")
	const swornDate: Rect = {
		x: textX,
		y: openingBottom,
		width: textWidth,
		height: openingTop - openingBottom,
	}

	// --- the signer table --------------------------------------------------
	const tableTop = openingBottom - budget.sectionGap
	const { signerRows, tableBottom } = signerTableV5(budget, tableTop, rows)

	// --- the closing, under the table ---------------------------------------
	// Every act composed at v8 has one. A clause without (the jurat, reachable
	// only by asking for it) reserves nothing, so no zero-height rect is erased.
	const closingHeight = clauseSectionHeight(clause, "closing")
	const closingTop = tableBottom - budget.sectionGap
	const clauseClosing: Rect | null =
		closingHeight > 0
			? { x: textX, y: closingTop - closingHeight, width: textWidth, height: closingHeight }
			: null

	// --- the notary card, still inside the container ----------------------
	const notaryTop = clauseClosing ? clauseClosing.y - budget.sectionGap : tableBottom - gap
	const card = notaryCardV5(budget, notaryTop)
	const containerBottom = card.notaryBottom - cp

	// --- below the box: commission table, ENB, eDST, QR -------------------
	const detailsTop = containerBottom - gap * 2
	const lower = lowerBlocksV5(budget, detailsTop, true)

	return {
		version,
		pageCount: 1,
		signerCapacity: rows,
		clause,
		rects: {
			signature: card.signature,
			notarySeal: card.notarySeal,
			notaryIdentity: card.notaryIdentity,
			notaryDetails: lower.notaryDetails,
			notaryDetailRows: lower.notaryDetailRows,
			enb: lower.enb,
			edst: lower.edst,
			...(lower.edstDetails ? { edstDetails: lower.edstDetails } : {}),
			swornDate,
			...(clauseClosing ? { clauseClosing } : {}),
			signedStamp: card.signedStamp,
			ipLocation: card.ipLocation,
			verifyQr: lower.verifyQr,
			notaryQr: card.notaryQr,
			signerRows,
		},
		bounds: {
			left,
			right,
			top,
			bottom,
			contentWidth: width,
			swornTop,
			tableTop,
			notaryTop,
			detailsTop,
			scLinkTop: SC_LINK_TOP,
			containers: [{ x: left, y: containerBottom, width, height: containerTop - containerBottom }],
		},
	}
}

/**
 * v9. v6's jurat page, or v8's sectioned page, plus the Rule I seal.
 *
 * The seal is its own rectangle, not a change to the v6 or v8 rects. Those
 * functions are not edited: a document stamped at v6 or v8 still resolves
 * against the geometry it was composed with.
 *
 * The box hangs 12 pt below the 96 pt notary card, into the card's padding
 * and the gap under it. It stays clear of the signature on the right and of
 * the commission table below. Documents composed at v9 keep this geometry,
 * including a notary signature field placed on `rects.signature`. v10 is the
 * one that drops those rects.
 */
function layoutV9(signerCount: number, clause: CertificateClauseKey): CertificateLayout {
	const base = clause === "JURAT" ? layoutV5(6, signerCount) : layoutV8(signerCount, clause)
	const electronicSeal: Rect = {
		x: base.rects.notarySeal.x,
		y: base.bounds.notaryTop - RULE_I_SEAL_HEIGHT_PT,
		width: RULE_I_SEAL_WIDTH_PT,
		height: RULE_I_SEAL_HEIGHT_PT,
	}
	return { ...base, version: 9, electronicSeal }
}

/**
 * v10. The v9 Rule I page, with the 12 pt the seal hangs pulled out of the
 * card.
 *
 * v9's 216 × 108 seal is 12 pt taller than the 96 pt card v6 and v8 size.
 * On v9 that overflow hangs through the card floor. Here the card floor, the
 * signature and the two status lines, and everything below the card
 * (commission table, ENB, eDST, verification QR, and the container) drop by
 * those 12 pt so the seal sits on the card floor. v6, v8, and v9 are not
 * edited: a document stamped at one of them still resolves against the
 * geometry it was composed with, and a signature field stored for v9 still
 * covers v9's slot.
 */
function layoutV10(signerCount: number, clause: CertificateClauseKey): CertificateLayout {
	const base = layoutV9(signerCount, clause)
	const overflow = RULE_I_SEAL_HEIGHT_PT - CERTIFICATE_V4.notaryCardHeight
	const lower = (rect: Rect): Rect => ({ ...rect, y: rect.y - overflow })
	const containers = base.bounds.containers?.map((container, index, all) =>
		index === all.length - 1
			? { ...container, y: container.y - overflow, height: container.height + overflow }
			: container
	)
	return {
		...base,
		version: 10,
		rects: {
			...base.rects,
			signature: lower(base.rects.signature),
			signedStamp: lower(base.rects.signedStamp),
			ipLocation: lower(base.rects.ipLocation),
			notaryDetails: lower(base.rects.notaryDetails),
			notaryDetailRows: base.rects.notaryDetailRows.map(lower),
			enb: lower(base.rects.enb),
			edst: lower(base.rects.edst),
			...(base.rects.edstDetails ? { edstDetails: lower(base.rects.edstDetails) } : {}),
			verifyQr: lower(base.rects.verifyQr),
		},
		bounds: {
			...base.bounds,
			detailsTop: base.bounds.detailsTop - overflow,
			...(containers ? { containers } : {}),
		},
	}
}
