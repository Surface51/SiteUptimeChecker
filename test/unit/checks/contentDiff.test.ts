import { describe, expect, it } from 'vitest'
import {
  bodyHashOf,
  chunkHashes,
  compareChunks,
  htmlForDiff,
  normaliseBody,
  summariseContentChange,
} from '../../../server/utils/checks/contentDiff'

describe('normaliseBody', () => {
  it('strips HTML comments, collapses whitespace and lowercases', () => {
    expect(normaliseBody('  <!-- built 12:03 -->\n\n<H1>Hello   World</H1> ')).toBe('<h1>hello world</h1>')
  })

  it('makes a timestamp-only difference disappear', () => {
    const a = normaliseBody('<p>Home</p><!-- rendered 2026-08-29 10:00:00 -->')
    const b = normaliseBody('<p>Home</p><!-- rendered 2026-08-29 10:05:11 -->')
    expect(a).toBe(b)
  })
})

describe('bodyHashOf', () => {
  it('is stable for equivalent bodies and differs for changed ones', () => {
    expect(bodyHashOf('<p>a</p>')).toBe(bodyHashOf('  <p>a</p>  '))
    expect(bodyHashOf('<p>a</p>')).not.toBe(bodyHashOf('<p>b</p>'))
  })
})

describe('compareChunks', () => {
  it('reports 0 when identical', () => {
    const c = chunkHashes('x'.repeat(4096))
    expect(compareChunks(c, c)).toEqual({ ratio: 0, percent: 0 })
  })

  it('reports a partial ratio when some chunks change', () => {
    const ref = chunkHashes('a'.repeat(1024) + 'b'.repeat(1024) + 'c'.repeat(1024) + 'd'.repeat(1024))
    const cur = chunkHashes('a'.repeat(1024) + 'x'.repeat(1024) + 'c'.repeat(1024) + 'd'.repeat(1024))
    expect(compareChunks(ref, cur).percent).toBe(25)
  })

  it('counts a length change as differing chunks', () => {
    const ref = chunkHashes('a'.repeat(4096))
    const cur = chunkHashes('a'.repeat(2048))
    expect(compareChunks(ref, cur).percent).toBe(50)
  })

  it('is 0 for two empty inputs', () => {
    expect(compareChunks([], [])).toEqual({ ratio: 0, percent: 0 })
  })
})

describe('htmlForDiff', () => {
  it('puts one tag per line, drops comments and keeps case', () => {
    expect(htmlForDiff('<div><!-- x --><P>Hello   World</P>  </div>')).toBe('<div>\n<P>Hello World</P>\n</div>')
  })

  it('drops blank lines', () => {
    expect(htmlForDiff('\n\n<a></a>\n\n')).toBe('<a>\n</a>')
  })
})

describe('summariseContentChange', () => {
  const site = 'https://example.com/'
  const base = '<html><head><script src="/app.js"></script></head><body><p>Hello world</p><a href="/about">About</a></body></html>'

  it('reports no signals for an unchanged page', () => {
    const html = htmlForDiff(base)
    const s = summariseContentChange(html, html, site)
    expect(s.signals).toEqual([])
    expect(s.linesAdded).toBe(0)
    expect(s.linesRemoved).toBe(0)
  })

  it('flags a new third-party script as red', () => {
    const after = base.replace('</head>', '<script src="https://evil.example/x.js"></script></head>')
    const s = summariseContentChange(htmlForDiff(base), htmlForDiff(after), site)
    expect(s.signals).toHaveLength(1)
    expect(s.signals[0]).toMatchObject({ severity: 'red', kind: 'script_src', detail: 'https://evil.example/x.js' })
    expect(s.linesAdded).toBe(2)
  })

  it('treats a new first-party script (including www.) as amber', () => {
    const after = base.replace('</head>', '<script src="https://www.example.com/b.js"></script></head>')
    const s = summariseContentChange(base, after, site)
    expect(s.signals[0]).toMatchObject({ severity: 'amber', kind: 'script_src' })
  })

  it('flags CSS-hidden link spam and the new external domain', () => {
    const after = base.replace(
      '</body>',
      '<div style="display:none"><a href="https://cheap-pills.example/">pills</a></div></body>',
    )
    const s = summariseContentChange(base, after, site)
    const kinds = s.signals.map((x) => x.kind)
    expect(kinds).toContain('hidden_links')
    expect(kinds).toContain('external_link')
    expect(s.signals[0]!.severity).toBe('red')
  })

  it('flags obfuscated inline scripts, iframes and meta refreshes', () => {
    const after = base
      .replace('</head>', '<meta http-equiv="refresh" content="0;url=https://bad.example"><script>eval(atob("YQ=="))</script></head>')
      .replace('</body>', '<iframe src="https://bad.example/f"></iframe></body>')
    const kinds = summariseContentChange(base, after, site).signals.map((x) => x.kind).sort()
    expect(kinds).toEqual(['iframe', 'meta_refresh', 'obfuscation'])
  })

  it('counts visible words, ignoring scripts', () => {
    const s = summariseContentChange(base, base.replace('Hello world', 'Hello brave new world'), site)
    expect(s.wordsBefore).toBe(3)
    expect(s.wordsAfter).toBe(5)
  })
})
