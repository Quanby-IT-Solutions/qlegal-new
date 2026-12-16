import 'package:mobile/features/enp/presentation/notarial_book/notarial_book_model.dart';

/// Printable Electronic Notarial Register HTML — the same generation approach the web
/// uses for "Export PDF" (`buildNotarialRegisterHtml` → print / Save as PDF).
///
/// Mobile cannot open a browser print dialog, so the HTML is shared as a file the user
/// can open and print to PDF from Files / a browser.
String buildNotarialRegisterHtml({
  required List<EnbAct> acts,
  required EnbRegisterExportProfile profile,
  String? enfAccreditationNo,
  String? enpSignatureImageData,
  String? bookYearKey,
  String? assetOrigin,
}) {
  final String enpName = profile.displayName;
  final String roll = _dash(profile.rollNumber);
  final String commission = _dash(profile.commissionNumber);
  final String commissionStart = _formatCommissionDate(profile.rollDate);
  final String commissionEnd = _formatCommissionDate(profile.commissionExpiry);
  final String enf = (enfAccreditationNo?.trim().isNotEmpty ?? false)
      ? enfAccreditationNo!.trim()
      : '—';
  final ({String pageNo, String bookMonthNo, String yearNo}) meta =
      _footerPageMeta(acts, bookYearKey);
  final String origin = (assetOrigin ?? '').replaceAll(RegExp(r'/$'), '');
  final String scSeal = '$origin/registry/supreme-court-seal.png?v=6';
  final String ensSeal = '$origin/registry/ens-seal.png?v=6';
  final String enfLogo = '$origin/registry/notarioph-ledger-logo.png?v=6';
  final String quanbyLogo = '$origin/registry/quanby-legal-logo.png?v=6';
  final String? sigSrc = _signatureSrc(enpSignatureImageData);
  final String enpSignatureBox = sigSrc != null
      ? '<div class="sig-box signed"><img class="enp-sig-img" src="${_esc(sigSrc)}" alt="ENP signature" /><div>ENP Digital Signature — ${_esc(enpName)}</div></div>'
      : '<div class="sig-box"><strong>ENP Digital Signature</strong></div>';
  final String bodyRows = acts.map(_rowHtml).join();

  return '''<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<title>Electronic Notarial Register</title>
<style>
  @page { size: landscape; margin: 8mm; }
  * { box-sizing: border-box; }
  body { font-family: "Times New Roman", Times, serif; font-size: 7pt; color: #000; margin: 0; padding: 0; }
  .sheet { width: 100%; }
  .header-grid { display: grid; grid-template-columns: 1fr 2.2fr 1fr; gap: 6px; align-items: start; margin-bottom: 8px; }
  .box { border: 1px solid #000; padding: 4px 6px; font-size: 7pt; line-height: 1.35; }
  .box.dashed { border-style: dashed; color: #666; }
  .enp-box { min-height: 58px; }
  .enp-box .indent { padding-left: 10px; font-style: italic; }
  .title-seals { display: flex; align-items: center; justify-content: center; gap: 10px; text-align: center; }
  .title-seals .seal-img { width: 56px; height: 56px; object-fit: contain; flex-shrink: 0; display: block; }
  .title-text .court { font-size: 13pt; margin: 0; }
  .title-text .ens, .title-text .register { font-size: 8.5pt; font-weight: 700; margin: 2px 0 0; }
  .enf-logo-wrap { display: flex; align-items: center; justify-content: center; min-height: 40px; }
  .enf-logo-wrap img { max-width: 100%; max-height: 52px; object-fit: contain; }
  .cert { font-size: 8pt; margin-bottom: 6px; }
  .cert p { margin: 0; }
  .cert-facility { display: flex; align-items: flex-end; gap: 12px; }
  .facility-line { border-bottom: 1px solid #000; min-width: 220px; padding: 0 4px; font-weight: 700; white-space: nowrap; display: inline-block; }
  .sig-box { border: 1px solid #000; min-width: 170px; min-height: 32px; display: flex; align-items: center; justify-content: center; font-size: 6.5pt; margin-left: 12px; }
  .sig-box.signed { flex-direction: column; justify-content: flex-end; min-height: 52px; padding: 2px 6px; font-size: 6pt; }
  .sig-box .enp-sig-img { max-height: 38px; max-width: 160px; object-fit: contain; }
  table.register { width: 100%; border-collapse: collapse; table-layout: fixed; font-size: 5.8pt; }
  table.register th, table.register td { border: 1px solid #000; padding: 3px; vertical-align: top; word-wrap: break-word; overflow-wrap: anywhere; }
  table.register th { font-weight: 700; text-align: left; font-size: 5.4pt; line-height: 1.15; }
  table.register th .sub { font-weight: 400; font-style: italic; }
  table.register tr.void-entry td { background: #fff5f5; }
  .footer { display: flex; justify-content: space-between; align-items: flex-end; margin-top: 8px; gap: 16px; }
  .quanby-logo { display: block; max-height: 44px; max-width: 280px; object-fit: contain; }
  .legend { border: 1px dashed #000; padding: 3px 8px; font-size: 6.5pt; line-height: 1.4; }
  .page-boxes { display: flex; margin-top: 10px; justify-content: flex-end; }
  .page-box { border: 1px solid #000; padding: 2px 10px; min-width: 72px; font-size: 6.5pt; }
  .page-box + .page-box { border-left: none; }
  .page-box strong { display: block; font-size: 6pt; }
  .watermark { position: fixed; inset: 0; display: flex; align-items: center; justify-content: center; pointer-events: none; z-index: 0; opacity: 0.12; font-size: 72pt; font-weight: 700; color: #888; transform: rotate(-35deg); }
  .content { position: relative; z-index: 1; }
</style>
</head>
<body>
<div class="watermark">DRAFT</div>
<div class="content sheet">
  <div class="header-grid">
    <div class="box enp-box">
      <div><strong>ENP Name:</strong> ${_esc(enpName)}</div>
      <div><strong>Roll Number:</strong> ${_esc(roll)}</div>
      <div>ENP Commission No.: ${_esc(commission)}</div>
      <div>Commissioning Validity:</div>
      <div class="indent">Start: ${_esc(commissionStart)} &nbsp;&nbsp; End: ${_esc(commissionEnd)}</div>
    </div>
    <div class="title-seals">
      <img class="seal-img" src="${_esc(scSeal)}" alt="Supreme Court of the Philippines" />
      <div class="title-text">
        <p class="court">Supreme Court of the Philippines</p>
        <p class="ens">Electronic Notary Services</p>
        <p class="register">NOTARIAL REGISTER</p>
      </div>
      <img class="seal-img" src="${_esc(ensSeal)}" alt="Electronic Notary Services" />
    </div>
    <div>
      <div class="box dashed" style="margin-bottom:4px;">
        <div class="enf-logo-wrap">
          <img src="${_esc(quanbyLogo)}" alt="Quanby" />
        </div>
      </div>
      <div class="box">ENF Accreditation No. ${_esc(enf)}</div>
    </div>
  </div>

  <div class="cert">
    <p>I certify that the instruments listed below were sworn to or acknowledged before me pursuant to the Rules on Electronic Notarization. I further certify to the accuracy and chronology of the entries</p>
    <div class="cert-facility">
      <div>
        <p>in this Electronic Notarial Book, using the facility <span class="facility-line">notario.ph</span></p>
      </div>
      $enpSignatureBox
    </div>
  </div>

  <table class="register">
    <thead>
      <tr>
        <th>ENTRY NO.</th>
        <th>NOTARIAL ACT <span class="sub">[or NOTARIAL REQUEST]</span></th>
        <th>DATE &amp; TIME OF NOTARIZATION</th>
        <th>DOCUMENT TITLE OR DESCRIPTION</th>
        <th>NAME &amp; ADDRESS OF THE PRINCIPAL(S) <span class="sub">[or Requesting Party(ies)]</span> AND COMPETENT EVIDENCE OF IDENTITY</th>
        <th>SIGNATURE OF PRINCIPAL(S)</th>
        <th>NAME &amp; ADDRESS OF WITNESS(ES) AND COMPETENT EVIDENCE OF IDENTITY</th>
        <th>SIGNATURE OF WITNESS(ES)</th>
        <th>FEES CHARGED</th>
        <th>LOCATION OF THE PARTIES AT THE TIME OF NOTARIZATION</th>
        <th>MODE OF NOTARIZATION <span class="sub">[IEN or REN]</span></th>
        <th>ENP'S REMARKS</th>
        <th>DOCUMENT REFERENCE NO. <span class="sub">(NRID)</span></th>
        <th>PURPOSE OF REQUEST</th>
        <th>DOCUMENT INFORMATION SPECIFIED BY THE REQUESTING PARTY</th>
        <th>STATUS OF NOTARIAL ACT OR NOTARIAL REQUEST</th>
      </tr>
    </thead>
    <tbody>$bodyRows</tbody>
  </table>

  <div class="footer">
    <img class="quanby-logo" src="${_esc(enfLogo)}" alt="notario.ph" />
    <div class="legend">
      <div><strong>Legend of columns:</strong></div>
      <div>Green – auto-filled data</div>
      <div>Blue – for input</div>
    </div>
  </div>
  <div class="page-boxes">
    <div class="page-box"><strong>PAGE NO.</strong>${_esc(meta.pageNo)}</div>
    <div class="page-box"><strong>BOOK/MONTH NO.</strong>${_esc(meta.bookMonthNo)}</div>
    <div class="page-box"><strong>YEAR NO.</strong>${_esc(meta.yearNo)}</div>
  </div>
</div>
</body>
</html>''';
}

