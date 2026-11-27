import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:mobile/features/session/data/session_video.dart';
import 'package:mobile/features/session/presentation/widgets/enp_session_documents_panel.dart';
import '../../support/harness.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/features/session/data/enp_session_documents.dart';
import 'package:mobile/features/session/data/ien_signing_client.dart';
import 'package:mobile/features/session/data/lobby_probes.dart';
import 'package:mobile/features/session/data/qsign_pages.dart';
import 'package:mobile/features/session/presentation/widgets/enp_plotter_flow.dart';

void main() {
  test('failed camera and microphone publishes can recover on retry', () async {
    var attempts = 0;
    final video = LiveKitSessionVideo(
      cameraEnableOverride: (_) async {
        if (attempts == 0) throw StateError('busy');
      },
      microphoneEnableOverride: (_) async {
        if (attempts == 0) throw StateError('busy');
      },
    );
    await video.setCamera(on: true);
    await video.setMicrophone(on: true);
    expect(video.state.hasCamera, isFalse);
    expect(video.state.hasMicrophone, isFalse);
    attempts++;
    await video.setCamera(on: true);
    await video.setMicrophone(on: true);
    expect(video.state.hasCamera, isTrue);
    expect(video.state.hasMicrophone, isTrue);
    expect(video.state.isCameraOn, isTrue);
    expect(video.state.isMicrophoneOn, isTrue);
    await video.disconnect();
  });
  test('no local participant does not count as a successful publish', () async {
    final video = LiveKitSessionVideo();
    await video.setCamera(on: true);
    await video.setMicrophone(on: true);
    expect(video.state.hasCamera, isFalse);
    expect(video.state.hasMicrophone, isFalse);
    await video.disconnect();
  });
  testWidgets(
    'ENP creates project, assigns signers and can access plotting on a phone',
    (tester) async {
      tester.view.physicalSize = const Size(390, 844);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      var project = false;
      var assigned = false;
      final calls = <RequestOptions>[];
      final dio = Dio()
        ..interceptors.add(
          InterceptorsWrapper(
            onRequest: (o, h) {
              calls.add(o);
              Object data = {};
              if (o.path.endsWith('/attachments')) {
                data = [
                  {
                    'fileObjectId': 'doc',
                    'documentName': 'Affidavit',
                    if (project) 'doconchainProjectUuid': 'project',
                  },
                ];
              } else if (o.path.endsWith('/create-project')) {
                expect(o.method, 'POST');
                project = true;
              } else if (o.path.endsWith('/signer-participants')) {
                data = [
                  {
                    'userId': 'client',
                    'displayName': 'Client One',
                    'email': 'c@example.test',
                    'role': 'client',
                  },
                  {
                    'userId': 'notary',
                    'displayName': 'Notary One',
                    'email': 'n@example.test',
                    'role': 'enp',
                  },
                ];
              } else if (o.method == 'PUT') {
                expect(o.data, {
                  'signers': [
                    {'userId': 'client', 'role': 'principal'},
                    {'userId': 'notary', 'role': 'notary'},
                  ],
                });
                assigned = true;
              } else {
                data = {
                  'signers': assigned
                      ? [
                          {
                            'userId': 'client',
                            'displayName': 'Client One',
                            'role': 'principal',
                            'status': 'current',
                          },
                        ]
                      : [],
                  'plotCompletedAt': null,
                };
              }
              h.resolve(Response(requestOptions: o, data: data));
            },
          ),
        );
      // The session's roster store, as the route holds it (MUL-10).
      final rosters = <String, MeetingDocumentSigners>{};
      final plotted = <Uri>[];
      await pumpComponentRaw(
        tester,
        EnpSessionDocumentsPanel(
          api: EnpSessionDocuments(dio),
          meetingId: 'apt',
          onSelectDocument: (_) {},
          rosterOf: (doc) => rosters[doc],
          readRoster: (doc) async => rosters[doc] = await HttpIenSigningClient(
            dio,
          ).signers(meetingId: 'apt', documentId: doc, awaitProviderSync: true),
          pages: QsignPages(Uri.parse('https://app.example.test')),
          plotter: (context, page) async {
            plotted.add(page);
            return PlotterResult.finished;
          },
        ),
      );
      await tester.pumpAndSettle();
      expect(find.text('Affidavit'), findsOneWidget);
      await tester.tap(find.text('Create signing project'));
      await tester.pumpAndSettle();
      expect(project, isTrue);
      await tester.tap(find.text('Assign signers'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Client One'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Notary One'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Save signer assignments'));
      await tester.pumpAndSettle();
      expect(assigned, isTrue);
      // The role and turn read as words, not wire values (MQA-10, iOS 11/3: the list
      // said "Client One · principal · current").
      expect(find.text('Client One · Principal · Current'), findsOneWidget);
      final plot = tester.widget<FilledButton>(
        find.widgetWithText(FilledButton, 'Plot signature fields'),
      );
      expect(plot.onPressed, isNotNull);

      // Plotting is the web's QSIGN page, opened in the app; the page records the
      // fields itself, so the app re-reads the documents and never marks it complete.
      final attachmentReads = calls
          .where((o) => o.path.endsWith('/attachments'))
          .length;
      await tester.tap(find.text('Plot signature fields'));
      await tester.pumpAndSettle();
      final page = plotted.single;
      expect(page.host, 'app.example.test');
      expect(page.path, '/appointments/apt/qsign-plot');
      expect(page.queryParameters, {
        'documentFileId': 'doc',
        'documentName': 'Affidavit',
        'returnTo': 'appointment',
      });
      expect(
        calls.where((o) => o.path.endsWith('/attachments')).length,
        greaterThan(attachmentReads),
      );
      expect(calls.where((o) => o.path.endsWith('/plot-complete')), isEmpty);
      expect(calls.where((o) => o.path.endsWith('/plot-link')), isEmpty);
      expect(tester.takeException(), isNull);
    },
  );

  test('join ticket preserves the server ENP role', () {
    final ticket = JoinTicket.fromJson({
      'token': 'private',
      'livekitUrl': 'wss://example.test',
      'livekitRoomName': 'room',
      'sessionRoomId': 'session',
      'participantRole': 'enp',
    });
    expect(ticket!.isEnp, isTrue);
    expect(ticket.participantRole, 'enp');
  });
}
