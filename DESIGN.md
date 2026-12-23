# Design

Um app de treino para uma pessoa só, usado com o celular no chão a um metro e meio.
A tela serve a tarefa. Nada aqui existe para ser admirado.

A versão anterior deste arquivo foi descartada: era prosa justificando escolhas que
não funcionavam na tela, e algumas delas viraram defeito (um bloco preto no tema
claro, texto preto sobre preto, nove tamanhos de fonte espalhados pelo app).

## Cor

Os valores vivem em `src/theme/tokens.ts`. `src/global.css` repete os mesmos valores
como variáveis CSS para o NativeWind, e `src/theme/tokens.test.ts` quebra se os dois
divergirem. Nunca escreva um hex solto num componente.

| Papel        | Claro     | Escuro    |
| ------------ | --------- | --------- |
| background   | `#F2F2F7` | `#101113` |
| surface      | `#FFFFFF` | `#1B1C20` |
| surfaceMuted | `#E8E8ED` | `#26272D` |
| border       | `#DCDCE2` | `#303138` |
| text         | `#111114` | `#F3F1EA` |
| textMuted    | `#6D6D73` | `#9A9BA1` |
| accent       | `#D9562E` | `#D9562E` |
| accentFill   | `#BF4428` | `#BF4428` |
| onAccent     | `#FFF6F2` | `#FFF6F2` |
| danger       | `#D92D20` | `#FF8A7A` |
| success      | `#127A46` | `#5FBF8B` |

Regras:

- **O fundo é quase branco, os blocos são brancos.** No tema claro o fundo é `#F2F2F7`
  e os cartões são `#FFFFFF`. É o degrau de tom que separa um do outro: sem linha,
  sem sombra, sem borda colorida.
- **Nada de bloco preto no tema claro.** Um retângulo `#111114` numa página quase
  branca não pertence ali. Peso vem de tamanho, de foto e da única ação em brasa.
- **A brasa foi suavizada, e não por gosto.** Era `#FF4F1F`, saturação 100, que media
  2,95:1 no fundo claro, abaixo do mínimo de 3:1 para um elemento não textual, e
  5,75:1 no escuro, onde brilhava. Um valor não pode ser fraco num tema e quente no
  outro. A cromaticidade caiu para 69 e agora lê 3,5:1 no claro e 4,8:1 no escuro. O
  `accentFill` era `#D93B12`, com 4,30:1 sob o texto; agora é `#BF4428`, com 4,84:1.
  A marca, o ícone e o splash foram regerados no tom novo.
- **Brasa tem dois trabalhos que nunca trocam.** `accent` é sinal: o dia de hoje, o
  preenchimento de progresso, o traço vivo. É sempre forma e nunca carrega letra.
  `accentFill` é a tinta de uma ação ou de um bloco com letra em cima, porque
  near-white sobre brasa aberta dá 2.9:1 e sobre a fechada dá 4.4:1.
- **O que está quieto recebe a cor do fundo do app:** um botão desativado e o
  quadradinho da letra de um treino que não é o de hoje. Nos dois temas é o mesmo
  token, `background`, então os dois sempre combinam entre si.
- **A marca do treino** (o quadrado com a letra A, B ou C) é `accentFill` quando é o
  treino de hoje e `background` quando não é, o mesmo material do botão desativado.
  Os cartões da semana são todos brancos; quem diz qual é o dia é a letra, não o card.
- Os tokens `ink`, `onInk` e companhia foram apagados. Não existe campo escuro.

## Tipo

**Archivo**, uma família, quatro pesos, embutida no binário pelo plugin `expo-font`.
É uma grotesca desenhada para sinalização e para texto pequeno, que são os dois
trabalhos deste app.

Cinco passos. Nenhum componente escreve um tamanho fora desta tabela, e um literal
num `className` é defeito.

| Papel          | Tamanho / linha | Peso     | Onde                                         |
| -------------- | --------------- | -------- | -------------------------------------------- |
| Display        | 56 / 58         | bold     | um por tela, sempre um número (o cronômetro) |
| Título de tela | 28 / 32         | bold     | o cabeçalho                                  |
| Headline       | 18 / 24         | semibold | nomeia o bloco que abre                      |
| Body           | 16 / 22         | regular  | o texto e o título de linha de lista         |
| Caption        | 13 / 18         | regular  | secundário, rótulo de grupo (medium)         |

