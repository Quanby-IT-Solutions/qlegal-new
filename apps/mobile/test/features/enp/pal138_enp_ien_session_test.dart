import 'dart:async';
import 'dart:ui' show Tristate;

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/enp/data/enp_appointments.dart';
import 'package:mobile/features/enp/data/enp_ien_anchor.dart';
import 'package:mobile/features/liveness/data/daily_liveness_client.dart';
import 'package:mobile/features/liveness/presentation/daily_liveness_controller.dart';
import 'package:mobile/features/enp/data/enp_ien_session.dart';
import 'package:mobile/features/enp/presentation/enp_ien_session_screen.dart';
import 'package:mobile/features/session/presentation/widgets/enp_plotter_flow.dart';

/// IEN-6 (PAL-138): the notary prepares an in-person session on the phone.
///
/// A scripted server stands in for `/quicksign/{id}` and keeps state, so a save really
/// changes what the next GET returns, which is how "resume at the right step" is proved.
class _Server {
  _Server({this.signingMode = 'live'});

  String signingMode;
  String status = 'draft';
  String? uuid = 'dc-1';
  String? appointmentId;
  String? plotCompletedAt;
  List<Map<String, Object?>> signatories = [
    {
      'name': 'Pia Client',
      'email': 'pia@example.test',
      'role': 'principal',
      'order': 1,
      'signedAt': null,
    },
    {
      'name': 'Noel Notary',
      'email': 'enp@example.test',
      'role': 'notary',
      'order': 2,
      'signedAt': null,
    },
  ];
  final calls = <RequestOptions>[];

  /// A path suffix whose response is held until the completer is released.
  final gates = <String, Completer<void>>{};

  /// A path suffix that fails, with the body the server would send.
  final failures = <String, Map<String, Object?>>{};

  /// Finalise books the appointment and still throws.
  bool finalizeThrowsAfterBooking = false;

  Map<String, Object?> get project => {
    'id': 'p1',
    'title': 'Affidavit',
    'status': status,
    'signingMode': signingMode,
    'doconchainProjectUuid': uuid,
    'appointmentId': appointmentId,
    'plotCompletedAt': plotCompletedAt,
    'signatories': signatories,
  };

  Dio dio() => Dio()
    ..interceptors.add(
      InterceptorsWrapper(
        onRequest: (o, h) async {
          calls.add(o);
          for (final entry in gates.entries) {
            if (o.path.endsWith(entry.key)) await entry.value.future;
          }
          for (final entry in failures.entries) {
            if (o.path.endsWith(entry.key)) {
              h.reject(
                DioException(
                  requestOptions: o,
                  type: DioExceptionType.badResponse,
                  response: Response(
                    requestOptions: o,
                    statusCode: 422,
                    data: entry.value,
                  ),
                ),
              );
              return;
            }
          }
          Object? data = project;
          if (o.path.endsWith('/quote-signers')) {
            final body = o.data as Map;
            signatories = [
              signatories.firstWhere((s) => s['role'] == 'principal'),
              signatories.firstWhere((s) => s['role'] == 'notary'),
              for (final s in (body['additionalPrincipals'] as List))
                _row(s as Map, 'principal'),
              for (final s in (body['witnesses'] as List))
                _row(s as Map, 'witness'),
              for (final s in (body['additionalEnps'] as List))
                _row(s as Map, 'notary'),
            ];
            data = project;
          } else if (o.path.endsWith('/prepare-quicksign-signing') ||
              o.path.endsWith('/initiate-signing')) {
            uuid = 'dc-1';
            data = o.path.endsWith('/initiate-signing')
                ? project
                : {
                    'bootstrappedCount': 0,
                    'initiatedCount': 1,
                    'totalDocuments': 1,
                    'allReady': true,
                  };
          } else if (o.path.endsWith('/plot-link')) {
            data = {
              'plotLink': 'https://app.docusign.com/plot/abc',
              'projectUuid': 'dc-1',
            };
          } else if (o.path.endsWith('/plot-complete')) {
            plotCompletedAt = '2026-10-13T08:00:00Z';
            data = {'ok': true, 'plotCompletedAt': plotCompletedAt};
          } else if (o.path.endsWith('/finalize')) {
            appointmentId = 'apt-1';
            if (finalizeThrowsAfterBooking) {
              h.reject(
                DioException(
                  requestOptions: o,
                  type: DioExceptionType.badResponse,
                  response: Response(
                    requestOptions: o,
                    statusCode: 500,
                    data: {'message': 'Email provider timed out'},
                  ),
                ),
              );
              return;
            }
            data = {'appointmentId': 'apt-1'};
          } else if (o.path.endsWith('/document-review-requests/r1')) {
            data = review(['p1']);
          } else if (o.path.endsWith('/document-review-requests')) {
            data = [
              review(['p1']),
            ];
          }
          h.resolve(Response(requestOptions: o, data: data));
        },
      ),
    );

