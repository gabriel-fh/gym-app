# Catálogo do Reacticx

Mapa completo do registro do Reacticx (165 componentes, `registryVersion` 1.0.0), levantado pelo MCP
oficial. É a fonte de consulta antes de escrever qualquer componente novo neste projeto.

## Regra do projeto

**Antes de criar um componente novo, procure aqui.** Se existir algo que cumpra a função, copie com
`add_components` e adapte aos tokens de `src/theme/tokens.ts`. Só escreva do zero quando nada no
registro servir, e registre o porquê.

Ordem de trabalho:

1. `get_config` (já configurado: `outDir` é `src/components/ui/reacticx`, alias `@/components/ui/reacticx`).
2. `list_installed_components` para não duplicar.
3. `get_component`, `get_component_types`, `get_component_example` no candidato.
4. `add_components` com `dryRun: true`, depois de verdade.
5. Instalar as dependências que ele listar. Dependência nativa nova exige build novo.
6. Adaptar aos tokens. Depois de copiado, o código é nosso.
7. `diff_components` antes de sobrescrever um arquivo já adaptado.

## Já instalado neste projeto

| Componente | Caminho | Onde é usado |
| --- | --- | --- |
| `pressable` | `atoms/pressable` | toque padrão do app: recuo e háptico leve |
| `parallax-header` | `templates/parallax-header` | a tela do exercício: a foto encolhe e vira navbar |
| `range-slider` | `molecules/range-slider` | toda nota: esforço, energia, sono, intensidade da dor, repetições em reserva |
| `squircle-view` | `base/squircle-view` | superfície com canto contínuo |
| `animated-theme-toggle` | `micro-interactions/animated-theme-toggle` | preferências de tema |
| `Shimmer` | `molecules/Shimmer` | esqueleto de carregamento |
| `Toast` | `molecules/Toast` | avisos (provider, emitter, store, swipe) |
| `check-box` | `organisms/check-box` | checklist de aquecimento |
| `circular-progress` | `organisms/circular-progress` | anel de descanso |
| `progress` | `organisms/progress` | barra de progresso |
| `rolling-counter` | `organisms/rolling-counter` | contagem animada |
| `segmented-control` | `organisms/segmented-control` | seletor |
| `icon-tile` | `primitives/icon-tile` | ícone em bloco |
| `list` | `primitives/list` | listas de ajuste no perfil |
| `switch` | `primitives/switch` | interruptores |

## Dependências que puxam build nativo

- `@shopify/react-native-skia`: todos os shaders (charts, orbs, gradientes, `dust-text`, `letter-swarm`,
  `liquid-*`, `metal`, `mesh-gradient`, `siri-*`, `spectral-wave`, `skia-ripple`, `wave-scrawler`,
  `staggered-text`, `gooey-*`, `infinite-menu`, `morph-loader`, `chroma-ring`, `chrome-backdrop`).
  Já está no projeto.
- `@sbaiahmed1/react-native-blur`: é o fork do GitHub, não o pacote npm de mesmo nome. Usado por
  `flip-card`, `filling-stack`, `disclosure-group`.
- `@hugeicons/react-native`: exigido pelos blocos `profile-settings-v1..v4`. **Conflita com a regra de
  uma família de ícones só** (`@expo/vector-icons`). Se usar esses blocos, troque o tipo
  `IconSvgElement` por `keyof typeof MaterialCommunityIcons.glyphMap` na adaptação.
- `expo-blur`, `expo-linear-gradient`, `react-native-gesture-handler`, `react-native-reanimated`:
  já estão no projeto.

---

## charts (5)

Todos seguem o mesmo desenho: `Root` com `data`, gesto de pan/toque opcional, callback de seleção, e
sub-componentes compostos. Animam com Reanimated + Skia e aceitam `animate`, `growDuration`,
`morphDuration`.

| Componente | O que é | API | Uso no Gym App |
| --- | --- | --- | --- |
| `bar-chart` | Barras verticais com tooltip e eixo que destaca a barra ativa. `data: {label, value}[]` | `Root`, `Bars`, `Grid`, `Highlight`, `YAxis`, `XAxis`, `Tooltip`. `onBarChange`, `barRatio`, `tickCount`, `enablePan` | **Instalado.** Aderência semanal na tela Progresso, com `barRatio` 0,3 e `radius` 6: o padrão desenha barras largas demais |
| `line-chart` | Linha com área, cursor, crosshair e curva `linear`/`natural`/`step`. `data: {x, y}[]` | `Root`, `Line`, `Area`, `Grid`, `Indicator`, `Cursor`, `Tooltip`. `onPointChange`, `panDelay` | **Instalado.** Progresso por exercício, a melhor série de cada treino. Precisa de `horizontalPadding`: no padrão o primeiro ponto nasce na borda e o último fica meio para fora. Não tem eixo Y, então o valor vai no subtítulo |
| `pie-chart` | Rosca ou pizza com fatia ativa que salta, rótulo central e legenda. `data: {label, value, color}[]` | `Root`, `Slices`, `Label`, `Legend`, `Tooltip`. `innerRadius`, `padAngle`, `activeOffset`, `onSliceChange` | **Nenhum.** Partes de um todo, e este app não tem nenhum todo que valha uma rosca: a divisão entre treino A, B e C é lida melhor em número, e fatiar volume por músculo exige uma cor por fatia, o que briga com a brasa ser a única cor de destaque |
| `radar-chart` | Várias séries sobre os mesmos eixos, com grade em teia, pontos e tooltip. `data: {name, values[], color}[]`, `axes: string[]` | `Root`, `Grid`, `Axes`, `Shapes`, `Labels`, `Tooltip`. `maxValue`, `levels`, `startAngle`, `onAxisChange` | **Instalado.** A avaliação da fase, inicial contra final: mesmos itens, duas leituras, e a pergunta é que formato mudou. Dez barras agrupadas duas a duas não cabem num telefone. Cada eixo é normalizado pelo próprio teto, porque os itens têm unidades diferentes, e o valor real com unidade fica no toque |
| `radial-chart` | Anéis concêntricos de progresso, círculo ou semicírculo, com trilha, rótulo central e legenda | `Root`, `Tracks`, `Bars`, `Label`, `Legend`, `Tooltip`. `variant`, `maxValue`, `barWidth`, `onRingChange` | **Instalado.** A escada da fase na tela Progresso, em semicírculo, com um anel só: a meta é um número contra o próximo degrau, e três anéis desenhariam o mesmo número três vezes. Os degraus restantes ficam numa fileira embaixo, com ponto cheio, ponto em brasa e ponto apagado |

