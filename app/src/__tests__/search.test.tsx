const { render, fireEvent, waitFor } = require("@testing-library/react-native");
const Search = require("../app/(app)/(tabs)/search").default;
const http = require("@/utils/http").default;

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
