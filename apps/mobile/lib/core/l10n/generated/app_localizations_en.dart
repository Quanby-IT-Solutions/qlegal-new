// ignore: unused_import
import 'package:intl/intl.dart' as intl;
import 'app_localizations.dart';

// ignore_for_file: type=lint

/// The translations for English (`en`).
class AppL10nEn extends AppL10n {
  AppL10nEn([String locale = 'en']) : super(locale);

  @override
  String get appTitle => 'QLegal';

  @override
  String get appTagline => 'Your Electronic Notarization Guide';

  @override
  String get commonContinue => 'Continue';

  @override
  String get commonBack => 'Back';

  @override
  String commonStepOf(int current, int total) {
    return 'Step $current of $total';
  }

  @override
  String routeNotFound(String location) {
    return 'Page not found: $location';
  }

  @override
  String get onbWelcomeGreeting => 'Hi! I\'m Qee. 👋';

  @override
  String get onbWelcomeIntro => 'I\'ll guide you through QLegal.';

  @override
  String get onbWelcomeReassurance =>
      'You don\'t need to be tech-savvy. I\'ll walk you through each step.';

  @override
  String get onbWelcomeAction => 'Let\'s get started';

  @override
  String get onbHowItWorksTitle => 'Here\'s how QLegal works';

  @override
  String get onbHowItWorksSubtitle =>
      'Notarize your documents online in just a few simple steps.';

  @override
  String get onbHowItWorksStepUpload => 'Upload your document';

  @override
  String get onbHowItWorksStepVerify => 'Verify your identity';

  @override
  String get onbHowItWorksStepMeet => 'Meet with a notary';

  @override
  String get onbHowItWorksStepReceive => 'Receive your notarized document';

  @override
  String get onbIntentTitle => 'What would you like to do today?';

  @override
  String get onbIntentSubtitle => 'This helps us personalize your experience.';

  @override
  String get onbIntentNotarize => 'Notarize a document';

  @override
  String get onbIntentSign => 'Sign a document';

  @override
  String get onbIntentInvited => 'I was invited to sign';

  @override
  String get onbIntentExploring => 'I\'m just exploring';

  @override
  String get onbNameTitle => 'What\'s your name?';

  @override
  String get onbNameSubtitle => 'Let\'s start with the basics.';

  @override
  String get onbNameFirstLabel => 'First name';

  @override
  String get onbNameFirstHint => 'Enter your first name';

  @override
  String get onbNameLastLabel => 'Last name';

  @override
  String get onbNameLastHint => 'Enter your last name';

  @override
  String get onbEmailTitle => 'What\'s your email?';

  @override
  String get onbEmailSubtitle =>
      'We\'ll use your email to secure your account and send important updates.';

  @override
  String get onbEmailLabel => 'Email address';

  @override
  String get onbEmailHint => 'Enter your email address';

  @override
  String get onbVerifyEmailTitle => 'Let\'s verify your email';

  @override
  String onbVerifyEmailSentTo(String email) {
    return 'We sent a verification link to $email';
  }

  @override
  String get onbVerifyEmailInstruction =>
      'Open your email and tap Verify my email to continue.';

  @override
  String get onbVerifyEmailOpenAction => 'Open Email';

  @override
  String get onbVerifyEmailNotReceived => 'Didn\'t receive the email?';

  @override
  String get onbVerifyEmailResend => 'Resend email';

  @override
  String get onbVerifyEmailChange => 'Change email';

  @override
  String get onbConsentTitle => 'Let\'s verify your identity';

  @override
  String get onbConsentExplanation =>
      'Because notarization is a legal process, we need to confirm that you are really you.';

  @override
  String get onbConsentAssuranceSecure => 'Secure & private';

  @override
  String get onbConsentAssuranceQuick => 'Quick & easy';

  @override
  String get onbConsentAssuranceCompliant => 'Legally compliant';

  @override
  String get onbIdCaptureTitle => 'Take a photo of your ID';

  @override
  String get onbIdCaptureInstruction => 'Place your ID inside the frame.';

  @override
  String get onbIdCaptureTipCorners => 'Make sure all corners are visible';

  @override
  String get onbIdCaptureTipGlare => 'Avoid glare and shadows';

  @override
  String get onbIdCaptureTipReadable => 'Make sure text is readable';

  @override
  String get onbLivenessTitle => 'One last quick check';