---

## primitives (9)

| Componente | O que é | API | Uso no Gym App |
| --- | --- | --- | --- |
| `alert` | Caixa de aviso com variantes `default`, `destructive`, `success`, `warning` | `Root`, `Icon`, `Content`, `Title`, `Description`. `theme: light\|dark` | Aviso de dor ≥ 5, falha de sincronização, sem conexão |
| `avatar` | Avatar com `Image` + `Fallback`, `shape` `circle`/`square`, status de carga | `Root`, `Image`, `Fallback`. `onLoadingStatusChange`, `delayMs` | Perfil. O fallback aceita `seed`, útil sem foto |
| `dialog` | Modal com portal, overlay com blur, entrada por `top`/`bottom`/`left`/`right`, back do Android | `Root`, `Trigger`, `Portal`, `Overlay`, `Content`, `Close`, `Header`, `Footer`, `Title`, `Description` | Confirmar descartar treino, sair com fila pendente, apagar registro |
| `tabs` | Abas com indicador animado, `variant` `default`/`underline`, orientação horizontal/vertical | `Root`, `List`, `Tab`, `Panel`. `size` `sm\|default\|lg` | Abas internas de Progresso (semana / fase / histórico) |
| `toggle` | Botão de dois estados com preenchimento animado e sheen | `Root`, `Content`, `Label`, `Icon`. `pressed`, `variant`, `size` | Filtros de progresso, ligar RIR |
| `ripple-button` | Botão com ripple, 6 variantes e 8 tamanhos (incl. `icon-*`), estado `loading` | `Root`, `Content`, `Label`, `Icon`, `Spinner`. `disableRipple`, `iconPosition` | Alternativa ao nosso `Button`; útil para os botões de ícone da sessão |
| `icon-tile` | Ícone num bloco com gradiente, 10 tons nomeados, verniz opcional | `Root`, `Icon`, `Gloss`. `tone`, `colors`, `cornerRadius` | **Instalado.** Substituir `gloss` e gradiente pelo preenchimento chapado dos tokens |
| `list` | Lista estilo ajustes: seção, título, rodapé, item com ícone, valor, chevron, separador | `List`, `Section`, `Section.Title/Content/Footer`, `Item`, `Item.Icon/Content/Title/Subtitle/Value/Chevron`, `Separator` | **Instalado.** Base do Perfil e das Configurações |
| `switch` | Interruptor com três tamanhos, rótulo e descrição | `Root`, `Track`, `Thumb`, `Content`, `Label`, `Description` | **Instalado.** Lembretes, vibração, descanso automático |

---

## atoms (1)

| Componente | O que é | API | Uso no Gym App |
| --- | --- | --- | --- |
| `pressable` | Pressable com animação configurável (escala, rotação, translação, spring ou timing), háptico, som, blur, animação custom por worklet, e um Provider com padrões globais | `PressableProvider`, `Pressable`. `pressAnimation`, `longPressAnimation`, `customAnimation`, `feedback.haptic`, `blur` | **Forte candidato.** Padroniza o toque do app inteiro: "Série feita", cartões, linhas de lista. Háptico já previsto no brief |

---

## pieces (10)

Peças com cara de objeto impresso. Quase todas são compostas e têm `palette` parcial, o que facilita
mapear para os tokens.

