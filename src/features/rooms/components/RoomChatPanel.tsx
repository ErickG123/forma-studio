import React, { useState } from 'react';
import { Lock, Send } from 'lucide-react';
import type { ChatMessage, SocialReaction } from '../model/room.model';

const REACTIONS = ['🔥', '👏', '✨', '❤️', '🎨', '🚀'];

interface RoomChatPanelProps {
  messages: ChatMessage[];
  reactions: SocialReaction[];
  mutedIds: string[];
  chatLocked: boolean;
  isHost: boolean;
  onSendChat: (text: string) => void;
  onSendReaction: (emoji: string) => void;
  onToggleLock: () => void;
}

export const RoomChatPanel: React.FC<RoomChatPanelProps> = ({
  messages,
  reactions,
  mutedIds,
  chatLocked,
  isHost,
  onSendChat,
  onSendReaction,
  onToggleLock,
}) => {
  const [chatInput, setChatInput] = useState('');

  const submit = () => {
    if (!chatInput.trim()) return;
    onSendChat(chatInput.trim());
    setChatInput('');
  };

  return (
    <aside className="room-card chat-card">
      <div className="row-between" style={{ marginBottom: 8 }}>
        <div className="panel-title" style={{ marginBottom: 0 }}>
          Chat da Sala
        </div>
        {isHost && (
          <button className="btn btn-ghost btn-xs" onClick={onToggleLock}>
            <Lock size={12} /> {chatLocked ? 'Destravar' : 'Travar'}
          </button>
        )}
      </div>

      <div className="chat-messages">
        {messages
          .filter((m) => !mutedIds.includes(m.senderId))
          .map((m) => (
            <div key={m.id} className={`chat-msg ${m.kind === 'system' ? 'chat-system' : ''}`}>
              {m.kind !== 'system' && <strong>{m.senderName}: </strong>}
              <span>{m.text}</span>
            </div>
          ))}
      </div>

      {reactions.length > 0 && (
        <div className="reaction-strip">
          {reactions.map((rx) => (
            <span key={rx.id} className="rx-pill">
              {rx.emoji} {rx.senderName}
            </span>
          ))}
        </div>
      )}

      <div className="row-gap-xs" style={{ marginTop: 8, flexWrap: 'wrap' }}>
        {REACTIONS.map((emoji) => (
          <button key={emoji} className="emoji-btn" onClick={() => onSendReaction(emoji)}>
            {emoji}
          </button>
        ))}
      </div>

      <div className="row-gap-xs" style={{ marginTop: 8 }}>
        <input
          className="input"
          placeholder={chatLocked ? 'Chat bloqueado pelo anfitrião' : 'Escreva uma mensagem...'}
          disabled={chatLocked && !isHost}
          value={chatInput}
          onChange={(e) => setChatInput(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && submit()}
        />
        <button className="btn btn-primary btn-sm" disabled={chatLocked && !isHost} onClick={submit}>
          <Send size={14} />
        </button>
      </div>
    </aside>
  );
};
