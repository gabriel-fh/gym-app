# Gym App: especificação

Este documento registra o que foi decidido e o que ficou em aberto. O brief é a fonte dos
requisitos; aqui ficam as resoluções técnicas, as versões travadas e os riscos conhecidos.

## Produto

App Android pessoal de calistenia em casa, um único usuário, instalado por APK e atualizado
por EAS Update. Ordem de importância: guiar o treino do dia com descanso cronometrado e
alarme em segundo plano; registrar tudo offline e mostrar progresso; tratar cada programa
como fase com validade; ter IA para dúvidas e para avaliar a fase.

## Decisões travadas

| Item                            | Valor                                                                                       |
| ------------------------------- | ------------------------------------------------------------------------------------------- |
| applicationId produção          | `com.gabrielfh.gymapp`                                                                      |
| applicationId desenvolvimento   | `com.gabrielfh.gymapp.dev`                                                                  |
| Nome produção / desenvolvimento | Gym App / Gym App Dev                                                                       |
| Scheme                          | `gymapp` / `gymappdev`                                                                      |
| Projeto Supabase                | `zhmkabeapfjiltvdaecj`, `https://zhmkabeapfjiltvdaecj.supabase.co`                          |
| Projeto EAS                     | `d06b8ad8-e4e3-4ff3-bcda-4989dfc72c17` (`@gabriel-fh/gym-app`)                              |
| Aparelho de desenvolvimento     | emulador `sdk_gphone16k_x86_64`, Android 17, API 37                                         |
| Aparelho de validação final     | aparelho por USB, só no fim da etapa 2                                                      |
| Push remoto por FCM             | fora. O alarme é notificação local                                                          |
| Sentry                          | fora. Anotação de dor é dado de saúde (brief, seção 10)                                     |
| Tipografia                      | Space Grotesk, embutida no binário pelo plugin `expo-font`                                  |
| Família de ícones               | `MaterialCommunityIcons`, uma só no app inteiro                                             |
| Sessão do Supabase              | MMKV criptografado (AES-256), chave no `expo-secure-store`                                  |
| Fluxo de auth                   | PKCE, com `gymapp://auth/callback` e `gymapp://auth/recovery`                               |
| Nova senha                      | link do e-mail, aberto no aparelho que pediu; o plano grátis não deixa pôr código no e-mail |
| Trocar senha                    | no Perfil, com a senha atual conferida antes; derruba os outros aparelhos                   |
| Senha mínima                    | 10 caracteres, com maiúscula, minúscula e número                                            |
| Bucket de mídia                 | `exercise-media`, privado, leitura só para quem está logado                                 |
| Variáveis do build de produção  | ambiente `production` no EAS, as duas `EXPO_PUBLIC_*` em texto plano                        |
| Assinatura do update            | fora: o EAS só assina update em plano pago                                                  |

## Versões

Travadas pelo SDK via `npx expo install`. Conferidas em 21/11/2026.

- Expo SDK 58.0.26, React Native 0.88.1, React 19.3.0, TypeScript 6.0.3
- Expo Router com rotas tipadas e React Compiler ligados em `experiments`
- NativeWind 4.2.7 com tailwindcss 3.4.17
- Reanimated 4.7.1, Gesture Handler 3.3.0, react-native-svg, FlashList
- TanStack Query, Zustand, zod, react-hook-form, date-fns
- react-native-mmkv, expo-secure-store, expo-notifications, expo-audio, expo-haptics,
  expo-keep-awake, @react-native-community/netinfo, @gorhom/bottom-sheet
- expo-updates, expo-file-system e expo-sharing: atualização pelo ar e exportação em JSON
- @supabase/supabase-js

## IA

Duas Edge Functions, as duas com `verify_jwt`, as duas lendo o treino pela RLS do próprio
usuário e escrevendo o que ele não pode escrever com a chave de serviço.

- `coach-chat`: conversa com streaming. Contexto compacto (fase, últimos treinos, melhores
  séries, problemas), as 2 últimas trocas inteiras e até 40 mensagens anteriores em uma linha
  cada, pela anotação que o coach deixa na própria resposta. Teto de 40 mensagens por dia,
  contado em `ai_usage`.
