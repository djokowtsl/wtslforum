import type { ArticleDoc, ArticleMark, ArticleNode } from './articleContent';

const link = (href: string): ArticleMark => ({ type: 'link', attrs: { href } });
const safeHref = (value: unknown): string | null => {
  try { const url = new URL(String(value)); return ['http:', 'https:'].includes(url.protocol) ? url.href : null; } catch { return null; }
};

function inline(text: string, marks: ArticleMark[] = []): ArticleNode[] {
  const out: ArticleNode[] = [];
  const push = (value: string, extra: ArticleMark[] = []) => {
    if (value) out.push({ type: 'text', text: value, ...(marks.length || extra.length ? { marks: [...marks, ...extra] } : {}) });
  };
  const pattern = /\*\*(.+?)\*\*|\[([^\]]+)\]\((https?:\/\/(?:[^()\s]|\([^()\s]*\))+)\)|(https?:\/\/[^\s<>]*[^\s<>.,!?;:)])/g;
  let last = 0;
  for (const match of text.matchAll(pattern)) {
    push(text.slice(last, match.index));
    if (match[1]) out.push(...inline(match[1], [...marks, { type: 'bold' }]));
    else {
      const href = safeHref(match[3] || match[4]);
      push(match[2] || match[4], href ? [link(href)] : []);
    }
    last = match.index! + match[0].length;
  }
  push(text.slice(last));
  return out;
}

