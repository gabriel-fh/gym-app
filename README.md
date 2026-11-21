# Gym App

App Android pessoal para registrar treinos de calistenia em casa. Um usuário, instalado por
APK, atualizado por EAS Update. Não vai para a loja.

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

| Comando                | O que faz                                                    |
| ---------------------- | ------------------------------------------------------------ |
| `npm start`            | servidor de desenvolvimento para o dev client                |
| `npm run android`      | compila e instala o build de desenvolvimento                 |
| `npm run lint`         | ESLint                                                       |
| `npm run typecheck`    | TypeScript                                                   |
| `npm test`             | Jest                                                         |
| `npm run format`       | Prettier                                                     |
| `npm run doctor`       | `expo-doctor`, antes de cada build                           |
| `npm run brand:assets` | regera ícones e splashes a partir de `assets/brand/mark.svg` |
| `npm run brand:sounds` | regera os sons do alarme                                     |
| `npm run db:types`     | regera `src/types/database.ts` a partir do banco             |
| `npm run db:seed`      | importa a Fase 1 para uma conta: `npm run db:seed -- <e-mail>` |
| `npm run db:media`     | copia as imagens dos exercícios para o Storage               |
| `npm run test:rls`     | prova de RLS com duas contas descartáveis                    |

## Variantes

Duas instalações lado a lado, escolhidas por `APP_VARIANT`:

|               | Produção               | Desenvolvimento            |
| ------------- | ---------------------- | -------------------------- |
| Nome          | Gym App                | Gym App Dev                |
| applicationId | `com.gabrielfh.gymapp` | `com.gabrielfh.gymapp.dev` |
| Ícone         | fundo Ferro            | fundo Brasa                |

## Build e update

```sh
eas build --profile development --platform android
```

```sh
eas build --profile production --platform android
```

```sh
eas update --channel production --message "descricao curta"
```

Um update por EAS Update cobre só mudança de JavaScript e de asset. Qualquer mudança nativa,
ou seja, dependência com código nativo, permissão, plugin, ícone, splash ou som registrado no
plugin, exige build novo e instalação do APK.

## Segredos

O bundle e os updates podem ser baixados por qualquer pessoa. No app entram apenas a URL e a
chave pública do Supabase, por `EXPO_PUBLIC_*`. A service role e a chave da Claude API ficam
só em secrets de Edge Function. `gitleaks` roda no CI e no hook de pre-commit; o hook é ligado
por `npm install`, que aponta `core.hooksPath` para `.githooks`.

## Banco

O schema vive em `supabase/migrations`, versionado e aplicado em ordem. O contrato de
programa, que é a única porta de entrada de fase, está em `docs/program-contract.md`.

`npm run test:rls` cria duas contas descartáveis, prova que uma não lê nem escreve dado da
outra e apaga as duas no fim. Ele precisa da service role, que nunca fica em arquivo: o
script a busca na CLI do Supabase, que tem o próprio login (`npx supabase login`). Para rodar
com uma chave explícita, exporte `SUPABASE_SERVICE_ROLE_KEY` na sessão do shell.

## Pendências conhecidas

- Assinatura de código do EAS Update ainda não configurada.
- Depois que a conta existir, desligar novos cadastros no painel do Supabase, em
  Authentication > Sign In / Up, ou com `enable_signup = false` em `supabase/config.toml`
  seguido de `npx supabase config push`.
- `set_program_status` e `set_program_week_offset` aparecem nos advisors como funções
  `security definer` executáveis por quem está logado. É proposital: são a única forma de o
  app tocar numa fase, e as duas conferem dono e transição antes de escrever.
