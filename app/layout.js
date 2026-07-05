export const metadata = {
  title: 'AccessForge — guardrailed RBAC copilot demo',
  description:
    'Natural-language access requests, drafted by a caged LLM, validated by a deterministic policy engine, disposed only by a human. Demonstration over a mock organisation, not a production identity tool.',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          fontFamily:
            "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
          background: '#0b0d12',
          color: '#e6e8eb',
        }}
      >
        {children}
      </body>
    </html>
  );
}
