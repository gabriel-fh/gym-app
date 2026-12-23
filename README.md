# Gym App

App Android pessoal de calistenia: conduz o treino do dia série por série, cronometra o
descanso com alarme que toca de tela bloqueada, registra tudo offline, cuida da dieta, mostra o
progresso da fase e tem um coach de IA que lê o registro de verdade.

Requisitos e decisões: [docs/spec.md](docs/spec.md). Plano por etapas:
[docs/plano.md](docs/plano.md).

## Começando

```sh
npm install
cp .env.example .env   # preencha EXPO_PUBLIC_SUPABASE_ANON_KEY
npm run android        # build de desenvolvimento no emulador ou no aparelho
```

O app nunca roda no Expo Go: ele depende de módulos nativos. Use sempre um build de
desenvolvimento.

## Comandos

| Comando                   | O que faz                                                                                     |
| ------------------------- | --------------------------------------------------------------------------------------------- |
| `npm start`               | servidor de desenvolvimento para o dev client                                                 |
| `npm run android`         | compila e instala o build de desenvolvimento                                                  |
| `npm run lint`            | ESLint                                                                                        |
| `npm run typecheck`       | TypeScript                                                                                    |
| `npm test`                | Jest                                                                                          |
| `npm run format`          | Prettier                                                                                      |
| `npm run doctor`          | `expo-doctor`, antes de cada build                                                            |
| `npm run brand:assets`    | regera ícones e splashes a partir de `assets/brand/mark.svg`                                  |
| `npm run brand:sounds`    | regera os sons do alarme                                                                      |
| `npm run db:types`        | regera `src/types/database.ts` a partir do banco                                              |
| `npm run db:test:coach`   | testa corridas das conversas do coach num Postgres descartável (precisa de Docker)            |
| `npm run db:seed`         | importa a Fase 1 para uma conta: `npm run db:seed -- <e-mail>`                                |
| `npm run db:seed:diet`    | importa o cardápio para uma fase: `npm run db:seed:diet -- <id da fase>`                      |
| `npm run db:media:build`  | gera animações e imagens de fontes abertas (`supabase/media`) e sobe ao Storage               |
| `npm run db:media:prune`  | apaga do Storage arquivos que o catálogo deixou de usar há mais de 30 dias                    |
| `npm run db:media:unlock` | libera a trava deixada por uma publicação ou poda que morreu (confira antes que nenhuma roda) |
| `npm run test:rls`        | prova de RLS com duas contas descartáveis                                                     |

## O que tem dentro

| Tela       | O que faz                                                                      |
| ---------- | ------------------------------------------------------------------------------ |
| Hoje       | fase, semana, treino do dia e a sessão inteira com descanso e alarme           |
| Calendário | o mês com a letra de cada treino, folha do dia, hábitos e avaliações           |
| Dieta      | refeições do dia, semana, compras, receitas, lembretes e dia difícil           |
| Progresso  | Corpo e força (treino e galeria do mês), Energia e disposição (hábitos e nota) |
| Coach      | conversa com streaming que lê o treino, com teto diário                        |
| Perfil     | conta, troca de senha, aparência, alarme, bugs do app e as configurações       |
| Fase       | semanas em séries, repetir ou adiantar, diário, fechamento e relatório         |

## Fotos enviadas

As fotos do mês e a do prato vão para o bucket privado `user-photos`, uma pasta por conta. Antes
de subir, o app redesenha a foto em JPEG com até 1920 pixels no lado maior; as do mês sobem até
três ao mesmo tempo. A galeria do mês abre fechada, para nenhuma foto do corpo aparecer sem ser
pedida.

JPEG, PNG, WebP e HEIC funcionam. AVIF depende do aparelho: quando ele não abre a foto, o app a
recusa em vez de enviar uma imagem em branco.

## Edge Functions

| Função         | O que faz                                                                    |
| -------------- | ---------------------------------------------------------------------------- |
| `coach-chat`   | conversa com streaming, contexto compacto e limite de 40 mensagens por dia   |
| `phase-review` | lê o relatório da fase e devolve o veredito em saída estruturada             |
| `meal-idea`    | outro preparo com os itens da refeição, com limite de 20 pedidos por dia     |
| `coach-speak`  | transforma a resposta do coach em áudio pt-BR, com teto de caracteres no mês |

