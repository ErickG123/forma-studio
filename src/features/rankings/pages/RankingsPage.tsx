import React, { useEffect, useState } from 'react';
import { Trophy, Info } from 'lucide-react';
import { CATEGORIES } from '@shared/types';
import type { RankingRow } from '../model/ranking.model';
import { rankingsApi } from '../api/rankings.api';
import { useApp } from '@app/providers/AppProvider';

export const RankingsPage: React.FC = () => {
  const { serverOnline, notify } = useApp();
  const [period, setPeriod] = useState('all');
  const [category, setCategory] = useState('all');
  const [scope, setScope] = useState<'all' | 'ranked'>('all');
  const [rows, setRows] = useState<RankingRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!serverOnline) {
      setLoading(false);
      return;
    }
    setLoading(true);
    rankingsApi
      .list(period, category, scope)
      .then((res) => setRows(res.rankings))
      .catch((err) => notify(err instanceof Error ? err.message : 'Erro ao carregar rankings.', 'error'))
      .finally(() => setLoading(false));
  }, [period, category, scope, serverOnline, notify]);

  return (
    <div className="page-container">
      <div className="section-header">
        <div>
          <h1>
            <Trophy size={22} /> Rankings Oficiais
          </h1>
          <p className="muted-sm">Classificação calculada no servidor a partir de competições encerradas e auditadas.</p>
        </div>
      </div>

      <div className="info-box" style={{ marginBottom: 16 }}>
        <Info size={16} />
        <span>
          <strong>Regra de Temporada (v2.0):</strong> a classificação usa a média aritmética exata das avaliações válidas (1 a 5), com desempate pela maior proporção de notas 5 e posição compartilhada em empate (1º, 1º, 3º). Partidas <strong>ranqueadas</strong> qualificadas concedem <code>100 / 60 / 30 pts</code> para 1º/2º/3º lugares; partidas casuais/privadas não geram pontos manipuláveis.
        </span>
      </div>

      <div className="filter-bar">
        <div className="segmented">
          <button className={scope === 'all' ? 'active' : ''} onClick={() => setScope('all')}>
            Todos os resultados
          </button>
          <button className={scope === 'ranked' ? 'active' : ''} onClick={() => setScope('ranked')}>
            Temporada Ranqueada
          </button>
        </div>
        <div className="segmented">
          <button className={period === 'all' ? 'active' : ''} onClick={() => setPeriod('all')}>
            Geral
          </button>
          <button className={period === 'weekly' ? 'active' : ''} onClick={() => setPeriod('weekly')}>
            Semanal
          </button>
          <button className={period === 'monthly' ? 'active' : ''} onClick={() => setPeriod('monthly')}>
            Mensal
          </button>
        </div>
        <select className="select" value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="all">Todas categorias</option>
          {CATEGORIES.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="loading-box">Calculando classificação...</div>
      ) : rows.length === 0 ? (
        <div className="empty-state">
          <Trophy size={30} />
          <p>Nenhum resultado oficial registrado para este período/categoria.</p>
        </div>
      ) : (
        <div className="table-card">
          <table className="data-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Criador</th>
                <th>Pontos</th>
                <th>Vitórias</th>
                <th>Pódios</th>
                <th>Competições</th>
                <th>Média</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, idx) => (
                <tr key={r.playerId}>
                  <td>
                    <span className={`rank-badge rank-${idx + 1}`}>{idx + 1}º</span>
                  </td>
                  <td>
                    <div className="row-gap-sm">
                      <span className="avatar-dot" style={{ background: r.avatarColor }}>
                        {r.initials}
                      </span>
                      <strong>{r.displayName}</strong>
                      {r.isSample && <span className="pill-sample">Exemplo</span>}
                    </div>
                  </td>
                  <td>
                    <strong>{r.points}</strong>
                  </td>
                  <td>{r.wins}</td>
                  <td>{r.podiums}</td>
                  <td>{r.competitions}</td>
                  <td>{r.avgScore.toFixed(2)} / 5</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
