import type { ReactNode } from 'react';

function safeUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:'
      ? url.toString()
      : undefined;
  } catch {
    return undefined;
  }
}

function inline(text: string): ReactNode[] {
  const tokens =
    /(\[[^\]]+\]\((?:https?:\/\/)[^)\s]+\)|\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g;
  return text
    .split(tokens)
    .filter(Boolean)
    .map((token, index) => {
      const link = token.match(/^\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)$/);
      if (link) {
        const href = safeUrl(link[2]);
        return href ? (
          <a
            key={index}
            className="font-medium text-primary underline underline-offset-2"
            href={href}
            rel="noreferrer"
            target="_blank"
          >
            {link[1]}
          </a>
        ) : (
          link[1]
        );
      }
      if (token.startsWith('**') && token.endsWith('**'))
        return <strong key={index}>{token.slice(2, -2)}</strong>;
      if (token.startsWith('`') && token.endsWith('`'))
        return (
          <code
            key={index}
            className="rounded bg-muted px-1 py-0.5 font-mono text-[0.9em]"
          >
            {token.slice(1, -1)}
          </code>
        );
      if (token.startsWith('*') && token.endsWith('*'))
        return <em key={index}>{token.slice(1, -1)}</em>;
      return token;
    });
}

export function AssistantMarkdown({ text }: { text: string }) {
  const blocks = text.trim().split(/\n\s*\n/);
  return (
    <div className="min-w-0 wrap-break-word text-sm leading-6 [&_p+p]:mt-2">
      {blocks.map((block, index) => {
        const lines = block.split('\n');
        if (lines.every((line) => /^\s*[-*]\s+/.test(line))) {
          return (
            <ul key={index} className="my-1 list-disc space-y-1 pl-5">
              {lines.map((line, lineIndex) => (
                <li key={lineIndex}>
                  {inline(line.replace(/^\s*[-*]\s+/, ''))}
                </li>
              ))}
            </ul>
          );
        }
        if (lines.every((line) => /^\s*\d+\.\s+/.test(line))) {
          return (
            <ol key={index} className="my-1 list-decimal space-y-1 pl-5">
              {lines.map((line, lineIndex) => (
                <li key={lineIndex}>
                  {inline(line.replace(/^\s*\d+\.\s+/, ''))}
                </li>
              ))}
            </ol>
          );
        }
        const heading = block.match(/^(#{1,3})\s+(.+)$/);
        if (heading) {
          const Heading = heading[1].length === 1 ? 'h3' : 'h4';
          return (
            <Heading key={index} className="font-semibold">
              {inline(heading[2])}
            </Heading>
          );
        }
        return (
          <p key={index}>
            {lines.map((line, lineIndex) => (
              <span key={lineIndex}>
                {lineIndex > 0 && <br />}
                {inline(line)}
              </span>
            ))}
          </p>
        );
      })}
    </div>
  );
}