As três primeiras usam o `gpt-oss-120b` de graça em dois provedores. O coach pergunta à Cloudflare
e, se a cota do dia acabar ou ela não responder, passa para a Groq com a mesma conversa e avisa na
tela. A avaliação e a refeição fazem o caminho inverso, porque a Groq garante a resposta em JSON.
Sem nenhuma chave elas respondem 503 e o app diz na tela que o coach ainda não está ligado; na
Dieta, a receita salva continua valendo.

| Secret                  | Para que serve                                                        |
| ----------------------- | --------------------------------------------------------------------- |
| `CLOUDFLARE_ACCOUNT_ID` | a conta da Cloudflare                                                 |
| `CLOUDFLARE_API_TOKEN`  | token só com a permissão Workers AI                                   |
| `GROQ_API_KEY`          | a chave da Groq                                                       |
| `CLOUDFLARE_MODEL`      | opcional, troca o modelo sem deploy; padrão `@cf/openai/gpt-oss-120b` |
| `GROQ_MODEL`            | opcional, troca o modelo sem deploy; padrão `openai/gpt-oss-120b`     |

A migration vem antes do deploy, e o deploy antes do app novo:

```sh
npx supabase db push
npx supabase secrets set --env-file supabase/.env.ia --project-ref zhmkabeapfjiltvdaecj
npx supabase functions deploy coach-chat phase-review meal-idea --project-ref zhmkabeapfjiltvdaecj
```

### Voz do coach

`coach-speak` usa a Azure Speech. O plano gratuito F0 dá 500 mil caracteres de voz neural
por mês e não cobra sozinho. Sem os secrets a função responde 503 e o app lê a resposta com
a voz do próprio Android, que é pior mas não depende de nada.

| Secret                | Para que serve                                                             |
| --------------------- | -------------------------------------------------------------------------- |
| `AZURE_SPEECH_KEY`    | a chave do recurso de fala                                                 |
| `AZURE_SPEECH_REGION` | a região do recurso, por exemplo `brazilsouth`                             |
| `AZURE_SPEECH_VOICE`  | opcional, troca a voz sem deploy; padrão `pt-BR-ThalitaMultilingualNeural` |
| `TTS_MONTHLY_CHARS`   | opcional, teto de caracteres no mês; padrão 400 mil                        |

```sh
npx supabase secrets set AZURE_SPEECH_KEY=... AZURE_SPEECH_REGION=brazilsouth --project-ref zhmkabeapfjiltvdaecj
```

O áudio de cada resposta fica em cache no aparelho, então reouvir não gasta caractere
nenhum. O que foi gasto no mês está em `tts_usage`.

## Variantes

Duas instalações lado a lado, escolhidas por `APP_VARIANT`:

|               | Produção               | Desenvolvimento            |
| ------------- | ---------------------- | -------------------------- |
| Nome          | Gym App                | Gym App Dev                |
| applicationId | `com.gabrielfh.gymapp` | `com.gabrielfh.gymapp.dev` |
| Ícone         | fundo Ferro            | fundo Brasa                |

## Build e update

O APK sai daqui mesmo, sem fila do EAS. O `android/` é gerado, então o prebuild decide a
variante: sem `APP_VARIANT` sai Gym App, com `APP_VARIANT=development` sai Gym App Dev.

```sh
npx expo prebuild --platform android --clean
```

```sh
cd android && ./gradlew assembleRelease
```

O APK fica em `android/app/build/outputs/apk/release/app-release.apk` e é assinado com a
chave de debug do template. Instalar por cima de um APK assinado pelo EAS não funciona: o
Android recusa assinatura diferente, e aí é desinstalar antes.

Na nuvem, quando valer a pena:

```sh
eas build --profile development --platform android
```

```sh
eas build --profile production --platform android
```

O update publica o que está na pasta, então saia da `main` já com push. Se ele depende de migration
ou de Edge Function nova, as duas vão antes.

```sh
eas update --branch production --environment production --platform android --message "descricao curta"
```

