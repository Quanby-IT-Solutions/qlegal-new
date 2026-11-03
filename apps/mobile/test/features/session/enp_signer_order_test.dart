import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/features/session/data/enp_session_documents.dart';
import 'package:mobile/features/session/data/ien_signing_client.dart';
import 'package:mobile/features/session/presentation/widgets/enp_session_documents_panel.dart';

import '../../support/harness.dart';

Future<List<Object?>> openPicker(
  WidgetTester tester, {
  List<Map<String, dynamic>> saved = const [],
}) async {
  tester.view.physicalSize = const Size(390, 844);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.resetPhysicalSize);
  addTearDown(tester.view.resetDevicePixelRatio);
  final writes = <Object?>[];
  final dio = Dio()
    ..interceptors.add(
      InterceptorsWrapper(
        onRequest: (o, h) {
          Object data;
          if (o.method == 'PUT') {
            writes.add(o.data);
            data = {};
          } else if (o.path.endsWith('/attachments')) {
            data = [
              {
                'fileObjectId': 'doc',
                'documentName': 'Document',
                'doconchainProjectUuid': 'project',
              },
            ];
          } else if (o.path.endsWith('/signer-participants')) {
            data = [
              {'userId': 'notary', 'displayName': 'Notary', 'role': 'enp'},
              {
                'userId': 'witness',
                'displayName': 'Witness',
                'role': 'guest',
                'intendedSignerRole': 'witness',
                'appearanceMode': 'in_person',
              },
              {
                'userId': 'principal',
                'displayName': 'Principal',
                'role': 'client',
                'intendedSignerRole': 'principal',
                'appearanceMode': 'remote',
              },
            ];
          } else {
            data = {
              'signers': o.path.endsWith('/signer-assignments') ? saved : [],
            };
          }
          h.resolve(Response(requestOptions: o, data: data));
        },
      ),
    );
  // The session's roster store, as the route holds it (MUL-10).
  final rosters = <String, MeetingDocumentSigners>{};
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
    ),
  );
  await tester.pumpAndSettle();
  await tester.tap(find.text('Assign signers'));
  await tester.pumpAndSettle();
  return writes;
}

Finder choice(String name) => find.widgetWithText(CheckboxListTile, name);
Finder get save => find.widgetWithText(FilledButton, 'Save signer assignments');
Finder row(String name) => find.byKey(ValueKey('signer-order-$name'));

void main() {
  testWidgets(
    'notary is required and last; a principal is required before saving',
    (tester) async {
      final writes = await openPicker(tester);
      final notary = tester.widget<CheckboxListTile>(choice('Notary'));
      expect(notary.value, isTrue);
      expect(notary.onChanged, isNull);
      expect(tester.widget<FilledButton>(save).onPressed, isNull);
      await tester.tap(choice('Witness'));
      await tester.pumpAndSettle();
      expect(tester.widget<FilledButton>(save).onPressed, isNull);
      await tester.tap(choice('Principal'));
      await tester.pumpAndSettle();
      expect(find.text('1. Principal'), findsOneWidget);
      expect(find.text('2. Witness'), findsOneWidget);
      final principalControls = tester.widgetList<IconButton>(
        find.descendant(
          of: row('principal'),
          matching: find.byType(IconButton),
        ),
      );
      expect(principalControls, hasLength(2));
      expect(principalControls.every((b) => b.onPressed == null), isTrue);
      await tester.scrollUntilVisible(
        row('notary'),
        150,
        scrollable: find.byType(Scrollable).last,
      );
      await tester.pumpAndSettle();
      expect(find.text('3. Notary'), findsOneWidget);
      final controls = tester.widgetList<IconButton>(
        find.descendant(of: row('notary'), matching: find.byType(IconButton)),
      );
      expect(controls, hasLength(2));
      expect(controls.every((b) => b.onPressed == null), isTrue);
      await tester.tap(save);
      await tester.pumpAndSettle();
      expect(writes, [
        {
          'signers': [
            {
              'userId': 'principal',
              'role': 'principal',
              'appearanceMode': 'remote',
            },
            {
              'userId': 'witness',
              'role': 'witness',
              'appearanceMode': 'in_person',
            },
            {'userId': 'notary', 'role': 'notary'},
          ],
        },
      ]);
      expect(tester.takeException(), isNull);
    },
  );

  testWidgets(
    'saved order and role changes keep principal first and notary last',
    (tester) async {
      final writes = await openPicker(
        tester,
        saved: [
          {'userId': 'notary', 'role': 'notary', 'signingOrder': 1},
          {
            'userId': 'witness',
            'role': 'witness',
            'signingOrder': 2,
            'appearanceMode': 'in_person',
          },
          {
            'userId': 'principal',
            'role': 'principal',
            'signingOrder': 3,
            'appearanceMode': 'remote',
          },
        ],
      );
      expect(find.text('1. Principal'), findsOneWidget);
      final principalRole = find.descendant(
        of: row('principal'),
        matching: find.byType(DropdownButtonFormField<String>),
      );
      await tester.ensureVisible(principalRole);
      await tester.tap(principalRole);
      await tester.pumpAndSettle();
      // The picker shows the role's label, not its wire value (MQA-10, iOS 11/3).
      await tester.tap(find.text('Witness').last);
      await tester.pumpAndSettle();
      expect(tester.widget<FilledButton>(save).onPressed, isNull);
      final witnessRole = find.descendant(
        of: row('witness'),
        matching: find.byType(DropdownButtonFormField<String>),
      );
      await tester.ensureVisible(witnessRole);
      await tester.tap(witnessRole);
      await tester.pumpAndSettle();
      await tester.tap(find.text('Principal').last);
      await tester.pumpAndSettle();
      expect(find.text('1. Witness'), findsOneWidget);
      // The dropdown must follow the signer when its row moves.
      expect(
        tester
            .widget<DropdownButtonFormField<String>>(witnessRole)
            .initialValue,
        'principal',
      );
      await tester.tap(save);
      await tester.pumpAndSettle();
      expect(writes, [
        {
          'signers': [
            {
              'userId': 'witness',
              'role': 'principal',
              'appearanceMode': 'in_person',
            },
            {
              'userId': 'principal',
              'role': 'witness',
              'appearanceMode': 'remote',
            },
            {'userId': 'notary', 'role': 'notary'},
          ],
        },
      ]);
      expect(tester.takeException(), isNull);
    },
  );
}
