import { useTheme } from "@shopify/restyle";
import { Platform } from "react-native";
import { WebView } from "react-native-webview";
import { Theme } from "@/theme";
import DOMPurify from "dompurify";

const RenderHtml = ({ html }: { html: string }) => {
  const theme = useTheme<Theme>();
  const clean = DOMPurify.sanitize(html);

  const cssStyles = `
    :root {
      --foreground: ${theme.colors.foreground};
      --primary: ${theme.colors.primary};
      --border: ${theme.colors.border};
      --muted: ${theme.colors.mutedForeground};
      --accent: ${theme.colors.accent};
      --font-regular: 'Poppins_400Regular';
      --font-bold: 'Poppins_700Bold';
    }
    body, .prose-content {
      font-family: var(--font-regular), sans-serif;
      color: var(--foreground);
      font-size: ${theme.textVariants.body.fontSize}px;
      line-height: 1.6;
      margin: 0; padding: 0;
    }
    /* Typography */
    h1, h2, h3 { font-family: var(--font-bold); margin-top: 1.5em; margin-bottom: 0.5em; }
    p { margin-bottom: 1em; }
    b, strong { font-family: var(--font-bold); font-weight: normal; }

    /* Lists */
    ul, ol { padding-left: 1.2em; margin-bottom: 1em; }
    li { margin-bottom: 0.5em; }
    ul li::marker { color: var(--primary); }

    /* Tables */
    table {
      width: 100%; border-collapse: collapse; margin: 1em 0;
      font-size: 0.9em; border: 1px solid var(--border);
    }
    th, td {
      padding: 12px; border: 1px solid var(--border); text-align: left;
    }
    th { background-color: var(--accent); font-family: var(--font-bold); }

    /* Blockquotes */
    blockquote {
      margin: 1em 0; padding: 0.5em 1em;
      border-left: 4px solid var(--primary);
      background-color: var(--accent);
      font-style: italic;
      color: var(--muted);
    }

    /* Links */
    a { color: var(--primary); text-decoration: none; font-family: var(--font-bold); }
    a:hover { text-decoration: underline; }
  `;

  if (Platform.OS !== "web") {
    return (
      <WebView
        originWhitelist={["*"]}
        scalesPageToFit={false}
        scrollEnabled={false}
        style={{ backgroundColor: "transparent" }}
        source={{
          html: `
          <html>
            <head>
              <meta name="viewport" content="width=device-width, initial-scale=1.0">
              <style>${cssStyles}</style>
            </head>
            <body>${clean}</body>
          </html>`,
        }}
      />
    );
  }

  return (
    <div className="prose-wrapper">
      <style dangerouslySetInnerHTML={{ __html: cssStyles }} />
      <div
        className="prose-content"
        dangerouslySetInnerHTML={{ __html: clean }}
      />
    </div>
  );
};

export default RenderHtml;
