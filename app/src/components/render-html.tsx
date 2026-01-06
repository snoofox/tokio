import { useTheme } from "@shopify/restyle";
import { Platform } from "react-native";
import { WebView } from "react-native-webview";
import { Theme } from "@/theme";
import DOMPurify from "dompurify";

const RenderHtml = ({ html }: { html: string }) => {
  const theme = useTheme<Theme>();
  const clean = DOMPurify.sanitize(html);

  const css = `
    :root {
      --fg: ${theme.colors.foreground};
      --pri: ${theme.colors.primary};
      --bor: ${theme.colors.border};
      --mut: ${theme.colors.mutedForeground};
      --acc: ${theme.colors.accent};
    }
    body, .prose {
      font-family: 'Poppins_400Regular', sans-serif;
      color: var(--fg);
      font-size: ${theme.textVariants.body.fontSize}px;
      line-height: 1.6;
      margin: 0;
      padding: 0;
    }
    h1, h2, h3 {
      font-family: 'Poppins_700Bold', sans-serif;
      margin: 1.5em 0 0.5em;
    }
    h1 { font-size: 1.8em; }
    h2 { font-size: 1.5em; }
    h3 { font-size: 1.2em; }
    p { margin: 0 0 1em; }
    b, strong {
      font-family: 'Poppins_700Bold', sans-serif;
      font-weight: normal;
    }
    ul, ol {
      padding-left: 1.2em;
      margin: 0 0 1em;
    }
    li { margin: 0 0 0.5em; }
    ul li::marker { color: var(--pri); }
    table {
      width: 100%;
      border-collapse: collapse;
      margin: 1em 0;
      font-size: 0.9em;
      border: 1px solid var(--bor);
    }
    th, td {
      padding: 12px;
      border: 1px solid var(--bor);
      text-align: left;
    }
    th {
      background: var(--acc);
      font-family: 'Poppins_700Bold', sans-serif;
    }
    blockquote {
      margin: 1em 0;
      padding: 0.5em 1em;
      border-left: 4px solid var(--pri);
      background: var(--acc);
      font-style: italic;
      color: var(--mut);
    }
    code {
      background: var(--acc);
      padding: 2px 6px;
      border-radius: 3px;
      font-family: monospace;
      font-size: 0.9em;
    }
    pre {
      background: var(--acc);
      padding: 1em;
      border-radius: 6px;
      overflow-x: auto;
      margin: 1em 0;
    }
    pre code {
      background: none;
      padding: 0;
    }
    a {
      color: var(--pri);
      text-decoration: none;
      font-family: 'Poppins_700Bold', sans-serif;
    }
    a:hover { text-decoration: underline; }
    hr {
      border: none;
      border-top: 1px solid var(--bor);
      margin: 2em 0;
    }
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
                <style>${css}</style>
              </head>
              <body>${clean}</body>
            </html>
          `,
        }}
      />
    );
  }

  return (
    <div className="prose-wrap">
      <style dangerouslySetInnerHTML={{ __html: css }} />
      <div className="prose" dangerouslySetInnerHTML={{ __html: clean }} />
    </div>
  );
};

export default RenderHtml;