  @override
  String get onbLivenessSubtitle =>
      'Look at the camera and follow the instructions.';

  @override
  String get onbLivenessPromptTurnRight =>
      'Great! Now turn your head slightly to the right.';

  @override
  String get onbSuccessTitle => 'You\'re all set! 🎉';

  @override
  String get onbSuccessSubtitle =>
      'Your identity has been successfully verified.';

  @override
  String get onbSuccessNextSteps =>
      'You can now start notarizing or signing documents with QLegal.';

  @override
  String get onbSuccessAction => 'Go to QLegal';

  @override
  String get textSizeTitle => 'Text size';

  @override
  String get textSizeDescription =>
      'Choose the size that is easiest for you to read. It applies everywhere in the app.';

  @override
  String get textSizePreview => 'Your notarized document is ready to download.';

  @override
  String get textSizeStepNormal => 'Normal';

  @override
  String get textSizeStepLarge => 'Large';

  @override
  String get textSizeStepLarger => 'Larger';

  @override
  String get textSizeStepLargest => 'Largest';

  @override
  String get textSizeStepMaximum => 'Biggest';

  @override
  String textSizeStepSemantics(
    String label,
    int percent,
    int index,
    int total,
  ) {
    return '$label, $percent percent, $index of $total';
  }

  @override
  String get navHome => 'Home';

  @override
  String get navDocuments => 'Documents';

  @override
  String get navNotifications => 'Notifications';

  @override
  String get navHelp => 'Help';

  @override
  String get supportTitle => 'Need help?';

  @override
  String get supportSubtitle => 'We\'re here for you!';

  @override
  String get supportBody =>
      'Our support team is ready to assist you at any step of the way.';

  @override
  String get supportChatTitle => 'Chat with us';

  @override
  String get supportChatSubtitle => 'We usually reply within minutes.';

  @override
  String get supportCallTitle => 'Call us';

  @override
  String supportCallNumber(String number) {
    return '$number';
  }

  @override
  String supportCallHours(String hours) {
    return '$hours';
  }

  @override
  String get supportOpenLabel => 'Get help';

  @override
  String get supportCloseLabel => 'Close help';

  @override
  String get supportCallUnavailable =>
      'Our phone line isn\'t set up in this version yet. Chat with us instead — we\'re here for you.';

  @override
  String get supportCallbackTitle => 'Request a call back';

  @override
  String get supportCallbackBody =>
      'We\'re closed right now. Leave your number and we\'ll call you when we open.';

  @override
  String get supportProactiveTitle => 'Having trouble? Let us help.';

  @override
  String get supportProactiveDismiss => 'No thanks, I\'ll keep trying';

  @override
  String get supportOfflineNote =>
      'You\'re offline, but you can still call us.';

  @override
  String get securityNoticeTitle => 'Your data is safe with us.';

  @override
  String get securityNoticeBody =>
      'We use industry-standard security to protect your information and documents.';

  @override
  String get securityNoticeAction => 'Learn more about security';

  @override
  String get securityExplainerTitle => 'How we protect your data';

  @override
  String get securityExplainerUnavailable =>
      'The full details aren\'t in this version of the app yet. If you have a question about your data right now, we can answer it.';

  @override
  String securityExplainerVersion(String version) {
    return 'Version $version';
  }

  @override
  String get localeNameEnglish => 'English';
}

/// The translations for English (`en_XA`).
class AppL10nEnXa extends AppL10nEn {
  AppL10nEnXa() : super('en_XA');

  @override
  String get appTitle => '«QĻéğáļ ng»';

  @override
  String get appTagline => '«Ÿôûř Éļéçţřôñîç Ñôţářîžáţîôñ Ğûîðé ng ang mga sa»';

  @override
  String get commonContinue => '«Çôñţîñûé ng ang»';

  @override
  String get commonBack => '«Báçķ ng»';

  @override
  String commonStepOf(int current, int total) {
    return '«Šţép $current ôf $total ng ang»';
  }

  @override
  String routeNotFound(String location) {
    return '«Páğé ñôţ fôûñð: $location ng ang»';
  }

  @override
  String get onbWelcomeGreeting => '«Ĥî! Î\'m Qéé. 👋 ng ang»';

  @override
  String get onbWelcomeIntro =>
      '«Î\'ļļ ğûîðé ÿôû ţĥřôûğĥ QĻéğáļ. ng ang mga sa»';

