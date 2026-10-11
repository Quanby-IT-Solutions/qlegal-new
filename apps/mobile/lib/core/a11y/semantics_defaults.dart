import 'package:flutter/material.dart';
import 'package:flutter/semantics.dart';
import 'package:flutter/services.dart';

/// The assistive-technology baseline (SF-30, SF-34, FR-GEN-08, DES-11).
///
/// FND-1's components already carry labels; FND-3 makes that a *rule* rather than a habit,
/// and supplies the three things a component cannot express on its own: an announcement
/// that is not attached to any widget, a modal that can always be left, and the
/// decorative-versus-informative decision for imagery.
class QSemantics {
  const QSemantics._();

  /// Announces [message] to the screen reader without attaching it to a widget.
  ///
  /// FR-GEN-08 requires "announced state changes". Some state changes have no widget to
  /// hang off: a background upload finishing, a session extended, a step auto-advancing.
  /// A `liveRegion` needs a widget that is on screen and changing; this does not.
  ///
  /// Used sparingly and deliberately. An announcement interrupts whatever the user is
  /// reading, so it is right for "your document is ready" and wrong for anything the user
  /// will reach by moving focus in a moment.
  ///
  /// [assertiveness] defaults to polite — the announcement waits its turn. Reserve
  /// `Assertiveness.assertive` for something the user must hear now, such as a session
  /// about to expire (SF-23), because it cuts off whatever they were listening to.
  static Future<void> announce(
    BuildContext context,
    String message, {
    Assertiveness assertiveness = Assertiveness.polite,
  }) async {
    if (message.isEmpty) return;
    await SemanticsService.sendAnnouncement(
      View.of(context),
      message,
      Directionality.of(context),
      assertiveness: assertiveness,
    );
  }

  /// One spoken label from several parts (NTF-19 finding 5).
  ///
  /// TalkBack reads a label and then puts its own ". " before the role ("Switch",
  /// "Button"), so a label must not end in a full stop: "finishes." was heard as
  /// "finishes.. Switch". Parts are trimmed, empty ones skipped (an empty body read as
  /// ". ." on the support card), a part's own closing full stop is dropped, and parts are
  /// joined with ". ", or a space after a part that ends in "?", "!" or "…" (QC-DEV-2: a
  /// "Sending…" status was otherwise followed by ". ").
  static String spoken(Iterable<String?> parts) {
    final StringBuffer out = StringBuffer();
    for (final String? raw in parts) {
      String part = (raw ?? '').trim();
      while (part.endsWith('.')) {
        part = part.substring(0, part.length - 1).trimRight();
      }
      if (part.isEmpty) continue;
      if (out.isNotEmpty) {
        final String sofar = out.toString();
        out.write(
          sofar.endsWith('?') || sofar.endsWith('!') || sofar.endsWith('…')
              ? ' '
              : '. ',
        );
      }
      out.write(part);
    }
    return out.toString();
  }

  /// Whether a screen reader is running.
  ///
  /// For behaviour that should differ — a carousel that autoplays for sighted users and
  /// waits for an explicit gesture otherwise. **Not** for deciding whether to add a
  /// label: labels are unconditional.
  static bool screenReaderOf(BuildContext context) =>
      MediaQuery.accessibleNavigationOf(context);

  /// Whether the OS has asked for bold text (SF-09).
  static bool boldTextOf(BuildContext context) =>
      MediaQuery.boldTextOf(context);

  /// Whether the OS has asked for increased contrast (SF-09).
  static bool highContrastOf(BuildContext context) =>
      MediaQuery.highContrastOf(context);
}

/// Imagery, classified for the accessibility layer (DES-11).
///
/// DES-11: "Mascot imagery MUST be decorative to the accessibility layer where it conveys
/// no information, and MUST carry a meaningful alternative description where it does."
///
/// The decision is forced at the call site by making it a type rather than an optional
/// parameter. An image with no classification does not compile, and "I forgot the
/// `semanticLabel`" and "this image is decorative" stop looking the same in a diff.
sealed class QImageSemantics {
  const QImageSemantics();

  /// The image carries no information — Qee waving on the welcome screen.
  ///
  /// Hidden from the accessibility layer entirely. A screen reader announcing "image" for
  /// every decorative illustration is the noise SF-30's "no 'button, button' elements"
  /// clause is aimed at.
  const factory QImageSemantics.decorative() = _DecorativeImage;

  /// The image carries information the user needs — the head-turn guidance in the
  /// liveness check, an ID framed correctly versus incorrectly.
  ///
  /// The description must convey *what the image tells the user*, not what it depicts:
  /// "Turn your head slowly to the right", not "an owl turning its head".
  const factory QImageSemantics.informative(String description) =
      _InformativeImage;

  /// Wraps [child] according to the classification.
  Widget wrap(Widget child);
}

class _DecorativeImage extends QImageSemantics {
  const _DecorativeImage();

  @override
  Widget wrap(Widget child) => ExcludeSemantics(child: child);
}

class _InformativeImage extends QImageSemantics {
  const _InformativeImage(this.description)
    : assert(
        description != '',
        'DES-11: an informative image must describe what it tells the user. If it tells '
        'them nothing, it is decorative — say so explicitly.',
      );

  final String description;

  @override
  Widget wrap(Widget child) =>
      Semantics(image: true, label: description, child: child);
}

/// A modal that can always be left (SF-34).
///
/// SF-34: "MUST NOT trap focus in any modal without an accessible, obvious means of
/// dismissal." Flutter's own barrier handles a tap outside and the system back gesture,
/// but neither is reachable by switch control or an external keyboard, and neither is
/// announced.
///
/// This adds the two that are: a labelled barrier the screen reader can find and activate,
/// and Escape. Together with the modal's own visible cancel action — which
/// [QConfirmationDialog] requires and puts first — that is three independent ways out, of
/// which at least one works for every input method.
class QModalScope extends StatelessWidget {
  const QModalScope({
    super.key,
    required this.child,
    required this.dismissLabel,
    required this.onDismiss,
  }) : assert(
         dismissLabel != '',
         'SF-34: the means of dismissal must be *obvious*, which means announced.',
       );

  final Widget child;

  /// What the screen reader announces for the way out — "Close, keep document".
  final String dismissLabel;

  /// Leaves the modal. Never null: a modal with no way out is what SF-34 prohibits.
  final VoidCallback onDismiss;

  @override
  Widget build(BuildContext context) {
    return Shortcuts(
      shortcuts: const <ShortcutActivator, Intent>{
        SingleActivator(LogicalKeyboardKey.escape): DismissIntent(),
      },
      child: Actions(
        actions: <Type, Action<Intent>>{
          DismissIntent: CallbackAction<DismissIntent>(
            onInvoke: (DismissIntent intent) {
              onDismiss();
              return null;
            },
          ),
        },
        child: Semantics(
          scopesRoute: true,
          explicitChildNodes: true,
          // `namesRoute` would have the platform announce the modal on open, which is
          // what a screen-reader user needs to know a context change happened.
          child: FocusScope(
            autofocus: true,
            child: Stack(
              children: <Widget>[
                // The barrier as a labelled control rather than an invisible gesture
                // region: switch control and VoiceOver can both reach it, and it says
                // what it does.
                Positioned.fill(
                  child: Semantics(
                    button: true,
                    label: dismissLabel,
                    child: GestureDetector(
                      behavior: HitTestBehavior.opaque,
                      onTap: onDismiss,
                      child: const SizedBox.expand(),
                    ),
                  ),
                ),
                child,
              ],
            ),
          ),
        ),
      ),
    );
  }
}
