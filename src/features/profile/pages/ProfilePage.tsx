import React, { useEffect, useState } from 'react';
import { Award, Save, Shield, Trophy } from 'lucide-react';
import type { HistoryRow, PlayerProgression } from '../model/profile.model';
import { profileApi } from '../api/profile.api';
import { useApp } from '@app/providers/AppProvider';

const ACHIEVEMENT_LABELS: Record<string, { title: string; desc: string }> = {
  first_creation: { title: 'Primeira Obra', desc: 'Salvou seu primeiro projeto 3D.' },
  first_competition: { title: 'Competidor', desc: 'Participou de uma competição encerrada.' },
  podium_finish: { title: 'No Pódio', desc: 'Ficou entre os 3 primeiros colocados.' },
  winner: { title: 'Campeão', desc: 'Conquistou o 1º lugar em uma competição.' },
  theme_master: { title: 'Mestre do Tema', desc: 'Destaque em aderência ao tema.' },
};

const AVATAR_COLORS = ['#38bdf8', '#f59e0b', '#a855f7', '#22c55e', '#f97316', '#ec4899', '#14b8a6'];

export const ProfilePage: React.FC = () => {
  const { user, setUser, serverOnline, notify } = useApp();
  const [displayName, setDisplayName] = useState(user?.displayName || '');
  const [bio, setBio] = useState(user?.bio || '');
  const [avatarColor, setAvatarColor] = useState(user?.avatarColor || '#38bdf8');
  const [showProfile, setShowProfile] = useState(user?.privacy?.showProfile ?? true);
  const [showHistory, setShowHistory] = useState(user?.privacy?.showHistory ?? true);
  const [history, setHistory] = useState<HistoryRow[]>([]);
  const [progression, setProgression] = useState<PlayerProgression | null>(null);

  useEffect(() => {
    if (!serverOnline) return;
    profileApi
      .getProfile()
      .then((res) => {
        setUser(res.user);
        setDisplayName(res.user.displayName);
        setBio(res.user.bio || '');
        setAvatarColor(res.user.avatarColor);
        setShowProfile(res.user.privacy?.showProfile ?? true);
        setShowHistory(res.user.privacy?.showHistory ?? true);
        setHistory(res.history || []);
        if (res.progression) setProgression(res.progression);
      })
      .catch(() => {});
  }, [serverOnline]);

  const handleSave = async () => {
    try {
      const res = await profileApi.updateProfile({
        displayName,
        bio,
        avatarColor,
        privacy: { showProfile, showHistory },
      });
      setUser(res.user);
      notify('Perfil atualizado com sucesso!', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erro ao atualizar perfil.', 'error');
    }
  };

  if (!user) {
    return (
      <div className="page-container">
        <div className="empty-state">
          <p>Inicie o servidor para carregar e personalizar seu perfil.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="page-container">
      <h1>Perfil do Jogador</h1>
      <div className="two-col-grid">
        <section className="room-card stack-sm">
          <div className="row-gap-sm">
            <span className="avatar-lg" style={{ background: avatarColor }}>
              {displayName.slice(0, 2).toUpperCase()}
            </span>
            <div>
              <h3>{user.displayName}</h3>
              <span className="muted-xs">Membro desde {new Date(user.createdAt).toLocaleDateString('pt-BR')}</span>
            </div>
          </div>

          <label className="stack-xs">
            <span>Nome de exibição</span>
            <input className="input" value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
          </label>
          <label className="stack-xs">
            <span>Bio</span>
            <textarea className="textarea" rows={3} value={bio} onChange={(e) => setBio(e.target.value)} />
          </label>
          <div className="stack-xs">
            <span>Cor do avatar</span>
            <div className="row-gap-xs">
              {AVATAR_COLORS.map((c) => (
                <button
                  key={c}
                  className={`color-swatch ${avatarColor === c ? 'active' : ''}`}
                  style={{ background: c }}
                  onClick={() => setAvatarColor(c)}
                  aria-label={`Cor ${c}`}
                />
              ))}
            </div>
          </div>
          <div className="stack-xs" style={{ marginTop: 6 }}>
            <div className="panel-title">
              <Shield size={14} /> Privacidade
            </div>
            <label className="checkbox-row">
              <input type="checkbox" checked={showProfile} onChange={(e) => setShowProfile(e.target.checked)} />
              Exibir meu nome na galeria e rankings públicos
            </label>
            <label className="checkbox-row">
              <input type="checkbox" checked={showHistory} onChange={(e) => setShowHistory(e.target.checked)} />
              Permitir exibição do meu histórico de competições
            </label>
          </div>
          <button className="btn btn-primary" onClick={() => void handleSave()}>
            <Save size={15} /> Salvar Perfil
          </button>
        </section>

        <div className="stack-md">
          {progression && (
            <section className="room-card">
              <div className="panel-title">
                <Award size={14} /> Progressão & Nível
              </div>
              <div className="row-between">
                <div>
                  <h3>{progression.levelName}</h3>
                  <div className="muted-xs">
                    {progression.xp} XP
                    {progression.nextLevelName && progression.nextLevelXp
                      ? ` • Próximo nível: ${progression.nextLevelName} (${progression.nextLevelXp} XP)`
                      : ' • Nível máximo alcançado!'}
                  </div>
                </div>
                <span className="pill-sample">Cosmético</span>
              </div>
              <p className="muted-xs" style={{ marginTop: 6 }}>
                XP é calculado no servidor por projetos salvos, conquistas e competições concluídas. Não altera notas oficiais.
              </p>
            </section>
          )}
          <section className="room-card">
            <div className="panel-title">
              <Award size={14} /> Conquistas
            </div>
            {(user.achievements || []).length === 0 ? (
              <p className="muted-sm">Salve seu primeiro modelo ou participe de um desafio para desbloquear conquistas.</p>
            ) : (
              <div className="stack-xs">
                {user.achievements.map((id) => {
                  const info = ACHIEVEMENT_LABELS[id] || { title: id, desc: '' };
                  return (
                    <div key={id} className="list-row">
                      <div>
                        <strong>{info.title}</strong>
                        <div className="muted-xs">{info.desc}</div>
                      </div>
                      <Award size={16} className="text-accent" />
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section className="room-card">
            <div className="panel-title">
              <Trophy size={14} /> Histórico de Competições
            </div>
            {history.length === 0 ? (
              <p className="muted-sm">Você ainda não concluiu nenhuma competição oficial.</p>
            ) : (
              <div className="stack-xs">
                {history.map((h) => (
                  <div key={h.competitionId} className="list-row">
                    <div>
                      <strong>{h.title}</strong>
                      <div className="muted-xs">
                        {h.category} • {new Date(h.endedAt).toLocaleDateString('pt-BR')}
                      </div>
                    </div>
                    <div className="muted-xs">
                      {h.rank}º lugar • +{h.pointsAwarded} pts
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
