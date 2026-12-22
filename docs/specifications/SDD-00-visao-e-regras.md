# SDD-00 — Especificação de Domínio, Estados e Regras Competitivas

## 1. Fluxo Principal da Competição
```text
Lobby 3D → Criar/Entrar na Sala (pública/privada) → Jogadores Prontos
  → Tema Revelado → Modelagem (editor independente + prazo servidor)
  → Envio Imutável → Show de Talentos (1 criação por vez + votação 1–5)
  → Apuração Exata (servidor) → Cerimônia Top 3 → Galeria / Ranking / Nova Rodada
```

## 2. Máquina de Estados da Partida (`CompetitionPhase`)
| Estado | Regras e Transições Válidas |
|---|---|
| `aguardando` | Sala aberta, convites ativos, configuração editável pelo anfitrião. Ao iniciar, congela `ruleSnapshot`. |
| `criacao` | Editor ativo com cronômetro oficial do servidor (`creationEndsAt`). Aceita envios de competidores até o prazo. |
| `votacao` | Bloqueia novos envios/edições. Exibe 1 criação por vez no palco Show de Talentos. Aceita notas inteiras `1..5` (ou critérios `1..5` quando configurado). |
| `encerrada` | Apuração executada uma única vez de forma determinística. Revela autoria (em modo anônimo), médias com 2 casas decimais, pódio Top 3 e registra histórico/temporada. |

## 3. Regras de Votação e Integridade
- **Escala padrão**: inteiro de `1` (Muito abaixo das expectativas) a `5` (Excelente). Notas `< 1`, `> 5` ou não inteiras são rejeitadas pelo servidor com HTTP `400`.
- **Modo por critérios (opcional, definido antes do início)**: Criatividade, Aderência ao tema e Acabamento (`1..5` cada, pesos iguais).
- **Integridade**:
  - Proibido votar na própria criação (`403`).
  - Proibido voto duplicado pela chave `(competitionId, submissionId, voterId)` (`409`).
  - Proibido votar fora da fase `votacao` (`400`).
  - Espectadores (entrada tardia) não alteram a classificação oficial (`403`).
  - Notas individuais e médias parciais nunca são expostas antes do encerramento da votação.
- **Quórum**: mínimo de avaliações válidas por criação `minVotes = max(1, min(3, elegíveis - 1))` (configurável). Criações abaixo do quórum aparecem como *"Votos insuficientes para classificação oficial"* e **nunca** recebem nota `0` artificial.

## 4. Média Exata, Desempate e Classificação de Competição
- A nota final é a **média aritmética exata** das avaliações válidas (`soma / quantidade`), exibida com 2 casas decimais (`4.20`).
- **Comparação exata sem erro de ponto flutuante**: compara `somaA * qtdB` vs `somaB * qtdA` para ordenação primária.
- **Desempate determinístico**:
  1. Maior média aritmética exata;
  2. Maior proporção de notas máximas `5` (`fivesA * qtdB` vs `fivesB * qtdA`);
  3. Se persistir o empate, **posição compartilhada** com classificação de competição (`1º, 1º, 3º`).
- Resultados encerrados são imutáveis; qualquer correção exige registro administrativo auditável.

## 5. Pontos de Temporada (Ranqueado vs Casual)
- Apenas partidas **ranqueadas** (`ranked: true`) com quórum válido concedem pontos de temporada:
  - **1º lugar**: `100 pts`
  - **2º lugar**: `60 pts`
  - **3º lugar**: `30 pts`
  - Empates na mesma posição compartilham a pontuação daquela posição.
- Partidas **casuais** (ou salas privadas casuais) registram histórico e pódio local, mas **não** geram pontos manipuláveis no ranking oficial de temporada.
- Entrar repetidamente em salas ou receber curtidas/aplausos **nunca** concede pontos de competição.
