type Listener = () => void;

class LogoutEmitter {
  private listeners: Listener[] = [];

  subscribe(listener: Listener): () => void {
    this.listeners.push(listener);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== listener);
    };
  }

  emit() {
    this.listeners.forEach((l) => l());
  }
}

export const logoutEmitter = new LogoutEmitter();
