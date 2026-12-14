import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/navigation/app_router.dart';

/// `WN-170` — the upload stack was complete and joined to nothing at both ends.
///
/// Every piece existed and passed its own tests: the uploader, the queue, the two screens.
/// None of them were reachable. `UploadManager.enqueue` had no caller anywhere in the app,
/// `AddDocumentScreen` had no route, and `RequestDraft.bookingDocumentIds` was read by the
/// submit guard and written by nothing — so a notarisation request could not be submitted
/// and no test noticed, because each part was correct in isolation.
///
/// These assertions are about the wiring rather than any one part, which is exactly what
/// unit tests of the parts cannot see.
void main() {
  String read(String path) => File(path).readAsStringSync();

  /// Files that may legitimately mention a symbol without being a caller.
  List<String> callersOf(String symbol, {required List<String> excluding}) {
    final List<String> found = <String>[];
    for (final FileSystemEntity entity in Directory(
      'lib',
    ).listSync(recursive: true)) {
      if (entity is! File || !entity.path.endsWith('.dart')) continue;
      if (entity.path.endsWith('.g.dart')) continue;
      if (excluding.any(entity.path.endsWith)) continue;
      if (entity.readAsStringSync().contains(symbol)) found.add(entity.path);
    }
    return found;
  }

  group('DOC1-T23 — the upload stack is joined to the app', () {
    test('something enqueues an upload', () {
      expect(
        callersOf('.enqueue(', excluding: <String>['data/upload_manager.dart']),
        isNotEmpty,
        reason:
            'UploadManager was constructed by a provider and called by nothing, so no '
            'file the user chose could ever reach the server',
      );
    });

    test('the add-document page is gone; uploads start from the sheet (VD-29 v6)', () {
      final String router = read('lib/core/navigation/app_router.dart');
      expect(router, isNot(contains('AddDocumentRoute')));
      expect(router, isNot(contains('AppRoutes.addDocument')));
      expect(
        read(
          'lib/features/documents/presentation/sheet_uploads.dart',
        ),
        contains('documentIntakeProvider'),
        reason:
            'the sheet must reach the same intake the old add-document route used',
      );
    });

    test('the request draft is given its booking documents', () {
      expect(
        // MUL-3: the draft is given a document, which carries its files.
        callersOf(
          'withDocument(',
          excluding: <String>['domain/request_draft.dart'],
        ),
        isNotEmpty,
        reason:
            'submit() refuses when bookingDocumentIds is empty, and only the draft class '
            'itself ever mentioned the field — so every request failed validation before '
            'it was sent',
      );
    });

    test('the wizard offers the step an action', () {
      final String screen = read(
        'lib/features/request/presentation/screens/request_wizard_screen.dart',
      );
      expect(
        screen,
        contains('onAddDocument'),
        reason:
            'step one gated Continue on documentId, which nothing set outside a booking '
            'invitation — a dead end for every other user',
      );
    });
  });

  group('WN-190 — the live session is reachable from the document list', () {
    test('the list routes a live session to the lobby, not to the viewer', () {
      final String route = read(
        'lib/features/documents/presentation/screens/document_list_route.dart',
      );
      expect(
        route,
        contains('AppRoutes.sessionLobbyFor'),
        reason:
            'the notary had started the meeting and tapping the row opened DOC-3\'s '
            'document viewer — the user read their own file while the notary sat in an '
            'empty room',
      );
      expect(route, contains('PlainStatus.sessionLive'));
    });

    test('the router passes the appointment on to the lobby', () {
      final String router = read('lib/core/navigation/app_router.dart');
      expect(
        router,
        contains("queryParameters['appointmentId']"),
        reason:
            'SessionLobbyRoute has always taken an appointmentId and the router built it '
            'as `const SessionLobbyRoute()`, so its location and readiness checks were '
            'skipped for everyone who arrived',
      );
    });

    test('the built location is one go_router can read back', () {
      final Uri uri = Uri.parse(AppRoutes.sessionLobbyFor('appt-1'));
      expect(uri.path, AppRoutes.sessionLobby);
      expect(uri.queryParameters['appointmentId'], 'appt-1');
    });
  });
}