**Classe de peso só escolhe o arquivo da fonte.** Cada peso da Archivo é um arquivo, e o
Tailwind somava `fontWeight: 700` ao `font-bold`. O Android procurava um negrito do negrito,
não achava e desenhava Roboto: todo título e todo número grande do app saíam na fonte do
sistema. `tailwind.config.js` zera a escala de peso e `tokens.test.ts` segura isso. Um
`TextInput` com `style` leva `fontFamily` junto do tamanho, pelo mesmo motivo.

**Bloco se nomeia com `BlockHeader`.** Título em Headline e dica em Caption. Os dois em 13 e
na mesma cor viram uma linha só para o olho.

**Mais e menos são o `StepButton`**, com ícone. O `+` e o `-` digitados saem na altura da letra,
cada um num lugar.

**Nota em branco não é zero.** Sem resposta, o cursor da escala fica cinza e o lugar do número
diz "Em branco". A brasa só aparece quando existe resposta.

**Decimal leva vírgula**: todo número com casa passa por `writeDecimal`.

Todo número que o olho lê em coluna ou vê mudar é tabular.

Tamanho grande sem motivo é o defeito mais caro aqui. Um nome numa linha de ajustes é
16, não 20. Um rótulo de grupo é 13, não 14.

## Medida

Vêm dos blocos de ajustes do próprio Reacticx, que acertam isso num telefone.

|                                   |                             |
| --------------------------------- | --------------------------- |
| Altura de linha de lista          | 50                          |
| Glifo numa linha                  | 19                          |
| Vão entre glifo e texto           | 13                          |
| Padding lateral de linha          | 16                          |
| Padding de cartão                 | 16                          |
| Raio de cartão                    | 20                          |
| Raio de controle                  | 14                          |
| Raio de campo e bloco pequeno     | 8                           |
| Vão entre seções                  | 24                          |
| Botão do cartão e do rodapé       | 56 (48 em ação menor)       |
| Altura da tab bar                 | 80 mais o inset do aparelho |
| Alvo de toque na sessão de treino | 56 no mínimo                |

**Um rem são 16 px.** O NativeWind usa 14 por padrão, e por isso `h-11` media 38,5 e `p-4`
media 14. `metro.config.js` fixa em 16, e as classes voltam a dizer a medida da tabela.

## O que passou, o que vem, o que se faz

A gramática veio da Dieta e vale em todas as telas.

- **O que passou é linha solta na página, o que vem é cartão.** O item da vez é o cartão
  grande, os seguintes são cartões menores. O que só se lê também fica sem cartão.
- **Dentro do cartão a ação é compacta e fica à direita**, em frente a uma ação em texto à
  esquerda (`TextAction`). Botão com texto não leva ícone.
- **Largura inteira só no rodapé preso**, que é uma superfície própria, de topo arredondado e
  sem sombra.
- **A letra do treino fica à esquerda em linha e cartão.** À direita, só ao lado do título da
  tela.
- **Dia treinado é círculo cheio na cor do texto, hoje é círculo em brasa, dia que vem é
  círculo cinza.** Igual na home, no Progresso e no Calendário.

## Ícones

`@expo/vector-icons/MaterialCommunityIcons`, uma família no app inteiro, um peso.
Numa linha de lista o ícone é um glifo solto em `textMuted`, nunca um ladrilho
redondo com fundo. Sem emoji e sem glifo unicode fazendo papel de ícone.

## O que este app não faz

Cada item aqui já esteve no app e foi removido porque na tela não funcionava.

- Bloco preto no tema claro.
- Borda colorida atravessando o topo de um cartão.
- Ladrilho redondo e cinza atrás do ícone de uma linha.
- Hairline em volta de um bloco que já se separa por tom.
- Sombra em coisa parada.
- Cartão dentro de cartão.
- Rótulo em caixa alta pequena com entre-letra aberto.
- Saudação. É uma ferramenta, com um usuário, que sabe o próprio nome.
- A mesma coisa dita duas vezes na mesma tela, em dois tamanhos.
- Estado vazio feito de ladrilho, título e três bullets com ícone.
- O plano do projeto dentro da interface: sem número de etapa, sem roadmap.
- Mais de uma cor de destaque.
- Ponto do meio colando metadados. "3 séries de 2 reps", "50 min, 6 exercícios": é frase,
  então leva preposição ou vírgula.
