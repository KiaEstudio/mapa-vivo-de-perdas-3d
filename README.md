# Mapa Vivo de Perdas 3D

Dashboard demonstrativo de uma operação logística com planta 3D navegável, Pareto, árvore de perdas, análises comparativas, tendências e projeção mensal. A interface usa o layout conceitual aprovado como referência e inclui um botão para comparar a referência à cena interativa. O tema claro é o padrão; a alternância para escuro fica salva neste navegador.

**Todos os dados são fictícios.** O projeto não consulta nenhuma operação, conta, planilha ou API externa. A atualização a cada 2,4 segundos é uma simulação acelerada no navegador, visivelmente identificada na interface. A simulação pausa ao clicar em `Ⅱ` e reinicia a série histórica a cada recarregamento da página.

## Usar localmente

```bash
npm ci
npm run dev
```

Abra o endereço exibido pelo Vite. Para produzir a versão estática do GitHub Pages:

```bash
npm test
npm run build
```

O build é salvo em `docs/`. O site utiliza caminhos relativos e pode ser publicado no GitHub Pages a partir de `main` / `docs`.

## O que a demonstração faz

- Planta WebGL com câmera giratória, zoom, carrinhos, trabalhadores estilizados, esteiras e caixas animadas. Clique nos marcadores ou na planta para selecionar uma área.
- Em navegadores sem WebGL, uma versão limpa da planta aparece com marcadores clicáveis; os indicadores continuam funcionando.
- Recebimento, esteiras, backup/backlog, expedição e destino final. A seleção filtra KPIs, tendências, Pareto de causas, árvore e centro de análises. Cada área tem três pontos fictícios clicáveis, com perdas, alertas, taxa e causa principal. As alocações por ponto conciliam com o total da área.
- Série sintética reproduzível de 60 dias em intervalos de uma hora. Os filtros mostram as últimas 24 horas, sete ou 30 dias; o histórico adicional permite comparar janelas equivalentes. A cada atualização são acrescentadas remessas, alertas e confirmações simuladas.
- O menu **Análises** reúne incidência por 10 mil, comparação com a janela anterior, Pareto acumulado, diagnóstico orientado por regras, árvore por etapa e causa, matriz comparativa e um cenário hipotético de redução de 20% da principal categoria.
- O mapa mostra uma prioridade da janela, marcadores com contagens e uma lista dos pontos de maior concentração. A classificação usa a taxa de confirmações por 10 mil leituras comparada à taxa sintética de referência de cada área: **prioritária** quando a pontuação ≥18 ou há pelo menos cinco perdas com taxa ≥1,28× a referência; **atenção** quando a pontuação ≥5; nos demais casos, **no padrão**. A pontuação é confirmações × taxa/referência (com piso de 0,5), e a fila ordena primeiro pelo nível, depois pela pontuação; isso é uma regra demonstrativa, não um SLA operacional validado.
- A fila de investigação sugere papel responsável, prazo e próximo passo. O status pertence à combinação de área, ponto e causa, e uma nova confirmação dessa causa reabre um caso concluído. Os botões mudam apenas o estado desta sessão no navegador. Não há persistência de tratativas, comunicação externa ou controle de execução real.
- **Sobre o projeto** documenta o problema, a abordagem, o funcionamento e os limites do protótipo para quem chegar pela publicação ou pelo código.
- Perdas confirmadas por área têm causas mutuamente exclusivas. O total do Pareto por área e por causa concilia com a árvore e com o KPI. A soma entre etapas é contagem de ocorrências; o simulador não rastreia remessas individuais entre etapas.
- Acurácia = leituras corretas / leituras esperadas no período escolhido. Volume recebido = remessas que ingressaram no fluxo, contado uma vez.
- Os pontos são uma distribuição sintética de leituras e ocorrências dentro de cada etapa. Suas posições, nomes e pesos são ilustrativos; não existe sensor, estação física, evidência de remessa ou geolocalização reais.
- Alertas recentes e perdas confirmadas são fluxos distintos. Confirmações podem corresponder a coortes mais antigas, de acordo com a regra ilustrativa de 15 dias. A incidência entre etapas é densidade de eventos por volume recebido, não probabilidade de perda por remessa.
- A projeção mensal extrapola a média diária de confirmações dos últimos sete dias sobre o mês restante, com faixa ilustrativa de ±14%. Ela não é um modelo preditivo treinado e não deve orientar decisões reais.

## Estrutura

| Caminho | Responsabilidade |
| --- | --- |
| `src/data.js` | Gerador de dados, pontos e cálculos analíticos |
| `src/scene.js` | Cena 3D com Three.js |
| `src/analysis.js` | Diagnóstico, Pareto acumulado, fila, matriz e árvore analítica |
| `src/main.js` | Painéis, interação e atualização |
| `src/style.css`, `src/analysis.css`, `src/theme.css`, `src/improvements.css` | Layout responsivo e temas |
| `public/reference-layout.png` | Layout conceitual de referência |
| `public/plant-fallback.png` | Planta ilustrada para navegadores sem WebGL |
| `docs/` | Build estático para GitHub Pages |

Uma integração futura exigiria uma API autenticada, definições aprovadas de perda e atribuição, auditoria de deduplicação e indicadores de frescor da origem. O simulador não contém credenciais nem dados operacionais.
