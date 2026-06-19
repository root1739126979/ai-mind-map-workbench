export type RuntimeDependency = 'direct_proxy' | 'managed_cli';
export type RuntimeHealthState = 'healthy' | 'degraded' | 'unavailable';
export type CircuitState = 'closed' | 'open' | 'half_open';
export type FeatureAvailability = 'available' | 'degraded' | 'unavailable';

export interface RuntimeHealthOptions {
  readonly failureThreshold?: number;
  readonly cooldownMs?: number;
  readonly now?: () => number;
}

export interface DependencyHealthStatus {
  readonly state: RuntimeHealthState;
  readonly consecutiveFailures: number;
  readonly circuit: CircuitState;
  readonly retryAfterMs?: number;
}

export interface RuntimeHealthStatus {
  readonly overall: RuntimeHealthState;
  readonly dependencies: Record<RuntimeDependency, DependencyHealthStatus>;
}

export type RuntimeFeatureAvailability = Record<
  'ai.assist' | 'ai.generate' | 'ai.managed_cli' | 'graph.view' | 'graph.edit_manual',
  FeatureAvailability
>;

interface CircuitBreakerSnapshot {
  readonly consecutiveFailures: number;
  readonly state: CircuitState;
  readonly retryAfterMs?: number;
}

interface CircuitBreakerOptions {
  readonly failureThreshold: number;
  readonly cooldownMs: number;
  readonly now: () => number;
}

export class CircuitBreaker {
  private consecutiveFailures = 0;
  private openedAtMs: number | undefined;
  private state: CircuitState = 'closed';

  public constructor(private readonly options: CircuitBreakerOptions) {}

  public recordSuccess(): void {
    this.consecutiveFailures = 0;
    this.openedAtMs = undefined;
    this.state = 'closed';
  }

  public recordFailure(): void {
    this.consecutiveFailures += 1;
    if (this.consecutiveFailures >= this.options.failureThreshold) {
      this.openCircuit();
    } else if (this.state === 'half_open') {
      this.openCircuit();
    }
  }

  public canCallRuntime(): boolean {
    if (this.state !== 'open') {
      return true;
    }

    if (this.retryAfterMs() <= this.options.now()) {
      this.state = 'half_open';
      return true;
    }

    return false;
  }

  public snapshot(): CircuitBreakerSnapshot {
    if (this.state === 'open' && this.retryAfterMs() <= this.options.now()) {
      this.state = 'half_open';
    }

    return {
      consecutiveFailures: this.consecutiveFailures,
      state: this.state,
      ...(this.state === 'open' ? { retryAfterMs: this.retryAfterMs() } : {}),
    };
  }

  private openCircuit(): void {
    this.state = 'open';
    this.openedAtMs = this.options.now();
  }

  private retryAfterMs(): number {
    return (this.openedAtMs ?? this.options.now()) + this.options.cooldownMs;
  }
}

export class RuntimeHealthMonitor {
  private readonly breakers: Record<RuntimeDependency, CircuitBreaker>;

  public constructor(options: RuntimeHealthOptions = {}) {
    const failureThreshold = options.failureThreshold ?? 3;
    const cooldownMs = options.cooldownMs ?? 30_000;
    const now = options.now ?? Date.now;

    this.breakers = {
      direct_proxy: new CircuitBreaker({ failureThreshold, cooldownMs, now }),
      managed_cli: new CircuitBreaker({ failureThreshold, cooldownMs, now }),
    };
  }

  public recordSuccess(dependency: RuntimeDependency): void {
    this.breakers[dependency].recordSuccess();
  }

  public recordFailure(dependency: RuntimeDependency): void {
    this.breakers[dependency].recordFailure();
  }

  public canCallRuntime(dependency: RuntimeDependency): boolean {
    return this.breakers[dependency].canCallRuntime();
  }

  public getStatus(): RuntimeHealthStatus {
    const dependencies = {
      direct_proxy: this.describeDependency('direct_proxy'),
      managed_cli: this.describeDependency('managed_cli'),
    } satisfies Record<RuntimeDependency, DependencyHealthStatus>;

    return {
      overall: deriveOverallState(Object.values(dependencies).map((dependency) => dependency.state)),
      dependencies,
    };
  }

  public describeFeatureAvailability(): RuntimeFeatureAvailability {
    const status = this.getStatus();
    const directProxyState = status.dependencies.direct_proxy.state;
    const managedCliState = status.dependencies.managed_cli.state;

    return {
      'ai.assist': stateToAvailability(directProxyState),
      'ai.generate': stateToAvailability(directProxyState),
      'ai.managed_cli': stateToAvailability(managedCliState),
      'graph.view': 'available',
      'graph.edit_manual': 'available',
    };
  }

  private describeDependency(dependency: RuntimeDependency): DependencyHealthStatus {
    const snapshot = this.breakers[dependency].snapshot();
    return {
      state: deriveDependencyState(snapshot),
      consecutiveFailures: snapshot.consecutiveFailures,
      circuit: snapshot.state,
      ...(snapshot.retryAfterMs === undefined ? {} : { retryAfterMs: snapshot.retryAfterMs }),
    };
  }
}

function deriveDependencyState(snapshot: CircuitBreakerSnapshot): RuntimeHealthState {
  if (snapshot.state === 'open') {
    return 'unavailable';
  }
  if (snapshot.consecutiveFailures > 0 || snapshot.state === 'half_open') {
    return 'degraded';
  }
  return 'healthy';
}

function deriveOverallState(states: readonly RuntimeHealthState[]): RuntimeHealthState {
  if (states.every((state) => state === 'unavailable')) {
    return 'unavailable';
  }
  if (states.some((state) => state !== 'healthy')) {
    return 'degraded';
  }
  return 'healthy';
}

function stateToAvailability(state: RuntimeHealthState): FeatureAvailability {
  if (state === 'healthy') {
    return 'available';
  }
  return state;
}