/// ENP facts printed in the register header (from `GET /profile/me` + display name).
class EnbRegisterExportProfile {
  const EnbRegisterExportProfile({
    required this.name,
    this.namePrefix,
    this.rollNumber,
    this.commissionNumber,
    this.rollDate,
    this.commissionExpiry,
  });

  final String name;
  final String? namePrefix;
  final String? rollNumber;
  final String? commissionNumber;
  final String? rollDate;
  final String? commissionExpiry;

  String get displayName {
    final String prefix = namePrefix?.trim() ?? '';
    final String n = name.trim();
    if (prefix.isEmpty) return n.isEmpty ? '—' : n;
    if (n.toLowerCase().startsWith(prefix.toLowerCase())) return n;
    return '$prefix $n';
  }
}

String _rowHtml(EnbAct a) {
  final String principals = a.principals
      .where((EnbParty p) => p.name.isNotEmpty)
      .map((EnbParty p) {
        final String addr = p.address ?? enbAddressMissing;
        final String id = idEvidenceLine(
          a.idEvidence,
          p.name,
          'principal',
          a.principals.map((EnbParty x) => x.name).toList(),
        );
        return '${_esc(p.name)}, ${_esc(addr)}<br/><em>${_esc(id)}</em>';
      })
      .join('<br/>');
  final String witnesses = a.witnesses
      .where((EnbParty p) => p.name.isNotEmpty)
      .map((EnbParty p) {
        final String addr = p.address ?? '—';
        final String id = idEvidenceLine(
          a.idEvidence,
          p.name,
          'witness',
          a.witnesses.map((EnbParty x) => x.name).toList(),
        );
        return '${_esc(p.name)}, ${_esc(addr)}<br/><em>${_esc(id)}</em>';
      })
      .join('<br/>');
  final String principalSigs = a.signatures
      .where((EnbSignature s) => s.signerRole != 'witness')
      .map((EnbSignature s) => _esc(s.signerName))
      .join('<br/>');
  final String witnessSigs = a.signatures
      .where((EnbSignature s) => s.signerRole == 'witness')
      .map((EnbSignature s) => _esc(s.signerName))
      .join('<br/>');
  final String fee = a.feeLabel == '—'
      ? '—'
      : (a.feePhp != null && a.feePhp! > 0 ? '${a.feePhp}' : a.feeLabel);
  final String location = a.location == enbPartiesInPhilippines
      ? enbPartiesInPhilippines
      : '$enbPartiesInPhilippines; ${a.location}';
  final String remarks = a.feeRemarks?.trim().isNotEmpty ?? false
      ? a.feeRemarks!.trim()
      : (a.isCompleted ? 'Completed' : (notCompletedReasons(a).isEmpty ? '—' : notCompletedReasons(a)));
  final String status = a.isVoid
      ? 'Void'
      : a.isIncomplete
      ? 'Incomplete'
      : a.isCancelled
      ? 'Cancelled'
      : 'Completed';
  final String cls = a.isVoid ? ' class="void-entry"' : '';
  return '<tr$cls>'
      '<td>${_esc(a.entryNo)}</td>'
      '<td>${_esc(scActLabel(a.actType))}</td>'
      '<td>${_esc(_formatShortDateTime(a.executedAt))}</td>'
      '<td>${_esc(a.title)}</td>'
      '<td>${principals.isEmpty ? '—' : principals}</td>'
      '<td>${principalSigs.isEmpty ? '—' : principalSigs}</td>'
      '<td>${witnesses.isEmpty ? '—' : witnesses}</td>'
      '<td>${witnessSigs.isEmpty ? '—' : witnessSigs}</td>'
      '<td>${_esc(fee)}</td>'
      '<td>${_esc(location)}</td>'
      '<td>${_esc(notarizationMode(a.sessionMode))}</td>'
      '<td>${_esc(remarks)}</td>'
      '<td>${_esc(a.nrid)}</td>'
      '<td>${_esc(a.purposeOfNotarization ?? a.appointmentPurpose ?? '—')}</td>'
      '<td>—</td>'
      '<td>${_esc(status)}</td>'
      '</tr>';
}

