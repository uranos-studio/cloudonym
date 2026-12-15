// WizardSettings AttachEditor disk remaining length hint (§3-4)
import { describe, it, expect } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { generateProject } from '../core/engine';
import { expandPlan, type WizardPlan } from '../core/wizard/plan';
import { PickPanel } from './WizardSettings';

const noopEdit = () => {};

function gcpPlan(system: string, purpose: string): WizardPlan {
  return {
    provider: 'gcp',
    project: { owner: 'platform', system, env: 'prod', region: 'ane3' },
    projectPicks: [],
    services: [{
      purpose,
      picks: [{
        preset: 'web',
        instances: [{ id: 's1', seq: '01', attach: { data: ['01'] } }],
      }],
    }],
  };
}

function renderPick(plan: WizardPlan, withResult = true): string {
  const results = withResult ? [generateProject(expandPlan(plan), plan.provider)] : undefined;
  return renderToStaticMarkup(createElement(PickPanel, {
    pick: plan.services[0]!.picks[0]!,
    at: { service: 0, pick: 0 },
    errors: [],
    edit: noopEdit,
    provider: plan.provider,
    plan,
    results,
  }));
}

describe('WizardSettings AttachEditor — disk remaining length hint', () => {
  it('shows parent length and remaining characters for data disks on valid GCP VM (63 - len - 8)', () => {
    // billing-shop-prod-ane3-gce-web-01 => 33 chars, 63 - 33 - 8 = 22 left
    const plan = gcpPlan('billing', 'shop');
    const html = renderPick(plan);
    expect(html).toContain('data-disk-length-hint');
    expect(html).toContain('33 chars · 22 left for data disks');
  });

  it('shows 0 left when parent VM name is exactly 55 characters', () => {
    // 55 - length('-prod-ane3-gce-web-01'(21)) = 34 => system(16) + '-' + purpose(17) = 34
    const plan = gcpPlan('abcdefghijklmnop', 'abcdefghijklmnopq');
    const result = generateProject(expandPlan(plan), 'gcp');
    const vm = result.items.find((i) => i.resourceType === 'compute_instance')!;
    expect(vm.valid).toBe(true);
    expect(vm.name.length).toBe(55);

    const html = renderToStaticMarkup(createElement(PickPanel, {
      pick: plan.services[0]!.picks[0]!,
      at: { service: 0, pick: 0 },
      errors: [],
      edit: noopEdit,
      provider: 'gcp',
      plan,
      results: [result],
    }));
    expect(html).toContain('55 chars · 0 left for data disks');
  });

  it('never displays a negative number when valid parent VM exceeds 55 chars (56..63)', () => {
    // 58 chars valid VM => 58 + 8 = 66 > 63 (3 over)
    const plan = gcpPlan('abcdefghijklmnopqr', 'abcdefghijklmnopqr');
    const result = generateProject(expandPlan(plan), 'gcp');
    const vm = result.items.find((i) => i.resourceType === 'compute_instance')!;
    expect(vm.valid).toBe(true);
    expect(vm.name.length).toBeGreaterThan(55);
    expect(vm.name.length).toBeLessThanOrEqual(63);

    const over = vm.name.length + 8 - 63;
    const html = renderToStaticMarkup(createElement(PickPanel, {
      pick: plan.services[0]!.picks[0]!,
      at: { service: 0, pick: 0 },
      errors: [],
      edit: noopEdit,
      provider: 'gcp',
      plan,
      results: [result],
    }));
    const hintText = /data-disk-length-hint="true"[^>]*>([^<]*)<\/p>/.exec(html)?.[1];
    expect(hintText).toBe(`${vm.name.length} chars · ${over} over the data disk limit (max 63)`);
    expect(hintText).not.toContain(`-${over}`);
  });

  it('hides the hint when parent VM is FAIL (valid: false)', () => {
    const plan = gcpPlan('billing', 'shop');
    const result = generateProject(expandPlan(plan), 'gcp');
    const failed = {
      ...result,
      valid: false,
      items: result.items.map((i) => (i.resourceType === 'compute_instance' ? { ...i, valid: false } : i)),
    };
    const html = renderToStaticMarkup(createElement(PickPanel, {
      pick: plan.services[0]!.picks[0]!,
      at: { service: 0, pick: 0 },
      errors: [],
      edit: noopEdit,
      provider: 'gcp',
      plan,
      results: [failed],
    }));
    expect(html).not.toContain('data-disk-length-hint');
  });

  it('hides the hint when result is not yet determined (undefined)', () => {
    const plan = gcpPlan('billing', 'shop');
    const html = renderPick(plan, false);
    expect(html).not.toContain('data-disk-length-hint');
  });

  it('uses child rule maxLength for AWS EC2 (EBS volume max 256)', () => {
    const plan: WizardPlan = {
      provider: 'aws',
      project: { owner: 'platform', system: 'billing', env: 'prod', region: 'apne2' },
      projectPicks: [],
      services: [{
        purpose: 'shop',
        picks: [{
          preset: 'web',
          instances: [{ id: 's1', seq: '01', attach: { data: ['01'] } }],
        }],
      }],
    };
    const result = generateProject(expandPlan(plan), 'aws');
    const ec2 = result.items.find((i) => i.resourceType === 'ec2_instance')!;
    expect(ec2.valid).toBe(true);
    const left = 256 - ec2.name.length - 8;
    const html = renderToStaticMarkup(createElement(PickPanel, {
      pick: plan.services[0]!.picks[0]!,
      at: { service: 0, pick: 0 },
      errors: [],
      edit: noopEdit,
      provider: 'aws',
      plan,
      results: [result],
    }));
    expect(html).toContain(`${ec2.name.length} chars · ${left} left for data disks`);
  });

  it('uses the tightest remaining length across multiple environments (dev 55 chars vs test 56 chars)', () => {
    const devPlan: WizardPlan = {
      provider: 'gcp',
      project: { owner: 'platform', system: 'abcdefghijklmnopq', env: 'dev', region: 'ane3' },
      projectPicks: [],
      services: [{
        purpose: 'abcdefghijklmnopq',
        picks: [{
          preset: 'web',
          instances: [{ id: 's1', seq: '01', attach: { data: ['01'] } }],
        }],
      }],
    };
    const testPlan: WizardPlan = { ...devPlan, project: { ...devPlan.project, env: 'test' } };
    const devRes = generateProject(expandPlan(devPlan), 'gcp');
    const testRes = generateProject(expandPlan(testPlan), 'gcp');
    const devVm = devRes.items.find((i) => i.resourceType === 'compute_instance')!;
    const testVm = testRes.items.find((i) => i.resourceType === 'compute_instance')!;
    expect(devVm.name.length).toBe(55);
    expect(testVm.name.length).toBe(56);

    const html = renderToStaticMarkup(createElement(PickPanel, {
      pick: devPlan.services[0]!.picks[0]!,
      at: { service: 0, pick: 0 },
      errors: [],
      edit: noopEdit,
      provider: 'gcp',
      plan: devPlan,
      results: [devRes, testRes],
    }));
    const hintText = /data-disk-length-hint="true"[^>]*>([^<]*)<\/p>/.exec(html)?.[1];
    expect(hintText).toBe('56 chars · 1 over the data disk limit (max 63)');
  });
});
