// Cálculo oficial, exato e determinístico de médias, empates e rankings (executado somente no servidor).

export const SEASON_PODIUM_POINTS = [100, 60, 30]; // 1º, 2º, 3º em partidas ranqueadas qualificadas
export const SCORING_RULE_VERSION = '2.0';

export const PROGRESSION_LEVELS = [
  { name: 'Aprendiz', minXp: 0 },
  { name: 'Modelador', minXp: 100 },
  { name: 'Artista', minXp: 250 },
  { name: 'Escultor', minXp: 500 },
  { name: 'Especialista', minXp: 900 },
  { name: 'Mestre', minXp: 1400 },
  { name: 'Lenda', minXp: 2200 },
];

/**
 * Calcula XP e nível de progressão de forma idempotente a partir de projetos salvos,
 * conquistas e participações qualificadas. Nunca altera notas oficiais de competição.
 */
export function computePlayerProgression(user, state) {
  const achievements = user.achievements || [];
  const savedProjects = Math.min(20, state.projects.filter((p) => p.ownerId === user.id).length);
  const completedComps = state.competitions.filter(
    (c) => c.phase === 'encerrada' && (c.results || []).some((r) => r.authorId === user.id)
  ).length;
  const podiums = state.competitions.filter(
    (c) =>
      c.phase === 'encerrada' &&
      (c.results || []).some((r) => r.authorId === user.id && r.qualified !== false && r.rank >= 1 && r.rank <= 3)
  ).length;

  const xp = savedProjects * 15 + achievements.length * 40 + completedComps * 50 + podiums * 60;
  let current = PROGRESSION_LEVELS[0];
  let next = PROGRESSION_LEVELS[1] || null;
  for (let i = 0; i < PROGRESSION_LEVELS.length; i++) {
    if (xp >= PROGRESSION_LEVELS[i].minXp) {
      current = PROGRESSION_LEVELS[i];
      next = PROGRESSION_LEVELS[i + 1] || null;
    }
  }
  return {
    xp,
    levelName: current.name,
    nextLevelName: next ? next.name : null,
    nextLevelXp: next ? next.minXp : null,
  };
}

/**
 * Valida estritamente uma nota inteira de 1 a 5 (rejeita 0, 6, decimais ou NaN).
 */
export function parseStrictScore(val) {
  const n = Number(val);
  if (!Number.isInteger(n) || n < 1 || n > 5) {
    return { ok: false, error: 'A nota deve ser um número inteiro entre 1 e 5.' };
  }
  return { ok: true, value: n };
}

/**
 * Retorna a soma em terços (inteiro exato) para evitar erros de ponto flutuante:
 * - modo nota única: score * 3
 * - modo critérios (3 critérios de pesos iguais): creativity + theme + craft
 * Assim, a média real de N votos é exatamente `sumThirds / (3 * N)`.
 */
function getVoteThirds(vote, votingMode) {
  if (votingMode === 'criteria') {
    const c = Number(vote.creativity);
    const t = Number(vote.theme);
    const f = Number(vote.craft);
    return { thirds: c + t + f, isMaxFive: c === 5 && t === 5 && f === 5 };
  }
  const s = vote.score !== undefined && vote.score !== null
    ? Number(vote.score)
    : Math.round((Number(vote.creativity) + Number(vote.theme) + Number(vote.craft)) / 3);
  return { thirds: s * 3, isMaxFive: s === 5 };
}

/**
 * Compara duas frações positivas aNum/aDen vs bNum/bDen sem erro de ponto flutuante.
 * Retorna > 0 se A > B, < 0 se A < B, 0 se exatamente iguais.
 */
function compareFractions(aNum, aDen, bNum, bDen) {
  const left = aNum * bDen;
  const right = bNum * aDen;
  return left - right;
}

/**
 * Calcula o resultado oficial de uma competição encerrada:
 * 1) Média aritmética exata decrescente (`sumThirds / (3 * voteCount)`)
 * 2) Proporção exata de avaliações máximas (nota 5) decrescente (`fivesCount / voteCount`)
 * 3) Persistindo o empate, posição compartilhada em classificação de competição (1º, 1º, 3º)
 * Criações abaixo do quórum (`voteCount < minVotes`) são marcadas como `qualified: false`.
 */
