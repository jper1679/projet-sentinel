// =============================================================================
// Projet Sentinel — MarkdownRenderer (Rendu Markdown sûr pour le thème sombre)
// =============================================================================

import React from 'react'

interface MarkdownRendererProps {
  content: string
}

function isSafeUrl(url: string): boolean {
  const trimmed = url.trim().toLowerCase()
  return (
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('mailto:')
  )
}

function renderInline(text: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = []
  // Capture code inline, liens [label](url), gras **text**, italique *text*
  const tokenRegex = /(`[^`]+`|\[[^\]]+\]\([^)]+\)|\*\*[^*]+\*\*|\*[^*]+\*)/g
  let lastIndex = 0
  let match: RegExpExecArray | null
  let keyIdx = 0

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index))
    }

    const token = match[0]
    if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <code
          key={`code-${keyIdx++}`}
          className="px-1.5 py-0.5 rounded bg-[#0a0e1a] border border-[#1e2d45] text-amber-300 font-mono text-[12px]"
        >
          {token.slice(1, -1)}
        </code>,
      )
    } else if (token.startsWith('[')) {
      const linkMatch = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(token)
      if (linkMatch && isSafeUrl(linkMatch[2])) {
        nodes.push(
          <a
            key={`link-${keyIdx++}`}
            href={linkMatch[2]}
            target="_blank"
            rel="noopener noreferrer"
            className="text-blue-400 hover:text-blue-300 underline underline-offset-2"
          >
            {linkMatch[1]}
          </a>,
        )
      } else {
        nodes.push(token)
      }
    } else if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push(
        <strong key={`b-${keyIdx++}`} className="font-semibold text-white">
          {renderInline(token.slice(2, -2))}
        </strong>,
      )
    } else if (token.startsWith('*') && token.endsWith('*')) {
      nodes.push(
        <em key={`i-${keyIdx++}`} className="italic text-slate-200">
          {renderInline(token.slice(1, -1))}
        </em>,
      )
    } else {
      nodes.push(token)
    }

    lastIndex = tokenRegex.lastIndex
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex))
  }

  return nodes
}

function parseTableRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((c) => c.trim())
}

function isTableSeparator(line: string): boolean {
  const trimmed = line.trim()
  if (!trimmed.includes('|')) return false
  return /^\|?(\s*:?-{3,}:?\s*\|)+\s*:?-{3,}:?\s*\|?$/.test(trimmed) ||
    /^\|(\s*:?-{3,}:?\s*\|)+$/.test(trimmed)
}

export default function MarkdownRenderer({ content }: MarkdownRendererProps) {
  const lines = content.replace(/\r\n/g, '\n').split('\n')
  const elements: React.ReactNode[] = []
  let i = 0
  let keyCounter = 0

  while (i < lines.length) {
    const line = lines[i]
    const trimmed = line.trim()

    // Ligne vide
    if (!trimmed) {
      i++
      continue
    }

    // Bloc de code ```
    if (trimmed.startsWith('```')) {
      const lang = trimmed.slice(3).trim()
      const codeLines: string[] = []
      i++
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i])
        i++
      }
      if (i < lines.length) i++ // sauter ``` fermant

      elements.push(
        <div
          key={`pre-${keyCounter++}`}
          className="my-4 rounded-xl overflow-hidden border border-[#1e2d45] bg-[#0a0e1a]"
        >
          {lang && (
            <div className="px-3.5 py-1.5 text-[10px] font-mono uppercase tracking-wider text-slate-400 bg-[#111827] border-b border-[#1e2d45]">
              {lang}
            </div>
          )}
          <pre className="p-4 overflow-x-auto text-xs font-mono text-slate-200 leading-relaxed">
            <code>{codeLines.join('\n')}</code>
          </pre>
        </div>,
      )
      continue
    }

    // Séparateur horizontal ---
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      elements.push(<hr key={`hr-${keyCounter++}`} className="my-5 border-[#1e2d45]" />)
      i++
      continue
    }

    // Titres # ## ### ####
    const headingMatch = /^(#{1,4})\s+(.+)$/.exec(trimmed)
    if (headingMatch) {
      const level = headingMatch[1].length
      const text = headingMatch[2]
      if (level === 1) {
        elements.push(
          <h1
            key={`h1-${keyCounter++}`}
            className="text-2xl font-bold text-white pb-2.5 mb-4 mt-2 border-b border-[#1e2d45]"
          >
            {renderInline(text)}
          </h1>,
        )
      } else if (level === 2) {
        elements.push(
          <h2
            key={`h2-${keyCounter++}`}
            className="text-lg font-bold text-blue-300 pb-1.5 mt-7 mb-3 border-b border-[#1e2d45]/70"
          >
            {renderInline(text)}
          </h2>,
        )
      } else if (level === 3) {
        elements.push(
          <h3
            key={`h3-${keyCounter++}`}
            className="text-sm font-bold text-amber-300 mt-5 mb-2"
          >
            {renderInline(text)}
          </h3>,
        )
      } else {
        elements.push(
          <h4
            key={`h4-${keyCounter++}`}
            className="text-xs font-bold uppercase tracking-wider text-slate-300 mt-4 mb-1.5"
          >
            {renderInline(text)}
          </h4>,
        )
      }
      i++
      continue
    }

    // Tableau GFM
    if (
      trimmed.includes('|') &&
      i + 1 < lines.length &&
      isTableSeparator(lines[i + 1])
    ) {
      const headers = parseTableRow(line)
      i += 2 // sauter header + separator
      const rows: string[][] = []
      while (i < lines.length && lines[i].trim().includes('|') && lines[i].trim() !== '') {
        rows.push(parseTableRow(lines[i]))
        i++
      }

      elements.push(
        <div
          key={`tbl-${keyCounter++}`}
          className="my-4 overflow-x-auto rounded-xl border border-[#1e2d45]"
        >
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#0a0e1a] border-b border-[#1e2d45] text-slate-300 font-semibold">
                {headers.map((h, idx) => (
                  <th key={idx} className="px-3.5 py-2.5">
                    {renderInline(h)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1e2d45]/60 bg-[#111827]/60">
              {rows.map((row, rIdx) => (
                <tr key={rIdx} className="hover:bg-[#1a2333]/40">
                  {headers.map((_, cIdx) => (
                    <td key={cIdx} className="px-3.5 py-2 text-slate-300 align-top">
                      {renderInline(row[cIdx] ?? '')}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      )
      continue
    }

    // Citation >
    if (trimmed.startsWith('>')) {
      const quoteLines: string[] = []
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''))
        i++
      }
      elements.push(
        <blockquote
          key={`bq-${keyCounter++}`}
          className="my-3 pl-4 py-2 pr-3 border-l-2 border-blue-500 bg-blue-500/5 rounded-r-lg text-xs text-slate-300 italic space-y-1"
        >
          {quoteLines.map((ql, idx) => (
            <p key={idx}>{renderInline(ql)}</p>
          ))}
        </blockquote>,
      )
      continue
    }

    // Liste non ordonnée (- ou * ou case à cocher)
    if (/^[-*+]\s+/.test(trimmed)) {
      const items: { checked: boolean | null; text: string }[] = []
      while (i < lines.length && /^\s*[-*+]\s+/.test(lines[i])) {
        const rawItem = lines[i].replace(/^\s*[-*+]\s+/, '').trim()
        const checkMatch = /^\[( |x|X)\]\s+(.*)$/.exec(rawItem)
        if (checkMatch) {
          items.push({
            checked: checkMatch[1].toLowerCase() === 'x',
            text: checkMatch[2],
          })
        } else {
          items.push({ checked: null, text: rawItem })
        }
        i++
      }

      elements.push(
        <ul key={`ul-${keyCounter++}`} className="my-2.5 space-y-1.5 text-sm text-slate-300">
          {items.map((item, idx) => (
            <li key={idx} className="flex items-start gap-2.5 leading-relaxed">
              {item.checked !== null ? (
                <span
                  className={`mt-1 inline-flex items-center justify-center w-4 h-4 rounded border text-[10px] shrink-0 ${
                    item.checked
                      ? 'bg-emerald-500/20 border-emerald-500 text-emerald-300'
                      : 'bg-[#0a0e1a] border-slate-600 text-slate-500'
                  }`}
                >
                  {item.checked ? '✓' : ''}
                </span>
              ) : (
                <span className="mt-2 w-1.5 h-1.5 rounded-full bg-blue-400 shrink-0" />
              )}
              <span className="flex-1">{renderInline(item.text)}</span>
            </li>
          ))}
        </ul>,
      )
      continue
    }

    // Liste ordonnée 1.
    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = []
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*\d+\.\s+/, '').trim())
        i++
      }

      elements.push(
        <ol key={`ol-${keyCounter++}`} className="my-2.5 space-y-1.5 text-sm text-slate-300 list-decimal pl-5">
          {items.map((item, idx) => (
            <li key={idx} className="leading-relaxed pl-1">
              {renderInline(item)}
            </li>
          ))}
        </ol>,
      )
      continue
    }

    // Paragraphe standard
    const paraLines: string[] = []
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !lines[i].trim().startsWith('#') &&
      !lines[i].trim().startsWith('```') &&
      !lines[i].trim().startsWith('>') &&
      !/^\s*[-*+]\s+/.test(lines[i]) &&
      !/^\s*\d+\.\s+/.test(lines[i]) &&
      !/^(-{3,}|\*{3,}|_{3,})$/.test(lines[i].trim())
    ) {
      paraLines.push(lines[i].trim())
      i++
    }

    if (paraLines.length > 0) {
      elements.push(
        <p key={`p-${keyCounter++}`} className="my-2.5 text-sm text-slate-300 leading-relaxed">
          {renderInline(paraLines.join(' '))}
        </p>,
      )
    } else {
      i++
    }
  }

  return <div className="space-y-1">{elements}</div>
}
