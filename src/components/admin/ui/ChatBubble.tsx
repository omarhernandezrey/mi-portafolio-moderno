import React from 'react';

interface ChatBubbleProps {
  role: 'user' | 'assistant' | 'admin' | 'client' | 'system';
  senderName: string;
  content: string;
  timestamp: string;
}

export default function ChatBubble({ role, senderName, content, timestamp }: ChatBubbleProps) {
  // Habla la casa (Omar, el bot, un aviso del sistema) → derecha. Habla el
  // cliente → izquierda. `user` y `assistant` son los roles tal cual los guarda
  // el chat del bot: `user` es el visitante, no quien mira el panel.
  const isOutgoing = role === 'admin' || role === 'assistant' || role === 'system';

  return (
    <div className={`flex flex-col ${isOutgoing ? 'items-end' : 'items-start'} group`}>
      <div className="mb-1.5 flex items-center gap-2 px-1">
        <span className="text-2xs font-semibold text-text-muted">
          {senderName}
        </span>
        <span aria-hidden="true" className="h-0.5 w-0.5 rounded-full bg-text-muted/60" />
        <span className="font-mono text-2xs tabular-nums text-text-muted">
          {timestamp}
        </span>
      </div>

      {/* Un mensaje es texto escrito por una persona: sus saltos de línea son
          contenido, y una URL larga no puede ensanchar la burbuja. */}
      <div className={`max-w-[85%] whitespace-pre-wrap break-words rounded-panel px-4 py-3 text-sm leading-relaxed sm:max-w-[75%] ${
        isOutgoing
          ? 'rounded-tr-none bg-primary font-medium text-background'
          : 'rounded-tl-none border border-admin-line bg-admin-raised text-admin-ink'
      }`}>
        {content}
      </div>
    </div>
  );
}