| Componente | O que é | API | Uso no Gym App |
| --- | --- | --- | --- |
| `profile-card` | Cartão de perfil com capa, avatar sobreposto, nome, @, bio, localização e ação | `Root`, `Cover`, `Avatar`, `Body`, `Header`, `Name`, `Handle`, `Bio`, `Location`, `Action`. `palette`, `coverHeight`, `overlap` | **Candidato ao topo do Perfil.** Trocar capa por campo de tinta, remover @ e bio |
| `event-ticket-card` | Bilhete com canhoto, picote, entalhes e código de barras | `Root`, `Main`, `Eyebrow`, `Title`, `Holder`, `Details`, `Detail`, `Stub`, `Barcode`, `Code` | Baixo. Resumo do dia como "comprovante" seria tema, não função |
| `receipt-card` | Cupom impresso com itens, pontilhado, total, borda rasgada e código | `Root`, `Header`, `Store`, `Meta`, `Separator`, `Items`, `Item`, `Total`, `Note`, `Barcode`, `TornEdge` | **Candidato ao resumo do dia.** Linha por exercício, total de séries. Usa fonte mono por padrão, trocar |
| `coupon` | Cupom com código, desconto e divisória, horizontal ou vertical | `Root`, `Section`, `Code`, `Discount`, `Divider` | Nenhum |
| `photo-stack` | Pilha de fotos com inclinação por item que levanta ao toque | `Root`, `Item`, `Photo`, `Caption`. `rotations`, `offsets`, `lift` | Galeria de fotos de progresso, se um dia existir |
| `polaroid` | Polaroid com fita adesiva, legenda e meta | `Root`, `Tape`, `Photo`, `Footer`, `Caption`, `Meta` | Nenhum. Decorativo |
| `barcode-badge` | Faixa de barras determinística a partir de um rótulo | `Root`, `Bars`, `Label`. `barCount`, `hideLabel` | Nenhum |
| `book-page` | Livro aberto em 3D com capa, páginas e lombada | `Root`, `Pages`, `Cover`, `Author`, `Footer`, `Title`, `Note` | Nenhum |
| `social-button` | Botão de provedor (google, x, github, apple, pinterest, tiktok, meta) com 3 variantes e alinhamento de ícone | `Root`, `Icon`, `Label`. `provider`, `variant`, `labelWidth`, `align` | Nenhum. Login é e-mail e senha |
| `verified-badge` | Nome + selo de verificado + @ | `Root`, `Name`, `Check`, `Handle` | Nenhum |

---

## base (15)

| Componente | O que é | API | Uso no Gym App |
| --- | --- | --- | --- |
| `animated-input-bar` | Campo cujo placeholder troca de frase letra a letra, com blur | `placeholders: string[]`, `animationInterval`, `blurIntensityRange` | Entrada do Coach, com atalhos girando como placeholder |
| `border-beam` | Feixe que corre pela borda de um bloco | `colors`, `beamLength`, `glow`, `intensity` | Nenhum. É brilho decorativo, contra a seção 9.3 do brief |
| `button` | Botão com estado de carregamento composto e gradiente opcional | `Root`, `Content`, `Loading`, `Indicator`, `Label`. `isLoading`, `withPressAnimation` | Já temos `Button`. Olhar só a transição de `loading` |
| `curved-bottom-tabs` | Barra de abas com curva e botão flutuante, badge e teclado | `tabs`, `currentIndex`, `onPress`, `gradient`, `barHeight`, `shadow` | Tentada e descartada. A curva é desenhada três telas de largura para deslizar e vazava para fora do recorte, e a aba ativa perde o rótulo. A tab bar do app é flutuante, escrita à mão |
| `fade-component` | Crossfade entre duas faces, controlado ou por ref imperativa | `From`, `To`. `animation` `timing\|spring`, `state`, `blockHiddenTouches` | **Candidato.** Trocar "Começar treino" por "Continuar treino", trocar meta por valor registrado |
| `flip-card` | Cartão que vira em `horizontal`, `vertical` ou `depth`, com háptico | `Front`, `Back`, `Trigger`. `isFlipped`, `springConfig`, `blurTint` | Cartão do exercício virando para mostrar as dicas. Puxa o fork de blur |
| `gradient-avatar` | Avatar gerado por token, com esquemas de cor derivados | `token`, `size`, `palette`, `sheen` | Não. É gradiente |
| `marquee` | Faixa rolante com pausa ao toque e aceleração ao segurar | `speed`, `spacing`, `reverse`, `pauseOnPress` | Nenhum |
| `otp-input` | Campo de código com 6 variantes de animação e estado de erro | `otpCount`, `animationVariant`, `error`, `onInputFinished` | Se um dia entrar confirmação por código |
| `qr-code` | QR que expande do pill para o código, com ações de copiar e fechar | `Value`, `Label`, `ExpandableLabel`, `Actions`, `CopyButton`, `CloseButton` | Nenhum |
| `radiant-button` | Botão com pontos, shimmer, glow e respiração | `showDots`, `showShimmer`, `showGlow`, `breathingEnabled` | Não. Glow proibido pelo brief |
| `ruler` | Régua horizontal rolável com entalhes, háptico e valor contínuo | `minValue`, `maxValue`, `step`, `enableHaptics`, `onValueChange` | **Forte candidato.** Peso corporal, carga extra em kg, altura no primeiro uso. Zero digitação |
| `scrollable-search` | Busca que foca ao puxar a lista para baixo, com overlay desfocado | `ScrollContent`, `AnimatedComponent`, `Overlay`, `FocusedScreen`. `pullThreshold` | Buscar exercício no catálogo, ao trocar imagem |
| `shimmer-wave-text` | Texto com brilho varrendo e letras flutuando | `text`, `shimmerConfig`, `floatConfig`, `roundConfig` | Nenhum |
| `squircle-view` | View com canto contínuo (squircle) | `cornerRadius`, `cornerSmoothing` | **Instalado.** |

---

## micro-interactions (11)

