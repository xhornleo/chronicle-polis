import test from 'node:test';
import assert from 'node:assert/strict';
import { AGES, formatAgeGridLabel } from '../assets/scripts/core/gameData';
import { SUPPORTED_LANGS, UI_STRINGS, normalizeLang, t, tr } from '../assets/scripts/core/i18n';

const extractPlaceholders = (s: string): string[] =>
  Array.from(new Set(s.match(/\{[a-zA-Z0-9_]+\}/g) ?? [])).sort();

test('UI_STRINGS has 100% EN/ZH/ES parity, non-empty values, and matching placeholders', () => {
  const keys = Object.keys(UI_STRINGS);
  assert.ok(keys.length > 100, 'dictionary has full UI coverage');

  const issues: string[] = [];
  for (const key of keys) {
    const entry = UI_STRINGS[key];
    for (const lang of SUPPORTED_LANGS) {
      if (typeof entry[lang] !== 'string' || entry[lang].trim().length === 0) {
        issues.push(`${key}.${lang}: empty`);
      }
    }
    const enPh = extractPlaceholders(entry.en);
    const zhPh = extractPlaceholders(entry.zh);
    const esPh = extractPlaceholders(entry.es);
    if (JSON.stringify(enPh) !== JSON.stringify(zhPh)) {
      issues.push(`${key}: zh placeholder mismatch (${zhPh.join(',')} vs ${enPh.join(',')})`);
    }
    if (JSON.stringify(enPh) !== JSON.stringify(esPh)) {
      issues.push(`${key}: es placeholder mismatch (${esPh.join(',')} vs ${enPh.join(',')})`);
    }
  }
  assert.deepEqual(issues, [], `i18n parity issues:\n${issues.join('\n')}`);
});

test('normalizeLang, tr interpolation, BiText t(), and formatAgeGridLabel', () => {
  assert.equal(normalizeLang('zh-CN'), 'zh');
  assert.equal(normalizeLang('es-MX'), 'es');
  assert.equal(normalizeLang('fr-FR'), 'en');
  assert.equal(normalizeLang(null), 'en');

  assert.equal(tr('hud.city_year', { cities: 4, year: 120 }, 'en'), '4C · Y120');
  assert.equal(tr('hud.city_year', { cities: 4, year: 120 }, 'zh'), '4城 · 120年');
  assert.equal(tr('hud.city_year', { cities: 4, year: 120 }, 'es'), '4C · A120');

  assert.equal(t({ en: 'Hello', zh: '你好', es: 'Hola' }, 'zh'), '你好');
  assert.equal(t({ en: 'Hello', zh: '你好' }, 'es'), 'Hello');

  const age0 = AGES[0];
  assert.ok(formatAgeGridLabel(age0, 'en').length > 0);
  assert.ok(formatAgeGridLabel(age0, 'zh').length > 0);
  assert.ok(formatAgeGridLabel(age0, 'es').length > 0);
});
