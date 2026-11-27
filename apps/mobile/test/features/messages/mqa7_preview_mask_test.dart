import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/features/messages/data/qchat.dart';

/// MQA-7 F1 (iPhone, 2026-10-20): the Messages list showed a notarized document's PDF
/// password in the row preview ("... Document password: (the value) Notarization mode ...").
void main() {
  DmConversation conversation(String? preview) =>
      DmConversation(id: 'c1', lastMessagePreview: preview);

  test('the value after "password:" is masked, the label kept', () {
    expect(
      conversation(
        'doc.pdf Document password: Xy7#fake9Q Notarization mode: IEN',
      ).safePreview,
      'doc.pdf Document password: •••••• Notarization mode: IEN',
    );
  });

  test('any case, and "=" as well as ":"', () {
    expect(DmConversation.maskSecrets('PASSWORD=abc123'), 'PASSWORD=••••••');
    expect(
      DmConversation.maskSecrets('Your Password :  s3cret!'),
      'Your Password :  ••••••',
    );
  });

  test('a preview with no password is unchanged', () {
    expect(
      conversation('Your quote is ready.').safePreview,
      'Your quote is ready.',
    );
    expect(conversation(null).safePreview, isNull);
  });

  test('the Messages list draws the masked preview', () {
    final String source = File(
      'lib/features/help/presentation/screens/messages_screen.dart',
    ).readAsStringSync();
    expect(source, contains('conversation.safePreview'));
    expect(source, isNot(contains('conversation.lastMessagePreview')));
  });
}
