import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/features/enp/data/enp_ien_session.dart';
import 'package:mobile/features/enp/presentation/ien/ien_progress.dart';

IenProject _project({
  String? appointmentId,
  String? plotCompletedAt,
  String? principalSigningInviteSentAt,
  String signingMode = 'live',
  bool signingComplete = false,
  String? notarySignedAt,
  List<Map<String, Object?>> extra = const [],
}) => IenProject.fromJson({
  'id': 'p1',
  'title': 'Affidavit',
  'status': 'draft',
  'signingMode': signingMode,
  'doconchainProjectUuid': 'dc-1',
  'appointmentId': appointmentId,
  'plotCompletedAt': plotCompletedAt,
  'principalSigningInviteSentAt': principalSigningInviteSentAt,
  'signingComplete': signingComplete,
  'signatories': [
    {'name': 'Pia', 'email': 'pia@x.test', 'role': 'principal', 'order': 1},
    {
      'name': 'Noel',
      'email': 'enp@x.test',
      'role': 'notary',
      'order': 2,
      'signedAt': notarySignedAt,
    },
    ...extra,
  ],
});

void main() {
  final none = IenQuoteSlots.fromRoles(const ['enp', 'principal']);
  final witness = IenQuoteSlots.fromRoles(const [
    'enp',
    'principal',
    'witness',
  ]);

  test('nothing saved: step 1 of 7, signers', () {
    final p = ienDocProgress(_project(), witness, 'enp@x.test');
    expect(p.done, 0);
    expect(p.stepNumber, 1);
    expect(p.label, 'Signers');
    expect(p.waiting, isFalse);
  });

  test('a quote with no extra signers starts at the signature fields', () {
    final p = ienDocProgress(_project(), none, 'enp@x.test');
    expect(p.done, 1);
    expect(p.label, 'Signature fields');
  });

  test('fields placed: prepare is next', () {
    final p = ienDocProgress(
      _project(plotCompletedAt: '2026-10-13T08:00:00Z'),
      none,
      'enp@x.test',
    );
    expect(p.done, 2);
    expect(p.label, 'Prepare session');
  });

  test('prepared, links not sent: the location is next', () {
    final p = ienDocProgress(
      _project(appointmentId: 'apt-1', plotCompletedAt: '2026-10-13T08:00:00Z'),
      none,
      'enp@x.test',
    );
    expect(p.done, 3);
    expect(p.label, 'Signing location');
  });

  test('links sent: the notary waits for the parties at sign and seal', () {
    final p = ienDocProgress(
      _project(
        appointmentId: 'apt-1',
        plotCompletedAt: '2026-10-13T08:00:00Z',
        principalSigningInviteSentAt: '2026-10-13T09:00:00Z',
      ),
      none,
      'enp@x.test',
    );
    expect(p.done, 5);
    expect(p.waiting, isTrue);
    expect(p.label, 'Sign and seal');
  });

  test('sealed: the notarial book is next; complete: all seven done', () {
    final sealed = ienDocProgress(
      _project(
        appointmentId: 'apt-1',
        plotCompletedAt: '2026-10-13T08:00:00Z',
        principalSigningInviteSentAt: '2026-10-13T09:00:00Z',
        notarySignedAt: '2026-10-13T10:00:00Z',
      ),
      none,
      'enp@x.test',
    );
    expect(sealed.done, 6);
    expect(sealed.label, 'Notarial book');
    final finished = ienDocProgress(
      _project(
        appointmentId: 'apt-1',
        plotCompletedAt: '2026-10-13T08:00:00Z',
        principalSigningInviteSentAt: '2026-10-13T09:00:00Z',
        notarySignedAt: '2026-10-13T10:00:00Z',
        signingComplete: true,
      ),
      none,
      'enp@x.test',
    );
    expect(finished.isDone, isTrue);
  });

  test('pre-signed: the location step stays open after prepare', () {
    final p = ienDocProgress(
      _project(
        signingMode: 'pre_signed',
        appointmentId: 'apt-1',
        plotCompletedAt: '2026-10-13T08:00:00Z',
        principalSigningInviteSentAt: '2026-10-13T09:00:00Z',
      ),
      none,
      'enp@x.test',
    );
    expect(p.done, 3);
    expect(p.waiting, isFalse);
  });
}