| Componente | O que é | API | Uso no Gym App |
| --- | --- | --- | --- |
| `animated-theme-toggle` | Botão de tema com transição |  | **Instalado.** |
| `circular-status-bar-iphone-duo` | Barra de status do iPhone desenhada em arco, animada | `size`, `color`, `speed`, `loop`, `progress` | Nenhum |
| `elastic-slider` | Slider que estica ao passar dos limites, com acessórios nas pontas | `Root`, `Track`, `Fill`, `Leading`, `Trailing`, `Value`. `min`, `max`, `step`, `isStepped` | Testado e descartado para o check-in. Esticar além do limite não significa nada numa escala de 1 a 10, ele não tem tique por passo, e o `Root` põe os dois rótulos das pontas e a trilha numa linha de larguras intrínsecas, que uma palavra longa joga para fora da tela |
| `expandable-view` | Bloco que cresce de um tamanho a outro ao toque, com raio animado | `Root`, slots, `Close`. `collapsedWidth/Height`, `expandedWidth/Height` | **Candidato.** Cartão do exercício abrindo para o histórico da última vez |
| `flexi-button` | Botão que expande de ícone para ícone + texto | `collapsedWidth`, `expandedWidth`, `text`, `icon` (Ionicons) | Botão de "Tive um problema" na sessão. Trocar a família de ícone |
| `gooey-switch` | Interruptor com blobs que se fundem, arrastável | `active`, `size`, `deformation`, `connector`, `gooey`, `blur` | Não. Já temos `switch` |
| `hamburger` | Ícone de menu que vira X, dirigido por `SharedValue` | `progress`, `size`, `strokeWidth` | Nenhum |
| `save-button` | Botão com ciclo `idle → loading → success → done` | `onSave`, `minLoading`, `successPause`, `resetAfter` | **Candidato.** "Série feita" com confirmação visual, "Finalizar dia" |
| `spin-button` | Botão que troca o rótulo letra a letra e mostra spinner | `idleText`, `activeText`, `controlled`, `isActive` | Alternativa ao `save-button`. Mais barulhento |
| `stacked-chips` | Chips empilhados que se abrem em cascata, aninháveis | `StackedChips`, `Trigger`. contexto com `depth` | Filtros de equipamento no primeiro uso |
| `verified-shine` | Selo com brilho varrendo | `size`, `shineColors`, `shineAngle` | Nenhum |

---

## molecules (45)

### Estrutura e conteúdo

| Componente | O que é | API | Uso no Gym App |
| --- | --- | --- | --- |
| `accordion` | Acordeão `single` ou `multiple`, ícone chevron ou cruz, com "pop" ao abrir | `Accordion`, `Item`, `Trigger`, `Content`. `theme`, `spacing`, `popScale` | **Candidato.** "Evolução de carga", "Minhas anotações", "Ativação muscular" na tela do exercício |
| `bouncy-accordion` | Acordeão de um item só, que agrupa os vizinhos e abre um vão com mola | `Root`, `Item`, `Trigger`, `TriggerIcon`, `TriggerLabel`, `Content`. `collapsible`, `gap`, `radius` | **Candidato melhor que o anterior.** O agrupamento combina com o desenho de blocos do app |
| `disclosure-group` | Gatilho que revela uma lista, com altura máxima, rolagem e blur | `Trigger`, `Items`, `Item`. `maxHeight`, `scrollable`, `useBlur` | Lista de treinos para escolher num dia de descanso |
| `context-menu` | Menu de contexto por toque longo, com preview do alvo, posicionamento automático e itens destrutivos | `Root`, `Trigger`, `Content`, `Item`, `Item.Icon/Label/Subtitle`, `Label`, `Separator` | **Forte candidato.** Toque longo num exercício: pular, trocar imagem, registrar problema |
| `split-view` | Dois painéis com alça arrastável, pontos de encaixe e projeção de arremesso | `Root`, `Top`, `Handle`, `Bottom`. `snapPoints`, `minTopHeight`, `velocityThreshold` | Sessão: lista de exercícios em cima, timer fixo embaixo |
| `animated-chip` | Grupo de chips em que o selecionado expande e mostra o rótulo | `Group`, `Item`, `Icon`, `Label`. `reserveWidth`, `haptics`, `activeColor` | Lido e descartado para RIR e tipo de problema. O chip não selecionado encolhe até só o ícone, então os rótulos das outras opções ficam invisíveis até você escolher uma, e escolher entre Dificuldade e Equipamento exige ler as duas. Exige um ícone por item e não quebra linha, o que também o tira das onze regiões do corpo |
| `morph-fab` | Botão flutuante que se abre em itens com fusão goo, 4 direções e 3 alinhamentos | `Root`, `Trigger`, `Item`, `Item.Icon/Label`, `Blob`. `gooStrength`, `stagger` | Ações rápidas na sessão. O efeito goo é decorativo, avaliar |
| `morphing-tabbar` | Barra de abas com fundo que transforma, vidro e sombra opcionais | `Root`, `List`, `Trigger`, `Label`. `enableGlass`, `enableShadow` | Não. Vidro e sombra contra o brief. Desligar os dois esvazia o componente |
| `gooey-search-tabs` | Busca que colapsa em abas, com indicador e fusão goo | `Root`, `Tabs`, `Tab`, `TabIcon`, `TabLabel`, `Trigger` | Catálogo de exercícios, se virar tela própria |
| `gooey-popover` | Popover que brota do gatilho com fusão goo, `side` e `align` | `Root`, `Trigger`, `Content`. `gooStrength`, `sideOffset` | Dica curta ancorada num campo |
| `fan-menu` | Menu em leque a partir de um canto, 6 posições, 4 direções | `FanMenu`, `Trigger`, `Item`, `ItemIcon`, `ItemLabel`. `spread`, `tilt`, `stagger` | Nenhum |

