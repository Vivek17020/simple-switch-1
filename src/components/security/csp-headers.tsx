import React, { useEffect } from 'react';

/**
 * Security component that sets Content Security Policy headers
 * Helps prevent XSS attacks and other code injection vulnerabilities
 */
export function CSPHeaders() {
  useEffect(() => {
    const isDev = import.meta.env.DEV;

    const cspMeta = document.createElement('meta');
    cspMeta.httpEquiv = 'Content-Security-Policy';

    const scriptHosts =
      "https://cdn.ampproject.org https://unpkg.com https://pagead2.googlesyndication.com https://googleads.g.doubleclick.net https://*.google.com https://*.googletagmanager.com https://cdn.onesignal.com https://*.onesignal.com";
    const styleHosts = "https://fonts.googleapis.com https://cdn.onesignal.com";
    const fontHosts = "https://fonts.gstatic.com";
    const connectHosts =
      "https://pagead2.googlesyndication.com https://*.google.com https://*.onesignal.com";
    const frameHosts =
      "https://googleads.g.doubleclick.net https://*.google.com https://tpc.googlesyndication.com https://*.onesignal.com";

    const prodDirectives = [
      "default-src 'self' blob: data:",
      `script-src 'self' 'unsafe-inline' 'unsafe-eval' blob: ${scriptHosts}`,
      `style-src 'self' 'unsafe-inline' ${styleHosts}`,
      "img-src 'self' data: https: blob:",
      `font-src 'self' data: https: ${fontHosts}`,
      `connect-src 'self' https: wss: ${connectHosts}`,
      "media-src 'self' https:",
      `frame-src 'self' blob: ${frameHosts}`,
      "worker-src 'self' blob:",
      "manifest-src 'self'",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self' https:",
      "upgrade-insecure-requests",
    ];

    const devDirectives = [
      "default-src 'self' blob: data:",
      `script-src 'self' 'unsafe-inline' 'unsafe-eval' blob: ${scriptHosts}`,
      `style-src 'self' 'unsafe-inline' ${styleHosts}`,
      "img-src 'self' data: https: blob:",
      `font-src 'self' data: https: ${fontHosts}`,
      `connect-src 'self' ws: wss: http: https: ${connectHosts}`,
      "media-src 'self' https:",
      `frame-src 'self' blob: ${frameHosts}`,
      "worker-src 'self' blob:",
      "manifest-src 'self'",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
    ];


    cspMeta.content = (isDev ? devDirectives : prodDirectives).join('; ');

    const existingCSP = document.querySelector('meta[http-equiv="Content-Security-Policy"]');
    if (existingCSP) existingCSP.remove();
    document.head.appendChild(cspMeta);

    const securityHeaders = [
      { name: 'X-Content-Type-Options', content: 'nosniff' },
      { name: 'X-Frame-Options', content: 'DENY' },
      { name: 'X-XSS-Protection', content: '1; mode=block' },
      { name: 'Referrer-Policy', content: 'strict-origin-when-cross-origin' },
    ];

    securityHeaders.forEach((header) => {
      const meta = document.createElement('meta');
      meta.httpEquiv = header.name;
      meta.content = header.content;
      const existing = document.querySelector(`meta[http-equiv="${header.name}"]`);
      if (existing) existing.remove();
      document.head.appendChild(meta);
    });

    return () => {
      // Persist headers
    };
  }, []);

  return null;
}
