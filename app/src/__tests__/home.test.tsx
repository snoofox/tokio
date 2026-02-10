const { render, fireEvent } = require("@testing-library/react-native");
const { useWindowDimensions } = require("react-native");
const useSWRInfinite = require("swr/infinite").default;
const { router } = require("expo-router");
const Home = require("../app/(app)/(tabs)/home").default;

jest.mock("swr/infinite");
jest.mock("react-native/Libraries/Utilities/useWindowDimensions");

const mockUseSWRInfinite = useSWRInfinite;
const mockUseWindowDimensions = useWindowDimensions;
const mockRouter = router;

const mockProducts = [
  { ID: 1, Title: "P1", Price: "10", Category: "C1" },
  { ID: 2, Title: "P2", Price: "20", Category: "C2" },
];

describe("Home Screen", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockUseWindowDimensions.mockReturnValue({ width: 375 });
  });

  it("renders skeleton on initial load", () => {
    mockUseSWRInfinite.mockReturnValue({
      data: undefined,
      isLoading: true,
      isValidating: false,
      size: 1,
      setSize: jest.fn(),
    });

    const { getByTestId } = render(<Home />);
    expect(getByTestId("home-skeleton")).toBeTruthy();
  });

  it("renders products and handles navigation", () => {
    mockUseSWRInfinite.mockReturnValue({
      data: [{ products: mockProducts, next: true, page: 1 }],
      isLoading: false,
      isValidating: false,
      size: 1,
      setSize: jest.fn(),
    });

    const { getByText } = render(<Home />);
    expect(getByText("P1")).toBeTruthy();

    fireEvent.press(getByText("P1"));
    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: "/product/[id]",
      params: { id: "1" },
    });
  });

  it("handles pagination (loadMore)", () => {
    const setSize = jest.fn();
    mockUseSWRInfinite.mockReturnValue({
      data: [{ products: mockProducts, next: true, page: 1 }],
      isLoading: false,
      isValidating: false,
      size: 1,
      setSize,
    });

    const { getByTestId } = render(<Home />);
    const flashList = getByTestId("flash-list");

    flashList.props.onEndReached();
    expect(setSize).toHaveBeenCalledWith(2);
  });

  it("prevents pagination when end is reached", () => {
    const setSize = jest.fn();
    mockUseSWRInfinite.mockReturnValue({
      data: [{ products: mockProducts, next: false, page: 1 }],
      isLoading: false,
      isValidating: false,
      size: 1,
      setSize,
    });

    const { getByTestId } = render(<Home />);
    getByTestId("flash-list").props.onEndReached();
    expect(setSize).not.toHaveBeenCalled();
  });

  it("prevents pagination while loading or validating", () => {
    const setSize = jest.fn();

    // While validating
    mockUseSWRInfinite.mockReturnValue({
      data: [{ products: mockProducts, next: true, page: 1 }],
      isLoading: false,
      isValidating: true,
      size: 1,
      setSize,
    });

    const { getByTestId, rerender } = render(<Home />);
    getByTestId("flash-list").props.onEndReached();
    expect(setSize).not.toHaveBeenCalled();

    // While loading
    mockUseSWRInfinite.mockReturnValue({
      data: [{ products: mockProducts, next: true, page: 1 }],
      isLoading: true,
      isValidating: false,
      size: 1,
      setSize,
    });
    rerender(<Home />);
    getByTestId("flash-list").props.onEndReached();
    expect(setSize).not.toHaveBeenCalled();
  });

  it("shows loading indicator in footer when validating more data", () => {
    mockUseSWRInfinite.mockReturnValue({
      data: [{ products: mockProducts, next: true, page: 1 }],
      isLoading: false,
      isValidating: true,
      size: 1,
      setSize: jest.fn(),
    });

    const { getByTestId } = render(<Home />);
    const flashList = getByTestId("flash-list");

    expect(flashList.props.ListFooterComponent).not.toBeNull();
  });

  it("hides loading indicator when list is empty or not validating", () => {
    // Empty list
    mockUseSWRInfinite.mockReturnValue({
      data: [{ products: [], next: true, page: 1 }],
      isLoading: false,
      isValidating: true,
      size: 1,
      setSize: jest.fn(),
    });
    let { getByTestId } = render(<Home />);
    expect(getByTestId("flash-list").props.ListFooterComponent).toBeFalsy();

    // Not validating
    mockUseSWRInfinite.mockReturnValue({
      data: [{ products: mockProducts, next: true, page: 1 }],
      isLoading: false,
      isValidating: false,
      size: 1,
      setSize: jest.fn(),
    });
    const result = render(<Home />);
    expect(result.getByTestId("flash-list").props.ListFooterComponent).toBeFalsy();
  });

  it("adapts column count to screen width", () => {
    mockUseSWRInfinite.mockReturnValue({
      data: [{ products: mockProducts, next: true, page: 1 }],
      isLoading: false,
      isValidating: false,
      size: 1,
      setSize: jest.fn(),
    });

    const testWidths = [
      { width: 1600, expected: 6 },
      { width: 1280, expected: 5 },
      { width: 1024, expected: 4 },
      { width: 768, expected: 3 },
      { width: 375, expected: 2 },
    ];

    testWidths.forEach(({ width, expected }) => {
      mockUseWindowDimensions.mockReturnValue({ width });
      const { getByTestId, unmount } = render(<Home />);
      expect(getByTestId("flash-list").props.numColumns).toBe(expected);
      unmount();
    });
  });
});
