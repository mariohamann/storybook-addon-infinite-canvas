function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function isSafeImageSrc(src: string): boolean {
  return /^(https?:\/\/|data:image\/|\/|\.\/)/i.test(src.trim());
}

function renderInlineMarkdown(text: string): string {
  let out = escapeHtml(text);
  out = out.replace(/`([^`]+)`/g, '<code>$1</code>');
  out = out.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (_match, alt: string, src: string) =>
    isSafeImageSrc(src) ? `<img src="${src}" alt="${alt}" />` : _match,
  );
  out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  out = out.replace(/__([^_]+)__/g, '<strong>$1</strong>');
  out = out.replace(/~~([^~]+)~~/g, '<s>$1</s>');
  out = out.replace(/(^|[^*])\*([^*]+)\*(?!\*)/g, '$1<em>$2</em>');
  out = out.replace(
    /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,
    '<a href="$2" target="_blank" rel="noreferrer">$1</a>',
  );
  return out;
}

/**
 * Lightweight, zero-dependency Markdown -> HTML renderer used for canvas Spec cards,
 * seeding TipTap documents, and rendering read-only Specs in static builds.
 */
export function markdownToHtml(markdown: string): string {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const html: string[] = [];
  let inCode = false;
  let codeLines: string[] = [];
  let listType: 'ul' | 'ol' | 'task' | null = null;

  const closeList = () => {
    if (!listType) return;
    html.push(listType === 'ol' ? '</ol>' : '</ul>');
    listType = null;
  };

  for (const rawLine of lines) {
    if (rawLine.trim().startsWith('```')) {
      closeList();
      if (inCode) {
        html.push(`<pre><code>${escapeHtml(codeLines.join('\n'))}</code></pre>`);
        codeLines = [];
        inCode = false;
      } else {
        inCode = true;
      }
      continue;
    }

    if (inCode) {
      codeLines.push(rawLine);
      continue;
    }

    const line = rawLine.trimEnd();
    if (!line.trim()) {
      closeList();
      continue;
    }

    if (/^([-*_])\1{2,}$/.test(line.trim())) {
      closeList();
      html.push('<hr />');
      continue;
    }

    const headingMatch = line.match(/^(#{1,3})\s+(.*)$/);
    if (headingMatch) {
      closeList();
      const level = headingMatch[1].length;
      html.push(`<h${level}>${renderInlineMarkdown(headingMatch[2])}</h${level}>`);
      continue;
    }

    const quoteMatch = line.match(/^>\s?(.*)$/);
    if (quoteMatch) {
      closeList();
      html.push(`<blockquote><p>${renderInlineMarkdown(quoteMatch[1])}</p></blockquote>`);
      continue;
    }

    const taskMatch = line.match(/^[-*]\s+\[([ xX])\]\s+(.*)$/);
    if (taskMatch) {
      if (listType !== 'task') {
        closeList();
        html.push('<ul data-type="taskList">');
        listType = 'task';
      }
      const checked = taskMatch[1].toLowerCase() === 'x';
      html.push(
        `<li data-type="taskItem" data-checked="${checked ? 'true' : 'false'}"><label><input type="checkbox"${checked ? ' checked' : ''} disabled /><span></span></label><div><p>${renderInlineMarkdown(taskMatch[2])}</p></div></li>`,
      );
      continue;
    }

    const ulMatch = line.match(/^[-*+]\s+(.*)$/);
    if (ulMatch) {
      if (listType !== 'ul') {
        closeList();
        html.push('<ul>');
        listType = 'ul';
      }
      html.push(`<li><p>${renderInlineMarkdown(ulMatch[1])}</p></li>`);
      continue;
    }

    const olMatch = line.match(/^\d+\.\s+(.*)$/);
    if (olMatch) {
      if (listType !== 'ol') {
        closeList();
        html.push('<ol>');
        listType = 'ol';
      }
      html.push(`<li><p>${renderInlineMarkdown(olMatch[1])}</p></li>`);
      continue;
    }

    const imgMatch = line.trim().match(/^!\[([^\]]*)\]\(([^)\s]+)\)$/);
    if (imgMatch && isSafeImageSrc(imgMatch[2])) {
      closeList();
      html.push(`<img src="${escapeHtml(imgMatch[2])}" alt="${escapeHtml(imgMatch[1])}" />`);
      continue;
    }

    closeList();
    html.push(`<p>${renderInlineMarkdown(line)}</p>`);
  }

  if (inCode) {
    html.push(`<pre><code>${escapeHtml(codeLines.join('\n'))}</code></pre>`);
  }
  closeList();
  return html.join('');
}

type TipTapJsonNode = {
  type?: string;
  text?: string;
  attrs?: Record<string, unknown>;
  marks?: { type?: string; attrs?: Record<string, unknown> }[];
  content?: TipTapJsonNode[];
};