### Entrada e valores

| Componente | O que é | API | Uso no Gym App |
| --- | --- | --- | --- |
| `number-flow` | Número que rola dígito a dígito, com separadores e decimais | `value`, `decimals`, `groupSeparator`, `fontSize` | **Forte candidato.** Contagem de reps, volume total, cronômetro de descanso |
| `range-slider` | Slider com marcas, passo e cores de trilha, preenchimento, cursor e marca | `min`, `max`, `step`, `showTicks`, `fillColor`, `thumbColor`, `tickColor` | **Instalado.** Toda nota do app passa por ele, pelo `Scale` em `components/ui`. Tem um tique por passo, que uma escala de 1 a 10 precisa, e o `Gesture.Pan().minDistance(0).onBegin` faz o toque já marcar, então serve para tocar e para arrastar |
| `seek-bar` | Barra de busca de mídia que engorda ao arrastar, com `tapToSeek` | `value`, `onValueChange`, `activeHeight`, `trackScale` | Ajustar o descanso arrastando |
| `squiggly-slider` | Slider cuja trilha preenchida é uma onda animada | `wavelength`, `amplitude`, `speed` | Nenhum. Decorativo |
| `search-bar` | Busca que expande ao focar, com botão cancelar e ícones de ponta | `onSearch`, `focusedWidth`, `renderLeadingIcons`, `centerWhenUnfocused` | Buscar exercício |

### Listas e carrosséis

| Componente | O que é | API | Uso no Gym App |
| --- | --- | --- | --- |
| `arc-list` | Lista vertical curvada num arco, com encaixe, háptico e índice controlado | `Root`, `Viewport`, `Item`, `Label`, `Indicator`. `sweep`, `radius`, `side` | Seletor de reps sem teclado. Avaliar contra o nosso stepper |
| `filling-stack` | Pilha de cartões que avança por arremesso, com blur nos de trás | `data`, `renderItem`, `visibleCount`, `useBlur` | Nenhum |
| `material-carousel` | Carrossel horizontal estilo Material, com escala | `data: string[]`, `renderItem`, `scaleEnabled` | Treinos da semana. O nosso ScrollView já resolve |
| `parallax-carousel` | Carrossel com parallax na imagem de cada item | `data`, `renderItem`, `itemWidth`, `parallaxIntensity` | Exercícios do dia com a foto deslizando |
| `blur-carousel` | Carrossel que desfoca os itens laterais | `data`, `renderItem`, `itemWidth`, `spacing` | Não |
| `cinematic-carousel` | Carrossel com entrada cinematográfica | mesma forma do anterior | Não |
| `scale-carousel` | Carrossel com escala e rotação por faixa | `scaleRange`, `rotationRange` | Não |
| `tilt-carousel` | Carrossel com inclinação 3D e origem de transformação | `rotationAngle`, `translateYValue`, `transformOrigin` | Não |
| `rotate-carousel` | Carrossel com rotação proporcional | `rotatePercentage` | Não |
| `circular-carousel` | Carrossel em arco circular, com `onIndexChange` | `data`, `renderItem`, `itemWidth` | Não |
| `circular-list` | Lista circular de imagens, reversível | `data: string[]`, `reverse`, `scaleEnabled` | Não |
| `vertical-flow-carousel` | Carrossel vertical com rotação, escala e blur nos inativos | `itemHeight`, `rotationAngle`, `scaleInactive`, `snapEnabled` | Não |
| `vertical-page-carousel` | Páginas verticais com escala, rotação e opacidade por faixa | `itemHeight`, `cardMargin`, `scaleRange` | Não |
| `Pagination` | Indicadores de página. Não publica arquivo de tipos; ver `get_component_source` |  | Pontos do carrossel de treinos da semana |

### Carregamento

| Componente | O que é | API | Uso no Gym App |
| --- | --- | --- | --- |
| `Shimmer` | Brilho de esqueleto |  | **Instalado.** |
| `circle-loader` | Pontos em círculo pulsando | `dotColor`, `dotRadius`, `dotSpacing`, `duration` | Carregamento curto |
| `circular-loader` | Anel com gradiente girando, blur opcional | `size`, `strokeWidth`, `gradientLength`, `enableBlur` | Gradiente; evitar |
| `spinner-arc` | Arco com gradiente girando | `arcLength`, `colorStart`, `colorEnd`, `speed` | Com uma cor só, serve |
| `pulsing-dots` | Fila de pontos pulsando | `dotCount`, `radius`, `spacing`, `gradient` | Resposta do coach sendo gerada |
| `orbiting-dots` | Pontos orbitando um centro | `numDots`, `centerRadius`, `size` | Nenhum |
| `rotating-square` | Quadrados girando | `squareSize`, `spacing`, `repeatCount` | Nenhum |

### Texto e efeito

