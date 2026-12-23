# Gym App: plano de execução

Uma branch por assunto, no formato `tipo/nome` (`feat/dieta`, `fix/fila-offline`). Ao terminar,
merge em `main` e a branch é apagada. Os nomes `etapa-N/` abaixo são das branches antigas. Commits em Conventional Commits, mensagem em pt-BR, curta.

Cada etapa só fecha com lint, typecheck e testes verdes, o app rodando no emulador, os casos
da seção 12 do brief que se aplicam testados à mão, commits enviados e um resumo do que ficou
pendente.

## Etapa 0: fundação

Branch `etapa-0/fundacao`.

- [x] Projeto Expo SDK 58, TypeScript strict, Expo Router com rotas tipadas
- [x] Estrutura de pastas por feature, exemplo do template removido
- [x] NativeWind com tokens semânticos, tema claro e escuro, teste que impede divergência
- [x] Módulo de strings em pt-BR
- [x] Marca: `mark.svg` como fonte única, script que gera ícones e splashes
- [x] Sons do alarme gerados por script
- [x] Duas variantes em `app.config.ts`: Gym App e Gym App Dev
- [x] Error boundary na raiz e por rota, com "Tentar de novo" e "Copiar detalhes"
- [x] Captura de erro global e de promise rejeitada sem handler
- [x] ESLint, Prettier, Jest, React Native Testing Library
- [x] CI com lint, typecheck, testes e gitleaks; hook de pre-commit
- [x] Projeto EAS criado, `eas.json` com os perfis de desenvolvimento e produção
- [x] Repositório privado no GitHub
- [x] Build de desenvolvimento rodando no emulador
- [x] Tema claro e escuro conferidos em captura de tela no emulador

## Etapa 1: dados e conta

Branch `etapa-1/dados-e-conta`.

- [x] Migrations com 25 tabelas e RLS em todas elas
- [x] Teste automatizado de RLS com dois usuários (`npm run test:rls`)
- [x] Tipos gerados em `src/types/database.ts` (`npm run db:types`)
- [x] `import_program` e `docs/program-contract.md`
- [x] Fase 1 em `supabase/seed/phase-1.json`, entrando como `scheduled` (`npm run db:seed`)
- [x] Imagens dos exercícios no bucket privado `exercise-media` (`npm run db:media:build`)
- [x] Autenticação com e-mail e senha, confirmação e redefinição por deep link
- [x] Primeiro uso: perfil, equipamento, horário do lembrete, tema, tela de permissão e
      "Testar alarme"
- [x] Advisors de segurança do Supabase rodados e corrigidos

## Etapa 2: treino

Branch `etapa-2/treino`. É a etapa que me deixa treinar com o app.

- [x] Tela Hoje com fase, item do dia e ação principal
- [x] Sessão de treino completa: aquecimento, séries, stepper sem teclado, por lado, por tempo,
      série máxima, pular com motivo, desfazer, editar, série extra, carga extra
- [x] "Tive um problema" com tipo, região, intensidade e texto
- [x] Timer de descanso baseado em `restEndsAt` no MMKV, nunca em `setInterval` acumulado
- [x] Notificação local com alarme exato, canal `rest-timer`, som e vibração, ação "+30 s"
- [x] Finalizar dia com resumo, check-in de esforço, energia e sono
- [x] Fila de sincronização offline, upsert idempotente, resolução por `updated_at`
- [x] Testes unitários da máquina de estados do timer
- APK de produção instalado no aparelho por USB

## Etapa 3: calendário e progresso

Branch `etapa-3/calendario-e-progresso`.

- [x] Calendário do mês com a letra do treino e os estados distintos sem depender só de cor
- [x] Bottom sheet do dia, registro de treino passado, hábitos, avaliações
- [x] Progresso por exercício, aderência, sequência, peso e recordes
- [x] Meta de barras: degraus do `goals` em mostrador radial, com a melhor série de uma vez
- [x] Histórico de fases e "Trocar imagem"

## Etapa 4: fases

Branch `etapa-4/fases`.

- [x] Semanas, progressão por semana, repetir e adiantar semana
- [x] Fechamento sem IA: avaliação final, comentário, relatório calculado em código
- [x] Aceite de fase proposta, Realtime e aviso de fase nova
- [x] Diário da fase

## Etapa 5: notificações e configurações

Branch `etapa-5/notificacoes-e-config`.

- [x] Canais `reminders` e `program`, lembrete do treino, horário de silêncio
- [x] Configurações completas, ajuda de bateria, exportar dados em JSON
- [x] Experiência de update e faixa de conectividade

## Etapa 6: IA

Branch `etapa-6/ia`. Depende da chave da Claude API.

- [x] Edge Function `coach-chat` com streaming, contexto compacto e limites por dia
- [x] Edge Function `phase-review` com relatório calculado em código e saída estruturada
- [x] Telas do coach e da revisão da fase, registro de uso e custo em `ai_usage`
- [x] Advisors de segurança do Supabase rodados de novo
- Trocada na etapa 17 pelas IAs gratuitas, sem `ANTHROPIC_API_KEY`

## Etapa 7: acabamento

Branch `etapa-7/acabamento`.

- [x] Passada de design sobre capturas do emulador, tema claro e escuro
- [x] Acessibilidade, varredura de estados vazios e de erro das telas novas
- [x] README e docs
- [x] APK final compilado aqui com `gradlew assembleRelease` e um update publicado, baixado e
      aplicado no emulador

## Etapa 17: IA gratuita

Branch `feat/ia-gratuita`. Desenho em `docs/superpowers/specs/2026-12-22-ia-gratuita-design.md`.

- [x] `gpt-oss-120b` na Cloudflare e na Groq, um de reserva do outro
- [x] Contexto mais curto e histórico por anotações
- [x] Aviso na conversa quando o provedor muda
- [x] Chaves nos secrets, migration e deploy
- [x] Conferir tokens, streaming e uma conversa longa com as chaves reais
