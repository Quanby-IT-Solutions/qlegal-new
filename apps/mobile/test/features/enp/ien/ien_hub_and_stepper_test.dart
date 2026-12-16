
import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/enp/data/enp_appointments.dart';
import 'package:mobile/features/enp/data/enp_ien_anchor.dart';
import 'package:mobile/features/enp/data/enp_ien_seal.dart';
import 'package:mobile/features/enp/data/enp_ien_session.dart';
import 'package:mobile/features/enp/presentation/enp_ien_session_screen.dart';
import 'package:mobile/features/enp/presentation/ien/ien_document_card.dart';
import 'package:mobile/features/liveness/data/daily_liveness_client.dart';
import 'package:mobile/features/liveness/presentation/daily_liveness_controller.dart';
import 'package:mobile/features/session/presentation/widgets/enp_plotter_flow.dart';

/// A scripted server for the session hub and the document stepper (ENP spec §4.17). The
/// project keeps state, so a placed field changes what the next read answers.
class _Server {
  String? plotCompletedAt;
  String? appointmentId;
  bool linksSent = false;
  final calls = <RequestOptions>[];

  Map<String, Object?> get project => {
    'id': 'p1',
    'title': 'Affidavit',
    'status': 'draft',
    'signingMode': 'live',
    'signingProvider': 'qsign',
    'doconchainProjectUuid': null,
    'appointmentId': appointmentId,
    'documentFileId': appointmentId == null ? null : 'file-1',
    'plotCompletedAt': plotCompletedAt,
    'principalSigningInviteSentAt': linksSent ? '2026-10-13T09:00:00Z' : null,
    'signatories': [
      {
        'name': 'Pia Client',
        'email': 'pia@example.test',
        'role': 'principal',
        'order': 1,
      },
      {
        'name': 'Noel Notary',
        'email': 'enp@example.test',
        'role': 'notary',
        'order': 2,
      },
    ],
  };

  Map<String, Object?> get review => {
    'id': 'r1',
    'title': 'Affidavit',
    'status': 'approved',
    'clientName': 'Pia Client',
    'notarizationType': 'jurat',
    'sessionSignerRoles': ['enp', 'principal'],
    'files': [
      {
        'fileObjectId': 'f0',
        'displayName': 'Affidavit',
        'sortOrder': 1,
        'quicksignProjectId': 'p1',
        'notarizationType': 'jurat',
      },
      {
        'fileObjectId': 'f1',
        'displayName': 'Deed',
        'sortOrder': 2,
        'quicksignProjectId': 'p1',
        'notarizationType': 'jurat',
      },
    ],
  };

  Dio dio() => Dio()
    ..interceptors.add(
      InterceptorsWrapper(
        onRequest: (o, h) {
          calls.add(o);
          Object? data = project;
          if (o.path.endsWith('/document-review-requests/r1')) data = review;
          if (o.path.endsWith('/sessions/liveness/daily/status')) {
            data = {'status': 'VERIFIED', 'isVerified': true};
          }
          h.resolve(Response(requestOptions: o, data: data));
        },
      ),
    );
}

