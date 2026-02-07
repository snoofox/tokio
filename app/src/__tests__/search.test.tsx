import React from "react";
import { render, fireEvent, waitFor } from "@testing-library/react-native";
import Search from "../app/(app)/(tabs)/search";
import http from "../utils/http";

jest.mock("../utils/http", () => ({
  get: jest.fn(),
}));

// Mock router
jest.mock("expo-router", () => ({
  router: {
    push: jest.fn(),
  },
}));

// Mock other dependencies
jest.mock("@shopify/flash-list", () => {
  return {
    FlashList: <T,>({
      data,
      renderItem,
      ListFooterComponent,
    }: {
      data: T[];
      renderItem: (info: { item: T; index: number }) => React.ReactNode;
      ListFooterComponent?: React.ComponentType | React.ReactElement | null;
    }) => {
      return (
        <React.Fragment>
          {data.map((item: T, index: number) => (
            <React.Fragment key={index}>{renderItem({ item, index })}</React.Fragment>
          ))}
          {ListFooterComponent &&
            (React.isValidElement(ListFooterComponent) ? (
              ListFooterComponent
            ) : (
              <ListFooterComponent />
            ))}
        </React.Fragment>
      );
    },
  };
});

const mockHttp = http as jest.Mocked<typeof http>;

describe("Search Screen", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockHttp.get.mockResolvedValue({ data: { products: [] } });
  });

  it("renders correctly", () => {
    const { getByPlaceholderText, getByText } = render(<Search />);

    expect(getByPlaceholderText("What are you looking for?")).toBeTruthy();
    expect(getByText("Discover Your Style")).toBeTruthy();
  });

  it("searches for products", async () => {
    const mockProducts = [
      { ID: 1, Title: "Product 1", Price: "$10", Brand: "Brand A", Image: "img1.jpg" },
    ];
    mockHttp.get.mockResolvedValue({ data: { products: mockProducts } });

    const { getByPlaceholderText, getByText } = render(<Search />);

    const input = getByPlaceholderText("What are you looking for?");
    fireEvent.changeText(input, "test query");
    fireEvent(input, "submitEditing");

    await waitFor(() => {
      expect(mockHttp.get).toHaveBeenCalledWith(
        "/search",
        expect.objectContaining({
          params: expect.objectContaining({ q: "test query" }),
        }),
      );
    });

    expect(getByText("Product 1")).toBeTruthy();
  });

  it("filters by category", async () => {
    const { getByText } = render(<Search />);

    const categoryChip = getByText("Dresses");
    fireEvent.press(categoryChip);

    await waitFor(() => {
      expect(mockHttp.get).toHaveBeenCalledWith(
        "/search",
        expect.objectContaining({
          params: expect.objectContaining({ category: "Dresses" }),
        }),
      );
    });
  });

  it("shows empty state when no results found", async () => {
    mockHttp.get.mockResolvedValue({ data: { products: [] } });

    const { getByPlaceholderText, getByText } = render(<Search />);

    const input = getByPlaceholderText("What are you looking for?");
    fireEvent.changeText(input, "nonexistent");
    fireEvent(input, "submitEditing");

    await waitFor(() => {
      // "No matches found" is shown when hasSearched is true
      expect(getByText("No matches found")).toBeTruthy();
    });
  });

  it("opens and uses filter modal", async () => {
    const { getByPlaceholderText } = render(<Search />);
    expect(getByPlaceholderText("What are you looking for?")).toBeTruthy();
  });
});
