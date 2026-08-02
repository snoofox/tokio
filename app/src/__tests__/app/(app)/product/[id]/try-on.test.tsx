import React from "react";
import { render, screen, waitFor, fireEvent } from "@/__tests__/test-utils";

import VisualTryOn from "@/app/(app)/product/[id]/try-on";
import http from "@/libs/http";
import { toast } from "@/libs/toast";
import { useLocalSearchParams } from "expo-router";

jest.mock("@/libs/http", () => ({
  get: jest.fn(),
  post: jest.fn(),
}));

jest.mock("@/libs/toast", () => ({
  toast: {
    success: jest.fn(),
    error: jest.fn(),
    info: jest.fn(),
  },
}));

jest.mock("expo-image-picker", () => ({
  requestMediaLibraryPermissionsAsync: jest.fn().mockResolvedValue({ status: "granted" }),
  launchImageLibraryAsync: jest.fn().mockResolvedValue({
    canceled: false,
    assets: [{ uri: "file:///user.jpg" }],
  }),
  UIImagePickerPreferredAssetRepresentationMode: { Compatible: 1 },
}));

jest.mock("expo-haptics", () => ({
  notificationAsync: jest.fn(),
  NotificationFeedbackType: { Success: "success", Error: "error" },
}));

jest.mock("expo-sharing", () => ({
  isAvailableAsync: jest.fn().mockResolvedValue(false),
  shareAsync: jest.fn(),
}));

jest.mock("expo-media-library", () => ({
  saveToLibraryAsync: jest.fn(),
  requestPermissionsAsync: jest.fn().mockResolvedValue({ granted: true }),
}));

jest.mock("expo-file-system", () => ({
  File: class {
    static fromUri() {}
  },
  Paths: { cache: "cache" },
}));

jest.mock("expo-linear-gradient", () => ({
  LinearGradient: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

const { launchImageLibraryAsync } = require("expo-image-picker") as {
  launchImageLibraryAsync: jest.Mock;
};

describe("TryOn", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (useLocalSearchParams as jest.Mock).mockReturnValue({ id: "123" });
    if (typeof http !== "undefined" && http.post) (http.post as jest.Mock).mockReset();
    launchImageLibraryAsync.mockResolvedValue({
      canceled: false,
      assets: [{ uri: "file:///user.jpg" }],
    });
  });

  async function pickPhoto() {
    await render(<VisualTryOn />);
    fireEvent.press(screen.getByTestId("choose-photo-btn"));
    await waitFor(() => expect(screen.getByText("GENERATE LOOK")).toBeTruthy());
  }

  it("uploads a multipart request on generate", async () => {
    (http.post as jest.Mock).mockResolvedValue({ data: { image: "https://img/x.png" } });

    await pickPhoto();
    fireEvent.press(screen.getByText("GENERATE LOOK"));

    await waitFor(() => {
      expect(http.post).toHaveBeenCalled();
      const [url, fd] = (http.post as jest.Mock).mock.calls[0] as [string, FormData];
      expect(url).toBe("/api/tryon");
      expect(fd).toBeInstanceOf(FormData);
    });
  });

  it("skips the toast on a 402 paywall when generating", async () => {
    (http.post as jest.Mock).mockRejectedValue({
      isAxiosError: true,
      response: { status: 402 },
    });

    await pickPhoto();
    fireEvent.press(screen.getByText("GENERATE LOOK"));

    await waitFor(() => {
      expect(http.post).toHaveBeenCalled();
    });
    expect(toast.error).not.toHaveBeenCalled();
  });
});
