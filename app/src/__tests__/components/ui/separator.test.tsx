import React from "react";
import { render } from "../../test-utils";
import { Separator } from "../../../components/ui/separator";

describe("Separator", () => {
  it("renders horizontally by default", async () => {
    const { toJSON } = await render(<Separator />);
    const tree = toJSON();
    expect(tree).toBeTruthy();
  });

  it("renders vertically when specified", async () => {
    const { toJSON } = await render(<Separator orientation="vertical" thickness={2} />);
    const tree = toJSON();
    expect(tree).toBeTruthy();
  });
});
