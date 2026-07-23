import React from "react";
import { render } from "../../test-utils";
import { ProductCarousel } from "@/components/carousel/product-carousel";

jest.mock("react-native-pager-view", () => {
  const React = require("react");
  return {
    __esModule: true,
    default: ({ children }: any) => {
      return <>{children}</>;
    },
  };
});

describe("ProductCarousel", () => {
  it("renders nothing if no images", async () => {
    const { toJSON } = await render(
      <ProductCarousel width={100} height={100} isDesktop={false} images={[]} />,
    );
    expect(toJSON()).toBeNull();
  });

  it("renders images", async () => {
    const { toJSON } = await render(
      <ProductCarousel
        width={100}
        height={100}
        isDesktop={false}
        images={["img1.jpg", "img2.jpg"]}
      />,
    );
    expect(toJSON()).toBeTruthy();
  });
});
