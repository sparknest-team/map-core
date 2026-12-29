function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function formatInline(text: string): string {
  const codePlaceholders: string[] = []
  let safe = escapeHtml(text).replace(/`([^`]+)`/g, (_m, code: string) => {
    const idx = codePlaceholders.push(`<code class="md-inline-code">${code}</code>`) - 1
    return `\uE000CODE${idx}\uE000`
  })
  safe = safe
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noreferrer">$1</a>')
  return safe.replace(/\uE000CODE(\d+)\uE000/g, (_m, idx) => codePlaceholders[Number(idx)] ?? '')
}

function splitTableRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, '').replace(/\|$/, '')
  const cells: string[] = []
  let current = ''
  for (let i = 0; i < trimmed.length; i++) {
    if (trimmed[i] === '\\' && trimmed[i + 1] === '|') {
      current += '|'
      i++
    } else if (trimmed[i] === '|') {
      cells.push(current.trim())
      current = ''
    } else {
      current += trimmed[i]
    }
  }
  cells.push(current.trim())
  return cells
}

/**
 * 零依赖轻量级 GFM Markdown 渲染器（支持标题、表格、代码块一键复制、引用块、列表与行内代码）。
 */
export function renderMarkdown(md: string): string {
  const lines = md.replace(/\r\n/g, '\n').split('\n')
  const out: string[] = []
  let i = 0

  while (i < lines.length) {
    const line = lines[i]

    // Fenced code block
    if (line.startsWith('```')) {
      const lang = line.slice(3).trim() || 'text'
      const buf: string[] = []
      i++
      while (i < lines.length && !lines[i].startsWith('```')) {
        buf.push(lines[i])
        i++
      }
      i++
      const rawCode = buf.join('\n')
      out.push(`
        <div class="code-card">
          <div class="code-card-bar">
            <span class="code-lang">${escapeHtml(lang)}</span>
            <button class="copy-code-btn" data-copy="${encodeURIComponent(rawCode)}">复制代码</button>
          </div>
          <pre class="code-pre"><code>${escapeHtml(rawCode)}</code></pre>
        </div>
      `)
      continue
    }

    // Blank line
    if (!line.trim()) {
      i++
      continue
    }

    // Headings
    const headingMatch = /^(#{1,3})\s+(.+)$/.exec(line)
    if (headingMatch) {
      const level = headingMatch[1].length
      out.push(`<h${level} class="md-h${level}">${formatInline(headingMatch[2])}</h${level}>`)
      i++
      continue
    }

    // GFM Table
    if (
      line.includes('|') &&
      i + 1 < lines.length &&
      /^\s*\|?[\s:-]+\|[\s|:-]*$/.test(lines[i + 1])
    ) {
      const headers = splitTableRow(line)
      i += 2
      const rows: string[][] = []
      while (i < lines.length && lines[i].trim().includes('|')) {
        rows.push(splitTableRow(lines[i]))
        i++
      }
      out.push(`
        <div class="md-table-wrap">
          <table class="md-table">
            <thead>
              <tr>${headers.map((h) => `<th>${formatInline(h)}</th>`).join('')}</tr>
            </thead>
            <tbody>
              ${rows
                .map(
                  (r) =>
                    `<tr>${headers.map((_h, idx) => `<td>${formatInline(r[idx] ?? '')}</td>`).join('')}</tr>`,
                )
                .join('')}
            </tbody>
          </table>
        </div>
      `)
      continue
    }

    // Blockquote
    if (line.startsWith('>')) {
      const qLines: string[] = []
      while (i < lines.length && lines[i].startsWith('>')) {
        qLines.push(lines[i].replace(/^>\s?/, ''))
        i++
      }
      out.push(`<blockquote class="md-quote">${formatInline(qLines.join(' '))}</blockquote>`)
      continue
    }

    // Unordered or ordered list
    if (/^\s*(?:[-*]|\d+\.)\s+/.test(line)) {
      const isOrdered = /^\s*\d+\.\s+/.test(line)
      const tag = isOrdered ? 'ol' : 'ul'
      const items: string[] = []
      while (i < lines.length && /^\s*(?:[-*]|\d+\.)\s+/.test(lines[i])) {
        const itemLines = [lines[i].replace(/^\s*(?:[-*]|\d+\.)\s+/, '')]
        i++
        while (
          i < lines.length &&
          lines[i].trim() &&
          !/^\s*(?:[-*]|\d+\.)\s+/.test(lines[i]) &&
          !lines[i].startsWith('#') &&
          !lines[i].startsWith('```')
        ) {
          itemLines.push(lines[i].trim())
          i++
        }
        items.push(`<li>${formatInline(itemLines.join(' '))}</li>`)
      }
      out.push(`<${tag} class="md-list">${items.join('')}</${tag}>`)
      continue
    }

    // Paragraph
    const pLines: string[] = []
    while (
      i < lines.length &&
      lines[i].trim() &&
      !lines[i].startsWith('#') &&
      !lines[i].startsWith('```') &&
      !lines[i].startsWith('>') &&
      !/^\s*(?:[-*]|\d+\.)\s+/.test(lines[i])
    ) {
      pLines.push(lines[i].trim())
      i++
    }
    out.push(`<p class="md-p">${formatInline(pLines.join(' '))}</p>`)
  }

  return out.join('\n')
}
