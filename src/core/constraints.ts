// CSP 리소스 이름 규칙 표 (D9 · D14 · D18 · D19 · D20)
// 값은 CSP 공식 문서로 대조했다 — 표는 docs/rule-verification.md, 고친 것은 docs/decisions.md.
// pattern · forbidden · 길이 = CSP 물리 규칙(검증), allowed = 우리가 생성할 때 쓰는 문자 집합.
// 표 자체는 provider 별 파일(rules/gcp.ts · rules/aws.ts · rules/azure.ts)에 있고 여기서 합친다.
import type { Provider, ResourceRule } from './types';
import { lookup } from './dict';
import { NO_INVISIBLE } from './invisible.mjs';
import { GCP_RULES } from './rules/gcp';
import { AWS_RULES } from './rules/aws';
import { getAzureRules } from './rules/azure';

export { AWS_NAME_TAG } from './rules/aws';
export { WINDOWS_COMPUTER_NAME_DOC_URL, AZURE_RESERVED_DOC_URL } from './rules/azure';

const ACTIVE_RULES: Record<string, ResourceRule> = { ...GCP_RULES, ...AWS_RULES };
let allRulesCache: Record<string, ResourceRule> | undefined;
function allRules(): Record<string, ResourceRule> {
  return (allRulesCache ??= { ...ACTIVE_RULES, ...getAzureRules() });
}

/** 키 순서 = GCP · AWS · Azure — 분할 전 한 표의 순서와 같다(rulesFor · 트리 · 기준선이 이 순서를 쓴다).
 *  꺼진 Azure 규칙은 azure.* 키 조회나 전체 열거 때만 지연 초기화한다(Worker CPU p99 ③) */
export const RULES: Record<string, ResourceRule> = new Proxy({} as Record<string, ResourceRule>, {
  get(target, prop, receiver) {
    if (typeof prop === 'string') {
      if (Object.hasOwn(ACTIVE_RULES, prop)) return ACTIVE_RULES[prop];
      if (prop.startsWith('azure.')) {
        const az = getAzureRules();
        if (Object.hasOwn(az, prop)) return az[prop];
      }
    }
    return Reflect.get(target, prop, receiver);
  },
  has(_target, prop) {
    if (typeof prop !== 'string') return false;
    if (Object.hasOwn(ACTIVE_RULES, prop)) return true;
    return prop.startsWith('azure.') && Object.hasOwn(getAzureRules(), prop);
  },
  ownKeys() {
    return Reflect.ownKeys(allRules());
  },
  getOwnPropertyDescriptor(_target, prop) {
    if (typeof prop !== 'string') return undefined;
    if (prop.startsWith('azure.')) return Object.getOwnPropertyDescriptor(getAzureRules(), prop);
    return Object.getOwnPropertyDescriptor(ACTIVE_RULES, prop);
  },
});

/** 태그 · 라벨의 키 · 값 길이 한도 (문서로 대조했다)
 *  Azure 스토리지 계정만 키 128 — 엔진의 태그 키는 고정 다섯(11자 이하)이라 적용하지 않는다 (docs/decisions.md) */
const LABEL_LIMITS_AWS_DOC = 'https://docs.aws.amazon.com/tag-editor/latest/userguide/best-practices-and-strats.html#tag-conventions';

export const LABEL_LIMITS: Record<Provider, { key: number; value: number; docUrl: string }> = {
  aws: { key: 128, value: 256, docUrl: LABEL_LIMITS_AWS_DOC },
  azure: { key: 512, value: 256, docUrl: 'https://learn.microsoft.com/en-us/azure/azure-resource-manager/management/tag-resources#limitations' },
  gcp: { key: 63, value: 63, docUrl: 'https://docs.cloud.google.com/resource-manager/docs/labels-overview#requirements' },
};

/** AWS 태그 값에 쓸 수 있는 문자 — 문서: "letters, numbers, spaces representable in UTF-8, and the following characters: _ . : / = + - @".
 *  AWS API 가 공개하는 TagValue 패턴(`^([\p{L}\p{Z}\p{N}_.:/=+\-@]*)$`)과 같다. 서비스마다 다를 수 있고(EC2 는 더 넓다) 여기서는 일반 규칙을 따른다 — 무효를 유효로 내지 않는 쪽 (docs/decisions.md 2026-09-29)
 *  docUrl: https://docs.aws.amazon.com/tag-editor/latest/userguide/best-practices-and-strats.html#tag-conventions (LABEL_LIMITS.aws.docUrl 과 같은 쪽) */
export const AWS_TAG_VALUE = new RegExp(String.raw`${NO_INVISIBLE}^[\p{L}\p{Z}\p{N}_.:/=+\-@]*$`, 'u');
export const AWS_TAG_VALUE_DOC_URL = LABEL_LIMITS_AWS_DOC;

export function rulesFor(provider: Provider): ResourceRule[] {
  if (provider === 'gcp') return Object.values(GCP_RULES);
  if (provider === 'aws') return Object.values(AWS_RULES);
  if (provider === 'azure') return Object.values(getAzureRules());
  return [];
}

export function getRule(provider: Provider, resourceType: string): ResourceRule | undefined {
  const id = `${provider}.${resourceType}`;
  if (provider === 'gcp') return lookup(GCP_RULES, id);
  if (provider === 'aws') return lookup(AWS_RULES, id);
  if (provider === 'azure') return lookup(getAzureRules(), id);
  return undefined;
}