  static Map<String, Object?> _row(Map s, String role) => {
    'name': '${s['firstName']} ${s['lastName']}',
    'email': s['email'],
    'role': role,
    'order': 10,
    'signedAt': null,
  };

  /// A quote of three signers: notary, client and one witness.
  static Map<String, Object?> review(
    List<String> projectIds, {
    List<String> roles = const ['enp', 'principal', 'witness'],
  }) => {
    'id': 'r1',
    'title': 'Affidavit',
    'status': 'approved',
    'notarizationType': 'jurat',
    'sessionSignerRoles': roles,
    'files': [
      for (final (i, id) in projectIds.indexed)
        {
          'fileObjectId': 'f$i',
          'displayName': i == 0 ? 'Affidavit' : 'Deed $i',
          'sortOrder': projectIds.length - i,
          'quicksignProjectId': id,
          'notarizationType': i == 0 ? 'jurat' : null,
        },
    ],
  };
}

Future<void> _pump(
  WidgetTester tester,
  _Server server, {
  PlotterRunner? plotter,
  Widget? home,
}) async {
  tester.view.physicalSize = const Size(402, 874);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.resetPhysicalSize);
  addTearDown(tester.view.resetDevicePixelRatio);
  final dio = server.dio();
  await tester.pumpWidget(
    ProviderScope(
      retry: (int _, Object _) => null,
      overrides: [
        enpIenSessionClientProvider.overrideWithValue(EnpIenSessionClient(dio)),
        enpAppointmentsClientProvider.overrideWithValue(
          EnpAppointmentsClient(dio),
        ),
        // The anchor step (IEN-7) reads these once a session is prepared.
        enpAnchorClientProvider.overrideWithValue(EnpAnchorClient(dio)),
        dailyLivenessClientProvider.overrideWithValue(
          HttpDailyLivenessClient(dio),
        ),
        if (plotter != null) plotterRunnerProvider.overrideWithValue(plotter),
      ],
      child: MaterialApp(
        theme: AppTheme.light(),
        localizationsDelegates: AppL10n.localizationsDelegates,
        supportedLocales: AppL10n.supportedLocales,
        home:
            home ??
            const EnpIenSessionScreen(
              sessionEnpEmail: 'enp@example.test',
              reviewRequestId: 'r1',
            ),
      ),
    ),
  );
  await tester.pumpAndSettle();
}

Finder _text(String s) => find.text(s);
Finder _button(String label) => find.ancestor(
  of: find.text(label),
  matching: find.bySubtype<ButtonStyleButton>(),
);

/// Scrolls a control into view first: the cards are taller than a phone.
Future<void> _tap(WidgetTester tester, String label) async {
  await tester.ensureVisible(_button(label));
  await tester.pumpAndSettle();
  await tester.tap(_button(label));
}

bool _enabled(WidgetTester tester, String label) =>
    tester.widget<ButtonStyleButton>(_button(label)).onPressed != null;

Future<void> _fillWitness(WidgetTester tester) async {
  await tester.enterText(find.widgetWithText(TextField, 'First name'), 'Wes');
  await tester.enterText(
    find.widgetWithText(TextField, 'Last name'),
    'Witness',
  );
  await tester.enterText(
    find.widgetWithText(TextField, 'Email'),
    'wes@example.test',
  );
  await tester.pump();
}

