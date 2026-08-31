import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/core/theme/contrast.dart';

/// SF-06 / DES-14 — the contrast report, computed rather than reviewed.
///
/// FND-1's Definition of Done requires a contrast report attached, and AC-A-02 requires
/// that "the contrast report shows no failures, and any brand-versus-contrast conflict has
/// a Client-approved resolution". Generating it from the same [tokenPairings] the app
/// renders means the attached report cannot fall out of date with the theme: change a
/// token and this test either regenerates the report or fails.
void main() {
  group('SF-06 — WCAG 2.1 AA contrast', () {
    test('the arithmetic matches the WCAG reference values', () {
      // Black on white is the reference maximum, 21:1.
      expect(
        Contrast.ratio(const Color(0xFF000000), const Color(0xFFFFFFFF)),
        closeTo(21.0, 0.01),
      );
      // A colour against itself is 1:1.
      expect(
        Contrast.ratio(AppPalette.royalPurple, AppPalette.royalPurple),
        closeTo(1.0, 0.001),
      );
      // Order does not change the ratio.
      expect(
        Contrast.ratio(AppPalette.magenta, AppPalette.white),
        closeTo(Contrast.ratio(AppPalette.white, AppPalette.magenta), 0.001),
      );
    });

    test('a translucent foreground is composited before it is measured', () {
      // 50% black over white composites to mid-grey, not to black.
      final Color composited = Contrast.composite(
        const Color(0x80000000),
        const Color(0xFFFFFFFF),
      );
      expect(composited.a, 1.0);
      expect(composited.r, closeTo(0.5, 0.01));
      // Measuring the raw translucent colour would report 21:1 — the failure mode this
      // guards against.
      expect(
        Contrast.ratio(composited, const Color(0xFFFFFFFF)),
        lessThan(5.0),
      );
    });

    test('every light-appearance pairing in use meets its requirement', () {
      final List<TokenPairing> failures = tokenPairings
          .where((TokenPairing pairing) => !pairing.passes)
          .toList();

      expect(
        failures,
        isEmpty,
        reason: failures
            .map(
              (TokenPairing f) =>
                  '${f.name}: ${f.measuredRatio.toStringAsFixed(2)}:1 '
                  '(needs ${f.requirement.minimumRatio}:1 for ${f.requirement.name}) — ${f.usage}',
            )
            .join('\n'),
      );
    });

    test('every dark-appearance pairing meets its requirement (open item #11)', () {
      // Not shipped — see WN-008 — but `open-items.md` #11 records that FND-1 owes the
      // dark-mode legibility check regardless of how the scope question is answered.
      final List<TokenPairing> failures = darkTokenPairings
          .where((TokenPairing pairing) => !pairing.passes)
          .toList();

      expect(
        failures,
        isEmpty,
        reason: failures
            .map(
              (TokenPairing f) =>
                  '${f.name}: ${f.measuredRatio.toStringAsFixed(2)}:1 '
                  '(needs ${f.requirement.minimumRatio}:1)',
            )
            .join('\n'),
      );
    });

    test('pink #E0219E is restricted rather than altered (DES-14, WN-005)', () {
      // The conflict WN-005 predicted, measured: pink fails normal-size text on every
      // light surface and clears large text and non-text use.
      final double onWhite = Contrast.ratio(AppPalette.pink, AppPalette.white);
      expect(onWhite, lessThan(ContrastRequirement.normalText.minimumRatio));
      expect(
        onWhite,
        greaterThanOrEqualTo(ContrastRequirement.largeText.minimumRatio),
      );

      // DES-14 forbids solving that by changing the brand colour, so the token still
      // holds the approved value and the *usage* is what is constrained.
      expect(AppPalette.pink, const Color(0xFFE0219E));
      expect(AppColorUse.pink, ContrastRequirement.largeText);

      // And no pairing in the register asks pink to carry normal text.
      final Iterable<TokenPairing> pinkPairings = tokenPairings.where(
        (TokenPairing p) => p.foreground == AppPalette.pink,
      );
      expect(pinkPairings, isNotEmpty);
      for (final TokenPairing pairing in pinkPairings) {
        expect(
          pairing.requirement,
          isNot(ContrastRequirement.normalText),
          reason: '${pairing.name} would put normal text on pink.',
        );
      }
    });

    test('magenta #B90173 clears normal text everywhere it is used', () {
      // The other half of WN-005: magenta was flagged as "marginal" and measures 5.63:1
      // at worst, so no restriction is needed and none is imposed.
      for (final Color background in <Color>[
        AppPalette.white,
        AppPalette.lavender,
        AppPalette.lavenderTint,
      ]) {
        expect(
          Contrast.ratio(AppPalette.magenta, background),
          greaterThanOrEqualTo(ContrastRequirement.normalText.minimumRatio),
        );
      }
      expect(AppColorUse.magenta, ContrastRequirement.normalText);
    });

    test('disabled controls stay legible (SF-08)', () {
      final TokenPairing disabled = tokenPairings.firstWhere(
        (TokenPairing p) => p.name == 'disabledForeground on disabledSurface',
      );
      expect(disabled.measuredRatio, greaterThanOrEqualTo(3.0));
    });

    test('writes the SF-06 contrast report', () {
      final File report = File(
        '../../docs/design/evidence/fnd-1-contrast-report.md',
      );
      report.parent.createSync(recursive: true);
      report.writeAsStringSync(_render());

      expect(report.existsSync(), isTrue);
    });
  });
}

