---
name: forma-qa
description: Como executar, diagnosticar e estender as suítes de QA, escultura, multiplayer, segurança e performance do Forma Studio.
---

# Forma Studio QA Skill

## Comandos Oficiais
- Suíte completa (Windows PowerShell): `.\scripts\qa.ps1 -Suite All`
- Por domínio:
  - `npm run test:engine` — primitivas, operações de malha, pintura por face/pincel/simetria e normalização de avatar.
  - `npm run test:sculpting` — 9 pincéis (Draw, Subtract, Smooth, Inflate, Grab, Flatten, Pinch, Crease, Mask), simetria XYZ, costura, máscara e simplificação.
  - `npm run test:security` — permissões de projetos privados, ações exclusivas de anfitrião, notas inválidas (`0/6/-2/3.5/string`) e comprovação de que `__FORMA_TEST_HARNESS__` não está presente em `dist/`.
  - `npm run test:playability` — competição determinística de 4 jogadores (`A=4.67, B=4.33, C=3.67, D=3.00`) + WebSocket multiplayer real (presença, `room_move`, chat, anti-spam).
  - `npm run test:performance` — benchmark reproduzível de escultura/subdivisão/simplificação em densidades progressivas.

## Game Test Harness (somente DEV)
Em desenvolvimento (`npm run dev:full`), `window.__FORMA_TEST_HARNESS__.getSnapshot()` retorna um snapshot serializável somente leitura com cena ativa, objetos, contagem de vértices/triângulos, modo do editor, configurações de escultura e profundidade de Undo/Redo. Nunca o exponha em produção (`import.meta.env.DEV` obrigatório).
