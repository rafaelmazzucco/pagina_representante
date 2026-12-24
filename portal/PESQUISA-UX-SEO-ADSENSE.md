# Revisão fundamentada — UX/UI, conteúdo, SEO e AdSense

**Situação:** v0.2 é proposta em avaliação; não substitui a v0.1 e não tem aprovação comercial. Data de consulta: 24/12/2026.

## Referências efetivamente consultadas no Google Drive

1. Donald A. Norman — **O Design do Dia a Dia**, https://drive.google.com/file/d/1ZN4r4wuNG2ibiHG3aJcgcXq4hLxWjWxZ/view . Conceitos usados: visibilidade das ações e sinais claros do que pode ser feito. Aplicação: dois percursos de entrada, menus rotulados e ações explícitas.
2. Everett N. McKay — **UI is Communication**, https://drive.google.com/file/d/188Oa1SsX5umC0ZPyySl9Av25IX3rE3by/view . Princípio: interface como comunicação compreensível e centrada nas tarefas. Aplicação: trocar slogans vagos por função/benefício concretos e vocabulário cotidiano.
3. Jessica Enders — **Designing UX: Forms**, https://drive.google.com/file/d/1L86e9igUMpYSSH7cffjzNKS_xjld7HsR/view . Princípios: ordem de perguntas adequada ao raciocínio da pessoa, redução de esforço e suporte ao toque. Aplicação: formulário de contato curto, campos nomeados e controles a partir de 48px.
4. Alla Kholmatova — **Design Systems**, https://drive.google.com/file/d/1kB-g7eptKv9BzP9O1ebSa4swCNChz2sN/view . Princípio: padrões funcionais e perceptivos consistentes, sem obrigar todas as seções a parecer iguais. Aplicação: tipografia, cores e botões coerentes, blocos editoriais distintos.
   
Esses textos informam decisões de projeto, não constituem resultados de testes com usuários desta aplicação.

## Artigos e documentação pública consultados

- Nielsen Norman Group, **Beyond the Hamburger**, https://www.nngroup.com/articles/find-navigation-mobile-even-hamburger/ : menus escondidos precisam de contexto e pistas; a nova navegação móvel deixa Produtos, Guias e Sou lojista à vista.
- NN/g, **Concise, Scannable and Objective**, https://www.nngroup.com/articles/concise-scannable-and-objective-how-to-write-for-the-web/ : frases informativas, linguagem objetiva e leitura escaneável; por isso a abertura apresenta quem é responsável e para quem serve cada ação.
- NN/g, **UX Copy Sizes: Long, Short and Micro**, https://www.nngroup.com/articles/ux-copy-sizes/ : títulos e microtextos diretos em vez de introduções promocionais.
- Google Search Central, **Mobile-first Indexing Best Practices**, https://developers.google.com/search/docs/crawling-indexing/mobile/mobile-sites-mobile-first-indexing : HTML e conteúdo equivalentes em dispositivos, navegação e indexabilidade do conteúdo principal. Projeto usa a mesma URL e HTML em celular/desktop.
- Google Search Central, **Creating Helpful, Reliable, People-First Content**, https://developers.google.com/search/docs/fundamentals/creating-helpful-content : responder a dúvidas reais e demonstrar conhecimento. Guias serão priorizados por utilidade, com revisão técnica, não por volume de palavras.
- Google Search Central, **SEO Starter Guide**, https://developers.google.com/search/docs/fundamentals/seo-starter-guide : títulos únicos e descritivos, URLs estáveis, texto de links claro e SEO sem artificialismos.
- Google Search Central, **Core Web Vitals**, https://developers.google.com/search/docs/appearance/core-web-vitals : objetivos LCP até 2,5s, INP até 200ms, CLS até 0,1. **Ainda não aferidos** para a v0.2.
- Google AdSense, **Your AdSense account wasn't approved**, https://support.google.com/adsense/answer/81904 : exige conteúdo original, útil e suficientemente substancial. **Não solicitar aprovação** enquanto o conteúdo for curto e genérico.
- Google AdSense, **Best practices for ad placement**, https://support.google.com/adsense/answer/1282097 : anúncios não podem dificultar navegação, ser confundidos com botões ou dominar o conteúdo.
- Google AdSense, **Ad placement policies**, https://support.google.com/adsense/answer/1346295 : evitar cliques acidentais, especialmente no celular.
- W3C, **WCAG 2.2 Target Size (Minimum)**, https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum : critério normativo de 24×24px com exceções; optamos por 44–48px em controles principais como margem de conforto (não uma alegação de conformidade total).
- W3C, **WCAG 2.2 Contrast (Minimum)**, https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum : verificar contraste de 4,5:1 para texto comum. **Auditoria visual e contrastes ainda pendentes.**

## Principais mudanças concretas da v0.2

| Observação sobre a v0.1 | Decisão tomada | Evidência | Verificação |
| --- | --- | --- | --- |
| Slogan genérico não explicava quem atua no site | Nome e papel de Rafael Mazzucco no topo, marcas e região declaradas | McKay; NN/g microcopy | Conferir reconhecimento em testes com lojistas e consumidores |
| Cinco categorias antes da distinção de público | Dois percursos de entrada: Tenho uma loja / Estou reformando | Norman; NN/g navegação | Testar se cada pessoa acha sua ação em poucos toques |
| Menu móvel escondia caminhos principais | Produtos, Guias e Sou lojista visíveis; menu complementar | NN/g Beyond the Hamburger | Testar 320/360/390/430px |
| CSS originalmente desktop-first | CSS reescrito com base móvel e breakpoints **min-width** 680/1000px | Google mobile-first; princípios de acesso | Validar sem rolagem horizontal, texto visível e equivalente |
| Introduções repetidas e promocionais | Revisão das aberturas, etiquetas e descrições das categorias | NN/g escrita objetiva | Revisão editorial humana |
| Formulários com potencial de zoom no iPhone | Fontes de 16px em campos; controles mínimos de 48px; mensagem antes de envio | Enders; W3C targets | Testes no Safari iOS e Android Chrome |
| Publicidade incluída no planejamento prematuramente | AdSense e afiliados desligados no conteúdo inicial; sem anúncios na primeira dobra | Google AdSense | Rever após artigos originais, consentimento e aprovação |

## Pendências que impedem declarar aprovação

- Testar visualmente no iPhone/Android, 320 a 430px, tablet e desktop, incluindo menus e calculadoras.
- Rodar Lighthouse/PageSpeed com relatório real, especialmente LCP/INP/CLS, sem fabricar métricas.
- Auditar contraste, foco por teclado, nomes acessíveis e leitura por leitor de tela.
- Validar mensagens com pelo menos alguns lojistas e consumidores; os princípios de UX **não substituem** pesquisa de usuário.
- Confirmar fotos e catálogos oficiais e autorização de uso.
- Verificar domínio/marca e os canais comerciais. Testar captação com privacidade e consentimento adequados.
- Revisar textos técnicos, acrescentar conteúdo próprio substantivo antes de considerar AdSense.
- Só liberar robots/canonical/indexação após publicar em domínio definitivo e revisar SEO com Search Console.
