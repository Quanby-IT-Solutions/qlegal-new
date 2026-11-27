import 'dart:convert';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/shell/failure.dart';
import 'package:mobile/core/shell/failure_mapper.dart';
import 'package:mobile/features/request/data/lawyer_booking.dart';
import 'package:mobile/features/request/data/request_client.dart';
import 'package:mobile/features/request/domain/appointment_purpose.dart';
import 'package:mobile/features/request/domain/fee_breakdown.dart';
import 'package:mobile/features/request/domain/notarial_act.dart';
import 'package:mobile/features/request/domain/open_slots.dart';
import 'package:mobile/features/request/domain/request_draft.dart';
import 'package:mobile/features/request/presentation/screens/request_wizard_route.dart';
import 'package:mobile/features/request/presentation/widgets/request_lawyer_step.dart';
import 'package:mobile/features/request/presentation/widgets/request_review_step.dart';
import 'package:mobile/features/request/presentation/widgets/request_time_step.dart';

import '../../support/harness.dart';

/// CON-22 (PAL-75): a consultation can go to a lawyer the client chooses, at a time when
/// that lawyer is free for the whole length.
///
/// Decided 2026-10-09 (Miguel): a consultation walks its own steps (Purpose, Lawyer, Time,
/// Documents, Review); the server takes a booking out of the open times for its whole
/// length and refuses a clashing request (`c225c0d1b`).

// Mon 12 Oct 2026 in Manila (UTC+8). 10:00 Manila = 02:00Z.
DateTime _z(String hhmm, {int day = 12}) =>
    DateTime.parse('2026-10-${day}T$hhmm:00.000Z');

/// 10:00, 10:30, 11:00 and 12:00, 12:30 on Monday (11:30 is booked); nothing on Tuesday;
/// 09:00 and 09:30 on Wednesday.
final LawyerOpenSlots _open = LawyerOpenSlots(
  slots: <DateTime>[
    _z('02:00'),
    _z('02:30'),
    _z('03:00'),
    _z('04:00'),
    _z('04:30'),
    _z('01:00', day: 14),
    _z('01:30', day: 14),
  ],
);

const NotaryOption _reyes = NotaryOption(
  id: 'enp-reyes',
  firstName: 'Maria',
  lastName: 'Reyes',
  city: 'Makati',
  province: 'Metro Manila',
  baseFeePhp: 0,
  legalSpecializations: <String>['Corporate Law'],
  rating: 4.8,
  reviewCount: 12,
);

RequestDraft _consultation({int minutes = 90, DateTime? at}) {
  final RequestDraft draft = RequestDraft(
    purpose: AppointmentPurpose.consultation,
    mode: SessionMode.remote,
    consultationDurationMinutes: minutes,
    idempotencyKey: 'key-1',
  ).withLawyer(_reyes.id, _reyes.fullName);
  return at == null ? draft : draft.scheduledFor(at);
}