- Entrada escalonada de blocos ao abrir a tela.
- Torcida e slogan. O texto diz o que aconteceu e para.

## Tab bar

Flutuante: uma pílula branca que não encosta na borda de baixo nem nas laterais, com a
página correndo por baixo e em volta dela. Raio 20, 16 de respiro nas laterais, 12
acima da borda, mais o inset do aparelho.

**Embaixo dela a página some no fundo.** Um véu na cor do fundo começa transparente no topo
da pílula e chega a 94% na base, até a borda da tela. Sem ele, um botão cortado pela barra
reaparecia embaixo e parecia mais um controle dela. O véu também segura o toque.

É o único lugar do app com sombra, porque é a única coisa que de fato está fora da
página em vez de fazer parte dela. A aba em que você está leva a brasa só no
ícone; o rótulo vai para a cor do texto e para semibold. Brasa em letra de 13 dá 3,5:1 na
barra clara, abaixo do AA.

A `curved-bottom-tabs` do Reacticx foi tentada e descartada: a curva é desenhada três
telas de largura para poder deslizar, e vazava para fora do recorte.

O respiro que uma tela de aba deixa no fim é `tabBarHeight` mais o inset, pelo
`Screen`.

## Treino (hoje)

**O treino do dia vem logo depois da semana, com "Pular" e "Começar" na mesma linha.** É a tarefa da
tela. A faixa dos outros treinos fica embaixo e nunca repete o que o cartão do dia já
mostra: o de hoje ou, no descanso, o próximo.

## Perfil

Altura, peso e equipamento não ficam na tabela de ajustes: são dados do corpo, lidos
de vez em quando, não interruptores. Abrem num bottom sheet a partir do nome, pelo
`@gorhom/bottom-sheet`, que é o que o brief fixa para todo bottom sheet. A altura vem
de `profiles`, o peso vem da última linha de `body_metrics`.

## Sessão de treino

O treino do dia aparece inteiro numa tela, em três partes: os feitos são linhas soltas no topo
e, a partir de três, recolhem numa linha só; o exercício da vez é o cartão grande, com foto e
"Registrar série"; os próximos são cartões de uma linha, com o mesmo botão em tamanho menor.
"Finalizar treino" fica neutro no rodapé e só ganha brasa quando não falta série.

É um plano que se percorre, não um assistente que decide onde você está: qualquer exercício se
abre, registra ou marca a qualquer hora, e o que recebeu a última série vira o da vez. Exercício
por tempo ou até o máximo não se registra da lista, porque ela não tem como perguntar quanto
deu: o botão abre o exercício.

**No exercício, hoje e a última vez são colunas da mesma tabela.** É a conta que se faz antes de
cada série. A série da vez é a faixa mais clara, e tocar numa série feita abre a edição.

A tela do exercício usa o `parallax-header` do Reacticx: a foto ocupa o topo inteiro,
encolhe ao rolar e entrega uma navbar com o voltar e o nome. É a única tela do app com
imagem de topo, que é o que esse componente pede.

**O chão da navbar é a própria foto, borrada e escurecida**, com o nome em claro por
cima. O `HeaderNavBar` do registro é um `BlurView`, e no Android ele quase não borra o
que está atrás: a barra virava um buraco transparente com um botão boiando, e com
`intensity={0}` ainda desenhava uma caixa escura. O blur aqui é o `blurRadius` do
`expo-image`, aplicado na imagem, que é desenho e não efeito de superfície, e o
contraste vem de um véu escuro, não de uma película clara.

O cabeçalho tem 232 e mostra a imagem inteira, sem cortar. Com 340 a carga, o descanso e a
tabela não cabiam junto do rodapé na primeira tela.

**A marca de contagem é a marca do app fazendo o seu trabalho.** Uma barra por série,
preenchida conforme a série entra, e o traço em brasa cruzando a fileira quando todas
estão. Lê-se de relance a um metro, que é por isso que é barra e não "3/5".

**O descanso corre num lugar só.** Na lista ele é um cartão logo acima do exercício da vez; no
exercício, ele toma o rodapé enquanto conta e devolve o lugar no fim.

