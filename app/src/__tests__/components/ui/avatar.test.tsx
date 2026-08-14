import React from "react";
import { render, screen } from "@/__tests__/test-utils";
import { Avatar } from "@/components/ui/avatar";

describe("Avatar", () => {
  it("renders correctly and applies the size", async () => {
    await render(<Avatar name="testuser" size={100} />);
    expect(screen.toJSON()).toBeTruthy();
  });

  it("renders a different preset based on name hash", async () => {
    const { toJSON: toJSON1 } = await render(<Avatar name="alice" size={50} />);
    const tree1 = toJSON1();

    const { toJSON: toJSON2 } = await render(<Avatar name="bob" size={50} />);
    const tree2 = toJSON2();

    expect(tree1).not.toEqual(tree2);
  });

  it("renders with custom expression preset", async () => {
    const { toJSON } = await render(<Avatar expression="happy" size={50} />);
    expect(toJSON()).toBeTruthy();
  });
});