  @override
  String get onbWelcomeReassurance =>
      '«Ÿôû ðôñ\'ţ ñééð ţô bé ţéçĥ-šávvÿ. Î\'ļļ ŵáļķ ÿôû ţĥřôûğĥ éáçĥ šţép. ng ang mga sa ay at ito para»';

  @override
  String get onbWelcomeAction => '«Ļéţ\'š ğéţ šţářţéð ng ang»';

  @override
  String get onbHowItWorksTitle => '«Ĥéřé\'š ĥôŵ QĻéğáļ ŵôřķš ng ang mga»';

  @override
  String get onbHowItWorksSubtitle =>
      '«Ñôţářîžé ÿôûř ðôçûméñţš ôñļîñé îñ ĵûšţ á féŵ šîmpļé šţépš. ng ang mga sa ay at ito»';

  @override
  String get onbHowItWorksStepUpload => '«Ûpļôáð ÿôûř ðôçûméñţ ng ang mga»';

  @override
  String get onbHowItWorksStepVerify => '«Véřîfÿ ÿôûř îðéñţîţÿ ng ang mga»';

  @override
  String get onbHowItWorksStepMeet => '«Mééţ ŵîţĥ á ñôţářÿ ng ang mga»';

  @override
  String get onbHowItWorksStepReceive =>
      '«Řéçéîvé ÿôûř ñôţářîžéð ðôçûméñţ ng ang mga sa»';

  @override
  String get onbIntentTitle =>
      '«Ŵĥáţ ŵôûļð ÿôû ļîķé ţô ðô ţôðáÿ? ng ang mga sa»';

  @override
  String get onbIntentSubtitle =>
      '«Ţĥîš ĥéļpš ûš péřšôñáļîžé ÿôûř éxpéřîéñçé. ng ang mga sa ay»';

  @override
  String get onbIntentNotarize => '«Ñôţářîžé á ðôçûméñţ ng ang mga»';

  @override
  String get onbIntentSign => '«Šîğñ á ðôçûméñţ ng ang»';

  @override
  String get onbIntentInvited => '«Î ŵáš îñvîţéð ţô šîğñ ng ang mga»';

  @override
  String get onbIntentExploring => '«Î\'m ĵûšţ éxpļôřîñğ ng ang mga»';

  @override
  String get onbNameTitle => '«Ŵĥáţ\'š ÿôûř ñámé? ng ang»';

  @override
  String get onbNameSubtitle => '«Ļéţ\'š šţářţ ŵîţĥ ţĥé bášîçš. ng ang mga sa»';

  @override
  String get onbNameFirstLabel => '«Fîřšţ ñámé ng ang»';

  @override
  String get onbNameFirstHint => '«Éñţéř ÿôûř fîřšţ ñámé ng ang mga»';

  @override
  String get onbNameLastLabel => '«Ļášţ ñámé ng ang»';

  @override
  String get onbNameLastHint => '«Éñţéř ÿôûř ļášţ ñámé ng ang mga»';

  @override
  String get onbEmailTitle => '«Ŵĥáţ\'š ÿôûř émáîļ? ng ang mga»';

  @override
  String get onbEmailSubtitle =>
      '«Ŵé\'ļļ ûšé ÿôûř émáîļ ţô šéçûřé ÿôûř áççôûñţ áñð šéñð împôřţáñţ ûpðáţéš. ng ang mga sa ay at ito para»';

  @override
  String get onbEmailLabel => '«Émáîļ áððřéšš ng ang»';

  @override
  String get onbEmailHint => '«Éñţéř ÿôûř émáîļ áððřéšš ng ang mga»';

  @override
  String get onbVerifyEmailTitle => '«Ļéţ\'š véřîfÿ ÿôûř émáîļ ng ang mga»';

  @override
  String onbVerifyEmailSentTo(String email) {
    return '«Ŵé šéñţ á véřîfîçáţîôñ ļîñķ ţô $email ng ang mga sa»';
  }

  @override
  String get onbVerifyEmailInstruction =>
      '«Ôpéñ ÿôûř émáîļ áñð ţáp Véřîfÿ mÿ émáîļ ţô çôñţîñûé. ng ang mga sa ay at ito»';

  @override
  String get onbVerifyEmailOpenAction => '«Ôpéñ Émáîļ ng ang»';