**O descanso acaba no zero.** O alarme toca e o painel some.
Um cronômetro que continua subindo depois do alarme é um número sobre o passado ocupando
o lugar da próxima série. O `+30 s` do alarme, por isso, começa um descanso novo quando
já não há nenhum correndo.

**O descanso pertence ao exercício que o começou.** O estado carrega o id.

**Voltar é voltar, não é desistir.** Sair da tela de treino não encerra nada: a sessão
continua, e uma faixa em brasa embaixo da status bar diz isso de onde quer que eu
esteja no app, com o relógio da sessão ou, se o descanso estiver correndo, com o
descanso. Um toque volta para o treino.

O alarme do descanso carrega o id do exercício, então tocar nele cai no exercício
certo, não na tela onde o app foi deixado.

**O alarme tem um botão só: `+30 s`.** Ele abre o app de propósito. Uma ação que fica
na gaveta é descartada em silêncio sempre que o processo foi morto, e um botão que não
faz nada metade das vezes é pior que um botão que custa uma tela. Os trinta segundos
contam de agora, não do fim que a fase planejou: quando o alarme toca esse fim já
passou, e somar trinta a ele devolveria vinte e poucos.

**Uma série registrada se corrige onde ela está.** Tocar na linha da série abre a folha
de edição com reps ou tempo, carga e RIR. A contagem é anotada no segundo seguinte à
série, que é o pior segundo do dia para ser preciso, então errar custa um toque e não
um desfazer seguido de um refazer. É também o único lugar onde o RIR é marcado: uma
fileira de chips no rodapé seriam três coisas a mais para ler antes de cada série, e o
número vale mais escrito depois da série do que chutado antes dela.

**Sigla só onde já há espaço para explicá-la.** No editor o campo se chama "Repetições
em reserva" e traz uma linha dizendo o que isso é; nas linhas apertadas, a da série e a
prescrição, continua `RIR`. Uma fileira de dígitos nus sob uma sigla não ensina nada.

**Toda nota é a mesma barra.** Esforço, energia, sono, intensidade da dor e repetições
em reserva são a mesma pergunta: um número numa escala curta. Todas usam o `range-slider`
do registro, com um tique por passo e a palavra do valor ao lado do número. Uma fileira
de botões numerados para uma pergunta e uma barra para a seguinte são dois controles
para um tipo só de resposta. A barra parada é a pergunta sem resposta, então "não
marquei" não precisa de botão.

**Toda folha tem uma saída visível, e três saídas que funcionam.** Tocar fora, arrastar
para baixo e o `Cancelar` descartam a edição. A folha fica montada o tempo todo e é
aberta por chamada: montá-la já apresentando fazia o toque no fundo fechar e a remontagem
reabrir na hora, que é um cancelar que não cancela. `Cancelar` fica ao lado da ação, em
ghost, sem disputar o polegar com ela: uma folha cujo único botão salva se lê como uma
folha que sempre salva.

**"Tive um problema" só pergunta o que o problema tem.** Dor tem região e intensidade;
uma barra ocupada não tem região, e perguntar mesmo assim é formulário por formulário.
De intensidade 5 para cima a folha diz uma frase: o que fazer agora, sem diagnóstico.
O app não é consultório, e um app alarmado é um app fechado. Nada disso sai das linhas
do próprio usuário: dor é dado de saúde, então nunca entra em relatório de erro, log
ou rastro de falha.

**Os chips são o `Choice` em outra densidade, não outro componente.** Ladrilho é
escolha de configuração, lida uma vez e deixada em paz; chip é valor marcado dentro de
uma folha, onde onze regiões do corpo precisam caber acima do teclado. Mesma regra nos
dois: o selecionado é marcado por borda mais grossa e por peso, nunca só por cor.

**O valor de uma série não compete com o cronômetro.** No rodapé ele tem 48 e o relógio de
descanso tem 56, que é o único número desta parte do app lido do chão.

## Calendário

O mês é uma grade de seis linhas que nunca muda de altura: uma que encolhe conforme o
mês empurra tudo que está embaixo dela.

**A grade é o calendário, não uma vista da fase.** Um mês sem fase nenhuma continua
imprimindo os seus dias. Esconder a grade atrás de um estado vazio deixa as datas sem
lugar nenhum.

