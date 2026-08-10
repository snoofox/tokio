package libs

import (
	"bytes"
	"encoding/binary"
	"hash/crc32"
	"image"
	"image/color"
	"image/png"
	"testing"

	"github.com/chai2010/webp"
)

func TestProcessImage(t *testing.T) {
	src := image.NewRGBA(image.Rect(0, 0, 2000, 1200))
	for y := src.Rect.Min.Y; y < src.Rect.Max.Y; y++ {
		for x := src.Rect.Min.X; x < src.Rect.Max.X; x++ {
			src.Set(x, y, color.RGBA{uint8(x), uint8(y), 120, 255})
		}
	}
	var pngBuf bytes.Buffer
	if err := png.Encode(&pngBuf, src); err != nil {
		t.Fatalf("encode source: %v", err)
	}

	out, err := ProcessImage(pngBuf.Bytes())
	if err != nil {
		t.Fatalf("ProcessImage: %v", err)
	}
	if len(out) != 2 {
		t.Fatalf("expected 2 variants, got %d", len(out))
	}

	display, ok := out[""]
	if !ok {
		t.Fatal("missing display variant")
	}
	thumb, ok := out["_thumb"]
	if !ok {
		t.Fatal("missing thumbnail variant")
	}

	displayImg, err := webp.Decode(bytes.NewReader(display))
	if err != nil {
		t.Fatalf("display not decodable webp: %v", err)
	}
	thumbImg, err := webp.Decode(bytes.NewReader(thumb))
	if err != nil {
		t.Fatalf("thumb not decodable webp: %v", err)
	}

	dw, dh := displayImg.Bounds().Dx(), displayImg.Bounds().Dy()
	if dw != 1600 || dh != 960 {
		t.Errorf("display dims = %dx%d, want 1600x960", dw, dh)
	}
	tw, th := thumbImg.Bounds().Dx(), thumbImg.Bounds().Dy()
	if tw != 400 || th != 240 {
		t.Errorf("thumb dims = %dx%d, want 400x240", tw, th)
	}
	if len(thumb) >= len(display) {
		t.Errorf("thumb (%d B) not smaller than display (%d B)", len(thumb), len(display))
	}
}

func TestProcessImageBomb(t *testing.T) {
	// a valid PNG signature + huge IHDR: reject before full decode
	if _, err := ProcessImage(pngIHDR(100_000, 100_000)); err == nil {
		t.Fatal("expected oversized image to be rejected")
	}
}

func pngIHDR(w, h uint32) []byte {
	sig := []byte{137, 80, 78, 71, 13, 10, 26, 10}
	var ihdr bytes.Buffer
	ihdr.WriteString("IHDR")
	binary.Write(&ihdr, binary.BigEndian, w)
	binary.Write(&ihdr, binary.BigEndian, h)
	ihdr.Write([]byte{8, 6, 0, 0, 0}) // 8-bit RGBA, deflate, adaptive, no interlace

	var chunk bytes.Buffer
	binary.Write(&chunk, binary.BigEndian, uint32(13))
	chunk.Write(ihdr.Bytes())
	binary.Write(&chunk, binary.BigEndian, crc32.Checksum(ihdr.Bytes(), crc32.MakeTable(crc32.IEEE)))

	return append(sig, chunk.Bytes()...)
}
