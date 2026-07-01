export interface PaywallOptions {
  title?: string;
  description?: string;
}

class PaywallEmitter {
  private listeners: ((opts: PaywallOptions) => void)[] = [];

  subscribe(listener: (opts: PaywallOptions) => void) {
    this.listeners.push(listener);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== listener);
    };
  }

  emit(opts: PaywallOptions) {
    this.listeners.forEach((l) => l(opts));
  }
}

export const paywallEmitter = new PaywallEmitter();