| Componente | O que é | API | Uso no Gym App |
| --- | --- | --- | --- |
| `Toast` | Avisos com swipe, fila, tema e ciclo de vida | `ToastProvider`, `Toaster`, `useToast`, emitter | **Instalado.** |
| `dynamic-text` | Troca de frases com preset `fade`/`zoom`/custom, laço e ponto indicador | `items`, `timing`, `animationPreset`, `onIndexChange` | Dicas rotativas na tela vazia |
| `animated-masked-text` | Onda de cor varrendo o texto | `colors`, `speed`, `textWaveLength` | Nenhum |
| `aurora` | Aurora boreal em Skia | `auroraColors`, `skyColors`, `speed` | Nenhum |
| `dust-text` | Texto que se desfaz em partículas, interativo ao toque | `density`, `particleSize`, `drift`, `touchForce` | Nenhum |
| `gooey-text` | Texto que transforma de uma palavra em outra | `texts`, `morphTime`, `cooldownTime` | Nenhum |
| `gradient-wave-text` | Faixas de gradiente correndo no texto | `colors`, `bandCount`, `radial` | Nenhum |
| `letter-swarm` | Enxame de letras que formam silhuetas, interativo | `forms`, `charset`, `coverage`, `repel` | Nenhum |

---

## organisms (41)

### Navegação e estrutura

| Componente | O que é | API | Uso no Gym App |
| --- | --- | --- | --- |
| `tray` | Bottom sheet completo: detents, navegação entre vistas empilhadas, hand-off de gesto com scroll, `FlatList` e `ScrollView` internos, motion inteiramente configurável | `Tray`, `Trigger`, `Content`, `View`, `Header`, `Title`, `Subtitle`, `Body`, `Footer`, `Close`, `Back`, `FlatList`, `ScrollView` | **Forte candidato, mas o brief fixa `@gorhom/bottom-sheet` para bottom sheet.** Usar o Tray só se o gorhom não der conta da navegação entre vistas |
| `action-rail` | Trilho de ações que expande a partir de um botão, com grupo de overflow | `ActionRail`, `Group`, `Overflow`, `Action`, `Icon`, `Label`, `Trigger`. `collapseOnAction`, `size` | **Candidato.** Ações secundárias da sessão sem poluir a tela |
| `masked-tab-bar` | Abas com pílula mascarada que arrasta, ícone recebendo estado | `Root`, `List`, `Trigger`, `Label`, `Icon`. `draggable`, `palette` | Abas internas de Progresso |
| `mobile-dock` | Dock estilo macOS com ampliação por proximidade e tooltip | `Dock`, `Items`, `Item`, `ItemImage`, `ItemLabel`. `peakSize`, `spread`, `damping` | Não |
| `unfold-menu` | Menu que desdobra do gatilho para um painel em grade, com morph de rótulo | `UnfoldMenu`, `Trigger`, `Content`, `Header`, `Title`, `Close`, `Grid`, `Item`, `Icon`, `Label` | Menu de ações da fase |
| `animated-header-scrollview` | Título grande que encolhe para navbar ao rolar, com blur e máscara | `largeTitle`, `subtitle`, `TopNavBarComponent`, `headerBlurConfig` | **Candidato.** É o padrão da tela Hoje e do Perfil. Desligar gradiente e blur |
| `matched-geometry` | Transição de elemento compartilhado entre telas, por `id` | `id`, `children`, `onPress` | Cartão do exercício abrindo para a tela do exercício |
| `infinite-menu` | Esfera de discos arrastável em Skia, com overlay e inércia | `items`, `subdivisions`, `discSize`, `renderOverlay`, `autoRotateSpeed` | Não |
| `3d-carousel` | Carrossel cilíndrico 3D arrastável | `data`, `radius`, `cylinderWidth`, `perspectiveFactor`, `snap` | Não |

### Dados e estado

| Componente | O que é | API | Uso no Gym App |
| --- | --- | --- | --- |
| `circular-progress` | Anel de progresso dirigido por `SharedValue`, com ícone central | `progress`, `size`, `strokeWidth`, `renderIcon`, `gap` | **Instalado.** Timer de descanso |
| `progress` | Barra de progresso com percentual, indeterminado, pulso e gradiente | `progress`, `showPercentage`, `indeterminate`, `pulsate` | **Instalado.** Progresso da fase |
| `rolling-counter` | Contador que rola dígito a dígito, com stagger, motion blur e bordas desvanecidas | `IReusableDigit`, `ICounter`. `stagger`, `fadeEdges`, `motionBlur` | **Instalado.** Contagem de séries e reps |
| `segmented-control` | Seletor segmentado com presets |  | **Instalado, ainda sem uso.** Vem com um `BlurView` de intensidade 0 por cima, um pulo de escala de 1,3x e `marginVertical: 20` fixo. Nada disso impede usá-lo: o arquivo é nosso depois de copiado e essas três linhas saem. Quando aparecer uma escolha de 3 ou 4 opções curtas e exclusivas, é este |
| `check-box` | Caixa de marcação com traço desenhado | `checked`, `stroke`, `showBorder`, `size` | **Instalado.** Checklist de aquecimento |
| `theme-switch` | Troca de tema com 13 tipos de revelação (círculo, persiana, cortina, íris, relógio), Provider com paleta própria | `ThemeProvider`, `ThemeSwitcher`. `animationType`, `easing`, `touchX/Y` | **Candidato ao Perfil.** Usar só a revelação; a paleta é a nossa, de `tokens.ts` |
| `morph-loader` | Loader que transforma entre formas arredondadas (Material shapes) | `shapes`, `rotationDuration`, `morphDuration`, `easing` | Carregamento com personalidade, uma cor só |

