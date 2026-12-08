// Stylelint: Standardregeln (moderne Schreibweisen, keine doppelten Selektoren, gültige Werte und Eigenschaften).
module.exports = {
  extends: ['stylelint-config-standard'],
  reportNeedlessDisables: true,
  reportInvalidScopeDisables: true,
  rules: {
    // Meldet Selektoren, die verschiedene Elemente treffen (z. B. ".tile .pic" und ".row .pic"), als Konflikt.
    // Hier durchweg Fehlalarme; Umsortieren würde nur das Risiko echter Kaskaden-Änderungen erhöhen.
    'no-descending-specificity': null
  }
};
