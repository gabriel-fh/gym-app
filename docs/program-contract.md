# Contrato de programa

Um JSON descreve uma fase inteira: a fase, os exercícios que ela usa, os treinos, a
semana, as avaliações e os hábitos. É a única porta de entrada de programa no banco.
Quem insere fase é a Edge Function de avaliação ou o Claude no chat, pelo conector do
Supabase. O app nunca escreve nessas tabelas.

O schema em código é `src/lib/program-contract.ts` (zod). O exemplo real e completo é
`supabase/seed/phase-1.json`. A função que grava é `public.import_program`.

## Como chamar

`import_program(payload jsonb, target_user uuid) returns uuid` é `security definer`,
com `search_path` fixo, e só o `service_role` pode executar. Ela valida, faz upsert dos
exercícios por `slug`, grava tudo numa transação e devolve o id da fase.

```sql
select public.import_program(
  $json$
  { "contract_version": 1, "program": { ... }, "exercises": [ ... ] }
  $json$::jsonb,
  '00000000-0000-0000-0000-000000000000'::uuid
);
```

Pelo script do repositório, para a conta de um e-mail:

```powershell
npm run db:seed -- gabriel.f.hermenegildo@gmail.com
```

A fase entra como `proposed`, para eu aceitar no app. Quando `program.source` é `seed`,
ela entra direto como `scheduled`, porque é uma fase que eu já combinei.

## Campos

### `contract_version`

Sempre `1`. Versão diferente é recusada.

### `program`

| Campo | Tipo | Obrigatório | Observação |
| --- | --- | --- | --- |
| `phase_number` | inteiro ≥ 1 | sim | Único por conta |
| `name` | texto | sim | |
| `source` | `seed`, `chat`, `ai_review` | não, padrão `chat` | `seed` entra como `scheduled` |
| `goal` | texto | não | Objetivo em uma frase |
| `goals` | objeto | não | Metas numéricas livres. A chave terminada em `_ladder` vira a escada da fase: `{"pull_up_ladder": [10, 20, 30]}` são degraus de reps numa série só |
| `coach_notes` | texto | não | O que o coach quer que eu lembre na fase inteira |
| `starts_on` | `YYYY-MM-DD` | sim | |
| `ends_on` | `YYYY-MM-DD` | sim | Não pode ser antes de `starts_on` |
| `weeks` | inteiro de 1 a 52 | sim | |

A escada é lida assim: a chave sem o `_ladder` vira o começo do slug do movimento
(`pull_up_ladder` procura `pull-up`), e só conta o que a avaliação mede em uma série só,
pelo item com `exercise` e unidade `reps` ou `seconds`. Isso mantém negativa e assistida
fora da conta. O valor que sobe os degraus é a maior série registrada ou medida, nunca a
soma da semana.

### `exercises`

A lista de tudo que a fase cita, inclusive o que aparece só no aquecimento ou na
avaliação. O casamento com o catálogo é pelo `slug`, então o mesmo exercício atravessa
fases sem duplicar.

| Campo | Tipo | Obrigatório | Observação |
| --- | --- | --- | --- |
| `slug` | minúsculas e hífen | sim | Chave do catálogo |
| `name` | texto | sim | Em pt-BR, é o que aparece na tela |
| `description` | texto | não | |
| `muscle_group` | texto | não | |
| `tracking` | `reps`, `time`, `max_reps`, `max_time` | não, padrão `reps` | `max_*` registra o que saiu |
| `per_side` | booleano | não, padrão `false` | A prescrição passa a ser por lado |
| `equipment` | lista de texto | não | |
| `cues` | lista de texto | não | Dicas curtas, aparecem durante a série |
| `video_url` | URL | não | |
| `video_kind` | `youtube`, `page`, `storage` | não | Obrigatório se houver `video_url` |
| `media_ref` | texto | não | Id no free-exercise-db |
| `media_match` | `exact`, `approx` | não | Honestidade sobre o casamento da imagem |

Um upsert nunca apaga o que já existe: `image_path` e `needs_media`, preenchidos pelo
script de mídia, ficam intactos.

### `workouts`

| Campo | Tipo | Obrigatório | Observação |
| --- | --- | --- | --- |
| `code` | uma letra maiúscula | sim | Único na fase |
| `name` | texto | sim | |
| `focus` | lista de texto | não | `pull`, `push`, `legs`, `core` |
| `estimated_minutes` | inteiro de 1 a 300 | não | |
| `warmup` | lista | não | Cada item é um texto ou `{"exercise": "<slug>", "text": "2x8 ..."}` |
| `exercises` | lista | sim | Pelo menos um |

Cada item de `exercises`:

| Campo | Tipo | Observação |
| --- | --- | --- |
| `exercise` | slug | Precisa estar em `exercises` |
| `sets` | 1 a 12 | |
| `reps` | `[mínimo, máximo]` | Faixa. Sem ela, o exercício é aberto |
| `seconds` | `[mínimo, máximo]` | Para `tracking` de tempo |
| `rest_seconds` | 0 a 600 | Descanso depois da série |
| `rir_target` | 0 a 10 | "Pare N reps antes da falha" |
| `tempo` | texto | Por exemplo "5 s na descida" |
| `notes` | texto | |
| `weeks` | objeto | Chave é o número da semana; valor troca a prescrição naquela semana |

