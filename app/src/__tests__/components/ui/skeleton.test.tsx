import React from "react";
import { render } from "../../test-utils";
import { Skeleton } from "../../../components/ui/skeleton";

describe("Skeleton", () => {
  it("renders correctly with default props", async () => {
    const { toJSON } = await render(<Skeleton />);
    expect(toJSON()).toBeTruthy();
  });

  it("renders correctly as a circle", async () => {
    const { toJSON } = await render(<Skeleton circle w={50} h={50} />);
    expect(toJSON()).toBeTruthy();
  });
});
