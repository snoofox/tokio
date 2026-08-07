import { useTheme } from "@shopify/restyle";
import { Platform } from "react-native";
import RenderHTML from "react-native-render-html";
import { Theme } from "@/theme";
import xss from "xss";
import { useLayout } from "@/hooks/use-layout";

const SYSTEM_FONTS = ["Poppins_400Regular", "Poppins_700Bold"];

const RenderHtml = ({ html }: { html: string }) => {
  const theme = useTheme<Theme>();
  const { width } = useLayout();
  const clean = xss(html || "");

  if (Platform.OS !== "web") {
    return (
      <RenderHTML
        contentWidth={width}
        source={{ html: clean }}
        systemFonts={SYSTEM_FONTS}
        defaultTextProps={{ selectable: true }}
        baseStyle={{
          color: theme.colors.foreground,
          fontSize: theme.textVariants.body.fontSize,
          fontFamily: "Poppins_400Regular",
          lineHeight: theme.textVariants.body.lineHeight,
        }}
        tagsStyles={{
          h1: {
            fontFamily: "Poppins_700Bold",
            fontWeight: "normal",
            fontSize: theme.textVariants.body.fontSize * 1.8,
            marginTop: 24,
            marginBottom: 8,
          },
          h2: {
            fontFamily: "Poppins_700Bold",
            fontWeight: "normal",
            fontSize: theme.textVariants.body.fontSize * 1.5,
            marginTop: 20,
            marginBottom: 8,
          },
          h3: {
            fontFamily: "Poppins_700Bold",
            fontWeight: "normal",
            fontSize: theme.textVariants.body.fontSize * 1.2,
            marginTop: 16,
            marginBottom: 8,
          },
          b: { fontFamily: "Poppins_700Bold", fontWeight: "normal" },
          strong: { fontFamily: "Poppins_700Bold", fontWeight: "normal" },
          a: {
            color: theme.colors.primary,
            textDecorationLine: "none",
            fontFamily: "Poppins_700Bold",
            fontWeight: "normal",
          },
          blockquote: {
            borderLeftWidth: 4,
            borderLeftColor: theme.colors.primary,
            paddingHorizontal: 16,
            paddingVertical: 8,
            backgroundColor: theme.colors.accent,
            fontStyle: "italic",
            color: theme.colors.mutedForeground,
          },
          code: {
            backgroundColor: theme.colors.accent,
            paddingHorizontal: 6,
            borderRadius: 3,
            fontFamily: "monospace",
          },
        }}
      />
    );
  }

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
    ul, ol { padding-left: 1.2em; margin: 0 0 1em; }
    li { margin: 0 0 0.5em; }
    ul li::marker { color: var(--pri); }
    table {
      width: 100%;
      border-collapse: collapse;
      margin: 1em 0;
      font-size: 0.9em;
      border: 1px solid var(--bor);
    }
    th, td { padding: 12px; border: 1px solid var(--bor); text-align: left; }
    th { background: var(--acc); font-family: 'Poppins_700Bold', sans-serif; }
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
    pre code { background: none; padding: 0; }
    a { color: var(--pri); text-decoration: none; font-family: 'Poppins_700Bold', sans-serif; }
    a:hover { text-decoration: underline; }
    hr { border: none; border-top: 1px solid var(--bor); margin: 2em 0; }
  `;

  return (
    <div className="prose-wrap">
      <style dangerouslySetInnerHTML={{ __html: css }} />
      <div className="prose" dangerouslySetInnerHTML={{ __html: clean }} />
    </div>
  );
};

export default RenderHtml;