({String pageNo, String bookMonthNo, String yearNo}) _footerPageMeta(
  List<EnbAct> acts,
  String? bookYearKey,
) {
  final EnbAct? ref = acts.isEmpty ? null : acts.first;
  int year;
  int month;
  if (bookYearKey != null &&
      RegExp(r'^\d{4}-\d{2}$').hasMatch(bookYearKey)) {
    year = int.parse(bookYearKey.substring(0, 4));
    month = int.parse(bookYearKey.substring(5, 7));
  } else if (ref?.bookKey != null) {
    year = int.parse(ref!.bookKey!.substring(0, 4));
    month = int.parse(ref.bookKey!.substring(5, 7));
  } else {
    final DateTime manila = DateTime.now().toUtc().add(manilaOffset);
    year = manila.year;
    month = manila.month;
  }
  final String monthNo = month.toString().padLeft(2, '0');
  final String stored = ref?.bookNo?.trim() ?? '';
  final String bookNo = RegExp(r'^\d{1,2}$').hasMatch(stored)
      ? '${int.parse(stored)}'
      : '$month';
  final String page = (ref?.pageNo?.trim() ?? '001')
      .replaceAll(RegExp(r'\D'), '')
      .padLeft(3, '0');
  return (
    pageNo: page.isEmpty ? '001' : page.substring(page.length - 3),
    bookMonthNo: '$bookNo/$monthNo',
    yearNo: '$year',
  );
}

String? _signatureSrc(String? data) {
  final String? raw = data?.trim();
  if (raw == null || raw.isEmpty) return null;
  if (raw.startsWith('data:')) return raw;
  return 'data:image/png;base64,$raw';
}

String _formatCommissionDate(String? iso) {
  if (iso == null || iso.trim().isEmpty) return '—';
  final DateTime? d = DateTime.tryParse(iso);
  if (d == null) return iso;
  final DateTime m = d.toUtc().add(manilaOffset);
  const List<String> months = <String>[
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
  ];
  return '${m.day.toString().padLeft(2, '0')} ${months[m.month - 1]} ${m.year}';
}

String _formatShortDateTime(String iso) {
  final DateTime? d = DateTime.tryParse(iso);
  if (d == null) return iso;
  final DateTime m = d.toUtc().add(manilaOffset);
  const List<String> months = <String>[
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
  ];
  final String hh = m.hour.toString().padLeft(2, '0');
  final String mm = m.minute.toString().padLeft(2, '0');
  return '${m.day.toString().padLeft(2, '0')} ${months[m.month - 1]} ${m.year}, $hh:$mm';
}

String _dash(String? v) =>
    (v == null || v.trim().isEmpty) ? '—' : v.trim();

String _esc(String value) => value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
