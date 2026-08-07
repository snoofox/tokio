import React from "react";
import { render } from "@/__tests__/test-utils";
import Index from "@/app/index";

jest.mock("expo-router", () => ({
  router: { replace: jest.fn() },
  Stack: {
    Screen: () => null,
  },
}));

describe("Index", () => {
  it("renders without crashing", async () => {
    // index.tsx is a thin route entry point — routing is handled declaratively
    // by Stack.Protected in _layout.tsx, not imperatively here.
    await render(<Index />);
  });
});
