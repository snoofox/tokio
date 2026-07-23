import React from "react";
import { render, screen, waitFor } from "../../../../__tests__/test-utils";
import ProfileScreen from "../../../../app/(app)/(tabs)/profile";
import http from "@/libs/http";

jest.mock("@/libs/http", () => ({
  get: jest.fn(),
  delete: jest.fn(),
  put: jest.fn(),
}));

describe("Profile Screen", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("renders profile and fetches user data", async () => {
    (http.get as jest.Mock).mockResolvedValueOnce({
      data: {
        ID: "123",
        Email: "test@example.com",
        Name: "Test User",
        Stats: {
          likes: 42,
          comments: 7,
        },
      },
    });

    await render(<ProfileScreen />);

    await waitFor(() => {
      expect(screen.getByText("Test User")).toBeTruthy();
      expect(screen.getByText("test@example.com")).toBeTruthy();
      expect(screen.getByText("42")).toBeTruthy(); // Likes count
      expect(screen.getByText("7")).toBeTruthy(); // Comments count
    });
  });
});
