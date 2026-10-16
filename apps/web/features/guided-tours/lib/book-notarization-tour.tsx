import type { Tour } from "nextstepjs"

import { BOOK_NOTARIZATION_TOUR, tourAnchors } from "@/features/guided-tours/lib/tour-ids"
import { tourIcon } from "@/features/guided-tours/lib/tour-step-icons"

const pageStepOptions = {
  pointerPadding: 4,
  pointerRadius: 8,
} as const

/** Prefer top/bottom inside dialogs — left/right has no room on mobile/tablet. */
const dialogStepOptions = {
  pointerPadding: 4,
  pointerRadius: 8,
} as const

export const bookNotarizationTour: Tour = {
  tour: BOOK_NOTARIZATION_TOUR,
  steps: [
    {
      ...pageStepOptions,
      icon: tourIcon.compass,
      title: "Upload",
      content:
        "Open Upload from the sidebar whenever you need to upload documents or track notarization requests.",
      selector: `#${tourAnchors.bookNotarizationNav}`,
      side: "bottom",
    },
    {
      ...pageStepOptions,
      icon: tourIcon.document,
      title: "Upload a document",
      content:
        "Click here to start a new upload. A certified notary can review your file and contact you through Quanby Legal.",
      selector: `#${tourAnchors.uploadDocument}`,
      side: "bottom",
    },
    {
      ...dialogStepOptions,
      icon: tourIcon.video,
      title: "Choose notarization mode",
      content:
        "For this IEN demo, choose In-person (IEN). You will meet your notary face to face for live signing during the session.",
      selector: `#${tourAnchors.notarizationMode}`,
      side: "bottom",
    },
    {
      ...dialogStepOptions,
      icon: tourIcon.note,
      title: "Notes (optional)",
      content:
        "Add context for the notary — deadlines, parties involved, or anything they should know before contacting you.",
      selector: `#${tourAnchors.notesOptional}`,
      side: "bottom",
    },
    {
      ...dialogStepOptions,
      icon: tourIcon.upload,
      title: "Upload your documents",
      content:
        "Drag and drop PDF files here or use Choose files. Your notary will classify each document when they review your upload.",
      selector: `#${tourAnchors.documentUpload}`,
      side: "top",
    },
    {
      ...dialogStepOptions,
      icon: tourIcon.verified,
      title: "Submit upload",
      content:
        "When everything looks correct, submit your upload. A certified notary will review it and reach out in Messages.",
      selector: `#${tourAnchors.submitUpload}`,
      // top-right keeps the card above the footer actions without sliding off the right edge
      side: "top-right",
    },
  ],
}
