This is an Expo/React Native mobile application. Prioritize mobile-first patterns, performance, and cross-platform compatibility.

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. APIs you remember are likely renamed, moved, or removed. Before writing any code that touches an Expo, EAS, or React Native API:

1. Read the major version of the `expo` package in `package.json`.
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`
3. For anything else, fetch https://docs.expo.dev/llms.txt — an index of all Expo docs with corrections to common LLM misconceptions. Follow its links to the specific page you need; never answer from memory.

## Commands

Use `bunx` instead of `npx` if the project uses bun (`bun.lock` present).

```bash
npx expo install <package>  # ALWAYS use instead of npm/yarn/pnpm/bun add — resolves SDK-compatible versions
npx expo start              # start the dev server
npx expo lint               # lint
npx tsc --noEmit            # typecheck
npx expo-doctor             # diagnose dependency and config issues
npx expo install --fix      # fix incompatible package versions
```

Run lint and typecheck before declaring any task done.

## Navigation & Routing

- Use **Expo Router** for all navigation. Routes live in `src/app/` — every file there is a screen, `_layout.tsx` files define navigators. Keep non-route code (components, hooks, utils) outside `src/app/`.
- Import `Link`, `router`, and `useLocalSearchParams` from `expo-router`.
- Docs: https://docs.expo.dev/router/introduction.md

## Building with EAS

Use EAS to build, sign, and submit the app in the cloud (`eas build`, `eas submit`) and to ship over-the-air updates (`eas update`) — no local Xcode or Android Studio required. Run EAS CLI as `bunx eas-cli <command>` in Bun projects, or `npx eas-cli@latest <command>` otherwise; substitute that for bare `eas` in docs examples.
Docs: https://docs.expo.dev/eas/index.md

## Rules

- If `ios/` and `android/` directories do not exist, they are generated (Continuous Native Generation). Never create or edit them by hand — configure native behavior in `app.json` and config plugins.
- Expo Go only includes its bundled native modules. After adding a library with native code, the app needs a development build: `npx expo run:ios|android` locally, or `eas build --profile development`.
- Prefer recommended Expo modules over third-party libraries, and check your available skills before adding dependencies. Docs: https://docs.expo.dev/versions/latest/index.md

## Convenções deste projeto

- Código, nomes, tipos e comentários em inglês. Texto de interface em pt-BR, sempre vindo de
  `src/strings`. Nunca escreva string de interface direto no componente.
- Sem emoji em lugar nenhum: interface, notificações, commits, código e docs.
- Nunca use travessão nem meia-risca em texto algum. Use vírgula, dois-pontos, ponto e vírgula
  ou parênteses.
- Comentário só quando o porquê não é óbvio. Nada de comentário narrando o código, de aviso de
  que foi gerado por IA ou de TODO vago.
- Conventional Commits com mensagem em pt-BR, curta, sem corpo longo. Um commit por parte
  concluída e funcionando.
- Uma branch por assunto, no formato `tipo/nome`, com o tipo do Conventional Commits:
  `feat/dieta`, `fix/fila-offline`. Nunca `etapa`, `fase` ou número no nome. Ao terminar, merge
  em `main` e apague a branch.
- Nunca commite segredo. Só `EXPO_PUBLIC_*` chega ao app; o bundle é baixável por qualquer um.

## Reacticx antes de componente novo

Antes de escrever qualquer componente de interface, consulte `docs/reacticx-catalogo.md`, que mapeia
os 165 componentes do registro. Se existir um que cumpra a função, copie com `add_components` e
adapte aos tokens. Só escreva do zero quando nada servir, e diga o porquê no commit.

Componente decorativo (orbe, gradiente, vidro, glow, texto com efeito) não entra, mesmo existindo
no registro. A seção de design do brief proíbe cada um por nome.

## Arquitetura

- `src/app` só rotas. Telas e lógica em `src/features/<feature>`, UI reutilizável em
  `src/components/ui`, marca em `src/components/brand`, infraestrutura em `src/lib`.
- Offline primeiro: toda escrita de treino vai para o MMKV e para a fila de sincronização.
  IDs são UUID do aparelho, envio por upsert idempotente, conflito resolvido pelo `updated_at`
  mais recente.
- O dia de treino é um `local_date` no fuso do aparelho. Nunca derive o dia de UTC.
- Treino nunca é preso a dia da semana. A sequência da fase é a ordem dos treinos (A, B,
  C e volta para o A) e o próximo é sempre o seguinte ao último registrado, então marcar
  outro continua a sequência a partir dele. O descanso é contado por dias seguidos de
  treino: `programs.workouts_in_a_row` dias de treino, depois `programs.rest_days` de
  descanso. Dia passado sem registro é descanso e zera a contagem; hoje sem registro ainda
  não é descanso. Descanso é sugestão, nunca bloqueio. Tudo sai do histórico de registros,
  nunca de ponteiro salvo, para editar dia passado reordenar sozinho. Planilha chega no
  formato do `docs/program-contract.md`, nunca com `weekday`.
- Dieta: refeição, item, compra, dia difícil e nota da semana passam pela mesma fila offline
  do treino. A semana do cardápio vai de domingo a sábado. O dia difícil nunca escreve em
  sessão nem em histórico de treino. Sem calorias, nota, sequência ou cobrança.
- zod em toda fronteira: Supabase, Edge Function, saída da IA e leitura do MMKV.
- Cor e tipografia vêm de `src/theme/tokens.ts`. `src/global.css` espelha os tokens e
  `src/theme/tokens.test.ts` falha se os dois divergirem.
- Brasa é a única cor de destaque. No tema claro ela não carrega texto pequeno.

## Verificação

Antes de dizer que algo funciona: `npm run lint`, `npm run typecheck`, `npm test` e o app
rodando no emulador. Em mudança de interface, capture a tela com
`adb exec-out screencap -p > tela.png` e olhe a imagem.