**O dia se pinta conforme o mês acontece.** Treinado é círculo cheio na cor do texto, por vir é
círculo cinza com a letra embaixo, descanso é um ponto e o que faltou fica sem círculo, com o
número forte. Forma carrega a diferença junto com a cor. O dia aberto ganha um contorno.

**Hoje é o círculo cheio em brasa,** o mesmo da semana na tela Treino. Hoje já treinado leva um
visto embaixo, porque um dia pode ser as duas coisas.

**As datas não esperam o servidor.** O mês abre com os números no lugar e só os círculos
carregam, também ao trocar de mês.

**A avaliação é tela, não folha.** Dez testes máximos com descanso entre eles é uma
sessão inteira, e dez campos não cabem numa folha. A folha do dia só a anuncia, com uma
linha e um chevron. Ali dentro digitar é permitido, de um jeito que entre séries nunca
é: medir é um momento sentado, não um segundo entre uma barra e outra.

**O valor é gravado conforme é digitado.** Gravar no blur perde o último número sempre
que a tela é deixada pelo gesto de voltar, que no Android fecha o teclado sem tirar o
foco do campo. A fila junta as escritas pela mesma chave, então digitar "70" não deixa
dois registros.

**Os hábitos da fase vivem no dia, não numa tela própria.** Um hábito é uma contagem
por dia, então o lugar dele é o dia. A contagem se marca enchendo blocos numerados, uma por
vez que a fase pede: a resposta é quase sempre uma, duas ou três, e um stepper gasta
dois controles e um número para dizer isso. Tocar no último bloco cheio devolve ele,
que é a única forma de desfazer um toque sem querer. O dia de hoje se marca também em
Progresso, "Energia e disposição", com um botão que conta uma vez por toque e, com o dia
cheio, vira "Desfazer". Na aba Treino não: ali fica só o treino. Os outros dias continuam
só no Calendário.

**Tocar numa data abre o dia.** A folha diz o que a fase pediu e o que saiu dali. Um dia
passado que pedia treino e não tem sessão aceita uma ação só, "Marcar como feito": um
treino que aconteceu e não foi registrado na hora continua tendo acontecido. Ele entra
sem séries, porque não há nada honesto para pôr nelas.

## Progresso

**A pergunta da tela é "estou em dia?", e ela é respondida até hoje.** Comparar o feito
com o que a semana inteira pede diz "faltam 2" numa segunda de manhã, quando não falta
nada. A conta vai do começo da fase até hoje, hoje incluído, então "Faltam N treinos" é
dívida de verdade.

**A faixa da semana é a mesma da tela Treino.** Duas faixas de sete dias desenhadas de jeitos
diferentes liam como dois calendários.

**A barra da fase fica junto do nome da fase.** Ela mede a fase inteira, não a semana,
então a legenda é "Fase 1: Base de barra, 3 de 21 treinos": o escopo vem antes do
número, no mesmo bloco.

**A escada da barra são blocos, não um número grande.** São trinta, em três grupos de dez e em
escala real, com o próximo degrau em negrito. Uma linha diz a leitura e de onde ela veio: da
melhor série registrada ou do teste da avaliação, nunca sem dizer qual.

**Reps de barra são uma coluna por treino.** Cada coluna soma as séries do movimento
naquele treino. Barra negativa não entra: é outro exercício. Uma marca clara diz o que
a semana pediu, respeitando `program_week_overrides`, e é desenhada por cima da coluna
que passou dela, porque ali o que interessa é a diferença.

**Nenhum número é escrito em cima de barra nenhuma.** O eixo carrega os valores, em 0,
meio e um teto par acima da maior marca. A barra tem a ponta arredondada presa na base
e a grade é recessiva.

**Com menos de três colunas não existe gráfico.** Duas barras num plano desenhado para
doze lêem como quebrado, não como espaço sobrando. Abaixo de três treinos a seção vira
linhas, uma por treino.

**Eixo sem marca nenhuma é gráfico quebrado, não gráfico vazio.** Enquanto a fase não
tem treino concluído, a seção diz isso em uma linha e não desenha o plano cartesiano.

