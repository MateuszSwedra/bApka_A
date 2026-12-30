import { ScrollViewStyleReset } from 'expo-router/html';
import type { PropsWithChildren } from 'react';

export default function Root({ children }: PropsWithChildren) {
  return (
    <html lang="pl">
      <head>
        <meta charSet="utf-8" />
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        <title>bApka</title>
        <meta
          name="viewport"
          content="width=device-width, initial-scale=1, shrink-to-fit=no"
        />
        <ScrollViewStyleReset />
        <style
          dangerouslySetInnerHTML={{
            __html: `
              html, body, #bapka-main {
                height: 100%;
              }
              #bapka-main {
                display: flex;
                flex-direction: column;
                min-height: 100%;
              }
              :focus-visible,
              button:focus,
              [role="button"]:focus,
              [role="link"]:focus,
              [role="switch"]:focus,
              [role="tab"]:focus,
              [tabindex]:focus,
              a:focus,
              input:focus,
              textarea:focus {
                outline: 3px solid #1B3C53 !important;
                outline-offset: 2px !important;
              }
              .bapka-skip-link {
                position: absolute;
                left: 8px;
                top: -48px;
                z-index: 10000;
                background: #1B3C53;
                color: #FFFFFF;
                padding: 12px 16px;
                border-radius: 8px;
                font-weight: 700;
              }
              .bapka-skip-link:focus {
                top: 8px;
              }
            `,
          }}
        />
      </head>
      <body>
        <a className="bapka-skip-link" href="#bapka-main">
          Przejdź do treści
        </a>
        <div id="bapka-main">{children}</div>
      </body>
    </html>
  );
}