Future<void> _pump(
  WidgetTester tester,
  _Server server, {
  PlotterRunner? plotter,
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
        enpAnchorClientProvider.overrideWithValue(EnpAnchorClient(dio)),
        enpIenSealClientProvider.overrideWithValue(EnpIenSealClient(dio)),
        dailyLivenessClientProvider.overrideWithValue(
          HttpDailyLivenessClient(dio),
        ),
        ienPlotCheckDelayProvider.overrideWithValue(Duration.zero),
        if (plotter != null) plotterRunnerProvider.overrideWithValue(plotter),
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
}

Finder _button(String label) => find.ancestor(
  of: find.text(label),
  matching: find.bySubtype<ButtonStyleButton>(),
);

void main() {
  group('session hub', () {
    testWidgets('summary, checklist, one row per document and Continue', (
      tester,
    ) async {
      await _pump(tester, _Server());
      expect(find.text('In-person session'), findsOneWidget);
      expect(find.text('Pia Client'), findsOneWidget);
      expect(find.text('2 documents · In-person'), findsOneWidget);
      expect(find.text('Before you start'), findsOneWidget);
      expect(find.text("Today's liveness check"), findsOneWidget);
      expect(find.text('Signing location'), findsOneWidget);
      expect(find.text('Documents · 2'), findsOneWidget);
      expect(find.text('Affidavit'), findsOneWidget);
      expect(find.text('Deed'), findsOneWidget);
      // A quote with no extra signers starts at the signature fields.
      expect(find.text('Step 2 of 7 · Signature fields'), findsNWidgets(2));
      expect(find.text('Next'), findsNWidgets(2));
      expect(find.text('Continue: Affidavit'), findsOneWidget);
    });

    testWidgets('a document row opens its stepper; back returns to the hub', (
      tester,
    ) async {
      await _pump(tester, _Server());
      await tester.tap(find.text('Deed'));
      await tester.pumpAndSettle();
      // Seven steps, one stepper.
      for (final title in [
        'Signers',
        'Signature fields',
        'Prepare session',
        'Signing location',
        'Send sign links',
        'Sign and seal',
        'Notarial book',
      ]) {
        expect(find.text(title), findsOneWidget, reason: title);
      }
      expect(find.textContaining('Step 2 of 7'), findsOneWidget);
      // The current step's one action sits in the sticky footer.
      expect(find.byKey(const Key('q-sticky-footer')), findsOneWidget);
      expect(_button('Place signature fields'), findsOneWidget);
      // Later steps say why they are locked.
      expect(find.text('Place the signature fields first.'), findsOneWidget);
      expect(find.text('Prepare the session first.'), findsNWidgets(3));

      await tester.pageBack();
      await tester.pumpAndSettle();
      expect(find.text('Documents · 2'), findsOneWidget);
    });
  });

  group('after the links are out', () {
    testWidgets(
      'steps 1-5 collapse; sign and seal is current with the handoff',
      (tester) async {
        final server = _Server()
          ..plotCompletedAt = '2026-10-13T08:00:00Z'
          ..appointmentId = 'apt-1'
          ..linksSent = true;
        await _pump(tester, server);
        await tester.tap(find.text('Continue: Affidavit'));
        await tester.pumpAndSettle();
        expect(find.text('Session prepared.'), findsOneWidget);
        expect(find.text('Location captured'), findsOneWidget);
        expect(find.text('Sign links sent'), findsOneWidget);
        expect(
          find.text('Opens after you have signed and sealed this document.'),
          findsOneWidget,
        );
        // The notary has nothing to press in the footer: parties are signing.
        expect(find.byKey(const Key('q-sticky-footer')), findsNothing);
        await tester.tap(_button('Hand over the sign links'));
        await tester.pumpAndSettle();
        expect(find.text('Hand over the sign link'), findsOneWidget);
        expect(find.byKey(const ValueKey('ienQr')), findsOneWidget);
      },
    );
  });

  group('plotter hand-off and return', () {
    testWidgets('finished and the server agrees: the step collapses', (
      tester,
    ) async {
      final server = _Server();
      await _pump(
        tester,
        server,
        plotter: (context, page) async {
          server.plotCompletedAt = '2026-10-13T08:00:00Z';
          return PlotterResult.finished;
        },
      );
      await tester.tap(find.text('Continue: Affidavit'));
      await tester.pumpAndSettle();
      await tester.tap(_button('Place signature fields'));
      await tester.pumpAndSettle();
      // The project was read again, and the footer moved on to the next step.
      expect(find.text('Signature fields placed.'), findsOneWidget);
      expect(_button('Prepare signing session'), findsOneWidget);
      expect(
        find.text('Fields saved so far are kept. Re-open plotter to finish.'),
        findsNothing,
      );
    });

    testWidgets('closed early: the step stays current and says fields are kept', (
      tester,
    ) async {
      final server = _Server();
      await _pump(
        tester,
        server,
        plotter: (context, page) async => PlotterResult.closed,
      );
      await tester.tap(find.text('Continue: Affidavit'));
      await tester.pumpAndSettle();
      final reads = server.calls
          .where((c) => c.path.endsWith('/quicksign/p1'))
          .length;
      await tester.tap(_button('Place signature fields'));
      await tester.pumpAndSettle();
      expect(
        find.text('Fields saved so far are kept. Re-open plotter to finish.'),
        findsOneWidget,
      );
      expect(_button('Place signature fields'), findsOneWidget);
      // Never trust the page alone: the server's project was read after the return.
      expect(
        server.calls.where((c) => c.path.endsWith('/quicksign/p1')).length,
        greaterThan(reads),
      );
    });

    testWidgets('a page that fails to open leaves a retry, not a dead button', (
      tester,
    ) async {
      final server = _Server();
      await _pump(
        tester,
        server,
        plotter: (context, page) async => throw StateError('no web view'),
      );
      await tester.tap(find.text('Continue: Affidavit'));
      await tester.pumpAndSettle();
      await tester.tap(_button('Place signature fields'));
      await tester.pumpAndSettle();
      expect(
        find.text(
          "We couldn't open the field placement page. Try again in a moment.",
        ),
        findsOneWidget,
      );
      expect(
        tester
            .widget<ButtonStyleButton>(_button('Place signature fields'))
            .onPressed,
        isNotNull,
      );
    });
  });
}
