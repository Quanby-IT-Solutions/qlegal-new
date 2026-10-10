import 'dart:convert';
import 'dart:io';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/session/data/docusign_return.dart';
import 'package:mobile/features/session/data/ien_signing_client.dart';
import 'package:mobile/features/session/presentation/widgets/session_signing_sheet.dart';

/// `WN-211` — signing opens the signer's own link, and says the server's words when it will not.
void main() {
  Widget sheet({
    String? signUrl,
    String? refusal,
    bool isBusy = false,
  }) => MaterialApp(
    theme: AppTheme.light(),
    locale: AppLocale.english,
    localizationsDelegates: AppL10n.localizationsDelegates,
    supportedLocales: AppLocale.supported,
    home: Scaffold(
      body: SessionSigningSheet(
        signUrl: signUrl,
        refusal: refusal,
        isBusy: isBusy,
        onClose: () {},
        // `WN-218` — the sheet now reports how the signing page ended. These cases
        // never reach it: each one is a refusal or a load, and no outcome is produced.
        onOutcome: (SigningOutcome _) {},
      ),
    ),
  );

  group('a refusal is shown in the server\'s own words', () {
    testWidgets('waiting on an earlier signer says exactly that', (
      WidgetTester tester,
    ) async {
      // The ENP screen said "wait for earlier signers to finish" while the client had no
      // button at all (`WN-210`). The client must hear the same sentence, not a guess.
      const String message =
          'Wait for earlier signers to finish before opening your signing link';
      await tester.pumpWidget(sheet(refusal: message));
      await tester.pump();
      expect(find.text(message), findsOneWidget);
    });

    testWidgets('already signed, and not assigned, are its words too', (
      WidgetTester tester,
    ) async {
      for (final String message in <String>[
        'You have already signed this document',
        'You are not assigned to sign this document',
      ]) {
        await tester.pumpWidget(sheet(refusal: message));
        await tester.pump();
        expect(find.text(message), findsOneWidget, reason: message);
      }
    });

    testWidgets('a refusal with no sentence gets ours, not an invented one', (
      WidgetTester tester,
    ) async {
      // Empty means the server refused without something worth showing. Putting words in
      // its mouth would state a reason nobody stands behind.
      await tester.pumpWidget(sheet(refusal: ''));
      await tester.pump();
      expect(
        find.textContaining("couldn't open your signing link"),
        findsOneWidget,
      );
      expect(find.textContaining('ask them'), findsOneWidget);
    });

    testWidgets('while it is being asked, it says so', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(sheet(isBusy: true));
      await tester.pump();
      expect(find.textContaining('Opening the signing page'), findsOneWidget);
    });
  });

  group('refusals go through the shell, not around it', () {
    test('the client catches no protocol exception of its own', () {
      // FND-6 keeps protocol errors inside ShellInterceptor, which maps them to copy
      // somebody approved. A feature printing a server's raw sentence is how internals
      // reach a user, however useful the sentence looked — and the gate refused exactly
      // that when this first tried to show the server's words verbatim.
      final String source = File(
        'lib/features/session/data/ien_signing_client.dart',
      ).readAsStringSync();
      expect(source, isNot(contains('on DioException')));
      expect(source, contains('FailureMapper.of'));
    });
  });

  group('where the document is', () {
    test('the file id comes from /attachments, not the appointment body', () {
      // `GET /appointments/{id}` answers documentsCount and no list. Looking for a
      // `bookingDocuments` array — which the *list* schema names — found nothing, and a
      // silent catch turned that into "no document", so the button never appeared
      // (`WN-212`).
      expect(
        HttpIenSigningReader.attachmentsEndpoint('apt-1'),
        endsWith('/appointments/apt-1/attachments'),
      );
      expect(
        HttpIenSigningReader.endpoint('apt-1'),
        endsWith('/appointments/apt-1'),
      );
    });

    test('the file id is read from the attachment rows', () {
      // **Exercised, not grepped.** The previous version searched the source for
      // `fileObjectId`; changing the field the loop actually read left that string
      // elsewhere in the file, so the test passed with the app broken (`WN-212`).
      //
      // `file-2` rather than `file-1`: the route orders by `desc(createdAt)`, so the
      // last row is the document the client attached first, and that is the one called
      // Document 1 (`WN-294`).
      expect(
        HttpIenSigningReader.firstFileObjectId(<Object?>[
          <String, Object?>{'fileObjectId': 'file-1', 'documentName': 'Test'},
          <String, Object?>{'fileObjectId': 'file-2'},
        ]),
        'file-2',
      );
    });

    test('an appointment body is not an attachment list', () {
      // `GET /appointments/{id}` answers documentsCount and no files. Reading it as a
      // list is what produced "this session has no document".
      expect(
        HttpIenSigningReader.firstFileObjectId(<String, Object?>{
          'documentsCount': 1,
        }),
        isNull,
      );
      expect(HttpIenSigningReader.firstFileObjectId(null), isNull);
      expect(
        HttpIenSigningReader.firstFileObjectId(<Object?>[
          <String, Object?>{'fileObjectId': ''},
        ]),
        isNull,
        reason: 'an empty id is not an id',
      );
    });

    test('the failure is no longer silent', () {
      final String route = File(
        'lib/features/session/presentation/screens/notarial_session_route.dart',
      ).readAsStringSync();
      // A button that does not appear, for a reason nothing records, is the shape that
      // cost two rounds here.
      expect(route, contains('[signing] could not read the document'));
    });
  });

  group('what the app asks for', () {
    test('the endpoint is the one the ENP screen uses', () {
      // `WN-210`: reading a contract tells you what a route does, not whether it is the
      // one. This is the path meeting-signers enforces the signing order on.
      expect(
        HttpIenSigningClient.endpoint('apt-1', 'doc-1'),
        endsWith('/sessions/meetings/apt-1/documents/doc-1/initiate-signing'),
      );
    });

    test(
      'the appointment sign-url response may be bare or oRPC-enveloped',
      () async {
        // `/appointments/{id}/ien-sign-url` is an oRPC route. Other session clients already
        // accept both shapes; this one did not, so a successful acknowledge could still
        // leave mobile thinking no signing URL existed.
        Future<SigningStep> read(Object body) => HttpIenSigningClient(
          Dio()..httpClientAdapter = _JsonAdapter(body),
        ).appointmentSignUrl(appointmentId: 'apt-1', documentFileId: 'doc-1');

        final SigningStep bare = await read(const <String, Object?>{
          'signDocumentUrl': 'https://sign.example/doc',
          'attestationRequired': false,
          'attestationComplete': true,
        });
        expect(bare.signUrl, 'https://sign.example/doc');
        expect(bare.needsAcknowledgement, isFalse);

        final SigningStep enveloped = await read(const <String, Object?>{
          'data': <String, Object?>{
            'signDocumentUrl': 'https://sign.example/doc',
            'attestationRequired': false,
            'attestationComplete': true,
          },
        });
        expect(enveloped.signUrl, 'https://sign.example/doc');
        expect(enveloped.needsAcknowledgement, isFalse);
      },
    );
  });
}

class _JsonAdapter implements HttpClientAdapter {
  const _JsonAdapter(this.body);

  final Object body;

  @override
  void close({bool force = false}) {}

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<List<int>>? requestStream,
    Future<void>? cancelFuture,
  ) async => ResponseBody.fromString(
    jsonEncode(body),
    200,
    headers: <String, List<String>>{
      Headers.contentTypeHeader: <String>['application/json'],
    },
  );
}
