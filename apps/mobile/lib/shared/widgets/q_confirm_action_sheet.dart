import 'package:flutter/cupertino.dart';

/// What the user chose in [showQActionSheet]. Dismissing the sheet counts as [keep].
enum QActionSheetChoice {
  /// The blue default action: keep things as they are.
  keep,

  /// The optional middle action of a 3-action sheet.
  alternative,

  /// The last action, red when destructive.
  confirm,
}

/// The iOS-style confirmation action sheet used by the confirmations we redesign
/// (sign out, cancelling an ENP invite upload): a title question, an optional message,
/// a blue keep/continue default action and the confirm action in one group, with no
/// separate Cancel button. Dismissing the sheet counts as keeping things as they are.
///
/// This is not QConfirmationDialog (q_confirmation_dialog.dart), the SF-24 Material
/// confirmation dialog.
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
  final QActionSheetChoice choice = await showQActionSheet(
    context,
    title: title,
    message: message,
    keepLabel: keepLabel,
    confirmLabel: confirmLabel,
    isDestructive: isDestructive,
    sheetKey: sheetKey,
    keepKey: keepKey,
    confirmKey: confirmKey,
  );
  return choice == QActionSheetChoice.confirm;
}

/// The same sheet with an optional middle [alternativeLabel], for a choice between two
/// ways of going ahead (for example returning an upload to the pool or cancelling it
/// completely). Without [alternativeLabel] it is the 2-action confirm. All actions sit
/// in the one CupertinoActionSheet group, with no separate Cancel button.
Future<QActionSheetChoice> showQActionSheet(
  BuildContext context, {
  required String title,
  String? message,
  required String keepLabel,
  String? alternativeLabel,
  required String confirmLabel,
  bool isDestructive = true,
  Key? sheetKey,
  Key? keepKey,
  Key? alternativeKey,
  Key? confirmKey,
}) async {
  final String? messageText = message;
  final String? alternative = alternativeLabel;
  final QActionSheetChoice? choice =
      await showCupertinoModalPopup<QActionSheetChoice>(
        context: context,
        builder: (BuildContext sheetContext) => CupertinoActionSheet(
          key: sheetKey,
          title: Text(title),
          message: messageText == null ? null : Text(messageText),
          actions: <CupertinoActionSheetAction>[
            CupertinoActionSheetAction(
              key: keepKey,
              isDefaultAction: true,
              onPressed: () =>
                  Navigator.of(sheetContext).pop(QActionSheetChoice.keep),
              child: Text(keepLabel),
            ),
            if (alternative != null)
              CupertinoActionSheetAction(
                key: alternativeKey,
                onPressed: () => Navigator.of(
                  sheetContext,
                ).pop(QActionSheetChoice.alternative),
                child: Text(alternative),
              ),
            CupertinoActionSheetAction(
              key: confirmKey,
              isDestructiveAction: isDestructive,
              onPressed: () =>
                  Navigator.of(sheetContext).pop(QActionSheetChoice.confirm),
              child: Text(confirmLabel),
            ),
          ],
        ),
      );
  return choice ?? QActionSheetChoice.keep;
}