### Texto

| Componente | O que é | API | Uso no Gym App |
| --- | --- | --- | --- |
| `animated-text` | `StaggeredText`: entra e sai letra a letra, com blur e spring | `text`, `animationConfig`, `enterFrom/To`, `exitFrom/To` | **Candidato.** Número do timer e do contador de séries trocando |
| `staggered-text` | Versão Skia: alterna entre várias frases, `staggerFrom` `leading/center/edges/random/trailing` | `texts`, `activeIndex`, `fontPath`, `staggerFrom` | Mais pesado. Só se o anterior não bastar |
| `fade-text` | Palavras entrando com blur, escala e deslocamento | `inputs`, `wordDelay`, `blurIntensity` | Resposta do coach aparecendo |
| `dia-text` | Varredura de brilho sobre o texto, em laço | `sweepColors`, `bandRatio`, `loopDelay` | Nenhum |
| `circular-text` | Texto em círculo girando, com efeito ao toque | `text`, `radius`, `spinDuration`, `pressEffect` | Nenhum |
| `curved-marquee` | Faixa rolante curvada | `text`, `curve`, `speed`, `copies` | Nenhum |
| `liquid-chrome-text` | Texto em cromo líquido com shader | `bulge`, `fresnel`, `sparkle`, `roughness` | Nenhum |

### Efeito puro (shader)

Nenhum destes entra no app: o brief proíbe gradiente decorativo, vidro, brilho neon e orbes
(seção 9.3). Ficam listados para o mapa ser completo.

| Componente | O que é |
| --- | --- |
| `apple-intelligence` | Overlay estilo Siri com onda, ruído, glow, shimmer e borda, via Provider |
| `aura-lift` | Captura a tela e aplica uma aura que levanta |
| `chroma-ring` | Anel de borda cromática animada |
| `chrome-backdrop` | Fundo cromado, variantes `solid`, `studio`, `pool`, `grid` |
| `energy-orb` | Orbe de energia |
| `grainy-gradient` | Gradiente com grão |
| `liquid-metal` | Metal líquido sobre uma imagem fonte |
| `mesh-gradient` | Gradiente de malha animado, com controle de FPS |
| `metal` | Borda metálica varrida, com bevel, sheen e bandas |
| `nebula-orb` | Orbe nebulosa |
| `radial-intro` | Itens orbitando um centro, que se abrem em leque |
| `shockwave` | Onda de choque entre duas vistas, com lente |
| `siri-ios-27` | Fitas estilo Siri do iOS 27 |
| `skia-ripple` | Ondulação sobre imagem, retângulo ou snapshot de uma view |
| `spectral-wave` | Onda espectral com borda e glow |
| `unstable_orb` | Orbe instável |
| `wave-scrawler` | Transição entre imagens por onda com separação de cor |

---

## blocks (19)

Blocos são telas prontas, com dados por prop. Servem mais como referência de composição do que para
copiar inteiros, porque trazem paleta e ícones próprios.

| Componente | O que é | API | Uso no Gym App |
| --- | --- | --- | --- |
| `profile-settings-v1` | Perfil em modal: cabeçalho com avatar e nome, seções de linhas com chevron ou link externo | `header`, `sections`, `onRowPress`, `hideClose` | **Referência para o Perfil.** Depende de `@hugeicons/react-native` |
| `profile-settings-v2` | Perfil com barra de título, cartão de perfil (nome, e-mail, avatar) e seções com valor | `title`, `profile`, `sections`, `onProfilePress` | **Referência.** Mesma dependência de ícones |
| `profile-settings-v3` | Perfil com busca, cartão promocional em gradiente e linhas com chevron, switch ou valor | `profile`, `promo`, `sections`, `onRowToggle` | A promo em gradiente sai. O resto é a estrutura que o Perfil precisa |
| `profile-settings-v4` | Perfil com subtítulo, edição, seções com switch e valor, sair, apagar conta e versão | `profile`, `sections`, `logoutLabel`, `deleteLabel`, `versionLabel` | **A mais próxima do nosso Perfil:** sair, versão e seções mistas |
| `billing-v1` | Bottom sheet de assinaturas com busca, total e período | `subscriptions`, `total`, `periodLabel` | Nenhum |
| `apple-v1` | Bottom sheet de pagamento estilo Apple Pay | `cardName`, `amount`, `actionLabel` | Nenhum |
| `add-address-new` | Bottom sheet de endereço com país, rua e localização | `country`, `streetValue`, `onAddAddressPress` | Nenhum |
| `airbnb-v1` | Bottom sheet de desconto com arte e rodapé com link | `title`, `artwork`, `footnoteLinkUrl` | Referência de composição de sheet com arte |
| `air-bnb-v2` | Bottom sheet de aviso curto com arte | `title`, `artwork`, `actionLabel` | Referência para o aviso de fase nova |
| `signup-v1` | Bottom sheet de cadastro com provedores | `primaryLabel`, `hideProviders`, `onApplePress` | Nenhum |
| `email-verification-v1` | Bottom sheet de confirmação de e-mail | `email`, `actionLabel`, `secondaryLabel` | **Candidato.** Temos a tela `check-email` |
| `empty-collection-v1` | Estado vazio com fotos em leque | `title`, `photos`, `actionLabel`, `animated` | Progresso sem registro, com as fotos dos exercícios |
| `empty-gallary-v1` | Estado vazio de galeria, cartões inclinados | `title`, `description`, `photos` | Mesma ideia |
| `empty-gift-v1` | Estado vazio com arte central e halo | `artwork`, `hideHalo`, `actionLabel` | Halo é brilho; desligar com `hideHalo` |
| `empty-inbox-v1` | Estado vazio com linhas de esqueleto animadas | `title`, `description`, `animated` | **Candidato.** Calendário e Progresso vazios |
| `welcome-v1` | Boas-vindas com fundo em gradiente e botões de provedor | `title`, `actions`, `gradientRatio`, `logo` | Referência |
| `welcome-v2` | Boas-vindas com orbe, ação única e rodapé legal | `title`, `actionLabel`, `legalPrefix` | Referência |
| `welcome-v3` | Boas-vindas com wordmark, título em linhas e cartões ao fundo | `wordmark`, `titleLines`, `actions` | **Referência para a tela de entrada,** trocando os cartões pela marca de contagem |
| `welcome-v4` | Boas-vindas com manchete montada por tokens (palavra ou avatar) e links legais | `headline: IWelcomeToken[]`, `legalLinks` | Referência |