**"Onde dá para subir" vem antes dos gráficos,** porque é a parte que pede ação. Compara a
última sessão de cada treino com o que ela pediu.
Cinco classificações e nada no meio: abaixo (alguma série menor que o mínimo), acima
(todas no máximo e alguma passou), no teto (todas exatamente no máximo), na faixa
(todas do mínimo para cima e alguma abaixo do máximo), sem meta (exercício sem reps
nem segundos definidos). A lista sai nessa ordem, o que pede ação primeiro.

**O treino se escolhe num trilho, não em pastilhas.** Uma letra numa pastilha sai um
círculo do tamanho das células do dia logo acima, e duas coisas redondas do mesmo
tamanho dizendo coisas diferentes lêem como a mesma coisa. O trilho tem um segmento
por treino, o escolhido em `surface` sobre `surfaceMuted`.

**Recordes e fases são telas, não seções.** Lista que cresce sozinha não cabe embaixo
de outras cinco seções. As duas entram como linhas de 50 num bloco só, o idioma de
lista do app, nunca como dois cartões. Tocar num recorde abre o movimento, que guarda a
melhor série e os três últimos treinos.

**A brasa não pinta gráfico.** Barras, escada e peso são da cor do texto; brasa é só o dia de
hoje e a ação.

**As fotos do corpo são uma linha por mês.** Cabem quantas quiser, e a ordem em que entram é a
ordem em que ficam: mandando os ângulos sempre na mesma ordem, cada um para embaixo dele mesmo no
mês anterior. A galeria começa fechada e volta a fechar ao sair da tela, para o corpo não aparecer
sem ser pedido; aberta, mostra os dois meses mais novos. Tocar numa foto abre o visor em tela
cheia: passa para o lado com o dedo ou com os botões, e aproxima com dois dedos ou dois toques.
Foto nova nunca apaga outra; apagar é no visor, com confirmação.

**Trocar a foto não escreve no catálogo.** A imagem que vem com o exercício mostra um
estranho numa barra que não é a minha, e trocar por uma foto minha grava uma linha
própria ao lado do catálogo, com a mesma forma da anotação. A original continua lá, e a
minha tem precedência enquanto existir. O arquivo sobe para `user/<id>/`, o único
prefixo que a política do bucket deixa o app escrever. O mesmo botão desfaz: enquanto
a minha foto existe ele diz "Voltar à original", porque trocar sem poder voltar não é
trocar, é perder.

**O peso é uma leitura com data, então mora no dia.** O registro fica na folha do dia,
uma linha por data, e não no perfil, que só sabe mostrar a última. A linha do peso é
clara e não em brasa: a brasa é do que foi feito, e a balança não é conquista. O maior e
o menor valor ficam ao lado da linha e as duas datas embaixo: sem escala, 300 g e 3 kg
desenham a mesma subida.

**Gráfico alto não rouba o scroll da página.** Nenhum gráfico da tela tem gesto: uma
forma que se lê não precisa ser interrogada, e um pan que captura o dedo no meio da
tela prende a rolagem.

### Dois focos

A tela se divide em "Corpo e força" e "Energia e disposição". O segundo mostra os hábitos
marcados e a nota da semana lado a lado, e não tira conclusão de nenhum dos dois. Em
branco é resposta válida: nada pede para ser preenchido.

## Coach

**A conversa vazia oferece perguntas tiradas do treino, logo acima do campo.** Até três, do que
ficou abaixo do pedido, do treino que faltou e da semana que vem. Tocar põe a pergunta no campo
e não envia: quem pergunta é quem treina, e uma resposta custa.

**A espera tem luz passando.** "Pensando" é atravessado por um brilho, o mesmo gesto do
esqueleto de carregamento. Com movimento reduzido, fica parado.

**A resposta se lê de relance, no meio do treino.** A conclusão vem primeiro; depois, um movimento
por linha, com o nome em semibold e um ponto neutro na margem. Só negrito e lista: título, tabela
e itálico viram texto comum. Embaixo, "Ouvir a resposta" e "Copiar", que leva o texto sem marcação.

## Vibração

**A mão sente escolha, marca e coisa feita.** Trocar de aba ou de segmento dá um toque
curto; marcar hábito, refeição ou compra, um liga ou desliga; série registrada, treino
começado ou encerrado e resposta do coach chegando, uma confirmação; envio que falhou,
uma recusa. Abrir tela, voltar e rolar ficam mudos: vibração em tudo não diz nada. Quem
decide se ela existe é o ajuste do Android.