- `phase-review`: lê o relatório que o app calculou ao fechar a fase e devolve o veredito em
  JSON conferido, que vira o `coach_summary` da `phase_reviews`.
- Modelo `gpt-oss-120b` na Cloudflare e na Groq, os dois gratuitos, um de reserva do outro. Os
  tokens de cada chamada ficam em `ai_usage`, com o provedor que respondeu.
- As chaves são secrets do projeto no Supabase e nunca entram no repositório nem no bundle. Sem
  elas as funções respondem 503 e o app diz isso na tela.
- Desenho em `docs/superpowers/specs/2026-12-22-ia-gratuita-design.md`.

## Advisors aceitos

- `SECURITY DEFINER` chamável por usuário autenticado em `close_phase`, `set_program_status`
  e `set_program_week_offset`: é o desenho. Programa é só leitura pela RLS, e essas três são
  a única porta de escrita, cada uma conferindo o dono e a transição.
- MFA com poucas opções: conta única, pessoal, sem convidados.
- Proteção contra senha vazada desligada: ligar no painel do Supabase, em Authentication.

## Riscos conhecidos

**NativeWind no SDK 58.** A versão estável 4.2.7 é de setembro de 2026 e é testada
oficialmente até o SDK 57. Não há nota publicada de compatibilidade com React Native 0.88.
A v5 existe apenas como release candidate. A combinação foi escolhida por seguir o brief e
é validada por build no emulador, não por documentação. Se quebrar, as saídas são: fixar o
SDK 57, subir para a v5 em RC, ou trocar a camada de estilo. Qualquer uma dessas passa por
decisão sua.

**Numeral tabular.** O brief pede numerais tabulares para o timer. Space Grotesk é usada com
`fontVariant: ['tabular-nums']`; se o Android ignorar a propriedade, os dígitos do timer
passam a usar uma fonte de largura fixa, só nos números.

**Alarme exato.** `USE_EXACT_ALARM` é declarada porque o app não vai para a Play Store. Em
Android 12 vale `SCHEDULE_EXACT_ALARM`. Fabricantes que matam processos em segundo plano
continuam sendo um risco, tratado pela tela de ajuda de bateria e pelo "Testar alarme".

## Arquitetura

- `src/app` só rotas. `src/features/<feature>` para a lógica e as telas de cada área.
  `src/components/ui` para o que é reutilizável, `src/components/brand` para a marca,
  `src/lib` para supabase, storage, notificações, datas e sincronização, `src/theme` para
  tokens, `src/strings` para todo o texto em pt-BR.
- Offline primeiro: toda escrita de treino vai para o MMKV e para uma fila de sincronização.
  IDs são UUID gerados no aparelho e o envio é upsert idempotente. `updated_at` é a data da
  última mudança, para leitura; não ordena escritas de aparelhos diferentes. A política de
  conflito está na seção abaixo.

## Conflito entre aparelhos

Pesagem (`body_metrics`), contagem de hábito (`habit_logs`) e resultado de avaliação
(`assessment_results`) são uma linha por chave natural (o dia; o hábito e o dia; a fase, a
avaliação e o item), e dois aparelhos podem escrever a mesma chave longe um do outro.

- Cada uma dessas linhas tem `version`, que só o servidor move: o gatilho `bump_version`
  soma 1 a cada mudança real, venha de onde vier, e ignora a versão que o cliente mandar.
  Uma escrita que não muda nada não move a versão.
- Cada tela guarda a versão junto com o valor que mostra, e a edição leva a versão desse
  valor (`base`), ou nulo quando a tela não tinha linha. Uma leitura que chega depois não
  troca a versão de um valor que a tela já tinha. O aparelho anota os passos que ele mesmo
  deu (gravou sobre a versão 1 e o servidor respondeu `applied` com a 2): uma tela que ainda
  mostra a 1 está, na verdade, sobre a 2, e a edição sai sobre ela. Só `applied` prova que a
  versão é deste aparelho; `duplicate` diz que o valor bate, não quem gravou, e não avança
  nada. Versão feita por outro aparelho nunca entra nessa conta.