void main() {
  group('request shapes (contract: quicksign.schema.ts)', () {
    test('quote-signers is a PUT of the three lists, trimmed', () async {
      final server = _Server();
      final client = EnpIenSessionClient(server.dio());
      await client.setQuoteSigners(
        'p1',
        additionalPrincipals: const [
          IenSigner(firstName: ' Ana ', lastName: 'Cruz', email: 'a@x.test '),
        ],
        additionalEnps: const [],
        witnesses: const [
          IenSigner(firstName: 'Wes', lastName: 'Witness', email: 'w@x.test'),
        ],
      );
      final call = server.calls.single;
      expect(call.method, 'PUT');
      expect(call.path, endsWith('/quicksign/p1/quote-signers'));
      expect(call.data, {
        'additionalPrincipals': [
          {'firstName': 'Ana', 'lastName': 'Cruz', 'email': 'a@x.test'},
        ],
        'additionalEnps': <Object?>[],
        'witnesses': [
          {'firstName': 'Wes', 'lastName': 'Witness', 'email': 'w@x.test'},
        ],
      });
    });

    test('plot-link and plot-complete are empty-body POSTs', () async {
      final server = _Server();
      final client = EnpIenSessionClient(server.dio());
      final link = await client.plotLink('p1');
      await client.plotComplete('p1');
      expect(link, startsWith('https://app.docusign.com/plot/abc'));
      expect(
        server.calls.map(
          (c) => '${c.method} ${c.path.split('/quicksign').last}',
        ),
        ['POST /p1/plot-link', 'POST /p1/plot-complete'],
      );
      expect(server.calls.every((c) => (c.data as Map).isEmpty), isTrue);
    });

    test('finalize is in_person and prepareOnly, with no schedule', () async {
      final server = _Server();
      await EnpIenSessionClient(
        server.dio(),
      ).finalizePrepare('p1', title: ' Affidavit ', notarizationType: 'jurat');
      final call = server.calls.single;
      expect(call.method, 'POST');
      expect(call.path, endsWith('/quicksign/p1/finalize'));
      expect(call.data, {
        'title': 'Affidavit',
        'notarizationType': 'jurat',
        'sessionMode': 'in_person',
        'prepareOnly': true,
      });
    });

    test('the QuickSign error code is read from data.quicksign.code', () {
      final error = DioException(
        requestOptions: RequestOptions(),
        response: Response(
          requestOptions: RequestOptions(),
          data: {
            'data': {
              'quicksign': {'code': 'SIGNER_NOT_REGISTERED'},
            },
          },
        ),
      );
      expect(ienErrorCode(error), 'SIGNER_NOT_REGISTERED');
      expect(ienErrorCode(StateError('x')), isNull);
    });
  });

  group('step is derived from server state', () {
    final witnessQuote = IenQuoteSlots.fromRoles(const [
      'enp',
      'principal',
      'witness',
    ]);

    IenProject project(_Server s) => IenProject.fromJson(s.project);

    test('slots drop the review principal and the session notary', () {
      final slots = IenQuoteSlots.fromRoles(const [
        'enp',
        'enp',
        'principal',
        'principal',
        'principal',
        'witness',
        'witness',
      ]);
      expect(slots.additionalEnps, 1);
      expect(slots.additionalPrincipals, 2);
      expect(slots.witnesses, 2);
      expect(IenQuoteSlots.fromRoles(const ['enp', 'principal']).editable, 0);
    });

    test('no witness saved yet: signers', () {
      expect(
        project(_Server()).step(witnessQuote, 'enp@example.test'),
        IenStep.signers,
      );
    });

    test('a quote with no extra signers goes straight to plot', () {
      final none = IenQuoteSlots.fromRoles(const ['enp', 'principal']);
      expect(project(_Server()).step(none, 'enp@example.test'), IenStep.plot);
    });

    test('witness saved, fields not placed: plot; placed: finalise', () {
      final s = _Server();
      s.signatories.add({
        'name': 'Wes Witness',
        'email': 'wes@example.test',
        'role': 'witness',
        'order': 3,
      });
      expect(project(s).step(witnessQuote, 'enp@example.test'), IenStep.plot);
      s.plotCompletedAt = '2026-10-13T08:00:00Z';
      expect(
        project(s).step(witnessQuote, 'enp@example.test'),
        IenStep.finalise,
      );
    });

    test('an appointment on the project: prepared', () {
      final s = _Server()..appointmentId = 'apt-1';
      expect(
        project(s).step(witnessQuote, 'enp@example.test'),
        IenStep.prepared,
      );
    });

    test('the session notary is not counted as an extra notary', () {
      final extras = project(_Server()).savedAdditionalEnps('ENP@example.test');
      expect(extras, isEmpty);
      expect(
        project(_Server()).savedAdditionalEnps('other@x.test'),
        hasLength(1),
      );
    });

    test('plot needs a provider project and a draft or pending status', () {
      expect(project(_Server()).plotReady, isTrue);
      expect(project(_Server()..uuid = null).plotReady, isFalse);
      expect(project(_Server()..status = 'completed').plotReady, isFalse);
    });
  });

  group('the screen', () {
    testWidgets('empty signers: the form shows, save and plot wait', (
      tester,
    ) async {
      await _pump(tester, _Server());
      expect(_text('Affidavit'), findsOneWidget);
      expect(_text('Witness 1'), findsOneWidget);
      expect(_text('Next'), findsOneWidget);
      expect(_enabled(tester, 'Save signers'), isFalse);
      expect(_text('Save the signers first.'), findsOneWidget);
      expect(_enabled(tester, 'Place signature fields'), isFalse);
      expect(_enabled(tester, 'Prepare signing session'), isFalse);
    });

    testWidgets('saving signers sends the PUT and persists on reload', (
      tester,
    ) async {
      final server = _Server();
      await _pump(tester, server);
      await _fillWitness(tester);
      expect(_enabled(tester, 'Save signers'), isTrue);
      await _tap(tester, 'Save signers');
      await tester.pumpAndSettle();

      final put = server.calls.singleWhere((c) => c.method == 'PUT');
      expect(put.data, {
        'additionalPrincipals': <Object?>[],
        'additionalEnps': <Object?>[],
        'witnesses': [
          {
            'firstName': 'Wes',
            'lastName': 'Witness',
            'email': 'wes@example.test',
          },
        ],
      });
      expect(_text('Signers saved.'), findsOneWidget);
      expect(_text('Witness 1: Wes Witness'), findsOneWidget);
      expect(_enabled(tester, 'Place signature fields'), isTrue);

      // Leave and come back: a fresh screen reads the saved witness from the server.
      await _pump(tester, server);
      expect(_text('Witness 1: Wes Witness'), findsOneWidget);
      expect(_text('Save signers'), findsNothing);
    });

    testWidgets('an invalid email keeps save off', (tester) async {
      await _pump(tester, _Server());
      await tester.enterText(
        find.widgetWithText(TextField, 'First name'),
        'Wes',
      );
      await tester.enterText(find.widgetWithText(TextField, 'Last name'), 'W');
      await tester.enterText(find.widgetWithText(TextField, 'Email'), 'nope');
      await tester.pump();
      expect(_enabled(tester, 'Save signers'), isFalse);
    });

    testWidgets('resume: signers saved, fields not placed shows plot next', (
      tester,
    ) async {
      final server = _Server()
        ..signatories.add({
          'name': 'Wes Witness',
          'email': 'wes@example.test',
          'role': 'witness',
          'order': 3,
        });
      await _pump(tester, server);
      expect(_text('Done'), findsOneWidget);
      expect(_text('Next'), findsOneWidget);
      expect(_text('Waiting'), findsOneWidget);
      expect(
        _text('Place the signature fields on the document.'),
        findsOneWidget,
      );
      expect(_enabled(tester, 'Place signature fields'), isTrue);
      expect(_enabled(tester, 'Prepare signing session'), isFalse);
      expect(_text('Place the signature fields first.'), findsOneWidget);
    });

    testWidgets('plot: "already been sent" is a calm note, never the raw reply', (
      tester,
    ) async {
      // The server passes DocOnChain's refusal through as text (merged-notarioph,
      // 2026-10-14). The fields are placed and sent; the provider will not reopen them.
      final server = _Server()
        ..signatories.add({
          'name': 'Wes Witness',
          'email': 'wes@example.test',
          'role': 'witness',
          'order': 3,
        })
        ..failures['/plot-link'] = {
          'message':
              'Could not open DocOnChain plotter: DC plot link 400: '
              '{"message":{"message":"Project has already been sent."}}',
        };
      await _pump(tester, server);
      await _tap(tester, 'Place signature fields');
      await tester.pumpAndSettle();
      expect(
        _text(
          "These fields are already sent to the signing provider, so they can't be moved now.",
        ),
        findsOneWidget,
      );
      expect(find.textContaining('DC plot link'), findsNothing);
      expect(
        server.calls.where((c) => c.path.endsWith('/plot-complete')),
        hasLength(1),
        reason: 'sent means plotted, so the step is recorded',
      );
    });

    testWidgets('plot: any other provider refusal reads in plain words', (
      tester,
    ) async {
      final server = _Server()
        ..signatories.add({
          'name': 'Wes Witness',
          'email': 'wes@example.test',
          'role': 'witness',
          'order': 3,
        })
        ..failures['/plot-link'] = {
          'message':
              'Could not open DocOnChain plotter: DC plot link 401: '
              '{"errors":[{"message":"E_UNAUTHORIZED_ACCESS"}]}',
        };
      await _pump(tester, server);
      await _tap(tester, 'Place signature fields');
      await tester.pumpAndSettle();
      expect(
        _text(
          "We couldn't open the field placement page. Try again in a moment.",
        ),
        findsOneWidget,
      );
      expect(find.textContaining('E_UNAUTHORIZED_ACCESS'), findsNothing);
    });

    testWidgets('plot: confirmed return records plot-complete', (tester) async {
      final server = _Server()
        ..signatories.add({
          'name': 'Wes Witness',
          'email': 'wes@example.test',
          'role': 'witness',
          'order': 3,
        });
      String? opened;
      await _pump(
        tester,
        server,
        plotter: (context, link) async {
          opened = link;
          return PlotterResult.confirmed;
        },
      );
      await _tap(tester, 'Place signature fields');
      await tester.pumpAndSettle();
      expect(opened, contains('docusign.com'));
      expect(opened, contains('app.docusign.com/plot/abc'));
      expect(
        server.calls.where((c) => c.path.endsWith('/plot-complete')),
        hasLength(1),
      );
      expect(_text('Signature fields placed.'), findsOneWidget);
      expect(_text('Re-open plotter'), findsOneWidget);
      expect(_enabled(tester, 'Prepare signing session'), isTrue);
    });

    testWidgets('plot: save or cancel in the plotter never records it', (
      tester,
    ) async {
      final server = _Server()
        ..signatories.add({
          'name': 'Wes Witness',
          'email': 'wes@example.test',
          'role': 'witness',
          'order': 3,
        });
      await _pump(
        tester,
        server,
        plotter: (_, _) async => PlotterResult.closedWithoutSending,
      );
      await _tap(tester, 'Place signature fields');
      await tester.pumpAndSettle();
      expect(
        server.calls.where((c) => c.path.endsWith('/plot-complete')),
        isEmpty,
      );
      expect(_text('Place signature fields'), findsOneWidget);
      expect(
        _text(
          'Plotting closed without sending. Open Plot signature fields to continue.',
        ),
        findsOneWidget,
      );
    });

    testWidgets('plot: the not-yet answer records nothing', (tester) async {
      final server = _Server()
        ..signatories.add({
          'name': 'Wes Witness',
          'email': 'wes@example.test',
          'role': 'witness',
          'order': 3,
        });
      await _pump(
        tester,
        server,
        plotter: (_, _) async => PlotterResult.notConfirmed,
      );
      await _tap(tester, 'Place signature fields');
      await tester.pumpAndSettle();
      expect(
        server.calls.where((c) => c.path.endsWith('/plot-complete')),
        isEmpty,
      );
    });

    testWidgets('without a provider project the plot step says so', (
      tester,
    ) async {
      final server = _Server()
        ..uuid = null
        ..signatories.add({
          'name': 'Wes Witness',
          'email': 'wes@example.test',
          'role': 'witness',
          'order': 3,
        });
      await _pump(tester, server);
      expect(_text('The signing project is not ready yet.'), findsOneWidget);
      expect(_enabled(tester, 'Place signature fields'), isFalse);
    });

    testWidgets(
      'finalise sends in_person prepareOnly and moves to the anchor',
      (tester) async {
        final server = _Server()
          ..plotCompletedAt = '2026-10-13T08:00:00Z'
          ..signatories.add({
            'name': 'Wes Witness',
            'email': 'wes@example.test',
            'role': 'witness',
            'order': 3,
          });
        await _pump(tester, server);
        expect(_enabled(tester, 'Prepare signing session'), isTrue);
        await _tap(tester, 'Prepare signing session');
        await tester.pumpAndSettle();
        final call = server.calls.singleWhere(
          (c) => c.path.endsWith('/finalize'),
        );
        expect(call.data, {
          'title': 'Affidavit',
          'notarizationType': 'jurat',
          'sessionMode': 'in_person',
          'prepareOnly': true,
        });
        expect(_text('Session prepared.'), findsWidgets);
        expect(_text('Signing location'), findsOneWidget);
        expect(_text('Prepare signing session'), findsNothing);
        expect(
          _text('Fields cannot change once the session is prepared.'),
          findsOneWidget,
        );
        // IEN-8: nothing to sign until the links are out, so no dead action.
        expect(_text('Open signing'), findsNothing);
      },
    );

    testWidgets('finalise that throws after booking is treated as prepared', (
      tester,
    ) async {
      final server = _Server()
        ..finalizeThrowsAfterBooking = true
        ..plotCompletedAt = '2026-10-13T08:00:00Z'
        ..signatories.add({
          'name': 'Wes Witness',
          'email': 'wes@example.test',
          'role': 'witness',
          'order': 3,
        });
      await _pump(tester, server);
      await _tap(tester, 'Prepare signing session');
      await tester.pumpAndSettle();
      expect(_text('Signing location'), findsOneWidget);
      expect(_text('Email provider timed out'), findsNothing);
    });

    testWidgets('resume: a prepared document opens at the anchor step', (
      tester,
    ) async {
      final server = _Server()
        ..appointmentId = 'apt-1'
        ..plotCompletedAt = '2026-10-13T08:00:00Z'
        ..signatories.add({
          'name': 'Wes Witness',
          'email': 'wes@example.test',
          'role': 'witness',
          'order': 3,
        });
      await _pump(tester, server);
      expect(_text('Done'), findsNWidgets(3));
      expect(_text('Signing location'), findsOneWidget);
      expect(_text('Save signers'), findsNothing);
    });

    testWidgets('a pre-signed document names the seal step instead', (
      tester,
    ) async {
      final server = _Server(signingMode: 'pre_signed')
        ..appointmentId = 'apt-1'
        ..plotCompletedAt = '2026-10-13T08:00:00Z'
        ..signatories.add({
          'name': 'Wes Witness',
          'email': 'wes@example.test',
          'role': 'witness',
          'order': 3,
        });
      await _pump(tester, server);
      // IEN-8: the heading and the (locked) action, not the old placeholder.
      expect(_text('Sign and seal'), findsNWidgets(2));
      expect(_text('Sign and seal (coming next)'), findsNothing);
      // Until every party confirms, the pre-signed card also offers the anchor, as the web
      // does: without it the server refuses each check-in (PAL-140 review, 2026-10-14).
      expect(_text('Signing location'), findsOneWidget);
    });

    testWidgets('signers lock once someone has signed', (tester) async {
      final server = _Server()
        ..signatories = [
          {
            'name': 'Pia Client',
            'email': 'pia@example.test',
            'role': 'principal',
            'order': 1,
            'signedAt': '2026-10-13T09:00:00Z',
          },
          {
            'name': 'Wes Witness',
            'email': 'wes@example.test',
            'role': 'witness',
            'order': 3,
            'signedAt': null,
          },
        ];
      await _pump(tester, server);
      expect(
        _text('Signers cannot change once someone has signed.'),
        findsOneWidget,
      );
      expect(_text('Edit signers'), findsNothing);
    });

    testWidgets('a rejected save shows the server message and keeps the form', (
      tester,
    ) async {
      final server = _Server()
        ..failures['/quote-signers'] = {
          'message': 'This document quote requires exactly 1 witness.',
        };
      await _pump(tester, server);
      await _fillWitness(tester);
      await _tap(tester, 'Save signers');
      await tester.pumpAndSettle();
      expect(
        _text('This document quote requires exactly 1 witness.'),
        findsOneWidget,
      );
      expect(_text('Save signers'), findsOneWidget);
      expect(_enabled(tester, 'Save signers'), isTrue);
    });

    testWidgets('an unregistered signer email gets the approved sentence', (
      tester,
    ) async {
      final server = _Server()
        ..failures['/quote-signers'] = {
          'message': 'raw',
          'data': {
            'quicksign': {'code': 'SIGNER_NOT_REGISTERED'},
          },
        };
      await _pump(tester, server);
      await _fillWitness(tester);
      await _tap(tester, 'Save signers');
      await tester.pumpAndSettle();
      expect(
        _text('A signer email must match a registered account.'),
        findsOneWidget,
      );
    });

    testWidgets('a failed load offers a retry', (tester) async {
      final server = _Server()
        ..failures['/document-review-requests/r1'] = {'message': 'Boom'};
      await _pump(tester, server);
      expect(_text('Boom'), findsOneWidget);
      server.failures.clear();
      await _tap(tester, 'Try again');
      await tester.pumpAndSettle();
      expect(_text('Affidavit'), findsOneWidget);
    });

    testWidgets('one card per document, in the review order', (tester) async {
      final server = _Server();
      final two = _Server.review(['p1', 'p1']);
      final dio = server.dio();
      dio.interceptors.insert(
        0,
        InterceptorsWrapper(
          onRequest: (o, h) {
            if (o.path.endsWith('/document-review-requests/r1')) {
              h.resolve(Response(requestOptions: o, data: two));
            } else {
              h.next(o);
            }
          },
        ),
      );
      tester.view.physicalSize = const Size(402, 874);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      await tester.pumpWidget(
        ProviderScope(
          retry: (int _, Object _) => null,
          overrides: [
            enpIenSessionClientProvider.overrideWithValue(
              EnpIenSessionClient(dio),
            ),
            enpAppointmentsClientProvider.overrideWithValue(
              EnpAppointmentsClient(dio),
            ),
          ],
          child: MaterialApp(
            theme: AppTheme.light(),
            localizationsDelegates: AppL10n.localizationsDelegates,
            supportedLocales: AppL10n.supportedLocales,
            home: const EnpIenSessionScreen(
              sessionEnpEmail: 'enp@example.test',
              reviewRequestId: 'r1',
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();
      // sortOrder is 2 for the first file and 1 for the second, so "Deed 1" leads.
      final titles = tester
          .widgetList<Text>(find.byType(Text))
          .map((t) => t.data)
          .where((t) => t == 'Affidavit' || t == 'Deed 1')
          .toList();
      expect(titles, ['Deed 1', 'Affidavit']);
    });

    testWidgets('opened from a tab row, the review is found by its project', (
      tester,
    ) async {
      final server = _Server();
      await _pump(
        tester,
        server,
        home: const EnpIenSessionScreen(
          sessionEnpEmail: 'enp@example.test',
          projectId: 'p1',
        ),
      );
      expect(
        server.calls.any(
          (c) =>
              c.method == 'GET' && c.path.endsWith('/document-review-requests'),
        ),
        isTrue,
      );
      expect(_text('Affidavit'), findsOneWidget);
      expect(_text('Witness 1'), findsOneWidget);
    });

    testWidgets('a row with no matching review still opens its project', (
      tester,
    ) async {
      final server = _Server();
      await _pump(
        tester,
        server,
        home: const EnpIenSessionScreen(
          sessionEnpEmail: 'enp@example.test',
          projectId: 'other',
        ),
      );
      expect(_text('Document 1'), findsOneWidget);
      // Default roles carry no extra signers, so the card starts at the plot step.
      expect(_text('This quote has no extra signers.'), findsOneWidget);
    });

    group('prepare documents', () {
      testWidgets('a fresh project shows the step and the card cannot plot', (
        tester,
      ) async {
        final server = _Server()
          ..uuid = null
          ..signatories.add({
            'name': 'Wes Witness',
            'email': 'wes@example.test',
            'role': 'witness',
            'order': 3,
          });
        await _pump(tester, server);
        expect(_text('Prepare documents'), findsNWidgets(2));
        expect(_enabled(tester, 'Place signature fields'), isFalse);
        expect(_text('The signing project is not ready yet.'), findsOneWidget);
      });

      testWidgets('preparing posts scope all and makes plot available', (
        tester,
      ) async {
        final server = _Server()
          ..uuid = null
          ..signatories.add({
            'name': 'Wes Witness',
            'email': 'wes@example.test',
            'role': 'witness',
            'order': 3,
          });
        await _pump(tester, server);
        await _tap(tester, 'Prepare documents');
        await tester.pumpAndSettle();
        final call = server.calls.singleWhere(
          (c) => c.path.endsWith(
            '/document-review-requests/r1/prepare-quicksign-signing',
          ),
        );
        expect(call.method, 'POST');
        expect(call.data, {'scope': 'all'});
        expect(_text('Prepare documents'), findsNothing);
        expect(_enabled(tester, 'Place signature fields'), isTrue);
      });

      testWidgets(
        'opened by project with no review, it initiates that project',
        (tester) async {
          final server = _Server()..uuid = null;
          await _pump(
            tester,
            server,
            home: const EnpIenSessionScreen(
              sessionEnpEmail: 'enp@example.test',
              projectId: 'other',
            ),
          );
          await _tap(tester, 'Prepare documents');
          await tester.pumpAndSettle();
          expect(
            server.calls.where(
              (c) => c.path.endsWith('/quicksign/other/initiate-signing'),
            ),
            hasLength(1),
          );
          expect(_text('Prepare documents'), findsNothing);
        },
      );

      testWidgets('the step card keeps a gap above the first document card', (
        tester,
      ) async {
        // Seen on an iPhone 17 simulator 2026-10-14: the two cards touched.
        await _pump(tester, _Server()..uuid = null);
        final cards = find.byType(Card);
        expect(cards, findsAtLeastNWidgets(2));
        final stepBottom = tester.getBottomLeft(cards.at(0)).dy;
        final docTop = tester.getTopLeft(cards.at(1)).dy;
        expect(docTop - stepBottom, greaterThanOrEqualTo(AppSpacing.md));
      });

      testWidgets('a failure shows the server message and keeps the step', (
        tester,
      ) async {
        final server = _Server()
          ..uuid = null
          ..failures['/prepare-quicksign-signing'] = {
            'message': 'Signing provider is down.',
          };
        await _pump(tester, server);
        await _tap(tester, 'Prepare documents');
        await tester.pumpAndSettle();
        expect(_text('Signing provider is down.'), findsOneWidget);
        expect(_enabled(tester, 'Prepare documents'), isTrue);
      });

      testWidgets('the commission-gap message is guidance, not an error', (
        tester,
      ) async {
        const message =
            'Add your roll number and NPN commission number in your profile.';
        final server = _Server()
          ..uuid = null
          ..failures['/prepare-quicksign-signing'] = {'message': message};
        await _pump(tester, server);
        await _tap(tester, 'Prepare documents');
        await tester.pumpAndSettle();
        final text = tester.widget<Text>(_text(message));
        expect(text.style, isNull);
      });

      testWidgets('an already-ready review hides the step', (tester) async {
        await _pump(tester, _Server());
        expect(_text('Prepare documents'), findsNothing);
      });

      testWidgets('a prepared or plotted project never asks again', (
        tester,
      ) async {
        await _pump(
          tester,
          _Server()
            ..uuid = null
            ..appointmentId = 'apt-1',
        );
        expect(_text('Prepare documents'), findsNothing);
      });
    });

    group('progress while the server works', () {
      Future<void> pressAndHold(
        WidgetTester tester,
        _Server server,
        String gate,
        String label,
        String busy,
      ) async {
        final release = server.gates[gate] = Completer<void>();
        await _tap(tester, label);
        await tester.pump();
        await tester.pump();
        // The pressed button shows the busy label with a spinner, and says so to a
        // screen reader.
        expect(find.text(busy), findsOneWidget);
        expect(
          find.descendant(
            of: find.ancestor(
              of: find.text(busy),
              matching: find.bySubtype<ButtonStyleButton>(),
            ),
            matching: find.byType(CircularProgressIndicator),
          ),
          findsOneWidget,
        );
        final node = tester.getSemantics(find.text(busy));
        expect(node.label, busy);
        expect(node.flagsCollection.isEnabled, Tristate.isFalse);
        // Every other action waits.
        for (final other in [
          'Save signers',
          'Place signature fields',
          'Prepare signing session',
        ]) {
          if (other == label || _button(other).evaluate().isEmpty) continue;
          expect(_enabled(tester, other), isFalse, reason: other);
        }
        release.complete();
        await tester.pumpAndSettle();
        expect(find.text(busy), findsNothing);
        expect(find.byType(CircularProgressIndicator), findsNothing);
      }

      testWidgets('finalise shows its progress, then clears', (tester) async {
        final server = _Server()
          ..plotCompletedAt = '2026-10-13T08:00:00Z'
          ..signatories.add({
            'name': 'Wes Witness',
            'email': 'wes@example.test',
            'role': 'witness',
            'order': 3,
          });
        await _pump(tester, server);
        await pressAndHold(
          tester,
          server,
          '/finalize',
          'Prepare signing session',
          'Preparing the session…',
        );
        expect(_text('Signing location'), findsOneWidget);
      });

      testWidgets('save signers shows its progress, then clears', (
        tester,
      ) async {
        final server = _Server();
        await _pump(tester, server);
        await _fillWitness(tester);
        await pressAndHold(
          tester,
          server,
          '/quote-signers',
          'Save signers',
          'Saving signers…',
        );
        expect(_text('Witness 1: Wes Witness'), findsOneWidget);
      });

      testWidgets('prepare documents shows its progress and holds the cards', (
        tester,
      ) async {
        final server = _Server()
          ..uuid = null
          ..signatories.add({
            'name': 'Wes Witness',
            'email': 'wes@example.test',
            'role': 'witness',
            'order': 3,
          });
        await _pump(tester, server);
        final release = server.gates['/prepare-quicksign-signing'] =
            Completer<void>();
        await _tap(tester, 'Prepare documents');
        await tester.pump();
        await tester.pump();
        expect(find.text('Preparing documents…'), findsOneWidget);
        expect(_enabled(tester, 'Place signature fields'), isFalse);
        release.complete();
        await tester.pumpAndSettle();
        expect(find.text('Preparing documents…'), findsNothing);
        expect(_enabled(tester, 'Place signature fields'), isTrue);
      });
    });
  });
}