  @override
  String get onbVerifyEmailNotReceived =>
      '«Ðîðñ\'ţ řéçéîvé ţĥé émáîļ? ng ang mga»';

  @override
  String get onbVerifyEmailResend => '«Řéšéñð émáîļ ng ang»';

  @override
  String get onbVerifyEmailChange => '«Çĥáñğé émáîļ ng ang»';

  @override
  String get onbConsentTitle => '«Ļéţ\'š véřîfÿ ÿôûř îðéñţîţÿ ng ang mga»';

  @override
  String get onbConsentExplanation =>
      '«Béçáûšé ñôţářîžáţîôñ îš á ļéğáļ přôçéšš, ŵé ñééð ţô çôñfîřm ţĥáţ ÿôû ářé řéáļļÿ ÿôû. ng ang mga sa ay at ito para ng ang»';

  @override
  String get onbConsentAssuranceSecure => '«Šéçûřé & přîváţé ng ang»';

  @override
  String get onbConsentAssuranceQuick => '«Qûîçķ & éášÿ ng ang»';

  @override
  String get onbConsentAssuranceCompliant => '«Ļéğáļļÿ çômpļîáñţ ng ang»';

  @override
  String get onbIdCaptureTitle => '«Ţáķé á pĥôţô ôf ÿôûř ÎÐ ng ang mga»';

  @override
  String get onbIdCaptureInstruction =>
      '«Pļáçé ÿôûř ÎÐ îñšîðé ţĥé fřámé. ng ang mga sa»';

  @override
  String get onbIdCaptureTipCorners =>
      '«Máķé šûřé áļļ çôřñéřš ářé vîšîbļé ng ang mga sa»';

  @override
  String get onbIdCaptureTipGlare => '«Ávôîð ğļářé áñð šĥáðôŵš ng ang mga»';

  @override
  String get onbIdCaptureTipReadable =>
      '«Máķé šûřé ţéxţ îš řéáðábļé ng ang mga»';

  @override
  String get onbLivenessTitle => '«Ôñé ļášţ qûîçķ çĥéçķ ng ang mga»';

  @override
  String get onbLivenessSubtitle =>
      '«Ļôôķ áţ ţĥé çáméřá áñð fôļļôŵ ţĥé îñšţřûçţîôñš. ng ang mga sa ay at»';

  @override
  String get onbLivenessPromptTurnRight =>
      '«Ğřéáţ! Ñôŵ ţûřñ ÿôûř ĥéáð šļîğĥţļÿ ţô ţĥé řîğĥţ. ng ang mga sa ay at»';

  @override
  String get onbSuccessTitle => '«Ÿôû\'řé áļļ šéţ! 🎉 ng ang mga»';

  @override
  String get onbSuccessSubtitle =>
      '«Ÿôûř îðéñţîţÿ ĥáš bééñ šûççéššfûļļÿ véřîfîéð. ng ang mga sa ay at»';

  @override
  String get onbSuccessNextSteps =>
      '«Ÿôû çáñ ñôŵ šţářţ ñôţářîžîñğ ôř šîğñîñğ ðôçûméñţš ŵîţĥ QĻéğáļ. ng ang mga sa ay at ito para»';

  @override
  String get onbSuccessAction => '«Ğô ţô QĻéğáļ ng ang»';

  @override
  String get textSizeTitle => '«Ţéxţ šîžé ng ang»';

  @override
  String get textSizeDescription =>
      '«Çĥôôšé ţĥé šîžé ţĥáţ îš éášîéšţ fôř ÿôû ţô řéáð. Îţ áppļîéš évéřÿŵĥéřé îñ ţĥé ápp. ng ang mga sa ay at ito para ng ang»';

  @override
  String get textSizePreview =>
      '«Ÿôûř ñôţářîžéð ðôçûméñţ îš řéáðÿ ţô ðôŵñļôáð. ng ang mga sa ay at»';

  @override
  String get textSizeStepNormal => '«Ñôřmáļ ng»';

  @override
  String get textSizeStepLarge => '«Ļářğé ng»';

  @override
  String get textSizeStepLarger => '«Ļářğéř ng»';

  @override
  String get textSizeStepLargest => '«Ļářğéšţ ng»';

  @override
  String get textSizeStepMaximum => '«Bîğğéšţ ng»';