/** Small Markdown subset: paragraphs, headings, bullets, bold and links. */
export function markdownToDoc(markdown: string): ArticleDoc {
  const content: ArticleNode[] = [];
  let paragraph: string[] = [];
  let items: ArticleNode[] = [];
  const flush = () => {
    if (paragraph.length) content.push({ type: 'paragraph', content: inline(paragraph.join(' ')) });
    if (items.length) content.push({ type: 'bulletList', content: items });
    paragraph = [];
    items = [];
  };
  for (const raw of markdown.replace(/\r/g, '').split('\n')) {
    const line = raw.trim();
    const heading = /^(#{1,4})\s+(.+)$/.exec(line);
    const bullet = /^[-*•]\s+(.+)$/.exec(line);
    if (!line) flush();
    else if (heading) { flush(); content.push({ type: 'heading', attrs: { level: Math.max(2, heading[1].length) }, content: inline(heading[2].replace(/\*\*/g, '')) }); }
    else if (bullet) {
      if (paragraph.length) flush();
      items.push({ type: 'listItem', content: [{ type: 'paragraph', content: inline(bullet[1]) }] });
    } else { if (items.length) flush(); paragraph.push(line); }
  }
  flush();
  return { type: 'doc', content: content.length ? content : [{ type: 'paragraph' }] };
}

const escapeRegex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Links the first plain-text mention of each player or tournament. Existing links and headings are untouched. */
export function linkMentions(doc: ArticleDoc, targets: { name: string; url: string }[]): ArticleDoc {
  const urls = new Map<string, string>();
  for (const target of targets) if (target.name.length > 2 && safeHref(target.url) && !urls.has(target.name)) urls.set(target.name, target.url);
  if (!urls.size) return doc;
  const names = [...urls.keys()].sort((a, b) => b.length - a.length).map(escapeRegex);
  const pattern = new RegExp(`(?<![\\p{L}\\p{N}_-])(${names.join('|')})(?![\\p{L}\\p{N}_-])`, 'gu');
  const used = new Set<string>();
  const visit = (node: ArticleNode): ArticleNode[] => {
    if (node.type === 'heading') return [node];
    if (node.type !== 'text' || node.marks?.some((mark) => mark.type === 'link')) {
      return [node.content ? { ...node, content: node.content.flatMap(visit) } : node];
    }
    const text = node.text ?? '';
    const parts: ArticleNode[] = [];
    let last = 0;
    for (const match of text.matchAll(pattern)) {
      if (used.has(match[1])) continue;
      used.add(match[1]);
      if (match.index! > last) parts.push({ ...node, text: text.slice(last, match.index) });
      parts.push({ ...node, text: match[1], marks: [...(node.marks ?? []), link(urls.get(match[1])!)] });
      last = match.index! + match[1].length;
    }
    if (last < text.length) parts.push({ ...node, text: text.slice(last) });
    return parts;
  };
  return { ...doc, content: doc.content.flatMap(visit) };
}

const esc = (value: unknown) => String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Email-safe HTML: inline styles only, no page wrapper, so it can be pasted into the WTSL mailer. */
export function docToEmailHtml(node: ArticleNode): string {
  const inner = () => (node.content ?? []).map(docToEmailHtml).join('');
  switch (node.type) {
    case 'doc': return (node.content ?? []).map(docToEmailHtml).filter(Boolean).join('\n');
    case 'text': {
      let out = esc(node.text);
      for (const mark of node.marks ?? []) {
        const tag = ({ bold: 'strong', italic: 'em', underline: 'u', strike: 's', code: 'code' } as Record<string, string>)[mark.type];
        const href = mark.type === 'link' ? safeHref(mark.attrs?.href) : null;
        if (tag) out = `<${tag}>${out}</${tag}>`;
        else if (href) out = `<a href="${esc(href)}" target="_blank" rel="noopener">${out}</a>`;
      }
      return out;
    }
    case 'paragraph': return node.content?.length ? `<p style="margin:0 0 16px;line-height:1.6">${inner()}</p>` : '';
    case 'heading': return `<h2 style="margin:24px 0 10px;font-size:20px;line-height:1.3">${inner()}</h2>`;
    case 'bulletList': return `<ul style="margin:0 0 16px;padding-left:22px">${inner()}</ul>`;
    case 'orderedList': return `<ol style="margin:0 0 16px;padding-left:22px">${inner()}</ol>`;
    case 'listItem': return `<li style="margin:0 0 6px;line-height:1.6">${(node.content ?? []).map((child) => child.type === 'paragraph' ? (child.content ?? []).map(docToEmailHtml).join('') : docToEmailHtml(child)).join('')}</li>`;
    case 'blockquote': return `<blockquote style="margin:0 0 16px;padding-left:14px;border-left:3px solid #8fcf22">${inner()}</blockquote>`;
    case 'codeBlock': return `<pre>${inner()}</pre>`;
    case 'hardBreak': return '<br>';
    case 'horizontalRule': return '<hr>';
    case 'image': { const src = safeHref(node.attrs?.src); return src ? `<p style="margin:0 0 16px"><img src="${esc(src)}" alt="${esc(node.attrs?.alt)}" style="max-width:100%;height:auto"></p>` : ''; }
    case 'articleVideo': { const src = safeHref(node.attrs?.src); return src ? `<p style="margin:0 0 16px"><a href="${esc(src)}">Watch the video</a></p>` : ''; }
    default: return '';
  }
}

/** Markdown for Discord. Link targets are wrapped in <> so a long newsletter does not spray embeds. */
export function docToDiscord(node: ArticleNode): string {
  const inner = () => (node.content ?? []).map(docToDiscord).join('');
  switch (node.type) {
    case 'doc': return (node.content ?? []).map(docToDiscord).filter(Boolean).join('\n\n');
    case 'text': {
      let out = (node.text ?? '').replace(/([\\*_~`|])/g, '\\$1');
      for (const mark of node.marks ?? []) {
        const wrap = ({ bold: '**', italic: '*', underline: '__', strike: '~~' } as Record<string, string>)[mark.type];
        const href = mark.type === 'link' ? safeHref(mark.attrs?.href) : null;
        if (wrap) out = `${wrap}${out}${wrap}`;
        else if (href) out = /^https?:\/\//.test(node.text ?? '') ? `<${href}>` : `[${out}](<${href}>)`;
      }
      return out;
    }
    case 'heading': return `## ${inner()}`;
    case 'bulletList': return (node.content ?? []).map((item) => `- ${docToDiscord(item)}`).join('\n');
    case 'orderedList': return (node.content ?? []).map((item, index) => `${index + 1}. ${docToDiscord(item)}`).join('\n');
    case 'listItem': return (node.content ?? []).map(docToDiscord).join('\n');
    case 'blockquote': return inner().split('\n').map((line) => `> ${line}`).join('\n');
    case 'hardBreak': return '\n';
    case 'image': case 'articleVideo': return safeHref(node.attrs?.src) ?? '';
    default: return inner();
  }
}

/** Splits at paragraph, then sentence, then word boundaries so every part fits one Discord message. */
export function splitForDiscord(text: string, limit = 1900): string[] {
  const parts: string[] = [];
  let rest = text.trim();
  while (rest.length > limit) {
    const slice = rest.slice(0, limit);
    const cut = [slice.lastIndexOf('\n\n'), slice.lastIndexOf('. ') + 1, slice.lastIndexOf(' ')].find((index) => index > limit / 3) ?? limit;
    parts.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  if (rest) parts.push(rest);
  return parts;
}

const numbers = (value: string) => (value.replace(/https?:\/\/\S+/g, ' ').match(/\d[\d,]*(?:\.\d+)?/g) ?? [])
  .map((item) => item.replace(/,/g, '').replace(/^0+(?=\d)/, ''));

/** Numbers in a draft that appear nowhere in its sources: the first thing staff should check. */
export function unsupportedNumbers(draft: string, sources: string): string[] {
  const known = new Set(numbers(sources));
  return [...new Set(numbers(draft))].filter((item) => !known.has(item));
}
