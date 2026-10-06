import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/features/documents/domain/upload_limit.dart';
import 'package:mobile/features/request/domain/appointment_purpose.dart';
import 'package:mobile/features/request/domain/request_draft.dart';

/// CON-18 (PAL-69) — one function decides the aggregate upload cap.
///
/// The `documentIntake` provider already skipped the cap for a consultation, while the
/// add-document screen built its own `UploadConstraints` from the chosen cap alone, so a
/// consultation was told about a 25 MB limit nothing enforces. Both now read
/// [RequestDraft.aggregateUploadMaxBytes].
void main() {
  test('CON18-T01: a consultation draft has no aggregate cap', () {
    const RequestDraft draft = RequestDraft(
      purpose: AppointmentPurpose.consultation,
    );
    expect(draft.aggregateUploadMaxBytes, isNull);
  });

  test('a consultation stays uncapped even with the larger cap stored', () {
    const RequestDraft draft = RequestDraft(
      purpose: AppointmentPurpose.consultation,
      uploadLimitMb: uploadLimitMaxMb,
    );
    expect(draft.aggregateUploadMaxBytes, isNull);
  });

  test('CON18-T02: a notarisation draft carries its chosen cap', () {
    const RequestDraft base = RequestDraft(
      purpose: AppointmentPurpose.notarization,
    );
    expect(
      base.aggregateUploadMaxBytes,
      uploadLimitMaxBytes(uploadLimitBaseMb),
    );
    expect(uploadLimitBaseMb, 25);

    const RequestDraft raised = RequestDraft(
      purpose: AppointmentPurpose.notarization,
      uploadLimitMb: uploadLimitMaxMb,
    );
    expect(
      raised.aggregateUploadMaxBytes,
      uploadLimitMaxBytes(uploadLimitMaxMb),
    );
    expect(uploadLimitMaxMb, 50);
  });
}
