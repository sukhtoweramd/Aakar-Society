// Security headers (audit PR-2, Nov 2026). Sent on every page and API route.
// Deliberately NOT set: Cross-Origin-Opener-Policy (the print windows use window.opener) and an enforced
// Content-Security-Policy (print windows and Next.js use inline scripts). The CSP below is Report-Only: it only
// logs problems in the browser console and blocks nothing.
const CSP_REPORT_ONLY = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com data:",
  "img-src 'self' data: blob: https://*.r2.cloudflarestorage.com https://*.supabase.co",
  "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://*.r2.cloudflarestorage.com",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const SECURITY_HEADERS = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
  { key: "Content-Security-Policy-Report-Only", value: CSP_REPORT_ONLY },
];

const CONSENT_HEADERS = [
  { key: "Cache-Control", value: "no-store, max-age=0" },
  { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
  { key: "Referrer-Policy", value: "no-referrer" },
];

module.exports = {
  reactStrictMode: true,
  // The app never uses next/image, so switch the built-in image optimizer (/_next/image) off: it had several
  // critical advisories on Next 14 (audit PR-8). Pictures are served as they are, as they always were.
  images: { unoptimized: true },
  async headers() {
    return [
      { source: "/(.*)", headers: SECURITY_HEADERS },
      // Public consent pages (adult consent, LG_06): the address holds a secret, so nothing is kept or passed on (no cache, no search engine, no referrer).
      { source: "/consent/:path*", headers: CONSENT_HEADERS },
    ];
  },
  // the HELP assistant reads its guide from this file at run time
  experimental: { outputFileTracingIncludes: { "/api/help": ["./content/help-kb.md"] } },
  // pdfjs-dist (PDF compression in the browser) mentions the Node "canvas" package, which is never used in the browser
  webpack: (config) => {
    config.resolve.alias = { ...(config.resolve.alias || {}), canvas: false };
    return config;
  },
};
