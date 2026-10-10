import 'dart:convert';
import 'dart:io';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/constants/api_constants.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/features/documents/data/document_picker.dart';
import 'package:mobile/features/documents/domain/document_source.dart';
import 'package:mobile/features/documents/presentation/screens/add_document_route.dart';
import 'package:mobile/features/help/presentation/screens/support_chat_screen.dart';
import 'package:mobile/features/messages/data/qchat.dart';

import '../../support/harness.dart';
import 'support/qchat_harness.dart';

/// QC-3 (PAL-114): a message can carry a file.
///
/// Built to decision D-2 (Miguel, 2026-10-10): the app's own picker (camera and files),
/// judged by the chat's limits (web's `upload-dm-attachment.ts`), and sent the way web
/// sends one: a message whose text is the file's name, carrying the file.
void main() {
  final AppL10n l10n = lookupAppL10n(AppLocale.english);

  String fileUrl(String id) => '${ApiConstants.versionedUrl}/files/$id';

  DirectMessage fromWire(Map<String, Object?> json) =>
      DirectMessage.fromJson(<String, Object?>{
        'id': 'm1',
        'senderId': 'peer',
        'senderName': 'Atty. Reyes',
        'createdAt': '2026-10-10T01:00:00Z',
        ...json,
      })!;

  group('QC3-T01 — a message reads its attachment', () {
    test('an image', () {
      final DirectMessage m = fromWire(<String, Object?>{
        'type': 'file',
        'content': 'Valid ID.jpg',
        'fileUrl': fileUrl('f-1'),
      });
      expect(m.fileObjectId, 'f-1');
      expect(m.isImageAttachment, isTrue);
      expect(m.attachmentName, 'Valid ID.jpg');
      // The name is on the attachment; it is not repeated as text.
      expect(m.caption, isNull);
    });

    test('a PDF', () {
      final DirectMessage m = fromWire(<String, Object?>{
        'type': 'file',
        'content': 'Deed of sale.pdf',
        'fileUrl': fileUrl('f-2'),
      });
      expect(m.hasAttachment, isTrue);
      expect(m.isImageAttachment, isFalse);
      expect(m.attachmentName, 'Deed of sale.pdf');
    });

    test('none', () {
      final DirectMessage m = fromWire(<String, Object?>{
        'type': 'text',
        'content': 'Hello',
        'fileUrl': null,
      });
      expect(m.hasAttachment, isFalse);
      expect(m.caption, 'Hello');
    });

    test('the server\'s stand-in name is not a file name', () {
      final DirectMessage m = fromWire(<String, Object?>{
        'type': 'file',
        'content': DirectMessage.sharedFilePlaceholder,
        'fileUrl': fileUrl('f-3'),
      });
      expect(m.attachmentName, isNull);
      expect(m.caption, isNull);
    });
  });

  group('QC3-T02 — the wire', () {
    test('send carries type file with a fileUrl, and text without', () async {
      final _Capture capture = _Capture();
      final HttpQChat chat = HttpQChat(Dio()..httpClientAdapter = capture);
      await chat.send('c1', 'ID.jpg', fileUrl: fileUrl('f-1'));
      await chat.send('c1', 'hello');
      final Map<String, Object?> withFile =
          capture.sent[0].data! as Map<String, Object?>;
      final Map<String, Object?> plain =
          capture.sent[1].data! as Map<String, Object?>;
      expect(withFile['type'], 'file');
      expect(withFile['fileUrl'], fileUrl('f-1'));
      expect(withFile['content'], 'ID.jpg');
      expect(plain['type'], 'text');
      expect(plain.containsKey('fileUrl'), isFalse);
    });

    test('an upload names the conversation and answers web\'s address for the '
        'file', () async {
      final Directory dir = await Directory.systemTemp.createTemp('qc3-');
      addTearDown(() => dir.delete(recursive: true));
      final File file = File('${dir.path}/id.jpg')
        ..writeAsBytesSync(<int>[1, 2, 3]);
      final _Capture capture = _Capture(answer: '{"fileObjectId":"f-9"}');
      final String url = await HttpQChat(Dio()..httpClientAdapter = capture)
          .uploadAttachment(
            'c1',
            ChosenDocument(
              path: file.path,
              mimeType: 'image/jpeg',
              sizeBytes: 3,
              displayName: 'Valid ID.jpg',
            ),
          );
      expect(url, fileUrl('f-9'));
      final RequestOptions sent = capture.sent.single;
      expect(sent.path, endsWith('/files/dm-attachment'));
      final FormData form = sent.data! as FormData;
      expect(
        form.fields,
        contains(
          isA<MapEntry<String, String>>()
              .having(
                (MapEntry<String, String> e) => e.key,
                'key',
                'conversation_id',
              )
              .having((MapEntry<String, String> e) => e.value, 'value', 'c1'),
        ),
      );
      expect(form.files.single.key, 'file');
      expect(form.files.single.value.filename, 'Valid ID.jpg');
    });

    test('QC3-T03 — an oversize or disallowed file is refused with no '
        'request made', () async {
      final _Capture capture = _Capture();
      final HttpQChat chat = HttpQChat(Dio()..httpClientAdapter = capture);
      const ChosenDocument tooBig = ChosenDocument(
        path: '/nowhere/big.pdf',
        mimeType: 'application/pdf',
        sizeBytes: DmAttachmentRules.maxBytes + 1,
        displayName: 'big.pdf',
      );
      const ChosenDocument heic = ChosenDocument(
        path: '/nowhere/photo.heic',
        mimeType: 'image/heic',
        sizeBytes: 1000,
        displayName: 'photo.heic',
      );
      expect(DmAttachmentRules.check(tooBig), DmAttachmentRefusal.tooLarge);
      expect(DmAttachmentRules.check(heic), DmAttachmentRefusal.unsupported);
      await expectLater(chat.uploadAttachment('c1', tooBig), throwsA(anything));
      await expectLater(chat.uploadAttachment('c1', heic), throwsA(anything));
      expect(capture.sent, isEmpty);
    });
  });

  group('QC3 — the thread', () {
    final DirectMessage webImage = fromWire(<String, Object?>{
      'id': 'w1',
      'type': 'file',
      'content': 'Valid ID.png',
      'fileUrl': fileUrl('img-1'),
    });
    final DirectMessage webPdf = fromWire(<String, Object?>{
      'id': 'w2',
      'type': 'file',
      'content': 'Deed of sale.pdf',
      'fileUrl': fileUrl('pdf-1'),
      'createdAt': '2026-10-10T02:00:00Z',
    });
    final DirectMessage webUnnamed = fromWire(<String, Object?>{
      'id': 'w3',
      'type': 'file',
      'content': DirectMessage.sharedFilePlaceholder,
      'fileUrl': fileUrl('doc-1'),
      'createdAt': '2026-10-10T03:00:00Z',
    });

    testWidgets(
      'QC3-T04 — an attachment sent from web appears on the phone: a '
      'picture inline, a PDF as a named row, an unnamed file as "Attachment"',
      (WidgetTester tester) async {
        final FakeQChat qchat = FakeQChat(
          threads: <String, List<DirectMessage>>{
            'c1': <DirectMessage>[webImage, webPdf, webUnnamed],
          },
        )..files = <String, Uint8List>{'img-1': _onePixelPng};
        await pumpMessages(tester, qchat: qchat, conversationId: 'c1');

        expect(
          find.descendant(
            of: find.byType(SupportChatScreen),
            matching: find.byType(Image),
          ),
          findsWidgets,
        );
        expect(find.text('Deed of sale.pdf'), findsOneWidget);
        expect(find.text(l10n.msgAttachmentUnnamed), findsOneWidget);
        // Never the stand-in as if someone had typed it.
        expect(find.text(DirectMessage.sharedFilePlaceholder), findsNothing);
      },
    );

    testWidgets('QC3-T05 — tapping a PDF row asks to open that message', (
      WidgetTester tester,
    ) async {
      DirectMessage? opened;
      await pumpComponent(
        tester,
        SupportChatScreen(
          messages: <DirectMessage>[webPdf],
          selfId: 'me',
          onSend: (String _) async => true,
          onBack: () {},
          onOpenAttachment: (DirectMessage m) => opened = m,
        ),
        chrome: PumpChrome.bare,
      );
      await tester.tap(find.text('Deed of sale.pdf'));
      await tester.pumpAndSettle();
      expect(opened?.id, 'w2');
    });

    testWidgets('QC3-T06 — a picked file is uploaded and sent as its own '
        'message, named, carrying the file', (WidgetTester tester) async {
      final FakeQChat qchat = FakeQChat();
      await pumpMessages(
        tester,
        qchat: qchat,
        conversationId: 'c1',
        overrides: [
          documentPickerProvider.overrideWithValue(
            const _Picker(
              ChosenDocument(
                path: '/tmp/id.jpg',
                mimeType: 'image/jpeg',
                sizeBytes: 2048,
                displayName: 'Valid ID.jpg',
              ),
            ),
          ),
        ],
      );
      await _attachAFile(tester, l10n);

      expect(qchat.uploaded, <String>['Valid ID.jpg']);
      expect(qchat.sent.single, ('c1', 'Valid ID.jpg'));
      expect(qchat.sentFileUrls.single, isNotNull);
      expect(find.text('Valid ID.jpg'), findsOneWidget);
    });

    testWidgets(
      'QC3-T07 — a refused file never uploads, and says which limit',
      (WidgetTester tester) async {
        final FakeQChat qchat = FakeQChat();
        await pumpMessages(
          tester,
          qchat: qchat,
          conversationId: 'c1',
          overrides: [
            documentPickerProvider.overrideWithValue(
              const _Picker(
                ChosenDocument(
                  path: '/tmp/scan.pdf',
                  mimeType: 'application/pdf',
                  sizeBytes: DmAttachmentRules.maxBytes + 1,
                  displayName: 'scan.pdf',
                ),
              ),
            ),
          ],
        );
        await _attachAFile(tester, l10n);

        expect(qchat.uploaded, isEmpty);
        expect(find.text(l10n.msgAttachTooLarge('10 MB')), findsOneWidget);
      },
    );

    testWidgets('QC3-T08 — a failed upload leaves the typed text in the '
        'composer and says so', (WidgetTester tester) async {
      final FakeQChat qchat = FakeQChat()..uploadFails = true;
      await pumpMessages(
        tester,
        qchat: qchat,
        conversationId: 'c1',
        overrides: [
          documentPickerProvider.overrideWithValue(
            const _Picker(
              ChosenDocument(
                path: '/tmp/id.jpg',
                mimeType: 'image/jpeg',
                sizeBytes: 2048,
                displayName: 'Valid ID.jpg',
              ),
            ),
          ),
        ],
      );
      await tester.enterText(find.byType(TextField), 'here is my ID');
      await _attachAFile(tester, l10n);

      expect(find.text(l10n.msgAttachFailed), findsOneWidget);
      expect(
        tester.widget<TextField>(find.byType(TextField)).controller!.text,
        'here is my ID',
      );
      expect(qchat.sent, isEmpty);
    });
  });
}

Future<void> _attachAFile(WidgetTester tester, AppL10n l10n) async {
  await tester.tap(find.byTooltip(l10n.msgAttach));
  await tester.pumpAndSettle();
  await tester.tap(find.text(l10n.docSourceFileTitle));
  await tester.pumpAndSettle();
}

class _Picker implements DocumentPicker {
  const _Picker(this.choice);
  final DocumentChoice choice;

  @override
  Future<DocumentChoice> choose(DocumentSource source) async => choice;
}

class _Capture implements HttpClientAdapter {
  _Capture({
    this.answer =
        '{"id":"m9","content":"x","createdAt":"2026-10-10T01:00:00Z"}',
  });
  final String answer;
  final List<RequestOptions> sent = <RequestOptions>[];

  @override
  void close({bool force = false}) {}

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    sent.add(options);
    return ResponseBody.fromString(
      answer,
      200,
      headers: <String, List<String>>{
        Headers.contentTypeHeader: <String>[Headers.jsonContentType],
      },
    );
  }
}

/// A 1x1 transparent PNG.
final Uint8List _onePixelPng = base64Decode(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
);
