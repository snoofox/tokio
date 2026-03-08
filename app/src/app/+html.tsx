import { ScrollViewStyleReset } from "expo-router/html";
import { ReactNode } from "react";

export default function Root({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        <meta name="viewport" content="width=device-width, initial-scale=1, shrink-to-fit=no" />

        <link rel="apple-touch-icon" sizes="180x180" href="/favicon/apple-touch-icon.png" />
        <link rel="icon" type="image/png" sizes="32x32" href="/favicon/favicon-32x32.png" />
        <link rel="icon" type="image/png" sizes="16x16" href="/favicon/favicon-16x16.png" />
        <link rel="manifest" href="/favicon/site.webmanifest" />
        <link rel="shortcut icon" href="/favicon/favicon.ico" />

        <ScrollViewStyleReset />

        <style dangerouslySetInnerHTML={{ __html: expoRootStyles }} />
      </head>
      <body>{children}</body>
    </html>
  );
}

const expoRootStyles = `
#root, body, html {
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
}
`;
