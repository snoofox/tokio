import { widgetRegistry, workflowRegistry } from "@/components/chat/registry";

describe("Registry", () => {
  it("registers and retrieves widget definitions", () => {
    const mockWidget = {
      type: "test_widget",
      renderBubble: jest.fn(),
    } as never;
    widgetRegistry.register(mockWidget);
    const retrieved = widgetRegistry.get("test_widget");
    expect(retrieved).toEqual(mockWidget);

    const all = widgetRegistry.getAll();
    expect(all).toContainEqual(mockWidget);
  });

  it("registers and retrieves workflow definitions", () => {
    const mockWorkflow = {
      id: "test_workflow",
      label: "Test Workflow",
      icon: "auto-awesome",
      onSend: jest.fn(),
    } as never;
    workflowRegistry.register(mockWorkflow);
    expect(workflowRegistry.get("test_workflow")).toEqual(mockWorkflow);
  });
});