## Dieta

**Cartão é só o que falta comer.** O que já passou vira uma linha de 44 px solta na página,
com o tique e, logo depois de marcar, "Desfazer". A próxima refeição é o cartão grande, o
único com Brasa; as seguintes são cartões menores que abrem a folha. Todas penduram na
mesma coluna de horas. Quem abre a aba está com fome, não procurando um painel.

**"Já comi" está sempre à vista.** Ao abrir e ao marcar, a página desce só o necessário para
o botão ficar acima da barra. Quando é o relógio que troca a refeição, ela não se mexe.

**Nenhum número julga.** Sem calorias, nota, sequência ou aviso de refeição esquecida.
O gasto do mês é uma barra neutra contra o teto, sem alerta quando passa.

**Na lista de compras o que falta vem primeiro.** A linha marcada espera um instante antes de
descer para "Comprado", para um segundo toque não pegar a de baixo. A caixa fica à direita, do
lado do polegar.

**A foto é da comida.** Até existir a foto do prato, os alimentos aparecem lado a lado numa
faixa só, um por item, mais largo o que vem em maior quantidade e nunca abaixo de 68 px. A
quantidade fica em negrito embaixo da foto. Nenhum ícone ou ilustração entra no lugar.

**O detalhe mora na folha.** Receita, peso pronto, motivo e foto do prato ficam a um toque e
fora do cartão.

**A receita salva vem primeiro.** "Outra ideia" fica ao lado dela e nunca a substitui,
então sem internet a tela continua inteira.

**O dia difícil tira, não acrescenta.** A tela troca as refeições por três coisas simples
e pelo CVV, sem cor de alerta. O dia vale como cumprido.

**Nada promete efeito.** O texto diz que comer ajuda a evitar falta de nutrientes. Nunca
diz que um alimento aumenta testosterona.

## Movimento

Só quando explica uma mudança de estado, de 150 a 250 ms, e `ReduceMotion.System`
sempre respeitado. O toque num cartão recua 1,5% com mola e dá um háptico leve, pelo
`Pressable` do Reacticx. O splash entrega o app desenhando a marca barra por barra;
fora isso nada tem entrada própria.

## Componentes do Reacticx

`docs/reacticx-catalogo.md` mapeia os 165 componentes do registro, o que cada um é e
se tem trabalho aqui. **É lido antes de escrever qualquer componente novo.**

Copiados e adaptados aos tokens em `src/components/ui/reacticx`:

| Componente                      | Por que está aqui                                                           |
| ------------------------------- | --------------------------------------------------------------------------- |
| `pressable`                     | O toque padrão do app: recuo e háptico.                                     |
| `list`                          | O Perfil inteiro. Adaptado às medidas acima e sem a borda que vinha do iOS. |
| `switch`                        | Interruptores, no tamanho `sm`.                                             |
| `progress`, `circular-progress` | Progresso da fase e anel de descanso.                                       |
| `rolling-counter`               | Contagens que mudam durante a sessão.                                       |
| `check-box`                     | Checklist de aquecimento.                                                   |
| `segmented-control`             | Seletor das configurações.                                                  |
| `Shimmer`                       | Esqueleto de carregamento, no lugar de um spinner.                          |
| `Toast`                         | Aviso que não interrompe.                                                   |
| `icon-tile`, `squircle-view`    | Dependências dos acima.                                                     |

Componente decorativo não entra, mesmo existindo no registro.

## Estados

**Tela que espera o servidor abre com esqueleto, nunca vazia.** O esqueleto tem a forma e a
altura do que vem, e o cabeçalho já aparece pronto. Quem decide é o `isWaiting`, não o
`isLoading` da consulta: este é falso antes de a busca começar, e a home abria dizendo que não
havia fase.

Toda tela desenha carregando, vazio, erro e sem conexão. Um estado vazio diz o que a
tela vai guardar, em vez de dizer que não há nada.

## Acessibilidade

Claro e escuro recebem o mesmo cuidado, AA nos dois. O app precisa continuar usável
com a fonte do sistema no tamanho máximo e com o TalkBack. Seleção e estado nunca
dependem só de cor.