function serializeInline(nodes: TipTapJsonNode[] | undefined): string {
  if (!nodes?.length) return '';
  return nodes
    .map((node) => {
      if (node.type === 'hardBreak') return '\n';
      if (node.type === 'image' && typeof node.attrs?.src === 'string') {
        const alt = typeof node.attrs.alt === 'string' ? node.attrs.alt : '';
        return `![${alt}](${node.attrs.src})`;
      }
      let text = node.text ?? serializeInline(node.content);
      for (const mark of node.marks ?? []) {
        if (mark.type === 'code') text = `\`${text}\``;
        else if (mark.type === 'bold') text = `**${text}**`;
        else if (mark.type === 'italic') text = `*${text}*`;
        else if (mark.type === 'strike') text = `~~${text}~~`;
        else if (mark.type === 'link' && typeof mark.attrs?.href === 'string') {
          text = `[${text}](${mark.attrs.href})`;
        }
      }
      return text;
    })
    .join('');
}

function serializeBlocks(nodes: TipTapJsonNode[] | undefined): string {
  if (!nodes?.length) return '';
  const blocks: string[] = [];
  for (const node of nodes) {
    switch (node.type) {
      case 'image': {
        if (typeof node.attrs?.src === 'string') {
          const alt = typeof node.attrs.alt === 'string' ? node.attrs.alt : '';
          blocks.push(`![${alt}](${node.attrs.src})`);
        }
        break;
      }
      case 'heading': {
        const level = Math.min(3, Math.max(1, Number(node.attrs?.level ?? 1)));
        blocks.push(`${'#'.repeat(level)} ${serializeInline(node.content)}`);
        break;
      }
      case 'paragraph': {
        const line = serializeInline(node.content);
        blocks.push(line);
        break;
      }
      case 'blockquote': {
        const inner = serializeBlocks(node.content)
          .split('\n')
          .map((l) => `> ${l}`)
          .join('\n');
        blocks.push(inner);
        break;
      }
      case 'codeBlock': {
        const code = serializeInline(node.content);
        blocks.push(`\`\`\`\n${code}\n\`\`\``);
        break;
      }
      case 'horizontalRule': {
        blocks.push('---');
        break;
      }
      case 'bulletList': {
        const items = (node.content ?? []).map(
          (item) => `- ${serializeBlocks(item.content).replace(/\n/g, '\n  ')}`,
        );
        blocks.push(items.join('\n'));
        break;
      }
      case 'orderedList': {
        const items = (node.content ?? []).map(
          (item, index) => `${index + 1}. ${serializeBlocks(item.content).replace(/\n/g, '\n   ')}`,
        );
        blocks.push(items.join('\n'));
        break;
      }
      case 'taskList': {
        const items = (node.content ?? []).map((item) => {
          const checked = Boolean(item.attrs?.checked);
          return `- [${checked ? 'x' : ' '}] ${serializeBlocks(item.content).replace(/\n/g, '\n  ')}`;
        });
        blocks.push(items.join('\n'));
        break;
      }
      default: {
        const fallback = serializeInline(node.content);
        if (fallback) blocks.push(fallback);
      }
    }
  }
  return blocks.join('\n\n').trim();
}

/**
 * Serializes a TipTap JSON document into clean, readable Markdown suitable for
 * persisting in the repository's specs directory and board JSON.
 */
export function tiptapJsonToMarkdown(doc: unknown): string {
  if (!doc || typeof doc !== 'object') return '';
  return serializeBlocks((doc as TipTapJsonNode).content);
}

/**
 * Extracts plain text from a tldraw `TLRichText` ProseMirror document without
 * importing browser UI packages (safe in Node CLI, MCP, and static builds).
 */
export function richTextToPlainText(node: unknown): string {
  if (!node || typeof node !== 'object') return '';
  const record = node as { text?: unknown; content?: unknown[] };
  if (typeof record.text === 'string') return record.text;
  if (!Array.isArray(record.content)) return '';
  const parts: string[] = [];
  for (const child of record.content) {
    const text = richTextToPlainText(child);
    if (text) parts.push(text);
  }
  return parts.join(
    parts.length > 1 &&
      record.content.some(
        (c) => c && typeof c === 'object' && (c as { type?: string }).type === 'paragraph',
      )
      ? '\n'
      : '',
  );
}

export function slugifySpecFile(title: string, idSuffix: string): string {
  const base = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  const safeSuffix = idSuffix.replace(/[^a-zA-Z0-9_-]/g, '').slice(-8) || 'doc';
  return `${base || 'spec'}-${safeSuffix}.md`;
}

export function formatCommentWithQuote(quote: string | null | undefined, body: string): string {
  const trimmedBody = body.trim();
  const normalizedQuote = (quote ?? '').replace(/\s+/g, ' ').trim().slice(0, 220);
  if (!normalizedQuote) return trimmedBody;
  return `> "${normalizedQuote}"\n\n${trimmedBody}`;
}

export function parseCommentQuote(text: string): { quote: string | null; body: string } {
  const match = text.match(/^>\s*"([^"\n]+)"\s*\n+([\s\S]*)$/);
  if (!match) return { quote: null, body: text };
  return { quote: match[1].trim(), body: match[2].trim() };
}
