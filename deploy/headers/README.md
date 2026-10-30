<!--
  ==============================================================================
  Name:             README.md
  Author:           Rocky Cooper (id10tmau5)
  Version:          0.0.1
  Description:      Explains the shared _headers file used by Cloudflare Pages and Netlify.
  Requirements:     None
  Associated Files: _headers, ../cloudflare/README.md, ../netlify/README.md, ../../apps/server/src/headers.rs
  SPDX-License-Identifier: AGPL-3.0-or-later
  ==============================================================================
-->

# deploy/headers

`_headers` is read by both Cloudflare Pages and Netlify from the site's root folder; the deploy workflow copies it into the build. It holds:

- the portable server's security headers (`apps/server/src/headers.rs`; a Rust test fails if they differ);
- `Strict-Transport-Security` (both hosts are HTTPS-only);
- a year of caching for hashed files under `/assets/` (everything else keeps the hosts' default of revalidating).

No rule sets the same header twice: Cloudflare and Netlify combine overlapping rules differently, so keeping them apart makes the file mean the same thing on both.
