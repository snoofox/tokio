package libs

import (
	"bytes"
	"fmt"
	"image"
	_ "image/jpeg"
	_ "image/png"

	"github.com/chai2010/webp"
	"github.com/disintegration/imaging"
	_ "golang.org/x/image/webp"
)

var variants = []struct {
	suffix string
	width  int
}{
	{"", 1600},
	{"_thumb", 400},
}

// maxDecodePixels caps decoded size to block decompression bombs: a tiny file
// can expand to gigabytes, so byte size alone isn't a safe limit.
const maxDecodePixels = 50_000_000

// ProcessImage decodes data, shrinks each variant to its max width and
// re-encodes as lossy WebP. Returns variant suffix -> WebP bytes. The original
// pixels are never stored.
func ProcessImage(data []byte) (map[string][]byte, error) {
	cfg, _, err := image.DecodeConfig(bytes.NewReader(data))
	if err != nil {
		return nil, err
	}
	if cfg.Width*cfg.Height > maxDecodePixels {
		return nil, fmt.Errorf("image too large: %dx%d", cfg.Width, cfg.Height)
	}

	img, _, err := image.Decode(bytes.NewReader(data))
	if err != nil {
		return nil, err
	}

	out := make(map[string][]byte, len(variants))
	for _, v := range variants {
		fit := img
		if img.Bounds().Dx() > v.width {
			fit = imaging.Resize(img, v.width, 0, imaging.Lanczos)
		}
		var buf bytes.Buffer
		if err := webp.Encode(&buf, fit, nil); err != nil {
			return nil, err
		}
		out[v.suffix] = buf.Bytes()
	}
	return out, nil
}
