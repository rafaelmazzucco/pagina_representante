# Conecta Acabamentos — catálogo interno v0.3.0

Módulo independente do site institucional que está em revisão. Não publica páginas, não altera o sitemap e não calcula o Índice Conecta. Dados privados de pesquisa e links reais não são versionados no GitHub. O arquivo de importação é entregue separadamente.

## Executar em homologação
Requer Node.js 24. Usa SQLite via módulo nativo node:sqlite, sem instalação de dependências.
- Defina ADMIN_USER (opcional; padrão admin) e ADMIN_PASSWORD com senha exclusiva de pelo menos 16 caracteres.
- Defina CATALOG_STORAGE para uma pasta local de dados exclusiva. Em desenvolvimento, a omissão usa storage/ dentro deste módulo.
- npm test
- npm start
- Acesse http://localhost:3000/admin/. HTTP exclusivo para teste local; use HTTPS no servidor.

Importe pelo botão **Importar pesquisa** o JSON privado entregue para o usuário (formato observacoes). A importação é transacional e idempotente por identificador de observação. O grupo de modelo é preliminar: não agrega variantes nem contagens de opiniões. A primeira versão guarda um cadastro por observação inicial, com histórico de consultas e de condições comerciais. Campos vazios significam dados desconhecidos, não zero.

## Hostinger — configuração de homologação
Não apontar o domínio definitivo ou substituir o portal anterior até aprovação da interface pública. Use Node.js 24, aplicação do lado do servidor, raiz catalog-admin/ (ou raiz do ZIP dedicado), comando npm start, arquivo de entrada index.js. Framework: Outro / aplicação Node.js. O build apenas verifica a sintaxe; não gera dist/; se o campo de saída for obrigatório, confirme a opção do painel para servir o aplicativo no servidor. O provedor fornece PORT. Use um domínio temporário ou subdomínio dedicado, HTTPS ativo e acesso restrito.
- NODE_ENV=production
- ADMIN_ORIGIN=https://[host de homologação] (sem barra final)
- ADMIN_USER (nome privado)
- ADMIN_PASSWORD (senha forte, exclusiva, mínimo 16 caracteres; somente nas variáveis de ambiente)
- CATALOG_STORAGE (caminho absoluto de diretório privado e persistente, fora da pasta substituída em deploy; permissões restritas).

**Antes de colocar dados reais no ambiente**: confirmar com a hospedagem que a pasta não é substituída durante builds, não é acessível publicamente, suporta SQLite WAL e sobrevive ao redeploy. Usar uma única instância de servidor com volume persistente. Se não houver garantia, transferir camada de armazenamento a MySQL gerenciado antes do deploy. Testar autenticação HTTPS, importação, persistência após restart/redeploy, backup e recuperação. Não armazenar dados em GitHub.

O domínio raiz retorna uma página de estado sem dados e sem indexação para validar a implantação; a única UI de catálogo é /admin/ com autenticação. Rotas desconhecidas retornam 404. /health retorna somente estado do serviço. O painel usa Basic Auth (somente HTTPS em hospedagem), comparação constante, limite de tentativas, token CSRF, validação de origem, revisões otimistas, respostas sem cache e noindex. A infraestrutura de homologação ainda precisa de revisão de segurança, backups e teste de restauração.

## Dados e monetização
- Cadastro: categoria, ID externo e tipo, grupo comparável, agrupamento preliminar, características, fonte técnica, autorização de imagens e etapa.
- Observação: data, origem, URL, preço, avaliação, quantidade, vendas exibidas, vendedor, disponibilidade, escopo e notas.
- Condições de afiliação: link oficial sem reescrita, comissão, janela 24h/168h/desconhecida, data e vigência se informada, destino, fonte e elegibilidade. Cada alteração cria um registro histórico, não sobrescreve o anterior. O percentual fica vazio quando não há evidência; o painel mostra o último registro inserido, não uma garantia de taxa vigente.
- Em 28/12/2026, mudança anunciada para 11/01/2027; as duas janelas devem ser confirmadas no painel do Mercado Livre, com os respectivos percentuais específicos. Nenhum percentual futuro é preenchido automaticamente. Não há integração com a API do programa nem scraping, e não há simulação de vendas como receita real.
- Controle editorial: validação técnica e observação de anúncio são pré-requisitos para etapa conferido. Não há publicação nem score. Comissão não interfere em critérios editoriais.

## Backup
O botão Exportar backup gera o histórico completo em JSON para auditoria. A restauração automática pelo painel ainda não está implementada. Para recuperação integral de SQLite, mantenha backups consistentes da base no armazenamento privado (SQLite backup API ou cópia com serviço parado e checkpoint confirmado). Não copie apenas o arquivo .sqlite de um processo ativo em WAL. Implemente e valide restauração e backups do provedor antes da produção.

## Testes
npm test verifica importação e deduplicação, persistência, histórico, registro de valores nulos, bloqueio de links externos, validação editorial, controle de revisão, autenticação, CSRF/origem e exportação. A interface foi construída em CSS responsivo; homologação visual em navegador e publicação real são passos separados.

## v0.3.0 — evidências editoriais (homologação)
Cria uma tabela adicional de revisões editoriais (migração aditiva e automática); não altera nem reinicializa as tabelas anteriores. Cada revisão guarda data, situação, fonte e evidência descritiva de cada uma das seis dimensões, além de declaração de vínculo e notas. O indicador 0–6 é apenas contagem de critérios documentados pelo operador: não representa nota, confiança, qualidade ou elegibilidade de publicação. Os pesos propostos são informativos; nenhum cálculo liberado. Não há validação automática da autenticidade de fonte ou do escopo de avaliação. Dados de afiliação permanecem separados. Revisões representam o que foi registrado na data, não a confirmação de atualidade; conferir antes de usar. O backup JSON schemaVersion 2 inclui editorialHistory, sem restaurador automático. Antes de implantar, exportar JSON e realizar backup consistente de SQLite em armazenamento privado.
