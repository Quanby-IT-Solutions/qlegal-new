import type {
	CertificateEditorField,
	CertificateEditorState,
	RevisionOverrides,
} from "@repo/contracts"

/** T-015b web test fixture: an Acknowledgment on layout v11, synced to SC. */
const row = (
	key: string,
	section: CertificateEditorField["section"],
	label: string,
	tier: CertificateEditorField["tier"],
	current: string,
	extra: Partial<CertificateEditorField> = {}
): CertificateEditorField => ({
	key,
	section,
	label,
	tier,
	kind: "text",
	original: current,
	current,
	records: [],
	...extra,
})

export const CERT_STATE: CertificateEditorState = {
	v: 1,
	baseActType: "ACKNOWLEDGMENT",
	originalActType: "ACKNOWLEDGMENT",
	registryActType: "ACKNOWLEDGMENT",
	layoutVersion: 11,
	stampCount: 1,
	scSynced: true,
	notarialRegistryId: "NRN-2026-0001",
	fields: [
		row("actType", "act", "Act type", "record", "ACKNOWLEDGMENT", {
			records: [
				{ record: "enb", value: "ACKNOWLEDGMENT" },
				{ record: "sc", value: "ACKNOWLEDGMENT" },
			],
		}),
		row("clause.text", "act", "Notarial wording", "record", "", {
			records: [{ record: "template", value: "" }],
		}),
		row("locked.date", "act", "Date in the wording", "locked", "15 April 2026", {
			lockedReason: "Notarization date can't change.",
		}),
		row("enp.fullName", "notary", "ENP name", "record", "Elena Cruz Santos", {
			records: [{ record: "enp_profile", value: "Elena Cruz Santos" }],
			sealCardPages: 2,
		}),
		row("enp.ptrNumber", "notary", "PTR No.", "editable", "PTR-1"),
		row("enb.docNo", "enb", "Doc. No.", "locked", "14", {
			lockedReason: "Must match the Notarial Book and Supreme Court record.",
		}),
		row("enb.pageNo", "enb", "Page No.", "locked", "2", {
			lockedReason: "Must match the Notarial Book and Supreme Court record.",
		}),
		row("enb.book", "enb", "Book No.", "locked", "April", {
			lockedReason: "Must match the Notarial Book and Supreme Court record.",
		}),
		row("enb.series", "enb", "Series", "locked", "2026", {
			lockedReason: "Must match the Notarial Book and Supreme Court record.",
		}),
		row("locked.nrid", "enb", "NRID (Supreme Court reference)", "locked", "NRN-2026-0001", {
			lockedReason: "Managed by the Supreme Court sync.",
		}),
		row("edst.status", "edst", "eDST status", "record", "PAID", {
			options: ["PAID", "NOT_PAID", "EXEMPT"],
			records: [{ record: "edst_receipt", value: "PAID" }],
		}),
	],
	actOptions: {
		allowed: ["JURAT", "ACKNOWLEDGMENT", "OATH", "SIGNATURE_WITNESSING"],
		disabledReason: null,
	},
	clauseTemplatePreview: {
		JURAT: {
			title: "JURAT",
			text: "SUBSCRIBED AND SWORN to before me on 15 April 2026.",
			edstExpected: false,
		},
		ACKNOWLEDGMENT: {
			title: "ACKNOWLEDGMENT",
			text: "BEFORE ME, on 15 April 2026, personally appeared the persons named below.",
			edstExpected: true,
		},
		OATH: {
			title: "AFFIRMATION OR OATH",
			text: "Affirmed before me on 15 April 2026.",
			edstExpected: false,
		},
		SIGNATURE_WITNESSING: {
			title: "SIGNATURE WITNESSING",
			text: "Witnessed before me on 15 April 2026.",
			edstExpected: false,
		},
	},
	certificateRegions: {},
	clauseFit: null,
}

export const NO_OVERRIDES: RevisionOverrides = { affiants: [], sealCards: {}, textOverlays: [] }
