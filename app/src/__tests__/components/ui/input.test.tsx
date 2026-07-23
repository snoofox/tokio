import React from "react";
import { render, screen } from "../../test-utils";
import { Input } from "../../../components/ui/input";

describe("Input", () => {
  it("renders label and placeholder", async () => {
    await render(<Input label="Username" placeholder="Enter username" />);
    expect(screen.getByText("Username")).toBeTruthy();
    expect(screen.getByPlaceholderText("Enter username")).toBeTruthy();
  });

  it("displays error messages", async () => {
    const { toJSON } = await render(<Input error={["Invalid input", "Too short"]} />);
    const tree = JSON.stringify(toJSON());
    expect(tree).toContain("Invalid input");
    expect(tree).toContain("Too short");
  });
});
