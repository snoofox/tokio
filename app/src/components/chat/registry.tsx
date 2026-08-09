import React from "react";
import { Message, ContentBlock } from "@/types/chat";
import { MaterialIcons } from "@expo/vector-icons";

export interface WidgetContext {
  threadId: string | null;
  onOpen: (msgId: string) => void;
  onClose: () => void;
  isActive: boolean;
  message: Message;
  block: ContentBlock;
  highlightId?: string | null;
}

export interface WidgetDefinition {
  type: string;
  renderBubble: (ctx: WidgetContext) => React.ReactNode;
  renderModal?: (ctx: WidgetContext) => React.ReactNode;
}

export interface WorkflowDefinition {
  id: string;
  label: string;
  icon: keyof typeof MaterialIcons.glyphMap;
  onSend: (
    userMsg: Message,
    threadId: string,
    user: { Currency?: string; Gender?: string } | null | undefined,
  ) => Promise<ContentBlock | null>;
}

class Registry<T, K extends keyof T> {
  private items = new Map<string, T>();

  constructor(private keyField: K) {}

  register(item: T) {
    const key = String(item[this.keyField]);
    this.items.set(key, item);
  }

  get(key: string): T | undefined {
    return this.items.get(key);
  }

  getAll(): T[] {
    return Array.from(this.items.values());
  }
}

export const widgetRegistry = new Registry<WidgetDefinition, "type">("type");
export const workflowRegistry = new Registry<WorkflowDefinition, "id">("id");
