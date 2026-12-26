/**
 * @jest-environment jsdom
 */

/**
 * En el panel, lo que dice la casa (Omar o el bot) va a la derecha y lo que
 * dice el cliente, a la izquierda. La burbuja trataba `user` como propio: en
 * el detalle de lead, que pasa el rol tal cual lo guarda el chat (`user` es el
 * visitante, `assistant` el bot), la transcripción salía con los lados
 * cambiados respecto al detalle del bot y al de ticket.
 */
import '@testing-library/jest-dom';
import React from 'react';
import { render } from '@testing-library/react';
import ChatBubble from '@/components/admin/ui/ChatBubble';

type Rol = React.ComponentProps<typeof ChatBubble>['role'];

function ladoDe(role: Rol) {
  const { container } = render(
    <ChatBubble role={role} senderName="Alguien" content="Hola" timestamp="10:00" />,
  );
  const raiz = container.firstElementChild as HTMLElement;
  if (raiz.classList.contains('items-end')) return 'derecha';
  if (raiz.classList.contains('items-start')) return 'izquierda';
  return 'sin lado';
}

describe('ChatBubble — de qué lado va cada quien', () => {
  it.each<Rol>(['admin', 'assistant', 'system'])('%s habla por la casa: a la derecha', (role) => {
    expect(ladoDe(role)).toBe('derecha');
  });

  it.each<Rol>(['user', 'client'])('%s es el cliente: a la izquierda', (role) => {
    expect(ladoDe(role)).toBe('izquierda');
  });
});
