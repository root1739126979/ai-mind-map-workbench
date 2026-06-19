import { describe, expect, it } from 'vitest';

import { RuntimeHealthMonitor } from '../../../src/modules/runtime-health/index.js';

describe('runtime health monitor', () => {
  it('starts healthy with graph viewing and manual editing available', () => {
    const monitor = new RuntimeHealthMonitor({ now: () => 0 });

    expect(monitor.getStatus()).toEqual({
      overall: 'healthy',
      dependencies: {
        direct_proxy: {
          state: 'healthy',
          consecutiveFailures: 0,
          circuit: 'closed',
        },
        managed_cli: {
          state: 'healthy',
          consecutiveFailures: 0,
          circuit: 'closed',
        },
      },
    });
    expect(monitor.describeFeatureAvailability()).toEqual({
      'ai.assist': 'available',
      'ai.generate': 'available',
      'ai.managed_cli': 'available',
      'graph.view': 'available',
      'graph.edit_manual': 'available',
    });
  });

  it('degrades AI features after a runtime failure without affecting formal graph viewing', () => {
    const monitor = new RuntimeHealthMonitor({ now: () => 0, failureThreshold: 3 });

    monitor.recordFailure('direct_proxy');

    expect(monitor.getStatus().overall).toBe('degraded');
    expect(monitor.getStatus().dependencies.direct_proxy).toMatchObject({
      state: 'degraded',
      consecutiveFailures: 1,
      circuit: 'closed',
    });
    expect(monitor.describeFeatureAvailability()).toMatchObject({
      'ai.assist': 'degraded',
      'ai.generate': 'degraded',
      'graph.view': 'available',
      'graph.edit_manual': 'available',
    });
  });

  it('opens the circuit and skips direct proxy calls after consecutive failures', () => {
    const monitor = new RuntimeHealthMonitor({ now: () => 1000, failureThreshold: 2, cooldownMs: 5000 });

    monitor.recordFailure('direct_proxy');
    expect(monitor.canCallRuntime('direct_proxy')).toBe(true);

    monitor.recordFailure('direct_proxy');

    expect(monitor.canCallRuntime('direct_proxy')).toBe(false);
    expect(monitor.getStatus().dependencies.direct_proxy).toMatchObject({
      state: 'unavailable',
      consecutiveFailures: 2,
      circuit: 'open',
      retryAfterMs: 6000,
    });
    expect(monitor.describeFeatureAvailability()).toMatchObject({
      'ai.assist': 'unavailable',
      'ai.generate': 'unavailable',
      'graph.view': 'available',
      'graph.edit_manual': 'available',
    });
  });

  it('allows a half-open trial after cooldown and recovers on success', () => {
    let now = 1000;
    const monitor = new RuntimeHealthMonitor({ now: () => now, failureThreshold: 2, cooldownMs: 5000 });

    monitor.recordFailure('direct_proxy');
    monitor.recordFailure('direct_proxy');
    expect(monitor.canCallRuntime('direct_proxy')).toBe(false);

    now = 6000;
    expect(monitor.canCallRuntime('direct_proxy')).toBe(true);
    expect(monitor.getStatus().dependencies.direct_proxy.circuit).toBe('half_open');

    monitor.recordSuccess('direct_proxy');

    expect(monitor.getStatus().dependencies.direct_proxy).toMatchObject({
      state: 'healthy',
      consecutiveFailures: 0,
      circuit: 'closed',
    });
    expect(monitor.describeFeatureAvailability()['ai.assist']).toBe('available');
  });

  it('tracks managed CLI independently from direct proxy', () => {
    const monitor = new RuntimeHealthMonitor({ now: () => 0, failureThreshold: 1 });

    monitor.recordFailure('managed_cli');

    expect(monitor.canCallRuntime('managed_cli')).toBe(false);
    expect(monitor.canCallRuntime('direct_proxy')).toBe(true);
    expect(monitor.getStatus().dependencies.managed_cli).toMatchObject({
      state: 'unavailable',
      circuit: 'open',
    });
    expect(monitor.describeFeatureAvailability()).toMatchObject({
      'ai.assist': 'available',
      'ai.generate': 'available',
      'ai.managed_cli': 'unavailable',
      'graph.view': 'available',
      'graph.edit_manual': 'available',
    });
  });
});