export function computeCompetitionResults(competition, votes) {
  const votingMode = competition.votingMode || 'single';
  const minVotes = Math.max(1, Number(competition.minVotes) || 1);
  const isRanked = Boolean(competition.ranked);

  const compVotes = votes.filter((v) => v.competitionId === competition.id);
  const bySubmission = new Map();

  for (const sub of competition.submissions || []) {
    bySubmission.set(sub.id, []);
  }
  for (const v of compVotes) {
    if (bySubmission.has(v.submissionId)) {
      bySubmission.get(v.submissionId).push(v);
    }
  }

  const rows = (competition.submissions || []).map((sub) => {
    const subVotes = bySubmission.get(sub.id) || [];
    const voteCount = subVotes.length;
    const qualified = voteCount >= minVotes;

    if (voteCount === 0) {
      return {
        submissionId: sub.id,
        authorId: sub.authorId,
        authorName: sub.authorName,
        title: sub.title,
        thumbnail: sub.thumbnail || null,
        voteCount: 0,
        fivesCount: 0,
        qualified: false,
        finalScore: null, // Sem votos válidos -> nota ausente, jamais 0
        _sumThirds: 0,
        rank: 0,
        tied: false,
        pointsAwarded: 0,
      };
    }

    let sumThirds = 0;
    let fivesCount = 0;
    let sumC = 0;
    let sumT = 0;
    let sumF = 0;
    for (const v of subVotes) {
      const { thirds, isMaxFive } = getVoteThirds(v, votingMode);
      sumThirds += thirds;
      if (isMaxFive) fivesCount += 1;
      sumC += Number(v.creativity ?? v.score ?? 0);
      sumT += Number(v.theme ?? v.score ?? 0);
      sumF += Number(v.craft ?? v.score ?? 0);
    }

    const exactMean = sumThirds / (3 * voteCount);
    return {
      submissionId: sub.id,
      authorId: sub.authorId,
      authorName: sub.authorName,
      title: sub.title,
      thumbnail: sub.thumbnail || null,
      voteCount,
      fivesCount,
      qualified,
      finalScore: round2(exactMean),
      avgCreativity: votingMode === 'criteria' ? round2(sumC / voteCount) : undefined,
      avgTheme: votingMode === 'criteria' ? round2(sumT / voteCount) : undefined,
      avgCraft: votingMode === 'criteria' ? round2(sumF / voteCount) : undefined,
      _sumThirds: sumThirds,
      rank: 0,
      tied: false,
      pointsAwarded: 0,
    };
  });

  // Ordenação exata: qualificadas primeiro, depois média exata desc, proporção de notas 5 desc
  rows.sort((a, b) => {
    if (a.qualified !== b.qualified) return a.qualified ? -1 : 1;
    if (!a.qualified && !b.qualified) return a.title.localeCompare(b.title);
    const meanCmp = compareFractions(b._sumThirds, b.voteCount, a._sumThirds, a.voteCount);
    if (meanCmp !== 0) return meanCmp;
    const fivesCmp = compareFractions(b.fivesCount, b.voteCount, a.fivesCount, a.voteCount);
    if (fivesCmp !== 0) return fivesCmp;
    return a.title.localeCompare(b.title);
  });

  const qualifiedRows = rows.filter((r) => r.qualified);
  // Classificação de competição (ex: 1º, 1º, 3º)
  let currentRank = 0;
  for (let i = 0; i < qualifiedRows.length; i++) {
    const row = qualifiedRows[i];
    if (i === 0) {
      currentRank = 1;
      row.rank = 1;
    } else {
      const prev = qualifiedRows[i - 1];
      const sameMean = compareFractions(row._sumThirds, row.voteCount, prev._sumThirds, prev.voteCount) === 0;
      const sameFives = compareFractions(row.fivesCount, row.voteCount, prev.fivesCount, prev.voteCount) === 0;
      if (sameMean && sameFives) {
        row.rank = currentRank;
        row.tied = true;
        prev.tied = true;
      } else {
        currentRank = i + 1;
        row.rank = currentRank;
      }
    }

    // Pontos de temporada somente para competições ranqueadas qualificadas (100 / 60 / 30)
    if (isRanked && row.rank >= 1 && row.rank <= SEASON_PODIUM_POINTS.length) {
      row.pointsAwarded = SEASON_PODIUM_POINTS[row.rank - 1];
    } else {
      row.pointsAwarded = 0;
    }
  }

  // Remove campo interno auxiliar antes de persistir
  return rows.map(({ _sumThirds, ...clean }) => clean);
}

export function computeRankings(state, { period = 'all', category = 'all', scope = 'ranked' } = {}) {
  const now = Date.now();
  const windowMs =
    period === 'weekly' ? 7 * 24 * 3600 * 1000 : period === 'monthly' ? 30 * 24 * 3600 * 1000 : Infinity;

  const totals = new Map();

  for (const comp of state.competitions) {
    if (comp.phase !== 'encerrada' || !Array.isArray(comp.results)) continue;
    if (scope === 'ranked' && comp.ranked === false) continue;
    if (category !== 'all' && comp.category !== category) continue;
    const endedAt = new Date(comp.endedAt || comp.votingEndsAt || comp.createdAt).getTime();
    if (now - endedAt > windowMs) continue;

    for (const r of comp.results) {
      const current = totals.get(r.authorId) || {
        playerId: r.authorId,
        displayName: r.authorName,
        points: 0,
        wins: 0,
        podiums: 0,
        competitions: 0,
        avgScoreSum: 0,
        scoredCount: 0,
      };
      current.points += r.pointsAwarded || 0;
      current.competitions += 1;
      if (r.qualified !== false && typeof r.finalScore === 'number') {
        current.avgScoreSum += r.finalScore;
        current.scoredCount += 1;
        if (r.rank === 1) current.wins += 1;
        if (r.rank > 0 && r.rank <= 3) current.podiums += 1;
      }
      const user = state.users.find((u) => u.id === r.authorId);
      if (user) {
        current.displayName = user.privacy?.showProfile === false ? 'Criador Privado' : user.displayName;
        current.avatarColor = user.avatarColor;
        current.initials = user.initials;
        current.isSample = Boolean(user.isSample);
      }
      totals.set(r.authorId, current);
    }
  }

  return Array.from(totals.values())
    .map((entry) => ({
      playerId: entry.playerId,
      displayName: entry.displayName,
      avatarColor: entry.avatarColor || '#38bdf8',
      initials: entry.initials || 'FS',
      isSample: Boolean(entry.isSample),
      points: entry.points,
      wins: entry.wins,
      podiums: entry.podiums,
      competitions: entry.competitions,
      avgScore: entry.scoredCount > 0 ? round2(entry.avgScoreSum / entry.scoredCount) : 0,
    }))
    .sort((a, b) => {
      if (b.points !== a.points) return b.points - a.points;
      if (b.wins !== a.wins) return b.wins - a.wins;
      return b.avgScore - a.avgScore;
    });
}

function round2(n) {
  return Math.round(n * 100) / 100;
}
