import { writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import type { Plugin } from 'vite'
import * as c from '../src/content/portfolio.ts'

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const list = (items: string[]) => `<ul>${items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>`
const links = (ls?: c.Link[]) => (ls?.length ? `<p>${ls.map((l) => `<a href="${esc(l.href)}">${esc(l.label)}</a>`).join(' · ')}</p>` : '')
const entry = (e: c.Entry) =>
  `<h3>${esc(e.title)}</h3><p>${[e.subtitle, e.date].filter(Boolean).map((x) => esc(x!)).join(' · ')}</p>${
    e.summary ? `<p>${esc(e.summary)}</p>` : ''
  }${list(e.details ?? e.bullets)}${e.stack ? `<p>Stack: ${esc(e.stack.join(', '))}</p>` : ''}${links(e.links)}`

/**
 * Renders the whole portfolio as plain HTML inside <noscript>, generated from
 * src/content/portfolio.ts at build time. Visitors without JavaScript (and
 * simple crawlers) get every fact; nothing is duplicated by hand.
 */
export function noscriptContent(): Plugin {
  return {
    name: 'portfolio-noscript',
    transformIndexHtml(html, ctx) {
      // Link previews need absolute URLs. On Vercel the production domain comes from
      // VERCEL_PROJECT_PRODUCTION_URL (it follows a custom domain once one is added);
      // SITE_URL (e.g. https://example.com) overrides it for other hosts.
      const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL
      const site = (process.env.SITE_URL || (vercel ? `https://${vercel}` : '')).replace(/\/$/, '')
      if (site && ctx.server === undefined) {
        const abs = `${site}/`
        html = html
          .replace(/content="[^"]*og\.jpg"/g, `content="${abs}og.jpg"`)
          .replace('</title>', `</title>\n    <link rel="canonical" href="${abs}" />\n    <meta property="og:url" content="${abs}" />`)
      }
      const p = c.profile
      const body = `
<noscript><div class="noscript">
<h1>${esc(p.name)}</h1><p>${esc(p.board.label)}</p><p>${esc(p.role)}</p>
<p>${p.emails.map((e) => `${esc(e.label)}: <a href="mailto:${esc(e.address)}">${esc(e.address)}</a>`).join(' · ')} · <a href="${esc(p.links.linkedin)}">LinkedIn</a> · <a href="${esc(p.links.github)}">GitHub</a></p>
<h2>About</h2>${p.bio.map((b) => `<p>${esc(b)}</p>`).join('')}
<h3>${esc(c.education.school)}</h3><p>${esc(c.education.degree)}, ${esc(c.education.minor)} · ${esc(c.education.date)}</p>
<h2>Publication</h2><h3>${esc(c.publication.title)}</h3><p>${esc(c.publication.format)}, ${esc(c.publication.venue)} · ${esc(c.publication.date)} · ${esc(c.publication.role)}</p>${list(c.publication.bullets)}
<h2>Experience</h2>${c.experience.map((g) => (g.group ? `<h3>${esc(g.group)}</h3>` : '') + g.entries.map(entry).join('')).join('')}
<h2>Hackathons</h2>${c.hackathons.map(entry).join('')}
<h2>Projects</h2>${c.projects.map(entry).join('')}
<h2>Leadership</h2>${c.leadership.map(entry).join('')}
<h2>Skills</h2>${c.skills.map((s) => `<p><strong>${esc(s.group)}:</strong> ${esc(s.items.join(', '))}</p>`).join('')}
</div></noscript>`
      return html.replace('<div id="root"></div>', `<div id="root"></div>${body}`)
    },
  }
}

/**
 * Dev only: POST a PNG data URL to /__og-capture to save public/og.png, or to
 * /__og-capture?name=foo to save reference/compare/foo.png (scene captures
 * for comparing against the reference photo).
 */
export function ogCapture(): Plugin {
  return {
    name: 'portfolio-og-capture',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__og-capture', (req, res) => {
        if (req.method !== 'POST') {
          res.statusCode = 405
          return res.end()
        }
        let data = ''
        req.on('data', (chunk) => (data += chunk))
        req.on('end', () => {
          const m = /^data:image\/png;base64,(.+)$/.exec(data)
          if (!m) {
            res.statusCode = 400
            return res.end('expected a PNG data URL')
          }
          const name = new URL(req.url ?? '', 'http://x').searchParams.get('name')
          if (name && !/^[\w-]+$/.test(name)) {
            res.statusCode = 400
            return res.end('bad name')
          }
          const out = name ? `reference/compare/${name}.png` : 'public/og.png'
          writeFileSync(resolve(server.config.root, out), Buffer.from(m[1], 'base64'))
          res.end('saved ' + out)
        })
      })
    },
  }
}