Com pouca memória livre, o compilador do Hermes para com `LLVM ERROR: out of memory` e nada é
publicado. Aí o caminho é gerar com um processo só e publicar o que foi gerado:

```sh
npx eas-cli@latest env:exec production "npx expo export --platform android --output-dir dist --max-workers 1 --dump-assetmap --source-maps --clear"
```

```sh
npx eas-cli@latest update --branch production --environment production --platform android --skip-bundler --input-dir dist --message "descricao curta"
```

O canal do APK local vem do `requestHeaders` em `app.config.ts`, porque build fora do EAS não
carrega canal. Para conferir que o update chegou: o rodapé do Perfil mostra os seis primeiros
caracteres do update em execução.

### Assinatura do update

Desligada, e não por esquecimento: assinar update no EAS exige plano Production ou
Enterprise, e a conta é do plano gratuito. O par de chaves já foi gerado uma vez e o
caminho está provado; ligar de novo é:

```sh
npx expo-updates codesigning:generate --key-output-directory keys --certificate-output-directory certs --certificate-validity-duration-years 10 --certificate-common-name "Gym App"
```

Depois põe `codeSigningCertificate` e `codeSigningMetadata` no `updates` do `app.config.ts`,
compila APK novo (o certificado vai no manifesto) e publica com
`--private-key-path keys/private-key.pem`. Enquanto estiver desligado, o app aceita qualquer
update que venha do endpoint com o runtime certo.

Um update por EAS Update cobre só mudança de JavaScript e de asset. Qualquer mudança nativa,
ou seja, dependência com código nativo, permissão, plugin, ícone, splash ou som registrado no
plugin, exige build novo e instalação do APK.

O perfil de produção lê as variáveis do ambiente `production` no EAS, não do `.env` da
máquina: `EXPO_PUBLIC_SUPABASE_URL` e `EXPO_PUBLIC_SUPABASE_ANON_KEY` estão lá como texto
plano, que é o que elas são, públicas por desenho. Build sem elas compila e quebra ao abrir.

```sh
npx eas-cli env:list --environment production
```

## Segredos

O bundle e os updates podem ser baixados por qualquer pessoa. No app entram apenas a URL e a
chave pública do Supabase, por `EXPO_PUBLIC_*`. As chaves da Cloudflare, da Groq e da Azure ficam
só em secrets de Edge Function, e a service role nunca fica em arquivo. `gitleaks` roda no CI e
no hook de pre-commit; o hook é ligado por `npm install`, que aponta `core.hooksPath` para
`.githooks`.

## Banco

O schema vive em `supabase/migrations`, versionado e aplicado em ordem. O contrato de
programa, que é a única porta de entrada de fase, está em `docs/program-contract.md`.

Para rodar SQL contra o banco do projeto, a CLI é `supabase db query`, com `--remote` para o
projeto ligado:

```sh
npx supabase db query --remote --read-only "select count(*) from public.sessions"
```

`npm run test:rls` cria duas contas descartáveis, prova que uma não lê nem escreve dado da
outra e apaga as duas no fim. Ele precisa da service role, que nunca fica em arquivo: o
script a busca na CLI do Supabase, que tem o próprio login (`npx supabase login`). Para rodar
com uma chave explícita, exporte `SUPABASE_SERVICE_ROLE_KEY` na sessão do shell.

## Branches e commits

Uma branch por assunto, com o tipo do Conventional Commits e um nome que diga o que ela faz:
`feat/dieta`, `fix/fila-offline`, `refactor/historico`. Número, `etapa` e `fase` não entram no nome.
Ao terminar, a branch vai para a `main` e é apagada. As mensagens são curtas e em pt-BR.

## Pendências conhecidas

- O aviso de foto recusada pelo formato ainda fala em conexão.
- Assinatura de update desligada: o EAS cobra plano Production para isso.
- APK de produção e update de ponta a ponta foram provados no emulador, não no aparelho.
- Proteção contra senha vazada desligada no painel do Supabase, em Authentication.
- `set_program_status`, `set_program_week_offset` e `close_phase` aparecem nos advisors como
  funções `security definer` executáveis por quem está logado. É proposital: são a única forma
  de o app tocar numa fase, e as três conferem dono e transição antes de escrever.