void main() {
  late AppL10n l10n;
  setUpAll(() async => l10n = await AppL10n.delegate.load(AppLocale.english));

  group('only starts where the whole length is free', () {
    test(
      'CON22-M01 a 90-minute consultation is offered 10:00 only on Monday',
      () {
        expect(_open.startsThatFit(90), <DateTime>[_z('02:00')]);
      },
    );

    test('CON22-M02 an hour fits at 10:00, 10:30 and 12:00, never across the '
        'booked 11:30', () {
      expect(_open.startsThatFit(60), <DateTime>[
        _z('02:00'),
        _z('02:30'),
        _z('04:00'),
        _z('01:00', day: 14),
      ]);
    });

    test('CON22-M03 the server answer is read in order, and one without a slot '
        'list is not read as "no times"', () {
      final LawyerOpenSlots? read = LawyerOpenSlots.fromJson(<String, Object?>{
        'enpId': 'enp-reyes',
        'timeZone': 'Asia/Manila',
        'slotDurationMinutes': 30,
        'slots': <String>[
          '2026-10-12T02:30:00.000Z',
          '2026-10-12T02:00:00.000Z',
        ],
      });
      expect(read?.slots, <DateTime>[_z('02:00'), _z('02:30')]);
      expect(LawyerOpenSlots.fromJson(<String, Object?>{'enpId': 'x'}), isNull);
    });
  });

  group('the draft', () {
    test('CON22-M04 a consultation walks Purpose, Lawyer, Time, Documents, '
        'Review, and a notarisation is unchanged', () {
      expect(
        RequestStep.sequenceFor(AppointmentPurpose.consultation),
        <RequestStep>[
          RequestStep.purpose,
          RequestStep.lawyer,
          RequestStep.time,
          RequestStep.document,
          RequestStep.review,
        ],
      );
      expect(
        RequestStep.sequenceFor(AppointmentPurpose.notarization),
        <RequestStep>[
          RequestStep.purpose,
          RequestStep.document,
          RequestStep.mode,
          RequestStep.review,
        ],
      );
      expect(
        RequestStep.lawyer.nextIn(AppointmentPurpose.consultation),
        RequestStep.time,
      );
    });

    test(
      'CON22-M05 the lawyer step is answered by any available lawyer or by a '
      'named one, and the review waits for it',
      () {
        const RequestDraft unasked = RequestDraft(
          purpose: AppointmentPurpose.consultation,
        );
        expect(unasked.isComplete(RequestStep.lawyer), isFalse);
        expect(unasked.firstIncomplete, RequestStep.lawyer);
        expect(unasked.withAnyLawyer().isComplete(RequestStep.lawyer), isTrue);
        expect(unasked.withAnyLawyer().hasChosenLawyer, isFalse);
        expect(
          unasked.withLawyer('enp-reyes', 'Maria Reyes').hasChosenLawyer,
          isTrue,
        );
      },
    );

    test('CON22-M06 a time picked for one lawyer does not survive choosing '
        'another', () {
      final RequestDraft booked = _consultation(at: _z('02:00'));
      expect(booked.withLawyer('enp-other', 'Ana Cruz').scheduledAt, isNull);
      expect(
        booked.withLawyer(_reyes.id, _reyes.fullName).scheduledAt,
        _z('02:00'),
        reason: 'choosing the same lawyer again changes nothing',
      );
      expect(booked.withAnyLawyer().scheduledAt, _z('02:00'));
    });

    test('CON22-M07 a lawyer chosen for a consultation is not sent a '
        'notarisation', () {
      final RequestDraft switched = _consultation().withPurpose(
        AppointmentPurpose.notarization,
      );
      expect(switched.notaryId, isNull);
      expect(switched.notaryName, isNull);
      // An invitation names its notary, so its notary stays.
      final RequestDraft invited = const RequestDraft(
        purpose: AppointmentPurpose.notarization,
        notaryId: 'enp-invite',
        notaryName: 'Jose Lim',
        bookingInviteToken: 'tok',
      ).withPurpose(AppointmentPurpose.consultation);
      expect(invited.notaryId, 'enp-invite');
    });
  });

  group('what leaves the phone', () {
    test('CON22-M08 a chosen lawyer gets the request, at the chosen start, for '
        'the chosen length, as a remote session', () async {
      final _Capture capture = _Capture('{"id":"rev_1","status":"pending"}');
      await HttpRequestClient(Dio()..httpClientAdapter = capture).submit(
        // A draft from an older build may hold In person; a consultation is remote.
        _consultation(
          at: DateTime.now().add(const Duration(days: 2)),
        ).copyWith(mode: SessionMode.inPerson),
      );
      final Map<String, Object?> body = capture.bodies.single;
      expect(body['enpId'], 'enp-reyes');
      expect(body['durationMinutes'], 90);
      expect(body['sessionMode'], 'remote');
      expect(body['proposedSlots'], hasLength(1));
    });

    test('CON22-M09 any available lawyer sends no lawyer at all', () async {
      final _Capture capture = _Capture('{"id":"rev_1","status":"pending"}');
      await HttpRequestClient(Dio()..httpClientAdapter = capture).submit(
        _consultation(
          at: DateTime.now().add(const Duration(days: 2)),
        ).withAnyLawyer(),
      );
      expect(capture.bodies.single.containsKey('enpId'), isFalse);
    });

    test('CON22-M10 the lawyer list asks for lawyers, and the times ask for '
        'that lawyer', () async {
      final _Capture capture = _Capture(
        jsonEncode(<Map<String, Object?>>[
          <String, Object?>{
            'id': 'enp-reyes',
            'firstName': 'Maria',
            'lastName': 'Reyes',
            'city': 'Makati',
            'province': 'Metro Manila',
            'baseFee': 0,
            'legalSpecializations': <String>['Corporate Law'],
          },
        ]),
      );
      final HttpLawyerBooking booking = HttpLawyerBooking(
        Dio()..httpClientAdapter = capture,
      );
      final List<NotaryOption> lawyers = await booking.lawyers();
      expect(capture.queries.single, <String, Object?>{'listing': 'lawyers'});
      expect(lawyers.single.legalSpecializations, <String>['Corporate Law']);

      capture.answer = '{"slots":[],"slotDurationMinutes":30}';
      await booking.openSlots('enp-reyes');
      expect(capture.queries.last, <String, Object?>{'enpId': 'enp-reyes'});
    });

    test('CON22-M11 a refused time is said as a refused time, never as "it '
        'already went through"', () {
      final QFailure conflict = FailureMapper.of(FailureKind.conflict);
      final ({String title, String body}) chosen = requestSubmissionFailureCopy(
        l10n,
        conflict,
        chosenLawyer: true,
      );
      expect(chosen.title, l10n.reqTimeTakenTitle);
      final ({String title, String body}) pool = requestSubmissionFailureCopy(
        l10n,
        conflict,
        chosenLawyer: false,
      );
      expect(pool.title, l10n.shellErrorConflictTitle);
    });
  });

  group('the screens', () {
    Future<void> pump(WidgetTester tester, Widget child) async {
      await tester.binding.setSurfaceSize(const Size(402, 874));
      addTearDown(() => tester.binding.setSurfaceSize(null));
      await pumpComponentRaw(tester, child);
    }

    Future<void> tapKey(WidgetTester tester, String key) async {
      final Finder target = find.byKey(Key(key));
      await tester.ensureVisible(target);
      await tester.pumpAndSettle();
      await tester.tap(target);
      await tester.pumpAndSettle();
    }

    testWidgets(
      'CON22-M12 choosing a lawyer opens the list, and Continue waits '
      'for a name',
      (WidgetTester tester) async {
        NotaryOption? picked;
        int anyTaps = 0;
        await pump(
          tester,
          RequestLawyerStep(
            draft: const RequestDraft(purpose: AppointmentPurpose.consultation),
            lawyers: const AsyncData<List<NotaryOption>>(<NotaryOption>[
              _reyes,
            ]),
            onAny: () => anyTaps++,
            onLawyer: (NotaryOption lawyer) => picked = lawyer,
            onRetry: () {},
            onContinue: () {},
          ),
        );
        expect(find.byKey(const Key('request-lawyer-list')), findsNothing);

        await tapKey(tester, 'request-lawyer-choose');
        expect(find.text('Atty. Maria Reyes'), findsOneWidget);
        expect(find.textContaining('Corporate Law'), findsOneWidget);
        expect(
          find.textContaining('4.8 rating from 12 reviews'),
          findsOneWidget,
        );
        expect(find.text(l10n.reqLawyerNeeded), findsOneWidget);

        await tapKey(tester, 'request-lawyer-enp-reyes');
        expect(picked?.id, 'enp-reyes');

        await tapKey(tester, 'request-lawyer-any');
        expect(anyTaps, 1);
      },
    );

    testWidgets(
      'CON22-M18 with a long list, Continue stays on screen after a pick '
      'near the top (pinned, Miguel 2026-10-10)',
      (WidgetTester tester) async {
        // The smallest phone the app targets, and a directory far taller than it.
        await tester.binding.setSurfaceSize(const Size(375, 667));
        addTearDown(() => tester.binding.setSurfaceSize(null));
        final List<NotaryOption> many = <NotaryOption>[
          for (int i = 0; i < 30; i++)
            NotaryOption(
              id: 'enp-$i',
              firstName: 'Lawyer',
              lastName: 'Number $i',
              city: 'Makati',
              province: 'Metro Manila',
              baseFeePhp: 0,
            ),
        ];
        int continued = 0;
        await pumpComponentRaw(
          tester,
          RequestLawyerStep(
            draft: const RequestDraft(
              purpose: AppointmentPurpose.consultation,
              notaryId: 'enp-0',
            ),
            lawyers: AsyncData<List<NotaryOption>>(many),
            onAny: () {},
            onLawyer: (_) {},
            onRetry: () {},
            onContinue: () => continued++,
          ),
        );

        final Finder button = find.byKey(const Key('request-lawyer-continue'));
        final Rect at = tester.getRect(button);
        // On screen without scrolling, while the list runs past the bottom.
        expect(at.bottom, lessThanOrEqualTo(667));
        expect(at.top, greaterThanOrEqualTo(0));
        expect(
          tester
              .getRect(
                find.byKey(
                  const Key('request-lawyer-enp-29'),
                  skipOffstage: false,
                ),
              )
              .top,
          greaterThan(667),
        );
        await tester.tap(button);
        await tester.pumpAndSettle();
        expect(continued, 1);
      },
    );

    testWidgets(
      'CON22-M13 the time step draws only the starts the whole length '
      'fits, and picking one records it',
      (WidgetTester tester) async {
        RequestDraft? next;
        await pump(
          tester,
          RequestTimeStep(
            draft: _consultation(),
            slots: AsyncData<LawyerOpenSlots>(_open),
            onDraftChanged: (RequestDraft d) => next = d,
            onRetry: () {},
            onContinue: () {},
            now: _z('00:00'),
          ),
        );
        String start(DateTime at) =>
            'request-time-start-${at.toIso8601String()}';
        expect(find.byKey(Key(start(_z('02:00')))), findsOneWidget);
        expect(
          find.byKey(Key(start(_z('02:30')))),
          findsNothing,
          reason: '10:30 for 90 minutes runs into the booked 11:30',
        );
        expect(find.byKey(Key(start(_z('04:00')))), findsNothing);

        await tapKey(tester, start(_z('02:00')));
        expect(next?.scheduledAt, _z('02:00'));
      },
    );

    testWidgets(
      'CON22-M14 a longer length that no longer fits the chosen start '
      'clears it',
      (WidgetTester tester) async {
        RequestDraft? next;
        await pump(
          tester,
          RequestTimeStep(
            draft: _consultation(minutes: 60, at: _z('02:30')),
            slots: AsyncData<LawyerOpenSlots>(_open),
            onDraftChanged: (RequestDraft d) => next = d,
            onRetry: () {},
            onContinue: () {},
            now: _z('00:00'),
          ),
        );
        await tapKey(tester, 'request-consultation-length-90');
        expect(next?.consultationDurationMinutes, 90);
        expect(next?.scheduledAt, isNull);
      },
    );

    testWidgets('CON22-M15 a day with no times says so and offers the next day '
        'that has some', (WidgetTester tester) async {
      await pump(
        tester,
        RequestTimeStep(
          draft: _consultation(minutes: 60),
          slots: AsyncData<LawyerOpenSlots>(_open),
          onDraftChanged: (RequestDraft _) {},
          onRetry: () {},
          onContinue: () {},
          now: _z('00:00'),
        ),
      );
      await tapKey(tester, 'request-time-day-10-13');
      expect(find.byKey(const Key('request-time-day-none')), findsOneWidget);

      await tapKey(tester, 'request-time-next-day');
      expect(
        find.byKey(
          Key('request-time-start-${_z('01:00', day: 14).toIso8601String()}'),
        ),
        findsOneWidget,
      );
    });

    testWidgets(
      'CON22-M17 when the first day with times is days away, the strip '
      'shows it and the times say which day they are on',
      (WidgetTester tester) async {
        await pump(
          tester,
          RequestTimeStep(
            draft: _consultation(minutes: 30),
            slots: AsyncData<LawyerOpenSlots>(_open),
            onDraftChanged: (RequestDraft _) {},
            onRetry: () {},
            onContinue: () {},
            // Fri 9 Oct, 08:00 in Manila: Friday to Sunday have no times.
            now: DateTime.utc(2026, 10, 9),
          ),
        );
        final Finder strip = find.byKey(const Key('request-time-days'));
        await tester.ensureVisible(strip);
        await tester.pumpAndSettle();
        final Rect visible = tester.getRect(strip);
        final Rect monday = tester.getRect(
          find.byKey(const Key('request-time-day-10-12')),
        );
        expect(
          monday.left >= visible.left && monday.right <= visible.right,
          isTrue,
          reason:
              'the selected day was off-screen to the right ($monday in $visible)',
        );
        expect(
          find.text(l10n.reqTimeStartsLabel('Monday, October 12')),
          findsOneWidget,
        );
      },
    );

    testWidgets('CON22-M16 the review names the lawyer and the time from start '
        'to end, and does not promise the pool', (WidgetTester tester) async {
      final DateTime at = _z('02:00');
      await tester.binding.setSurfaceSize(const Size(402, 2000));
      addTearDown(() => tester.binding.setSurfaceSize(null));
      await pumpComponentRaw(
        tester,
        RequestReviewStep(
          draft: _consultation(at: at),
          fee: null,
          onConfirm: () {},
        ),
      );
      expect(find.text('Atty. Maria Reyes'), findsOneWidget);
      expect(
        find.text(
          l10n.reqReviewWhenRange(
            PhFormats.date(at),
            PhFormats.time(at),
            PhFormats.time(at.add(const Duration(minutes: 90))),
          ),
        ),
        findsOneWidget,
      );
      expect(find.text(l10n.reqReviewIntroConsultation), findsNothing);
      expect(
        find.text(l10n.reqReviewIntroConsultationChosen('Atty. Maria Reyes')),
        findsOneWidget,
      );
    });
  });
}

/// Records every request and answers each with [answer].
class _Capture implements HttpClientAdapter {
  _Capture(this.answer);

  String answer;
  final List<Map<String, Object?>> bodies = <Map<String, Object?>>[];
  final List<Map<String, Object?>> queries = <Map<String, Object?>>[];

  @override
  void close({bool force = false}) {}

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    if (options.data case final Map<String, Object?> data) bodies.add(data);
    queries.add(Map<String, Object?>.of(options.queryParameters));
    return ResponseBody.fromString(
      answer,
      200,
      headers: <String, List<String>>{
        Headers.contentTypeHeader: <String>[Headers.jsonContentType],
      },
    );
  }
}