---

## templates (8)

| Componente | O que é | API | Uso no Gym App |
| --- | --- | --- | --- |
| `settings-v1` | Tela de ajustes completa (4 arquivos, 18 KB), com componentes próprios | `components.tsx`, `index.tsx`, `types.ts` | **Referência para as Configurações** |
| `media-list` | Lista de mídia em blocos, com título, subtítulo, agrupamento por `chunk` e encaixe | `MediaList`, `MediaListWrapper`, `MediaListTitle`, `MediaListSubtitle` | **Forte candidato.** Lista de exercícios com foto, no formato da tela Hoje |
| `parallax-header` | Cabeçalho com imagem que escala e vira navbar ao rolar, com blur | `headerImage`, `HeaderComponent`, `TopNavBarComponent`, `headerMaxHeight`, `disableScale` | **Instalado e adaptado.** É a tela do exercício. Tirei o `forwardRef`, que o RN 0.88 tipa diferente, e movi o `createAnimatedComponent` para fora do render, onde o registro o criava a cada frame |
| `floating-sheet` | Sheet flutuante com tamanhos, arrasto, minimizar e trocar de tamanho (26 KB) | `FloatingSheet` + utilitários de animação. Sem tipos publicados | Não. O brief fixa `@gorhom/bottom-sheet` |
| `chat-v1` | Chat com cabeçalho, barra de entrada, texto em streaming e opções de estado vazio | `index.tsx`, `input-bar.tsx`, `streaming-text.tsx`, `empty-chat-options.tsx` | **Forte candidato para a aba Coach.** `streaming-text` resolve a resposta em streaming e `empty-chat-options` resolve os atalhos |
| `property-detail-v1` | Tela de detalhe de imóvel num arquivo de 29 KB | Sem tipos publicados | Referência de composição de tela de detalhe |
| `sign-up-v1` | Tela de cadastro | Sem tipos publicados | Referência |
| `sign-up-v2` | Tela de cadastro, variante | Sem tipos publicados | Referência |

---

## screens (1)

| Componente | O que é | Uso no Gym App |
| --- | --- | --- |
| `v1` | Estado vazio com uma ilustração (`wallet.png`, 95 KB) | Referência de composição. A arte não serve |

---

## Lista curta: o que vale puxar para este app

Em ordem de retorno.

1. ~~`pressable` (atoms)~~: instalado. Padroniza toque, háptico e escala no app inteiro.
2. `context-menu`: toque longo no exercício.
3. `animated-chip`: RIR, tipo de problema, filtros.
4. `number-flow` ou `animated-text`: números que mudam, no timer e nas séries.
5. `bouncy-accordion`: blocos que abrem na tela do exercício.
6. `ruler`: peso e carga sem teclado.
7. `media-list` (template): lista de exercícios com foto.
8. `chat-v1` (template): aba Coach inteira, com streaming e atalhos.
9. `line-chart` e `bar-chart`: Progresso.
10. `radial-chart`: meta de barras em degraus.
11. `empty-inbox-v1`: estados vazios do Calendário e do Progresso.
12. `profile-settings-v4` (bloco): estrutura do Perfil.
13. `theme-switch`: revelação ao trocar o tema.
14. `save-button`: confirmação de "Série feita".
15. `alert` e `dialog` (primitives): avisos e confirmações.

## O que fica de fora, por decisão

Tudo que é efeito sem função: os shaders de orbe, metal, cromo, aurora, nebulosa, onda espectral,
gradiente de malha e grão; os textos decorativos (`dust-text`, `letter-swarm`, `gooey-text`,
`gradient-wave-text`, `circular-text`, `curved-marquee`, `liquid-chrome-text`, `shimmer-wave-text`,
`dia-text`); os botões com glow (`radiant-button`, `border-beam`); e as barras com vidro e sombra
(`morphing-tabbar`, `curved-bottom-tabs`). A seção 9.3 do brief proíbe cada um deles por nome.

## O que não existe no registro

Buscas feitas direto no registro, não só neste catálogo, para não repetir o trabalho.

| Procurado | Resultado |
| --- | --- |
| calendário do mês | Não existe. `cal` devolve só três carrosséis. A grade do mês é escrita à mão |
