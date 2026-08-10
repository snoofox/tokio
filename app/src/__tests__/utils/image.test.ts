import { getImageUri, thumbURL, uploadFileName } from "@/utils/image";
import { Product } from "@/types/chat";

const base: Product = {
  id: 1,
  url: "https://example.com",
  title: "Test",
  brand: "Brand",
  price: 100,
  currency: "USD",
};

describe("getImageUri", () => {
  it("returns null when images is undefined", () => {
    expect(getImageUri({ ...base, images: undefined })).toBeNull();
  });

  it("returns the first element of a JSON array string", () => {
    const product = { ...base, images: '["https://img.com/a.jpg","https://img.com/b.jpg"]' };
    expect(getImageUri(product)).toBe("https://img.com/a.jpg");
  });

  it("returns a plain string URL directly", () => {
    const product = { ...base, images: "https://img.com/single.jpg" };
    expect(getImageUri(product)).toBe("https://img.com/single.jpg");
  });

  it("returns the string value of a JSON string scalar", () => {
    const product = { ...base, images: '"https://img.com/quoted.jpg"' };
    expect(getImageUri(product)).toBe("https://img.com/quoted.jpg");
  });

  it("falls back to raw string on malformed JSON", () => {
    const product = { ...base, images: "not-json" };
    expect(getImageUri(product)).toBe("not-json");
  });

  it("returns null for an empty JSON array", () => {
    const product = { ...base, images: "[]" };
    expect(getImageUri(product)).toBeNull();
  });
});

describe("thumbURL", () => {
  it("maps a webp upload to its _thumb.webp variant", () => {
    expect(thumbURL("http://s3/123_uuid.webp")).toBe("http://s3/123_uuid_thumb.webp");
  });

  it("keeps a non-webp (legacy) URL as-is", () => {
    expect(thumbURL("http://s3/123_uuid.jpg")).toBe("http://s3/123_uuid.jpg");
  });

  it("returns undefined for empty input", () => {
    expect(thumbURL(null)).toBeUndefined();
    expect(thumbURL("")).toBeUndefined();
  });
});

describe("uploadFileName", () => {
  const blob = (type: string) => new Blob(["x"], { type });

  it("maps a jpeg blob to .jpg", () => {
    expect(uploadFileName(blob("image/jpeg"), "photo")).toBe("photo.jpg");
  });

  it("maps a png blob to .png", () => {
    expect(uploadFileName(blob("image/png"), "photo")).toBe("photo.png");
  });

  it("maps a webp blob to .webp", () => {
    expect(uploadFileName(blob("image/webp"), "wardrobe")).toBe("wardrobe.webp");
  });

  it("rejects unsupported or unknown MIME types", () => {
    expect(uploadFileName(blob("image/avif"), "photo")).toBeNull();
    expect(uploadFileName(blob("image/gif"), "photo")).toBeNull();
    expect(uploadFileName(blob(""), "photo")).toBeNull();
  });
});