  @override
  String textSizeStepSemantics(
    String label,
    int percent,
    int index,
    int total,
  ) {
    return '«$label, $percent péřçéñţ, $index ôf $total ng ang»';
  }

  @override
  String get navHome => '«Ĥômé ng»';

  @override
  String get navDocuments => '«Ðôçûméñţš ng ang»';

  @override
  String get navNotifications => '«Ñôţîfîçáţîôñš ng ang»';

  @override
  String get navHelp => '«Ĥéļp ng»';

  @override
  String get supportTitle => '«Ñééð ĥéļp? ng ang»';

  @override
  String get supportSubtitle => '«Ŵé\'řé ĥéřé fôř ÿôû! ng ang mga»';

  @override
  String get supportBody =>
      '«Ôûř šûppôřţ ţéám îš řéáðÿ ţô áššîšţ ÿôû áţ áñÿ šţép ôf ţĥé ŵáÿ. ng ang mga sa ay at ito para»';

  @override
  String get supportChatTitle => '«Çĥáţ ŵîţĥ ûš ng ang»';

  @override
  String get supportChatSubtitle =>
      '«Ŵé ûšûáļļÿ řépļÿ ŵîţĥîñ mîñûţéš. ng ang mga sa»';

  @override
  String get supportCallTitle => '«Çáļļ ûš ng»';

  @override
  String supportCallNumber(String number) {
    return '$number';
  }

  @override
  String supportCallHours(String hours) {
    return '$hours';
  }

  @override
  String get supportOpenLabel => '«Ğéţ ĥéļp ng ang»';

  @override
  String get supportCloseLabel => '«Çļôšé ĥéļp ng ang»';

  @override
  String get supportCallUnavailable =>
      '«Ôûř pĥôñé ļîñé îšñ\'ţ šéţ ûp îñ ţĥîš véřšîôñ ÿéţ. Çĥáţ ŵîţĥ ûš îñšţéáð — ŵé\'řé ĥéřé fôř ÿôû. ng ang mga sa ay at ito para ng ang mga»';

  @override
  String get supportCallbackTitle => '«Řéqûéšţ á çáļļ báçķ ng ang mga»';

  @override
  String get supportCallbackBody =>
      '«Ŵé\'řé çļôšéð řîğĥţ ñôŵ. Ļéávé ÿôûř ñûmbéř áñð ŵé\'ļļ çáļļ ÿôû ŵĥéñ ŵé ôpéñ. ng ang mga sa ay at ito para ng»';

  @override
  String get supportProactiveTitle =>
      '«Ĥávîñğ ţřôûbļé? Ļéţ ûš ĥéļp. ng ang mga sa»';

  @override
  String get supportProactiveDismiss =>
      '«Ñô ţĥáñķš, Î\'ļļ ķéép ţřÿîñğ ng ang mga»';

  @override
  String get supportOfflineNote =>
      '«Ÿôû\'řé ôffļîñé, bûţ ÿôû çáñ šţîļļ çáļļ ûš. ng ang mga sa ay»';

  @override
  String get securityNoticeTitle => '«Ÿôûř ðáţá îš šáfé ŵîţĥ ûš. ng ang mga»';

  @override
  String get securityNoticeBody =>
      '«Ŵé ûšé îñðûšţřÿ-šţáñðářð šéçûřîţÿ ţô přôţéçţ ÿôûř îñfôřmáţîôñ áñð ðôçûméñţš. ng ang mga sa ay at ito para ng»';

  @override
  String get securityNoticeAction => '«Ļéářñ môřé ábôûţ šéçûřîţÿ ng ang mga»';

  @override
  String get securityExplainerTitle => '«Ĥôŵ ŵé přôţéçţ ÿôûř ðáţá ng ang mga»';

  @override
  String get securityExplainerUnavailable =>
      '«Ţĥé fûļļ ðéţáîļš ářéñ\'ţ îñ ţĥîš véřšîôñ ôf ţĥé ápp ÿéţ. Îf ÿôû ĥávé á qûéšţîôñ ábôûţ ÿôûř ðáţá řîğĥţ ñôŵ, ŵé çáñ áñšŵéř îţ. ng ang mga sa ay at ito para ng ang mga sa ay at ito»';

  @override
  String securityExplainerVersion(String version) {
    return '«Véřšîôñ $version ng ang»';
  }

  @override
  String get localeNameEnglish => '«Éñğļîšĥ ng»';
}
