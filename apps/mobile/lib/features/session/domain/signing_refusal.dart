import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/shell/shell.dart';

/// The copy shown when the server refuses to open a signing page (`WN-294`).
///
/// **"Please check the details you entered" was being shown for all of them.** Every
/// precondition `initiateMeetingSigning` refuses on arrives as a 400 with no field marks —
/// "Signature fields have not been plotted yet", "DocOnChain project is required", "Could
/// not open signing: `<vendor fault>`" — and the shell's validation copy for an unmarked 400
/// asks the user to re-read a form that does not exist. Reported from a device as exactly
/// that sentence, from a screen with nothing on it to enter.
///
/// A function rather than a phrase inside the route, because it is a decision: which of
/// two approved strings a refusal gets, and getting it wrong is invisible until somebody
/// is mid-notarisation.
String signingRefusalCopy(AppL10n l10n, QFailure failure) {
  // `fieldErrors` empty is the test, not the kind alone: a 400 that *does* name a field is
  // a real validation failure and the shell's copy is right for it.
  if (failure.kind == FailureKind.validation && failure.fieldErrors.isEmpty) {
    // The server refused without something we can show, and the notary is on the call and
    // can start it from their side — which is true of all three refusals above.
    return l10n.vidSignRefusedUnknown;
  }
  return FailureCopy.of(l10n, failure).body;
}
