import 'package:flutter/cupertino.dart';

/// The iOS-style confirmation action sheet used by the confirmations we redesign
/// (sign out, cancelling an ENP invite upload): a title question, an optional message,
/// a blue keep/continue default action and the confirm action in one group, with no
/// separate Cancel button. Dismissing the sheet counts as keeping things as they are.
///
/// This is not QConfirmationDialog (q_confirmation_dialog.dart), the SF-24 Material
/// confirmation dialog with a separate safe option; that one stays for the flows that
/// use it.
///
/// Returns true only when the confirm action is chosen.
Future<bool> showQConfirmActionSheet(
  BuildContext context, {
  required String title,
  String? message,
  required String keepLabel,
  required String confirmLabel,
  bool isDestructive = true,
  Key? sheetKey,
  Key? keepKey,
  Key? confirmKey,
}) async {
  final String? messageText = message;
  final bool? choice = await showCupertinoModalPopup<bool>(
    context: context,
    builder: (BuildContext sheetContext) => CupertinoActionSheet(
      key: sheetKey,
      title: Text(title),
      message: messageText == null ? null : Text(messageText),
      actions: <CupertinoActionSheetAction>[
        CupertinoActionSheetAction(
          key: keepKey,
          isDefaultAction: true,
          onPressed: () => Navigator.of(sheetContext).pop(false),
          child: Text(keepLabel),
        ),
        CupertinoActionSheetAction(
          key: confirmKey,
          isDestructiveAction: isDestructive,
          onPressed: () => Navigator.of(sheetContext).pop(true),
          child: Text(confirmLabel),
        ),
      ],
    ),
  );
  return choice ?? false;
}
