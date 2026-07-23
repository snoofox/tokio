import React from "react";
import { render, screen } from "../../test-utils";
import { Select } from "../../../components/ui/select";

describe("Select", () => {
  const options = [
    { label: "Option 1", value: "1" },
    { label: "Option 2", value: "2" },
  ];

  it("renders placeholder when no value is selected", async () => {
    await render(
      <Select
        options={options}
        value=""
        onValueChange={jest.fn()}
        placeholder="Select something"
      />,
    );
    expect(screen.getByText("Select something")).toBeTruthy();
  });

  it("renders selected option label", async () => {
    await render(<Select options={options} value="1" onValueChange={jest.fn()} />);
    expect(screen.getByText("Option 1")).toBeTruthy();
  });

  it("renders label and error messages", async () => {
    await render(
      <Select
        label="My Label"
        options={options}
        value=""
        onValueChange={jest.fn()}
        error={["Error 1"]}
      />,
    );
    expect(screen.getByText("My Label")).toBeTruthy();
    expect(screen.getByText("Error 1")).toBeTruthy();
  });
});