- Duas edições da mesma linha antes do envio ficam com a `base` da primeira. Uma edição que
  entra enquanto a anterior está a caminho passa para a versão que aquela gravou.
- O envio é pela RPC `sync_keyed`, que trava a linha e responde por linha: `applied` (gravou,
  com a versão nova), `duplicate` (o servidor já tem exatamente esse valor, que é o caso de
  um reenvio depois de perder a resposta) ou `conflict` (o servidor mudou desde a `base`,
  com o valor que ele tem). Relógio do aparelho não entra na decisão.
- Aplicada ou repetida, a escrita sai da fila e a versão fica anotada. Em conflito, ela fica
  no aparelho, fora do caminho das outras, e a barra de sincronização pede a escolha:
  ficar com este (reenvia sobre a versão atual do servidor) ou ficar com o outro (descarta a
  edição e anota a versão). Tentar de novo não reenvia um conflito.
- Estas tabelas não apagam linha: limpar o peso é gravar nulo, e isso é uma mudança como
  outra qualquer.
- Escritas que estavam na fila antes das versões existirem vão com `force` e gravam como
  sempre gravaram.

Convivência e janela:

- Enquanto a migração `20261202120000_keyed_versions.sql` não está aplicada, o servidor não
  tem `sync_keyed` (resposta `PGRST202`) e o app volta ao upsert simples, como antes. Ele
  pergunta a cada envio, então a migração vale no envio seguinte, sem reabrir o app. Uma edição
  feita sobre uma versão lida nunca vai por upsert simples: se o servidor ainda disser que
  não tem a função, ela espera. As leituras pedem todas as colunas, então funcionam com e
  sem `version`.
- Depois da migração, um app antigo ainda faz upsert direto. A escrita dele grava sem
  checar versão, mas move a versão, então o próximo envio condicional de um app novo vê a
  mudança e vira conflito em vez de sobrescrever.
- Logo depois da migração, uma linha lida antes dela não tem versão anotada, e a primeira
  edição dela pode virar conflito. É uma escolha a mais, não perda de dado.
- Para fechar o caminho antigo, quando os dois aparelhos estiverem no app novo: trocar
  `sync_keyed` para `security definer`, conferindo ali que hábito e fase são da conta, e só
  então revogar `insert` e `update` diretos de `authenticated` nas três tabelas. Revogar antes
  derruba a própria RPC, que hoje roda com as permissões de quem chama. Até lá a garantia vale
  para os apps novos.

As outras tabelas da fila têm UUID gerado no aparelho, então uma linha nasce em um aparelho
só. Desfazer uma série é marca final (`set_logs.deleted_at`): o servidor a mantém mesmo
que um reenvio antigo chegue sem ela.

- O dia de treino é um `local_date` calculado no fuso do aparelho, nunca derivado de UTC.
- Programa é só leitura no app. Toda inserção de fase passa pelo contrato e por
  `import_program`.
- zod em toda fronteira: resposta do Supabase, payload de Edge Function, saída da IA e
  leitura do MMKV, que tem versão de schema e migração.

## Tema

Tokens semânticos em `src/theme/tokens.ts`, espelhados como variáveis CSS em
`src/global.css` para a NativeWind. O teste `src/theme/tokens.test.ts` falha se os dois
arquivos divergirem. Brasa (`#FF4F1F`) é a única cor de destaque; no tema claro ela não
carrega texto pequeno, só preenchimento e elementos grandes. Texto sobre Brasa é Ferro nos
dois temas, que é o par que passa em AA.

## Marca

`assets/brand/mark.svg` é a única fonte. `npm run brand:assets` gera ícone, ícone adaptativo,
monocromático, ícone de notificação e as duas splashes, mais as variantes de desenvolvimento
em fundo Brasa. `npm run brand:sounds` gera os dois sons de alarme em WAV.

## Fora do escopo

iOS, loja, web, recursos sociais, relógio e pulseira, nutrição, IA no aparelho, análise de
vídeo, pagamento e qualquer idioma além de pt-BR.