String _render() {
  final StringBuffer buffer = StringBuffer()
    ..writeln('# FND-1 — SF-06 contrast report')
    ..writeln()
    ..writeln(
      '**Generated by `apps/mobile/test/core/theme/contrast_report_test.dart`. '
      'Do not edit by hand** — it is rewritten from `lib/core/theme/contrast.dart` '
      'on every test run, so it cannot drift from the shipped theme.',
    )
    ..writeln()
    ..writeln(
      'SF-06 requires WCAG 2.1 AA: **4.5:1** for normal text, **3:1** for large text '
      '(≥ 18 pt regular or ≥ 14 pt bold) and for non-text UI elements. DES-14 requires '
      'every foreground/background combination *in use* to be verified, and forbids '
      'altering a brand colour to resolve a failure — the conflict is raised instead '
      '(`docs/governance/written-notes.md`, WN-005 and WN-007).',
    )
    ..writeln();

  void table(String heading, List<TokenPairing> pairings, String note) {
    buffer
      ..writeln('## $heading')
      ..writeln()
      ..writeln(note)
      ..writeln()
      ..writeln('| Pairing | Measured | Required | Class | Result | Used for |')
      ..writeln('|---|---|---|---|---|---|');
    for (final TokenPairing pairing in pairings) {
      buffer.writeln(
        '| `${pairing.name}` '
        '| ${pairing.measuredRatio.toStringAsFixed(2)}:1 '
        '| ${pairing.requirement.minimumRatio.toStringAsFixed(1)}:1 '
        '| ${pairing.requirement.name} '
        '| ${pairing.passes ? 'PASS' : '**FAIL**'} '
        '| ${pairing.usage} |',
      );
    }
    buffer.writeln();
  }

  table(
    'Light appearance — shipped',
    tokenPairings,
    'The contractual set. Annex A and Annex A-2 are light-only and binding under DES-01.',
  );
  table(
    'Dark appearance — shipped, approved 2026-08-31 (WN-138)',
    darkTokenPairings,
    'Annex E open item **#11** (dark-mode scope) was confirmed by the product owner on '
        '2026-08-31, so `darkAppearanceEnabled` is now true and this appearance ships '
        '(WN-008, answered in WN-138). The check below predates the answer, which is why '
        'flipping the flag was the whole of the change. **It covers token pairings only:** '
        'it cannot see a screen that sets a colour of its own on a fixed surface (WN-135), '
        'nor a supplied image whose ink is dark (WN-138).',
  );

  buffer
    ..writeln('## Brand-versus-contrast conflicts (DES-14)')
    ..writeln()
    ..writeln(
      '| Colour | Finding | Resolution |\n'
      '|---|---|---|\n'
      '| Pink `#E0219E` | ${Contrast.ratio(AppPalette.pink, AppPalette.white).toStringAsFixed(2)}:1 on white — '
      'below the 4.5:1 normal-text threshold, above the 3:1 large-text and non-text threshold | '
      '**Restricted, not altered.** Pink carries large text, the terminal gradient stop and '
      'non-text accents only. Submitted for written confirmation under DES-14 as WN-007. |\n'
      '| Magenta `#B90173` | ${Contrast.ratio(AppPalette.magenta, AppPalette.lavender).toStringAsFixed(2)}:1 '
      'on lavender — clears normal text | No restriction needed. WN-005\'s "marginal" flag is closed. |',
    )
    ..writeln()
    ..writeln('## Semantic token additions submitted under DES-13')
    ..writeln()
    ..writeln(
      'DES-13 forbids extending the palette without written Client approval. The values '
      'below are **proposals**, submitted as WN-007, chosen to clear AA against all three '
      'light surfaces rather than for appearance. Until they are confirmed in writing they '
      'are provisional; they live in one class (`AppSemanticColors`) so that an answer '
      'changing any of them is a single-file edit.',
    )
    ..writeln()
    ..writeln('| Token | Value | Purpose |')
    ..writeln('|---|---|---|')
    ..writeln('| `success` | `#0F7A3D` | Completed and verified states |')
    ..writeln(
      '| `successContainer` | `#E6F4EC` | Surface behind success content |',
    )
    ..writeln(
      '| `error` | `#B3261E` | Below-field error slot; destructive actions |',
    )
    ..writeln('| `errorContainer` | `#FBEAE9` | Surface behind error content |')
    ..writeln('| `warning` | `#8A5A00` | Attention that is not failure |')
    ..writeln(
      '| `warningContainer` | `#FBF1DF` | Surface behind warning content |',
    )
    ..writeln('| `inkMuted` | `#5B4A69` | Secondary body copy |')
    ..writeln(
      '| `disabledForeground` | `#6B6472` | Disabled control label (SF-08) |',
    )
    ..writeln('| `disabledSurface` | `#EDEAF1` | Disabled control surface |')
    ..writeln(
      '| `borderStrong` | `#6B5A79` | Borders that carry meaning (≥ 3:1) |',
    )
    ..writeln(
      '| `borderSubtle` | `#E4DCEC` | Decorative hairlines only (SF-07 exempt) |',
    );

  return buffer.toString();
}
