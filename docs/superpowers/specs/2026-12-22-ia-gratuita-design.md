# IA gratuita com reserva e menos tokens

Aprovado em 2026-12-22, com meta de 30% de economia.

## Por quê

Usar o coach à vontade sem pagar API e sem ele parar no meio. O contexto da conversa não
pode se perder para economizar token, nem na troca de provedor.

## O que muda

- `coach-chat`: Cloudflare Workers AI primeiro, Groq de reserva.
- `meal-idea` e `phase-review`: Groq primeiro (garante o JSON), Cloudflare de reserva. Isso
  também poupa a cota do coach.
- Modelo `gpt-oss-120b` nos dois, então a reserva responde do mesmo jeito.
- A troca acontece por cota esgotada ou por falha antes da primeira palavra. Depois da primeira
  palavra não há troca: a pergunta volta para o campo, como hoje.
- A conversa mostra uma linha quando o provedor muda, na ida e na volta.
- Com os dois sem cota, o coach diz quando volta. Nunca chama uma IA paga.

## Economia

- Instruções e dados do treino em formato mais curto. Nenhum dado sai, só o nome da pessoa,
  que não ajuda a responder.
- As 2 últimas trocas vão inteiras. Das anteriores, até 40 mensagens atrás, vai a pergunta e a
  anotação que o coach deixou na resposta. Resposta sem anotação entra pelo começo.
- Quem decide se a carga sobe é o código, movimento a movimento. Com a regra da fase no texto, o
  modelo a leu como fato e mandou subir tudo, também com mais esforço de raciocínio.
- A dor que ele contou vai citada em toda pergunta seguinte. Só no resumo, a Groq a esqueceu e
  mandou manter o movimento que doía.
- A anotação é a última linha da resposta, `[nota] ...`, escondida da tela e guardada em
  `coach_messages.note`.
- Raciocínio baixo no coach e na refeição, médio na avaliação da fase.

## Abordagens consideradas

- Gemini gratuito: os termos pedem para não enviar dado pessoal, e o coach lê dores e sono.
- Modelo no aparelho ou no Supabase: só cabe modelo pequeno, ou nenhum.
- Resumo da conversa por uma chamada extra: gasta cota para economizar cota.
- Escolher os dados do treino pela pergunta: chegaria a 40%, com risco de faltar dado.

## Partes

| Arquivo                        | Papel                                                    |
| ------------------------------ | -------------------------------------------------------- |
| `_shared/providers.ts`         | quem está configurado, em que ordem, e como ler a recusa |
| `_shared/ai.ts`                | pergunta a um provedor e passa ao próximo quando falha   |
| `_shared/coach-model.ts`       | instruções do coach, anotação e histórico                |
| `_shared/review-model.ts`      | instruções, formato e leitura da avaliação               |
| `_shared/usage.ts`             | o antigo `claude.ts`, só com o registro de uso           |
| `src/features/coach/origin.ts` | o aviso de troca                                         |

## A confirmar com as chaves

- Se a Cloudflare aceita streaming e `reasoning_effort` nesse modelo.
- Tokens antes e depois, em `ai_usage`.
- Uma conversa longa, perguntando no fim sobre algo dito no começo.
