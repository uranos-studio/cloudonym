// openapi-scopes.mjs 시험 — 생성기가 openapi.json 의 scope enum 을 손 범위까지 포함한 전체 SCOPES 로 맞추는지 본다.
// vitest 쪽 src/api/openapi.test.ts 가 「enum = Object.keys(SCOPES)」를 단언한다 — 여기는 생성기가 그 등식을 깨지 않음을 본다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { scopeIdsFromSources, syncScopeEnum, SCOPE_SOURCES } from './openapi-scopes.mjs';

const api = () => JSON.parse(readFileSync('public/openapi.json', 'utf-8'));
const enumOf = (a, schema) => a.components.schemas[schema].properties.scope.enum;

test('소스에서 읽은 범위 id 전체 = 지금 openapi scope enum (손 범위 · 들인 범위 모두)', () => {
  const ids = scopeIdsFromSources((f) => readFileSync(f, 'utf-8'));
  const a = api();
  const names = enumOf(a, 'NameItem');
  const wizard = enumOf(a, 'WizardItem');
  assert.deepEqual(names, wizard);
  assert.deepEqual([...names].sort(), [...ids].sort());
  assert.deepEqual([...wizard].sort(), [...ids].sort());
  for (const hand of ['azure:appconfiguration/configurationstores', 'azure:web/sites', 'aws:ecs_cluster', 'gcp:spanner_instance', 'azure:region']) assert.ok(ids.includes(hand), hand);
});

const schema = (ids) => ({ properties: { scope: { enum: ids } } });
const group = 'azure:management/managementgroups';
const old = ['azure:global', 'azure:web/sites', 'gcp:project'];
const current = [...old, group];

for (const [label, names, additions] of [
  ['두 스키마에 새 범위가 없다', old, [group]],
  ['NameItem만 최신이다', current, [group]],
  ['기존 목록과 새 목록에 중복이 있다', [...old, 'azure:global', 'azure:old/gone'], [group, group]],
]) {
  test(`syncScopeEnum — ${label}`, () => {
    const a = { components: { schemas: { NameItem: schema([...names]), WizardItem: schema([...old].reverse()) } } };
    const ids = [...old].reverse().concat(additions);
    assert.equal(syncScopeEnum(a, ids), a);
    assert.deepEqual(enumOf(a, 'NameItem'), current);
    assert.deepEqual(enumOf(a, 'WizardItem'), current);
    assert.notEqual(enumOf(a, 'NameItem'), enumOf(a, 'WizardItem'));
    const once = structuredClone(a);
    assert.deepEqual(syncScopeEnum(a, ids), once);
  });
}

test('SCOPE_SOURCES — scopes.ts 와 provider 별 손 · 들인 규칙 파일 전부', () => {
  for (const f of ['src/core/scopes.ts', 'src/core/rules/azure-manual.ts', 'src/core/rules/azure-intake.ts', 'src/core/rules/gcp-manual.ts', 'src/core/rules/gcp-intake.ts', 'src/core/rules/aws-manual.ts']) assert.ok(SCOPE_SOURCES.includes(f), f);
});
