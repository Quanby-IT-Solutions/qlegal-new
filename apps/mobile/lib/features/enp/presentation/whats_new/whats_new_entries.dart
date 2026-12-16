/// Static What's new entries — same content as web
/// `apps/web/features/whats-new/lib/whats-new-entries.ts` at cc598dfc2.
class WhatsNewEntry {
  const WhatsNewEntry({
    required this.id,
    required this.date,
    required this.title,
    required this.body,
    this.href,
    this.linkLabel,
  });

  final String id;
  final String date;
  final String title;
  final String body;
  final String? href;
  final String? linkLabel;
}

class WhatsNewRelease {
  const WhatsNewRelease({required this.date, required this.entries});

  final String date;
  final List<WhatsNewEntry> entries;
}

/// Newest first — matches web `WHATS_NEW_ENTRIES`.
const List<WhatsNewEntry> kWhatsNewEntries = <WhatsNewEntry>[
  WhatsNewEntry(
    id: '2026-12-03-presigned-pdf-upload',
    date: '2026-12-03',
    title: 'Upload a PDF that\'s already been signed',
    body:
        'You can now upload a PDF already signed in Dropbox Sign, DocuSign, Adobe, or a similar tool and carry on to notarization. The notarized copy is a flattened copy that carries the notarial seal, and the original signed file is kept on record. Password-protected PDFs and ZIP files can\'t be uploaded — if a service gave you a ZIP, open it and upload only the signed PDF.',
    href: '/upload-document',
    linkLabel: 'Upload a document',
  ),
  WhatsNewEntry(
    id: '2026-12-03-contract-affecting-land',
    date: '2026-12-03',
    title: 'A certificate for contracts affecting land',
    body:
        'Notarizing a Contract Affecting Land document now uses a dedicated certificate. When you open the field editor, left-margin signature fields are placed only for principals and witnesses who still need to sign — parties who already signed are skipped — and the four certificate blanks are ready to fill. Placement runs once, so fields you remove are not put back. The seal requires all four blanks to be filled. You can still move, resize, or remove these fields.',
  ),
  WhatsNewEntry(
    id: '2026-12-03-plotting-field-types',
    date: '2026-12-03',
    title: 'Clearer choices when plotting signature fields',
    body:
        'The signature-field picker now offers Signature, Initial, Name, Date, Text, and Email. Radio and checkbox have been removed because those types could not be saved. Any leftover radio or checkbox fields stay visible with a warning and are left out of the save.',
  ),
  WhatsNewEntry(
    id: '2026-12-03-replace-upload-before-quote',
    date: '2026-12-03',
    title: 'Replace a document before the quote',
    body:
        'If you uploaded the wrong file, you can replace or remove it from your request on the Transactions page, or on the request page itself, until the notary sends a quote. The last remaining document can be replaced, but not removed. This isn\'t available for a Certified True Copy.',
    href: '/transactions',
    linkLabel: 'See your transactions',
  ),
  WhatsNewEntry(
    id: '2026-12-03-plotting-sample-signature',
    date: '2026-12-03',
    title: 'A sample signature in the plotting preview',
    body:
        'When you preview the fields you\'ve placed, each signature and initials box now shows a sample mark so you can check position and whether the ink would overflow. The sample is only in the preview — it is not saved.',
  ),
  WhatsNewEntry(
    id: '2026-11-04-signature-witnessing',
    date: '2026-11-04',
    title: 'Signature witnessing, everywhere',
    body:
        'Every ENP now offers signature witnessing, so you can pick it when booking an appointment — no more hunting the directory for one who lists it.',
    href: '/transactions',
    linkLabel: 'Book an appointment',
  ),
  WhatsNewEntry(
    id: '2026-11-04-dashboard-refresh',
    date: '2026-11-04',
    title: 'A fresher dashboard',
    body:
        'Statuses now speak one color language everywhere: green means completed, amber means for review — and a live session finally reads “In session” instead of “Paid”.',
    href: '/dashboard',
    linkLabel: 'See your dashboard',
  ),
];

String? latestWhatsNewId() =>
    kWhatsNewEntries.isEmpty ? null : kWhatsNewEntries.first.id;

List<WhatsNewRelease> whatsNewReleases() {
  final List<WhatsNewRelease> releases = <WhatsNewRelease>[];
  for (final WhatsNewEntry entry in kWhatsNewEntries) {
    if (releases.isNotEmpty && releases.last.date == entry.date) {
      releases.last.entries.add(entry);
    } else {
      releases.add(
        WhatsNewRelease(date: entry.date, entries: <WhatsNewEntry>[entry]),
      );
    }
  }
  return releases;
}