Em `weeks`, todo campo é opcional e vale também `label`, usado para marcar a semana
leve. Semana além de `program.weeks` é recusada.

### `schedule`

`weekly` tem uma entrada por dia da semana, `weekday` na ISO, com 1 para segunda. Dia
de `kind` `workout` precisa de `workout` com o código do treino; qualquer outro `kind`
não pode citar treino. `active_recovery` e `rest` usam `title` e `notes`.

`overrides` é a exceção por data, com `date` em vez de `weekday`. Dia de `kind`
`assessment` precisa de `assessment` (`initial` ou `final`), e só ele pode ter esse
campo.

### `assessment`

`initial` e `final` têm `due_on` e `notes`. `rules` vale para as duas. `items` é a lista
de testes, na ordem em que eu faço:

| Campo | Tipo | Observação |
| --- | --- | --- |
| `key` | texto | Único na fase, é por ele que o resultado é gravado |
| `label` | texto | O que aparece na tela |
| `unit` | texto | `reps`, `seconds`, `kg` |
| `exercise` | slug | Opcional, liga o teste ao exercício |
| `rest_after_seconds` | 0 a 1800 | Descanso depois do teste |

A avaliação inicial e a final rodam a mesma lista, na mesma ordem.

### `habits`

| Campo | Tipo | Observação |
| --- | --- | --- |
| `name` | texto | |
| `description` | texto | |
| `times_per_day` | `[mínimo, máximo]` | Padrão `[1, 1]` |
| `minutes` | 1 a 240 | |
| `video_url`, `video_kind` | | Mesma regra dos exercícios |

## Exemplo mínimo completo

```json
{
  "contract_version": 1,
  "program": {
    "phase_number": 2,
    "name": "Fase 2: Teste",
    "source": "chat",
    "goal": "Exemplo curto do contrato.",
    "starts_on": "2026-12-21",
    "ends_on": "2026-12-27",
    "weeks": 1
  },
  "exercises": [
    {
      "slug": "push-up",
      "name": "Flexão",
      "tracking": "reps",
      "equipment": [],
      "cues": ["Corpo em linha reta"]
    }
  ],
  "workouts": [
    {
      "code": "A",
      "name": "Empurrar",
      "focus": ["push"],
      "estimated_minutes": 20,
      "warmup": ["1 min de polichinelo"],
      "exercises": [
        { "exercise": "push-up", "sets": 3, "reps": [8, 12], "rest_seconds": 90 }
      ]
    }
  ],
  "schedule": {
    "weekly": [
      { "weekday": 1, "kind": "workout", "workout": "A" },
      { "weekday": 2, "kind": "rest", "title": "Descanso total" },
      { "weekday": 3, "kind": "workout", "workout": "A" },
      { "weekday": 4, "kind": "rest", "title": "Descanso total" },
      { "weekday": 5, "kind": "workout", "workout": "A" },
      { "weekday": 6, "kind": "active_recovery", "title": "Caminhada de 30 min" },
      { "weekday": 7, "kind": "rest", "title": "Descanso total" }
    ],
    "overrides": []
  },
  "assessment": {
    "initial": { "due_on": "2026-12-21" },
    "items": [
      { "key": "push_up_max", "label": "Flexões", "unit": "reps", "exercise": "push-up" }
    ]
  },
  "habits": []
}
```

## O que a função recusa

- `contract_version` diferente de 1.
- Conta que não existe.
- `phase_number` já usado pela conta.
- Treino, aquecimento ou item de avaliação que cita um slug fora de `exercises`.
- Dia de treino que cita um código que não é desta fase.
- Semana além de `program.weeks`.
- Série fora de 1 a 12, descanso fora de 0 a 600 s, RIR fora de 0 a 10, faixa com o
  máximo menor que o mínimo.
- Dois dias com o mesmo `weekday`, ou duas exceções na mesma data.

Erro em qualquer ponto desfaz a fase inteira: nunca sobra meia fase no banco.

## O que o contrato recusa antes da importação

A função no servidor confere menos do que `src/lib/program-contract.ts`. Por isso a fase
nova entra primeiro em `supabase/seed/` e passa pelo `npm test`, que valida todo JSON dali
(menos os `*.local.json`) e recusa, além do que a função recusa:

- Treino sem exercício.
- Exceção de agenda ou data de avaliação fora de `starts_on` a `ends_on`.
- Dia de avaliação sem a avaliação descrita em `assessment` ou sem nenhum item.
- Treino que nenhum dia da agenda cita: quase sempre um erro de digitação, que deixa o dia
  que deveria tê-lo sem treino.

Depois de passar: `npm run db:seed -- <email> supabase/seed/phase-N.json`.
