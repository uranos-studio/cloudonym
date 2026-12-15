// 꺼진 Azure 규칙 지연 초기화 (Worker CPU p99 ③) — 기동 및 GCP · AWS 조회 시 Azure 규칙 표를 만들지 않는다
import { describe, it, expect } from 'vitest';
import { RULES, getRule, rulesFor } from './constraints';
import { isAzureRulesLoaded } from './rules/azure';
import { ruleIdList } from '../api/telemetry';

describe('Azure 규칙 지연 초기화', () => {
  it('모듈 로드 · telemetry 로드 · GCP/AWS 조회만으로는 Azure 규칙 표를 만들지 않는다', () => {
    expect(isAzureRulesLoaded()).toBe(false);
    expect(getRule('gcp', 'compute_instance')?.id).toBe('gcp.compute_instance');
    expect(getRule('aws', 'ec2_instance')?.id).toBe('aws.ec2_instance');
    expect(rulesFor('gcp').length).toBeGreaterThan(0);
    expect(rulesFor('aws').length).toBeGreaterThan(0);
    expect(RULES['gcp.compute_instance']?.id).toBe('gcp.compute_instance');
    expect(RULES['aws.ec2_instance']?.id).toBe('aws.ec2_instance');
    expect(Object.hasOwn(RULES, 'gcp.compute_instance')).toBe(true);
    expect(Object.hasOwn(RULES, 'aws.ec2_instance')).toBe(true);
    expect(Object.hasOwn(RULES, 'gcp.nope')).toBe(false);
    expect(ruleIdList(['gcp.subnet', 'azure.virtual_machine', 'azure.x'])).toEqual(['gcp.subnet']);
    expect(isAzureRulesLoaded()).toBe(false);
  });

  it('Azure 규칙 조회 · 전체 열거 시 초기화되고 GCP → AWS → Azure 순서를 유지한다', () => {
    const vm = getRule('azure', 'virtual_machine');
    expect(vm?.id).toBe('azure.virtual_machine');
    expect(isAzureRulesLoaded()).toBe(true);
    expect(RULES['azure.virtual_machine']).toBe(vm);
    expect(Object.hasOwn(RULES, 'azure.virtual_machine')).toBe(true);

    const keys = Object.keys(RULES);
    const providers = keys.map((k) => k.split('.')[0]);
    const firstAws = providers.indexOf('aws');
    const firstAzure = providers.indexOf('azure');
    expect(firstAws).toBeGreaterThan(0);
    expect(firstAzure).toBeGreaterThan(firstAws);
    expect(providers.slice(0, firstAws).every((p) => p === 'gcp')).toBe(true);
    expect(providers.slice(firstAws, firstAzure).every((p) => p === 'aws')).toBe(true);
    expect(providers.slice(firstAzure).every((p) => p === 'azure')).toBe(true);
  });
});
