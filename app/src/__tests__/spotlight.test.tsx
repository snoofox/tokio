const { render } = require("@testing-library/react-native");
const { MessageBubble } = require("../components/spotlight/MessageBubble");
const { ProductCarousel } = require("../components/spotlight/ProductCarousel");
const theme = require("../theme").default;
const { Message, Product } = require("../types/chat");

// Mock Markdown since it's a native component wrapper
jest.mock("react-native-markdown-display", () => {
  const mockReact = require("react");
  const MockMarkdown = ({ children }: { children: string }) => {
    return mockReact.createElement("Text", {}, children);
  };
  MockMarkdown.displayName = "Markdown";
  return MockMarkdown;
});

describe("Spotlight Components", () => {
  describe("MessageBubble", () => {
    it("renders user message correctly", () => {
      const message = {
        id: "1",
        role: "user",
        content: "Hello World",
      };
      const { getByText } = render(<MessageBubble item={message} theme={theme} />);
      expect(getByText("Hello World")).toBeTruthy();
    });

    it("renders assistant message correctly", () => {
      const message = {
        id: "2",
        role: "assistant",
        content: "Hi there",
      };
      const { getByText } = render(<MessageBubble item={message} theme={theme} />);
      expect(getByText("Hi there")).toBeTruthy();
    });

    it("renders images", () => {
      const message = {
        id: "3",
        role: "user",
        content: "",
        images: ["https://example.com/image.jpg"],
      };
      const { toJSON } = render(<MessageBubble item={message} theme={theme} />);
      expect(toJSON()).toMatchSnapshot();
    });
  });

  describe("ProductCarousel", () => {
    it("renders products correctly", () => {
      const products = [
        {
          id: 1,
          url: "http://example.com/p1",
          title: "Cool Shirt",
          brand: "Brand A",
          price: 100,
          currency: "USD",
          images: JSON.stringify(["http://example.com/p1.jpg"]),
        },
        {
          id: 2,
          url: "http://example.com/p2",
          title: "Nice Pants",
          brand: "Brand B",
          price: 200,
          currency: "USD",
          images: JSON.stringify(["http://example.com/p2.jpg"]),
        },
      ];

      const { getByText } = render(<ProductCarousel products={products} theme={theme} />);

      expect(getByText("Cool Shirt")).toBeTruthy();
      expect(getByText("Brand A")).toBeTruthy();
      expect(getByText("₹100")).toBeTruthy(); // Assuming '₹' is hardcoded in component

      expect(getByText("Nice Pants")).toBeTruthy();
    });

    it("renders nothing if no products", () => {
      const { toJSON } = render(<ProductCarousel products={[]} theme={theme} />);
      expect(toJSON()).toBeNull();
    });
  });
});
