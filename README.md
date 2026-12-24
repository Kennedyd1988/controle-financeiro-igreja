# SOFT+ Financeiro de Igrejas

App multi-igreja de controle financeiro, com Firebase (Auth + Firestore) como backend
e hospedagem estática no GitHub Pages.

## Escolher a igreja no login
Quem tem acesso a **mais de uma igreja** agora vê uma tela de escolha logo
depois de entrar, antes de cair em qualquer uma delas — mostra a **logo**
de cada igreja (a mesma cadastrada em Dados da Igreja; se não tiver
nenhuma, mostra o símbolo do SOFT+ no lugar), o nome e o papel do usuário
nela (Administrador/Cadastrador/Leitura). Quem tem acesso a **só uma
igreja** continua entrando direto nela, sem essa tela extra (não faz
sentido perguntar quando não há escolha). Dá pra trocar de igreja depois a
qualquer momento pelo menu lateral, como já era.

## Sobre cache e atualizações (importante pra quem for editar o código)
O `app.js` agora é carregado com um número de versão (`app.js?v=2`), e o
`sw.js` tem sua própria versão de cache. **Toda vez que o `app.js` mudar**,
suba os dois números junto (o `?v=` no `index.html` e o `CACHE_NAME` no
`sw.js`) — sem isso, o navegador de quem já usava o app pode continuar
mostrando uma versão antiga por um tempo.

## Arquivos
- `index.html` — telas do app
- `app.js` — toda a lógica (login, Firestore, telas)
- `firebase-config.js` — chaves do seu projeto Firebase (já preenchido)
- `firestore.rules` — regras de segurança (copiar para o Console do Firebase)

## 1. Colocar as regras de segurança no ar
As regras controlam quem pode ler/escrever cada dado (isso é o que garante que
uma igreja não veja os dados da outra).

1. Vá em **console.firebase.google.com** → seu projeto → **Firestore Database** → aba **Regras**
2. Apague o conteúdo padrão e cole o conteúdo do arquivo `firestore.rules`
3. Clique em **Publicar**

## 2. Publicar no GitHub Pages
1. Crie um repositório novo no GitHub (pode ser privado ou público)
2. Suba os 4 arquivos (`index.html`, `app.js`, `firebase-config.js`, e opcionalmente
   o `firestore.rules` só como referência)
3. Vá em **Settings → Pages** do repositório
4. Em "Source", selecione a branch `main` e pasta `/ (root)`
5. Salve — em 1–2 minutos seu app estará em algo como
   `https://seu-usuario.github.io/nome-do-repo/`

⚠️ No Firebase, vá em **Authentication → Settings → Domínios autorizados** e
adicione `seu-usuario.github.io` (senão o login vai falhar por segurança).

## 3. Primeiro acesso
1. Abra o link do GitHub Pages
2. Clique em **"Criar conta"**, informe seu nome, e-mail e senha
3. Você cai direto na tela **"+ Nova Igreja"** — cadastre a primeira igreja
4. Pronto: você já é **Administrador** dela. As categorias de Dízimo, Oferta
   de Culto, Oferta Avulsa (receitas) e Prebenda Pastoral, Contas de Consumo,
   Manutenção (despesas) já vêm criadas — edite/apague como quiser em
   **Categorias e Grupos**.

## 4. Adicionando outras igrejas e usuários
- Qualquer usuário logado pode criar uma nova igreja pelo menu **"+ Nova Igreja"**
  (ele vira admin dela).
- Para dar acesso a outra pessoa numa igreja que você administra: vá em
  **Usuários → Convidar usuário**, informe o e-mail dela e o papel
  (Administrador / Cadastrador / Leitura). Quando essa pessoa criar conta (ou
  entrar, se já tiver conta) usando **esse mesmo e-mail**, o acesso é liberado
  automaticamente.
- Um mesmo usuário pode ter papéis diferentes em igrejas diferentes — o troca-igreja
  fica no topo do menu lateral.

## 5. Sobre os índices do Firestore
As consultas de "em quais igrejas eu estou" e "convite pendente pra mim"
usam coleções simples de nível raiz (`membrosIndice`, `convitesIndice`) — o
Firestore cria o índice automaticamente, sem passo manual.

Os saldos são somados pelo próprio Firestore, e isso precisa de quatro índices
compostos (Firestore, Índices, coleção `lancamentos`, escopo Coleta, todos
crescentes), criados em 23/12/2026:

| Campos | Serve para |
| --- | --- |
| `tipo`, `competenciaKey`, `valor` | saldo anterior (Painel, relatórios) |
| `categoriaId`, `competenciaKey`, `valor` | saldos das igrejas Caebeiras |
| `contaData`, `contaEntrada`, `contaSaida` | saldo e extrato das contas |
| `contaDataConc`, `contaEntrada`, `contaSaida` | conciliação |

Num projeto novo do Firebase, crie os quatro. Sem eles o app funciona, mas
baixa os lançamentos para somar (mais lento) e avisa no console do navegador.

## 6. Exportar dados
- Na tela **Lançamentos**, o botão **"Exportar"** baixa um `.xlsx` com os
  lançamentos do mês/tipo filtrado no momento.
- Na tela **Fiéis**, o botão **"Exportar"** baixa um `.xlsx` com todos os
  fiéis cadastrados.

## 7. Importar a planilha antiga do AppSheet
Na tela **"Importar dados"** (menu lateral, só aparece para Administradores):

0. Se quiser preencher os dados na mão (em vez de usar um export real do
   AppSheet), clique em **"⬇ Baixar modelo de planilha"** — ele já vem com
   todas as abas, cabeçalhos certos, uma aba de **Instruções** explicando como
   os IDs conectam uma aba na outra (ex: qual fiel fez qual lançamento), e uma
   linha de exemplo em cada aba mostrando o preenchimento correto.
1. Escolha primeiro, no topo do menu, a igreja para a qual quer importar
2. Selecione o arquivo `.xlsx` original do AppSheet (mesmas abas: `cad_fieis`,
   `cad_grupo`, `cad_carg_func`, `cad_receitas`, `cad_despesas`, `cad_igreja`,
   `lanc_receita`, `lanc_despesa`, `bloq_competencia`)
3. Clique em **"Iniciar importação"** e acompanhe o log na tela

O que é migrado automaticamente: grupos, cargos, fiéis (com grupo/cargo já
vinculados), categorias de receita e despesa, dados cadastrais da igreja,
todos os lançamentos de receita e despesa (com categoria e fiel vinculados,
quando existirem) e os meses que já estavam bloqueados.

**Não é migrado**: comprovantes/fotos anexados (já que essa versão não usa
anexos) e o módulo de Campanhas (fica de fora por enquanto, como combinamos).

⚠️ Rode a importação **uma vez só** por igreja — rodar de novo duplica os
dados, porque cada execução cria registros novos. Se precisar refazer,
apague os lançamentos importados antes (dá pra reconhecer pelo campo interno
`importado: true` no Firestore).

## Papéis e permissões por aba
Cada usuário tem um **papel** (o que ele pode fazer) e uma lista de **abas
liberadas** (o que ele consegue ver/acessar), configurados na hora do convite
ou depois em Usuários → Editar.

**Papéis:**
- **Administrador** — acesso total: edita dados da igreja, usuários, bloqueia
  competências, lança e exclui tudo, em qualquer aba
- **Cadastrador** — lança e edita dentro das abas que tiver liberadas
- **Leitura** — só visualiza as abas liberadas, não edita nada

**Abas configuráveis por usuário:** Lançamentos, Fiéis, Categorias e Grupos,
Relatórios, Competências. Painel e Dados da Igreja (visualização) ficam
sempre visíveis para qualquer membro; Usuários e Importar dados são sempre
exclusivos de Administrador, independente da configuração.

⚠️ Relatórios usa os dados de Lançamentos — se liberar "Relatórios" pra
alguém, libere "Lançamentos" também, senão a tela fica vazia. O mesmo vale
para o formulário de lançamento vincular um fiel: sem a aba "Fiéis", esse
campo fica sem opções (mas ainda dá pra lançar sem vincular a ninguém).

Contas criadas antes dessa atualização continuam com acesso total até que um
admin ajuste as permissões delas em Usuários → Editar.

## Busca de fiéis sem diferenciar maiúscula/acento
Agora buscar "kennedy" encontra "Kennedy", "joao" encontra "João", etc.

⚠️ **Passo único e obrigatório após essa atualização**: como os fiéis
cadastrados antes dessa mudança não têm o campo novo usado pra isso, a tela
de **Fiéis** pode aparecer vazia (ou faltando gente) até você corrigir uma
vez. Vá em **Fiéis** → botão **"Corrigir busca de fiéis antigos"** (só
aparece para Administradores) → clique uma vez → pronto, não precisa
repetir depois. Fiéis novos já são salvos certinho automaticamente.

## Competência independente da data
Cada lançamento agora tem dois campos de tempo separados:
- **Data** — quando o pagamento foi de fato feito/recebido (usada para
  ordenar e exibir nas tabelas e PDFs)
- **Competência** — a que mês/ano o lançamento se refere (usada para
  filtros, painel, relatórios e bloqueio de competência)

Por padrão, a competência acompanha a data escolhida — mas dá pra mudar
manualmente, por exemplo quando um dízimo de junho é pago só em julho.

## Banner próprio de "Instalar app"
O Chrome, sozinho, só oferece a instalação escondida num menu (ícone
discreto na barra de endereço, ou dentro do menu ⋮ no celular) — a maioria
das pessoas nunca percebe que dá pra instalar. Agora, quando o navegador
sinaliza que o app pode ser instalado, aparece um banner no canto da tela
com **"Instalar o SOFT+"** e um botão — bem mais visível.

- Se a pessoa clicar em **"Instalar"**, abre a caixa de confirmação nativa
  do próprio navegador
- Se clicar no **"×"** (fechar), o banner não aparece mais pra ela
  (fica guardado no navegador dela, não incomoda de novo)
- Se o app já estiver instalado, o banner nunca aparece

⚠️ No **iPhone/iPad (Safari)**, esse banner não aparece — a Apple não deixa
navegadores acionarem esse convite automaticamente lá. Nesses aparelhos, a
instalação continua sendo manual: Compartilhar → "Adicionar à Tela de
Início". Posso adicionar uma dica na tela pra usuários de iPhone se
for importante pro seu público.

## Atalho de "Novo lançamento" no Painel
Botão **"+ Novo lançamento"** direto no Painel, pra não precisar ir até a
aba de Lançamentos só pra lançar algo rápido. Abre o mesmo formulário de
sempre — e, ao salvar, o app já leva direto pra aba de Lançamentos (pra
conferir/continuar lançando por lá). Só aparece pra quem tem permissão de
editar Lançamentos (Leitura não vê o botão).

## Correção: data de hoje errada à noite (bug de fuso horário)
O preenchimento automático de "hoje" nos formulários (Lançamento, Campanha)
usava um método que converte a data pra UTC antes de formatar. Como o
Brasil fica atrás do UTC, isso fazia o app "pular" pro dia seguinte à
noite (a partir de mais ou menos 21h, dependendo do fuso). Corrigido —
agora usa sempre a data local do aparelho, sem essa conversão. Não mexi na
importação de planilha, que já estava correta (lida com datas digitadas no
Excel, não com "agora").

## Botão fixo de instalar (em vez de banner por tempo)
Achei o motivo real do banner nunca aparecer: faltava um `id` num elemento
de HTML que o JavaScript tentava atualizar — isso quebrava a função
silenciosamente toda vez que era chamada. Corrigido.

Além disso, troquei a abordagem: em vez de depender de um banner que só
aparece se o navegador cooperar (ou depois de um tempo), agora tem um
**botão fixo "📲 Instalar app"**, sempre visível:
- Na tela de **login**, logo abaixo do card
- Dentro do app, no **rodapé do menu lateral**, acima do "Sair"

Clicando: usa a instalação nativa do navegador se ela estiver disponível,
ou mostra o passo a passo manual (diferente pra iPhone e Android/desktop)
se não estiver. O botão some sozinho se o app já estiver instalado.

## Correções: menu não rolava no celular, e banner de instalar
Achei o motivo real do botão "Sair" sumir no celular: o menu lateral
cresceu bastante (Painel, Lançamentos, Fiéis, Categorias, Relatórios,
Competências, Campanhas, Igreja, Usuários, Importar...) e, no celular, ele
não tinha rolagem — o conteúdo que não cabia na tela ficava simplesmente
invisível, sem como chegar até o "Sair" lá embaixo. Corrigido: agora o menu
rola normalmente quando tem mais itens do que cabe na tela.

Também troquei o banner de "Instalar app": antes, fechar com o "×"
escondia ele **para sempre** (fica guardado permanentemente no navegador).
Agora esconder é só **pra aquela visita** — da próxima vez que abrir o app,
ele aparece de novo (a não ser que o app já esteja instalado). Além disso,
se o navegador não avisar automaticamente que dá pra instalar (acontece
bastante no Android por regras internas do Chrome, e sempre no iPhone),
depois de alguns segundos aparece um aviso com o passo a passo manual —
assim ninguém fica sem saber que existe essa opção, em nenhum aparelho.

## Ícones no menu lateral
Trocado as bolinhas por ícones específicos de cada aba (Painel, Lançamentos,
Fiéis, Categorias, Relatórios, Competências, Campanhas, Igreja, Usuários,
Importar, Nova Igreja) — mais fácil de reconhecer rapidamente cada seção.

## Logo oficial do SOFT+
Troquei o "S+" genérico que eu tinha desenhado (só um placeholder) pela
logo de verdade que vocês me mandaram — aparece agora na tela de login, no
topo do menu lateral, no menu mobile, no ícone do app instalado (PWA) e no
favicon da aba do navegador.

Arquivos novos: `logo-horizontal.png`, `logo-simbolo.png`, e os três
`icon-*.png` foram **substituídos** (mesmo nome de antes, conteúdo novo).

## Ordem alfabética nas listas de cadastro
Passou a ser padrão em todo o app: **Categorias de Receita/Despesa,
Grupos, Cargos** (tanto na tela de Categorias e Grupos quanto nos selects
que usam essas listas em outros formulários — Lançamento, filtro de
Lançamentos, cadastro de Fiel), além de **Usuários**, **Convites
pendentes** e **Campanhas**.

Duas listas ficaram de fora de propósito, porque ordenar alfabeticamente
as deixaria menos úteis:
- **Lançamentos** (tabela) e "Últimos lançamentos" do Painel — continuam
  por data, já que são histórico/atividade recente
- **Receitas/Despesas por categoria** nos Relatórios — continua por valor
  (do maior pro menor), pra facilitar ver o que mais pesa no caixa

Se quiser que algum desses dois também vire alfabético, é só pedir.

## Exportar/Importar em Campanhas
- **Exportar lista** (tela Campanhas): planilha com todas as campanhas —
  nome, tipo, status, responsável, datas, meta, total arrecadado/gasto e saldo
- **Exportar** (dentro de uma campanha): planilha com os lançamentos
  daquela campanha específica
- **Importar planilha** (dentro de uma campanha, só Admin, só com a
  campanha ativa): clique em **"Baixar modelo de planilha"** pra pegar o
  arquivo certo (com aba de instruções), preencha, e envie de volta em
  "Importar planilha". Os lançamentos entram direto na campanha que
  estiver aberta. Se preencher "Nome do Fiel", o app tenta achar
  automaticamente um fiel já cadastrado com esse nome (sem diferenciar
  acento/maiúscula); se não achar, guarda só o nome digitado, sem vínculo.

## Módulo de Campanhas (novo!)
Nova aba **Campanhas**, 100% separada da tesouraria geral (não entra no
saldo anterior nem nos relatórios da igreja — como combinamos).

**Lista de campanhas**: cards com nome, tipo (Arrecadação / Venda de algo /
Compra coletiva / Outro), status (Ativa/Encerrada), responsável, e barra de
progresso quando tem meta financeira definida. Filtro por status.

**Dentro de uma campanha**: totais de entrada/saída/saldo, barra de
progresso da meta, lançamentos com Tipo, Categoria (texto livre — "Doação",
"Venda de rifa nº 12", "Material de construção"...), Data, Valor,
Descrição e Fiel (opcional, com a mesma busca inteligente de sempre).

**Encerrar campanha**: trava novos lançamentos (igual o bloqueio de
competência) — dá pra reabrir se precisar. Só Admin/Cadastrador com acesso
à aba Campanhas conseguem encerrar/reabrir.

**Exportar PDF**: relação de entradas (ordem alfabética por fiel) + relação
de saídas (por data) + totais + saldo final + assinatura de Pastor/Tesoureiro
— mesmo estilo dos outros relatórios.

**Excluir campanha**: só é permitido se ela ainda não tiver nenhum
lançamento (evita perder histórico por engano).

**Permissões**: "Campanhas" entrou na lista de abas configuráveis por
usuário (Usuários → Cadastrar/Editar) — dá pra liberar só pra quem
realmente cuida dos projetos da igreja, sem dar acesso à tesouraria geral.

## Limpeza de usuários removidos, senha esquecida, e nome da igreja sempre atualizado

**Exclusão de usuário mais completa**: ao remover o acesso de alguém, o app
agora também apaga o registro de perfil (nome/e-mail) que ficava
"escondido" depois que a pessoa perdia acesso a todas as igrejas. Uma
ressalva honesta: isso **não** apaga a conta de login da pessoa no
Firebase — tecnicamente, ela ainda existiria (e-mail/senha), mas sem
nenhum acesso a nenhuma igreja, o que na prática equivale a não ter conta
nenhuma. Apagar a conta de login de verdade exigiria um servidor próprio
(Cloud Function do Firebase), que este app não usa hoje — posso implementar
se um dia isso for importante (envolve ativar o plano pago do Firebase,
sem custo real dentro do uso esperado, mas com cartão cadastrado).

**"Esqueci minha senha"**: novo link na tela de login. A pessoa informa o
e-mail e recebe uma mensagem de redefinição — mesmo mecanismo já usado em
"Editar usuário", só que agora acessível pra quem nem consegue entrar.

**Nome da igreja sempre atualizado pra todo mundo**: em vez de "copiar" o
nome da igreja pra cada usuário e depender de alguém atualizar essa cópia,
o app agora busca o nome **direto e na hora** sempre que alguém entra —
então qualquer alteração feita por um admin já aparece certa pra todos os
outros usuários, sem esperar nada.

## Revisão: quebra de página automática nos PDFs
Conferi os três relatórios em PDF (mensal, anual, do fiel). As tabelas em si
(receitas, ofertas, despesas, extrato) já pulavam de página sozinhas
quando não cabiam mais — isso é automático da biblioteca de tabelas. O que
**não** tinha essa proteção eram os elementos desenhados à parte: as
barras de título/total coloridas e o bloco de assinatura. Corrigido: agora,
antes de desenhar qualquer um desses elementos, o app verifica se ainda
sobra espaço na página atual e, se não sobrar, pula pra próxima
automaticamente (recriando o cabeçalho do relatório, pra nenhuma página
ficar "solta" sem contexto). Vale pros três relatórios — inclusive o
extrato por fiel, que é o que mais cresce com o tempo (histórico de anos).

## App instalável no Android (PWA)
O app agora pode ser **instalado** no celular como se fosse um app de
verdade — ícone próprio na tela inicial, abre em tela cheia (sem barra do
navegador), funciona bem em conexão fraca.

**Arquivos novos que precisam ir pro GitHub** (mesma pasta dos outros):
`manifest.json`, `sw.js`, `icon-192.png`, `icon-512.png`, `icon-512-maskable.png`

**Como instalar no Android:**
1. Abra o link do app no **Chrome** do celular
2. Vai aparecer um banner "Adicionar à tela inicial" (ou toque no menu ⋮
   → "Instalar app" / "Adicionar à tela inicial")
3. Pronto — abre um ícone próprio, como qualquer outro app

**Como funcionam as atualizações:** toda vez que você atualizar os arquivos
no GitHub, na próxima vez que alguém abrir o app **com internet**, ele
busca a versão mais nova sozinho — não precisa desinstalar nem reinstalar
nada. Só em caso de estar completamente offline é que ele mostra a última
versão que tinha guardado.

**Ícone**: gerei um ícone simples com "S+" na cor azul do app como ponto de
partida. Se quiser trocar por um de verdade (com a logo da sua igreja ou
outra arte), é só substituir os três arquivos `icon-*.png` por imagens do
mesmo tamanho (192x192 e 512x512 pixels, formato PNG).

## Lote de ajustes (ordenação, bloqueio, senha, exclusão)

**Ordenação e alinhamento**
- Relatório mensal: lançamentos de receita (dízimos e ofertas) em ordem
  alfabética pelo nome do fiel; despesas continuam por data
- Valores monetários alinhados à direita em todos os relatórios em PDF e
  também nas telas do app (tabelas, painel, listas)

**Bloqueio de competência — bug corrigido**
Antes, bloquear um mês só impedia *criar* lançamento novo — editar ou
excluir um lançamento já existente continuava funcionando normalmente
mesmo com o mês bloqueado (e a regra de segurança do Firestore checava um
campo que nunca era preenchido de verdade). Corrigido dos dois lados
(app e regras): agora editar e excluir também são bloqueados enquanto a
competência estiver fechada — inclusive tentando mover um lançamento para
dentro de um mês bloqueado.
⚠️ Assim como o "saldo anterior", isso depende do campo `competenciaKey`
em cada lançamento — use o botão "Corrigir lançamentos antigos" (tela
Competências) se ainda não tiver rodado essa correção.

**Relatório por fiel — filtro por período**
Agora tem campos "De" / "Até" (datas), consolidando o período inteiro
mesmo que passe de um ano — independente do mês selecionado nos outros
cartões da tela. Deixando em branco, mostra o histórico completo.

**Login e senhas**
- "Criar conta" foi removida da tela de login — cadastro agora é sempre
  feito pelo administrador (Usuários → Cadastrar usuário). Se um dia
  precisar criar a primeiríssima conta de uma instalação nova do zero,
  abra `index.html?primeiraconta=1` pra reativar temporariamente essa opção.
- Ao cadastrar um usuário novo, dá pra marcar **"Pedir para a pessoa
  trocar a senha no primeiro acesso"** — na primeira vez que ela entrar,
  o app pede pra ela escolher uma senha nova antes de liberar qualquer tela.
- Em "Editar usuário": agora dá pra editar o nome, marcar/desmarcar a
  troca de senha obrigatória, e (pra contas que já existem) enviar um
  e-mail de redefinição de senha pela própria pessoa escolher uma nova.
  Não é possível definir a senha de outra pessoa diretamente por aqui —
  é uma limitação real do Firebase sem um servidor próprio por trás; o
  e-mail de redefinição é o caminho seguro que existe sem precisar disso.

**Proteção contra exclusão indevida**
Não deixa mais excluir: um **fiel** vinculado a algum lançamento, uma
**categoria** de receita/despesa usada em algum lançamento, ou um
**grupo/cargo** vinculado a algum fiel. Aparece um aviso explicando o
motivo em vez de excluir e deixar dado "orfão" no sistema. (Essa proteção
é feita pelo app — é proteção de integridade dos dados, não uma regra de
segurança do Firestore, que não consegue fazer esse tipo de verificação.)

## Correção: saldo anterior inconsistente com a Competência
Havia um bug real: "Saldo anterior" era calculado pela **Data** do
lançamento, enquanto o resto do app (totais do mês, relatórios) usa a
**Competência**. Como esses dois campos podem ser diferentes (ex: pago em
fevereiro, referente a janeiro), os números não batiam entre telas.
Corrigido — agora tudo usa Competência, sem exceção.

⚠️ **Passo único**: como lançamentos criados antes dessa correção não têm o
campo novo necessário, vá em **Competências** → botão **"Corrigir
lançamentos antigos"** (só aparece para Administradores) → clique uma vez.
Lançamentos novos já são salvos certinho automaticamente.

## Filtros de Lançamentos
A tela de Lançamentos agora filtra por **Competência** (mês/ano), **Tipo**
(receita/despesa), **Categoria** e **Fiel** — todos combináveis ao mesmo
tempo. O botão "Exportar" respeita os mesmos filtros ativos na tela. Um
botão **"Limpar filtros"** volta tudo pro mês atual, sem nenhum filtro extra.

## Revisão de campos entre formulários, importação e exportação
Conferência completa pra garantir que nada fica "escondido" numa importação:
- Adicionado o campo **RG** ao formulário de Fiéis e à exportação em Excel
  (a planilha antiga já trazia esse dado, mas o app não tinha onde mostrar)
- A importação agora vincula **Pastor e Tesoureiro ao cadastro do fiel de
  verdade** (antes só trazia o nome como texto solto, sem o vínculo que
  alimenta a assinatura automática dos PDFs)
- Nova coluna opcional **"Nome para Relatório"** na aba `cad_igreja` do
  modelo — se não preencher, o app usa o mesmo nome do campo "Igreja"
- A logo da igreja não é importável por planilha (é imagem) — segue sendo
  enviada manualmente em Dados da Igreja, depois da importação

**Sobre o ID da planilha**: pode ser qualquer texto ou número, desde que o
mesmo valor seja usado nas duas pontas (ex: o ID do fiel em `cad_fieis`
precisa ser idêntico ao valor usado em "Nome do Fiel" de `lanc_receita`).
Recomendação: formate a coluna ID como **Texto** no Excel, para não perder
zeros à esquerda se usar IDs numéricos.

## Cadastro direto de usuário (sem e-mail)
O app nunca chegou a enviar e-mails de verdade — o antigo "convite" só
liberava o acesso quando a pessoa entrava com aquele e-mail específico, o
que confundia. Agora, em **Usuários → "+ Cadastrar usuário"**, o
administrador:
1. Digita nome, e-mail e uma senha temporária (tem um botão "Gerar" pra
   sugerir uma)
2. Escolhe papel e abas
3. Clica em Cadastrar — a conta já é criada e o acesso já libera na hora
4. Passa o e-mail e a senha pra pessoa (WhatsApp, papel, o que for) — ela
   entra direto, sem precisar "criar conta"

Se o e-mail digitado já tiver uma conta própria no app (de outra igreja, por
exemplo), o sistema detecta isso automaticamente e cai de volta no modelo de
convite antigo (a pessoa entra com a conta que já tem, e o acesso libera
sozinho) — nesse caso específico ainda não tem como o admin definir a senha
dela, já que a conta já existe.

## Totais e saldo anterior
- **Lançamentos**: agora mostra o total de receitas, despesas e saldo do
  período filtrado, acima da tabela
- **Painel**: mostra também o saldo anterior (tudo antes do mês selecionado)
  e o saldo atual acumulado
- **Fluxo de caixa anual** (tela e PDF): ganhou uma coluna de saldo
  anterior mês a mês

## Personalizar com a logo da igreja
Em Dados da Igreja, o admin pode enviar uma imagem (PNG/JPG) que é
redimensionada automaticamente no navegador e aparece no topo do menu
lateral e no cabeçalho dos PDFs. Como decidimos não usar o Firebase Storage
(que exige plano pago), a logo fica guardada como texto (base64) dentro do
próprio documento da igreja no Firestore — funciona bem para logos simples,
mas não é indicado para fotos grandes ou de altíssima resolução.

Também em Dados da Igreja:
- **Nome para cabeçalho dos relatórios** — o nome que aparece no topo dos
  PDFs pode ser diferente do "Nome da igreja" usado no menu (útil para um
  nome mais formal, com sigla da denominação, etc.)
- **Pastor** e **Tesoureiro** — agora são escolhidos buscando entre os
  fiéis já cadastrados (em vez de texto livre), e os nomes escolhidos
  aparecem automaticamente como assinatura no rodapé de todo relatório em
  PDF

## Exportar relatórios em PDF
Na tela Relatórios:
- **PDF do mês** — no formato "relatório de tesouraria de igreja": relação
  de dizimistas (separada de ofertas), totais, relação de despesas, balanço
  final (com saldo anterior calculado automaticamente a partir do
  histórico) e assinatura de Pastor/Tesoureiro
- **PDF do ano** — fluxo de caixa anual, mês a mês, com totais
- **PDF do fiel** — extrato completo de contribuições de um fiel específico

Uma categoria de receita entra em "Dízimos" se o nome dela contiver a
palavra "dízimo" (ex: "Dízimo", "Dízimos"); qualquer outra categoria de
receita entra em "Ofertas" automaticamente — não precisa configurar nada
além do nome da categoria.

## Preparado para crescer (paginação e agregação)
- **Fiéis**: a lista carrega 50 por vez ("Carregar mais"), com busca por
  nome — não baixa mais todo mundo de uma vez
- **Lançamentos**: a tabela também carrega 50 por vez dentro do mês/filtro
  escolhido
- **Painel**: os totais do mês são calculados por soma agregada direto no
  Firestore, sem baixar cada lançamento
- **Fluxo de caixa anual** (tela e PDF): também usa soma agregada por mês,
  em vez de baixar o ano inteiro de uma vez
- Os campos "Fiel" (no lançamento e nos relatórios) agora são de busca —
  digite o nome e escolha, em vez de rolar uma lista enorme
- Exportar Fiéis (XLSX) busca os dados na hora, com limite de 5.000 por vez

Com isso, o app aguenta tranquilamente milhares de fiéis e anos de histórico
de lançamentos sem ficar lento.

## Se você ficar sem nenhum Administrador (ficou travado)
Corrigimos um bug em que criar um convite para o **próprio e-mail** (ex: ao
testar a função de convite) podia rebaixar sua própria conta sem querer no
próximo login. Isso não deve mais acontecer (o app agora bloqueia convidar
seu próprio e-mail, bloqueia convidar quem já tem acesso, e nunca mais
sobrescreve um vínculo já existente).

Se isso já aconteceu com você antes dessa correção, conserte manualmente:
1. Console do Firebase → **Firestore Database** → aba **Dados**
2. Abra `igrejas` → clique na sua igreja → subcoleção `usuarios` → ache o
   documento com seu e-mail (o ID do documento é o seu UID) → mude o campo
   `papel` para `admin`
3. Ainda na raiz, abra a coleção `membrosIndice` → ache o documento cujo ID
   começa com o ID da sua igreja e termina com o seu UID → mude o campo
   `papel` para `admin` também
4. Saia do app e entre de novo

## Limitações desta primeira versão (dá pra evoluir depois)
- Sem upload de comprovantes/fotos nos lançamentos (decidimos deixar de fora
  por enquanto — mas a logo da igreja já funciona, como descrito acima)
- Sem módulo de Campanhas (fica para uma fase 2)
- Remover o acesso de um usuário não cancela a conta dele, só o vínculo com
  aquela igreja
- Não há recuperação de senha na tela (dá pra adicionar um botão "Esqueci
  minha senha" facilmente se precisar)
- Se um admin renomear a igreja, o nome que aparece no menu de troca de
  igreja de **outros** usuários só atualiza da próxima vez que eles renovarem
  o próprio vínculo (o dono da alteração já vê atualizado na hora). É um
  detalhe cosmético, não afeta os dados financeiros.

## Módulo CAEB (igrejas Caebeiras)

Algumas igrejas não se sustentam sozinhas: o saldo negativo delas é coberto pelo caixa regional CAEB, mas só considerando um conjunto específico de despesas. Tudo é **opcional e controlado manualmente** — igrejas que não forem marcadas como Caebeira continuam exatamente como antes, e nenhum lançamento existente é alterado (só ganhamos campos novos, que lançamentos antigos simplesmente não têm).

**Como configurar (nada é criado automaticamente):**
1. *Dados da Igreja*: marque "Igreja Caebeira" e informe "Caebeira desde", o percentual de contribuição e a ajuda fixa mensal (o R$ 50,00 — fica editável aqui, não está fixo no código).
2. *Categorias e Grupos → Tipos de Despesa*: você cria os tipos (ex.: "Prebenda pastoral", "Água - Templo", "Luz - Casa Pastoral"...) e, em cada um, escolhe o papel: *Fora do cálculo CAEB*, *Despesa coberta pela CAEB*, *Contribuição à CAEB (%)* ou *Ajuda fixa*. Só pode haver um tipo "Contribuição" e um "Ajuda fixa".
3. *Tipos de Receita*: marque "Repasse da CAEB" no tipo usado para registrar o repasse. Ele fica fora da base de cálculo (senão o próprio repasse reduziria o valor a cobrir).

**Em Relatórios** (só aparece para Caebeiras): o card CAEB mostra receitas computáveis − despesas CAEB = valor a ser coberto. O botão "Gerar contribuição e ajuda do mês" cria um lançamento real de contribuição (percentual × receitas computáveis da competência) e outro da ajuda fixa, com ID fixo por competência (apertar de novo apenas recalcula, pedindo confirmação). Respeita competência bloqueada. O "PDF CAEB do mês" é o relatório só para fins de CAEB; o "PDF do mês" de sempre segue sendo o completo.

**Campos novos:** `igrejas`: caebeira, caebDesde, caebPercentual, caebAjudaFixa; `categoriasDespesa`: caebPapel; `categoriasReceita`: caebRepasse; lançamentos gerados: origem, caebPercentual, caebBase. As regras do Firestore não mudaram.

**Atualização:** substitua index.html, app.js, sw.js e README.md no GitHub (app.js agora é `?v=3` e o cache é `softplus-cache-v6`, sempre alterados juntos).

## Módulo Financeiro: contas, extrato e conciliação bancária

Nova aba **Financeiro** (com permissão própria, liberada por usuário em Usuários), separada do relatório mensal — nada aqui aparece nele.

- **Contas e saldos:** cadastre contas bancárias e, se quiser, um "Caixa (dinheiro)". Cada conta tem saldo inicial e a data desse saldo; só lançamentos dessa data em diante entram. Guarde apenas os últimos dígitos da conta, nunca o número completo. A tabela "Saldo mês a mês" mostra saldo inicial, entradas, saídas e saldo final de cada mês.
- **Lançamentos:** ganham o campo **Conta**, obrigatório apenas nas igrejas que já cadastraram alguma conta (a conta principal vem pré-selecionada). Lançamentos antigos não são alterados; use "Atribuir conta a lançamentos antigos" para vinculá-los em lote por intervalo de competências. Lançamentos de competência bloqueada ficam de fora. Importações de planilha continuam sem conta e podem ser atribuídas por essa mesma ferramenta.
- **Extrato:** por conta e mês, com saldo anterior, entradas, saídas e saldo corrido, mais PDF. Usa a **data real** do lançamento (como o banco), não a competência.
- **Conciliação:** marque os lançamentos que já aparecem no extrato do banco. Digite o saldo final do extrato e o app compara com o saldo conciliado ("Bateu!" quando a diferença é zero). Lançamento conciliado não pode ser editado nem excluído até ser desconciliado (regra também no servidor).

**Decisões técnicas (por quê):** o Firestore só indexa sozinho filtros em um campo; por isso cada lançamento com conta guarda `contaData` = "contaId|AAAA-MM-DD" (um único filtro de intervalo, soma no servidor por agregação, com fallback manual), `contaEntrada`/`contaSaida` e, quando conciliado, `contaDataConc` (permite somar só os conciliados). O extrato e a conciliação carregam um mês de uma conta por vez (limitado pelo próprio filtro); a soma de saldos nunca baixa documentos. **Regras do Firestore mudaram** (coleção `contas`, campos de conciliação, bloqueio de edição de conciliados): publique o novo `firestore.rules`. Usuários já cadastrados não têm a aba Financeiro até o administrador liberá-la em Usuários → Editar.

**Atualização:** substitua index.html, app.js, sw.js, firestore.rules e README.md (versão 4, cache `softplus-cache-v7`).

## Editar itens de Categorias e Grupos (versão 5)

Cada item de Tipos de Receita, Tipos de Despesa, Grupos e Cargos agora tem o botão **Editar** (renomear), antes só havia Excluir. O app impede nomes repetidos na mesma lista. Grupos e cargos são lidos pelo ID, então nada mais precisa mudar. Já os lançamentos guardam uma cópia do nome da categoria (usada nos relatórios e na identificação de dízimo), então ao renomear uma categoria os lançamentos dela são atualizados em lotes. Os que o servidor não permite alterar (competência bloqueada ou conciliados) mantêm o nome antigo, e o app avisa quantos foram. Atualização: index.html, app.js, sw.js e README.md (cache `softplus-cache-v8`).

## Relatório CAEB detalhado e repasse líquido (versão 6)

O PDF CAEB agora segue o mesmo modelo do relatório mensal: página 1 com a relação nominal de dizimistas e ofertas (só as receitas computáveis, sem o repasse da CAEB) e página 2 com as despesas CAEB e a apuração. A apuração mostra o **valor bruto a cobrir**, a contribuição à CAEB já incluída nas despesas e o **valor líquido que a CAEB precisa repassar** (bruto - contribuição, porque a igreja devolve a contribuição; se der negativo, o rótulo muda para "repassado à CAEB"). O repasse continua sendo lançado pelo valor bruto, como combinado, para o caixa zerar no mês. A página de receitas virou a função reutilizável `desenharPaginaReceitas`, usada também pelo relatório mensal. Também corrigido o rótulo "Resultado" que saía com caracteres estranhos (o símbolo "−" não existe na fonte do PDF). Atualização: index.html, app.js, sw.js e README.md (cache `softplus-cache-v9`).

## Relatório CAEB em fluxo contínuo (versão 7)

No PDF CAEB as despesas e a apuração agora saem logo abaixo das receitas, sem forçar nova página, e as assinaturas aparecem uma única vez, no final. A quebra de página só acontece se o conteúdo realmente não couber (`garantirEspaco`). Atualização: index.html, app.js, sw.js e README.md (cache `softplus-cache-v10`).

## Relatórios em fluxo contínuo (versão 8)

O relatório mensal e o relatório CAEB agora são contínuos: despesas e balanço saem logo abaixo das receitas, a página só quebra quando o conteúdo não cabe mais (o cabeçalho é refeito na nova página) e as assinaturas aparecem uma única vez, no final. A quebra forçada existia por causa do modelo em planilha Excel. Removida do PDF CAEB a linha "Repasse da CAEB já lançado no mês" (continua só no card da tela). Atualização: index.html, app.js, sw.js e README.md (cache `softplus-cache-v11`).

## Repasse da CAEB gerado por botão (versão 9)

No card CAEB de Relatórios, o botão "Gerar repasse da CAEB (bruto)" cria a receita do tipo marcado como "Repasse da CAEB" com o valor bruto a cobrir (depois de gerar contribuição e ajuda). Um por competência (ID fixo; apertar de novo recalcula, com confirmação), avisa se já houver repasse lançado à mão e exige exatamente um tipo de receita marcado como repasse. É um botão separado de propósito: o repasse só deve ser lançado quando o dinheiro chegar, e a conciliação bancária confirma. Atualização: index.html, app.js, sw.js e README.md (cache `softplus-cache-v12`).

## Tipos de receita: "Entra no relatório da CAEB" (versão 10)

No cadastro de Tipos de Receita (igrejas Caebeiras) a marcação agora é só **"Entra no relatório da CAEB"** (sim/não). Por padrão entra; o tipo usado para o repasse da CAEB deve ficar **desmarcado**, para não reduzir o déficit a cobrir. Quem já tinha "Repasse da CAEB" marcado continua com o mesmo resultado (campo antigo `caebRepasse` vale enquanto o novo `caebEntra` não existir). O tipo em que o botão "Gerar repasse da CAEB" lança a receita agora é escolhido em Dados da Igreja (`caebTipoRepasseId`). Atualização: index.html, app.js, sw.js e README.md (cache `softplus-cache-v13`).

## Duplicar lançamento (versão 11)

Cada linha da lista de Lançamentos ganhou o botão **Duplicar** (receitas e despesas). Ele abre o formulário como lançamento novo, com todos os campos já preenchidos (data, competência, categoria, conta, fiel, descrição e valor) e só grava quando você clicar em Salvar. Funciona também a partir de lançamentos de competência bloqueada ou conciliados; a cópia não herda a conciliação. Atualização: index.html, app.js, sw.js e README.md (cache `softplus-cache-v14`).

## Setas para mudar de mês e ano (versão 12)

Todos os seletores de mês/ano (Painel, Lançamentos, Relatórios, Competências, Extrato, Conciliação e a competência do formulário de lançamento) ganharam setas ‹ › ao lado de cada lista, no estilo "‹ Janeiro › ‹ 2026 ›". Passar de dezembro para janeiro avança o ano (e vice-versa). As setas só mudam o valor da lista e disparam o mesmo evento, então cada tela recarrega como se a lista tivesse sido usada; se o ano pedido não existir na lista, a opção é criada. Os seletores só de ano (fluxo anual e saldos mês a mês) também têm setas. Atualização: index.html, app.js, sw.js e README.md (cache `softplus-cache-v15`).

## Relatório geral x CAEB: exclusões e saldo anterior separados (versão 13)

Só para igrejas Caebeiras.

- **Entra no relatório geral:** cada tipo de receita e de despesa tem essa marcação (padrão: entra, campo `geralEntra`). Tipos desmarcados ficam fora do **PDF do relatório mensal** e do saldo anterior dele. Painel, telas, PDF anual, extrato e conciliação continuam mostrando tudo.
- **Saldo anterior separado:** o relatório geral e o relatório CAEB têm cada um o seu. Cada um acumula sozinho, desde o início ou a partir de uma competência, só o que entra nele; em Dados da Igreja dá para informar um **saldo inicial** e a competência em que ele vale (`geralSaldoInicial/Desde`, `caebSaldoInicial/Desde`). Meses anteriores à competência de início mostram 0. O saldo da CAEB soma todas as receitas (inclusive repasses recebidos) e subtrai as despesas dentro do cálculo da CAEB; com o repasse lançado pelo valor bruto ele volta a zero a cada mês.
- **Efeito na CAEB:** o valor a ser coberto passa a usar o saldo **acumulado** (saldo anterior + resultado do mês); déficit anterior ainda não repassado aumenta o valor, sobra reduz. Card e PDF CAEB mostram resultado do mês, saldo anterior e saldo acumulado.

Atualização: index.html, app.js, sw.js e README.md (cache `softplus-cache-v16`).

## Saldo financeiro real no relatório mensal (versão 14)

O balanço final do PDF mensal ganhou a linha **"Saldo financeiro real - {conta} (fim do mês)"**: o saldo que a conta tinha de fato ao fim do mês, calculado pela data real dos lançamentos (igual ao extrato do banco). Com mais de uma conta, aparece uma linha por conta e o total. Só aparece se a igreja cadastrou contas e o mês é posterior à data do saldo inicial. A linha de destaque continua sendo "Saldo para o próximo mês" (por competência); a diferença entre as duas linhas são lançamentos de outra competência ou tipos fora do relatório geral. Atualização: index.html, app.js, sw.js e README.md (cache `softplus-cache-v17`).

## Painel alinhado ao relatório e ao banco (versão 15)

Análise: o Painel somava todos os lançamentos desde o início, sem o saldo inicial cadastrado nem a exclusão dos tipos "fora do relatório geral", então "Saldo anterior" e "Saldo atual" divergiam do PDF mensal e do banco. Agora, nas igrejas Caebeiras, receitas, despesas e saldo anterior seguem a mesma regra do relatório geral (o mês é baixado inteiro apenas quando há tipos excluídos, para poder descartá-los; sem exclusões continua a agregação no servidor). Novo cartão **"Saldo no banco (fim do mês)"**, calculado pela data real como o extrato, só para igrejas com conta cadastrada, com nota explicando a diferença para o saldo por competência. A lista de últimos lançamentos mostra a data e ✓ quando conciliado. Sem mudança de dados nem de regras. Atualização: index.html, app.js, sw.js e README.md (cache `softplus-cache-v18`).

## Agendas semanais (versão 16)

Novo módulo (aba **Agendas semanais**, permissão própria `agendas` — usuários não administradores já existentes precisam ter a aba liberada em Usuários). O código vive em `agendas.js` (telas, rodízio, mensagens) e `agenda-pdf.js` (desenho do PDF, função pura sem Firebase, por isso testável fora do navegador).

**Semana e PDF.** Cada semana (segunda a domingo, sem "semana seguinte") é um único documento em `agendas/{AAAA-MM-DD}` — uma leitura por semana. Cada dia tem linhas de três tipos: culto com funções (Direção/Leitura/Pregação ou funções próprias do culto), atividade com texto (célula mesclada) e aviso de linha inteira ("Não haverá culto"). Toda linha tem campo de observação, que sai em laranja sublinhado abaixo do nome. O PDF reproduz o modelo Word da igreja: logo do topo, faixa azul-clara com ícone de calendário, barra azul à esquerda de cada dia, datas em laranja, "Informações adicionais" (porteiros e agenda pastoral), rodapé e marca d'água. Cabeçalho, marca d'água, cores (principal e destaque) e contatos vêm de **Dados da Igreja** — cada igreja faz o seu upload. Se a semana tiver muitas linhas, o PDF reduz fontes e espaçamentos (até 72%) para caber em uma página; só depois disso quebra para a página seguinte. A marca d'água é guardada como JPEG sobre fundo branco e a intensidade é aplicada na hora de gerar o PDF.

**Cadastros.** Fiel ganhou "Nome para programação" (é o nome que aparece na escala), "Participa da programação" e as funções que pode exercer. Cultos padrão têm nome, ícone PNG reduzido a 96px no navegador, horário, dia, funções e a opção "entra na semana modelo". Excluir um culto padrão não bloqueia (as agendas guardam o próprio nome do culto); só se perde o ícone.

**Rodízio sem repetição.** Para cada função, todos os habilitados participam uma vez antes de alguém repetir; quando o último do grupo participa, começa novo ciclo. O seletor mostra primeiro quem ainda não participou no ciclo, a data da última vez e quantas vezes atuou naquele culto. Para isso existe o índice plano `participacoes` (campo `funcaoData = "funcao|data"`, um único filtro de intervalo, últimos 2 anos), regravado a cada salvamento — não se varrem as agendas. Aviso de pessoa repetida na mesma semana é só um aviso (também no seletor), não bloqueia. Pessoas de fora do cadastro podem ser digitadas livremente (com telefone opcional) e não entram no rodízio.

**Duplicar e modelos.** Duplicar um dia ou uma semana (com ou sem as pessoas), copiar da semana anterior e aplicar a semana modelo. Agenda "publicada" fica travada até ser reaberta.

**Lembretes e mensagens (WhatsApp, fase 1).** O app é estático (sem servidor), então **não envia WhatsApp sozinho**: cada mensagem tem data/hora de envio e, quando chega a hora, aparece na Central de mensagens e no Painel; um toque abre o WhatsApp com número e texto prontos, e a pessoa só toca em enviar. Tipos: escala, lembrete no dia do culto (ao dirigente vai também a equipe do culto, sem o porteiro), e aviso de troca de escala (para quem saiu e quem entrou, criado ao salvar quando alguém que já havia sido avisado é trocado). Os textos-modelo são editáveis (`configAgenda/modelos`). Há também download de calendário .ics (mensagens pendentes e lembretes) para o celular alarmar mesmo com o app fechado. A fila usa o campo `fila` ("p|data" pendente, "e|carimbo" enviada) para paginar com um único filtro de intervalo. Envio 100% automático exigiria serviço pago e servidor (fase 2, só com aprovação de custo); os dados já estão prontos para isso.

Atualização: index.html, app.js, agendas.js, agenda-pdf.js, sw.js, firestore.rules e README.md (cache `softplus-cache-v19`). Os lançamentos, relatórios e o financeiro não mudaram.

## Agendas: complementos posteriores (versão 16, ajustes)
Depois da primeira entrega do módulo foram acrescentados: exportação da programação em JPG (para compartilhar no WhatsApp; usa o pdf.js carregado sob demanda, só quando o botão é tocado), tamanho da marca d'água (pequena, média, grande ou página inteira) e tamanho da logo do topo (pequena a extra), ambos em Dados da Igreja. Também foram corrigidos o cabeçalho da tabela, que sobrepunha a data, e as linhas com função personalizada, cujo texto cruzava as colunas.

## Criar e excluir igrejas (versão 17, revisada na 20)
**Excluir.** Em Dados da Igreja, administradores veem o cartão "Excluir esta igreja". A exclusão é bloqueada se existir qualquer lançamento, geral ou de campanha (checado ao abrir e de novo ao confirmar), e exige digitar o nome da igreja. O Firestore não apaga subcoleções junto com o documento pai, então o app apaga antes, em lotes de 400, fiéis, categorias, grupos, cargos, contas, competências, campanhas, agendas, cultos padrão, participações, lembretes, mensagens, convites e vínculos dos demais usuários; só no fim apaga a igreja. Se parar no meio, basta tentar de novo.

**Brecha fechada (versão 17).** A regra antiga de `usuarios` e `membrosIndice` aceitava a criação do próprio vínculo sempre que ele ainda não existisse, o que deixaria qualquer pessoa logada se declarar admin de uma igreja alheia. Agora o vínculo só nasce pelas mãos de um admin/master (ou por convite antigo).

## Convites resgatados sem precisar sair do app (versão 18)
Quando o administrador cadastra alguém que já tem conta no app, o sistema registra um convite pendente (não dá para criar a conta de novo com o mesmo e-mail). Esse convite só era resgatado no login, e como o app instalado mantém a sessão aberta por semanas, a igreja nova podia nunca aparecer para a pessoa. Agora o resgate também roda ao voltar para o app (no máximo a cada 30 segundos) e pelo link "Atualizar acessos (convites)" abaixo do seletor de igreja, e avisa em qual igreja o acesso foi liberado. Também foi corrigido o laço de resgate: um convite com problema não impede mais que os outros sejam resgatados.

## Correção do resgate de convites (versão 19)
O resgate de convite nunca funcionava para quem já tinha conta: para saber se a pessoa já era membro, o app lia `igrejas/{id}/usuarios/{uid}`, mas a regra só permite essa leitura a quem já é membro. Para um convidado a leitura dava permission-denied, o erro era engolido pelo catch e o convite ficava pendente para sempre. Agora "negado" é tratado como "ainda não é membro". Além disso, a regra de `convites` passou a permitir que o próprio convidado apague o seu convite (antes só o admin podia, e o convite ficava na lista de pendentes mesmo depois de resgatado), e o índice do convite é apagado primeiro. Requer publicar o `firestore.rules`.

## Modo master e acesso direto de usuários (versão 20)
**Quem cria igreja.** Só o master. Administradores comuns administram apenas a sua igreja (usuários, dados, exclusão) e não veem as demais.

**Como o master funciona sem servidor.** A senha fica em um documento `config/master` (campo `senha`) criado à mão no console do Firebase; nenhum cliente lê nem grava ali. Ao digitar a senha em "🔑 Modo master" (barra lateral), o app grava `masters/{uid}`, e a **regra do Firestore** só aceita a gravação se a senha bater com `config/master`. A função `isMaster()` das regras reconfere a senha a cada acesso, então trocar `config/master.senha` no console derruba todos os masters na hora (o app limpa o documento velho no próximo login). Com o modo ligado, o master vê todas as igrejas no seletor, administra os usuários de qualquer uma e é o único que cria igrejas. O master não vira usuário das igrejas que cria: depois de criar, cadastra o administrador dela em Usuários.

**Limitações conhecidas.** (1) A senha fica em texto no Firestore, visível apenas a quem tem acesso ao console. (2) Não há limite de tentativas: use uma frase longa, não uma senha curta. (3) Quem conhece a senha tem poder total sobre todas as igrejas.

**Acesso direto, sem convites.** Ao cadastrar um usuário cujo e-mail já tem conta, o admin não cria mais convite: o app consulta `usuariosPorEmail/{email}` (gravado pelo próprio usuário a cada login, com o uid dele) e grava o vínculo direto, com o papel e as abas escolhidos. Mudar papel ou abas depois vale na hora, para cima ou para baixo. Se o e-mail tem conta mas a pessoa nunca entrou na versão 20, o índice não existe: o app pede que ela entre uma vez e o admin cadastra de novo. Convites antigos ainda pendentes continuam sendo resgatados (código mantido só por compatibilidade).

## Novo visual dos relatórios em PDF (versão 21)

Todos os PDFs do app (mensal, CAEB, fluxo anual, extrato do fiel, extrato da conta e campanha) passaram a ser desenhados por um único módulo, `relatorios-pdf.js`. O `app.js` apenas junta os dados da tela e chama a função do relatório; o desenho (cabeçalho, faixas, tabelas, assinaturas, numeração) não é mais repetido em cada handler. A agenda semanal não foi alterada.

O visual segue a ideia de Visual Law: cada relatório abre com um resumo (cartões e barras proporcionais) antes das tabelas, usa cor com significado (verde = entrada, rosé = saída, azul-ardósia = saldo) em tons suaves, linguagem direta e cabeçalhos de tabela centralizados. A caixa de frase explicativa do gráfico foi retirada a pedido.

Quebra de página: se o relatório não couber em uma folha, ele continua na seguinte de forma contínua. O cabeçalho da igreja é redesenhado e os cabeçalhos das tabelas se repetem em cada folha, com "Página X de N" quando há mais de uma. As assinaturas aparecem uma única vez, no final. No CAEB, se a apuração não couber na primeira folha, ela vai inteira para a seguinte junto com as assinaturas (deixando espaço em branco na primeira, de propósito, para não separar a conta da assinatura).

Detalhe técnico que já causou erro: no autoTable, `data.pageNumber` dentro de `didDrawPage` é relativo à tabela, não ao documento; por isso o código usa `pdf.getCurrentPageInfo().pageNumber` para decidir quando redesenhar o cabeçalho.

Ajuste posterior (versão 21): o balanço final e a apuração da CAEB seguem o fluxo contínuo, sem empurrar o bloco inteiro para a página seguinte (só o título com suas 3 primeiras linhas é mantido junto). A apuração da CAEB mostra apenas seis linhas: receitas computáveis, despesas computáveis, resultado do mês, valor a ser coberto, contribuição à CAEB e valor líquido. As linhas de conta bancária no balanço do mensal só aparecem quando a igreja tem conta cadastrada.

## Menu agrupado e relatório do mês no Painel (versão 22)

O menu lateral passou a ter títulos de grupo discretos: Início (Painel); Movimento financeiro (Lançamentos, Competências, Financeiro, Campanhas); Igreja (Fiéis, Agendas semanais); Relatórios; Cadastros e ajustes (Categorias e Grupos, Dados da Igreja, Importar dados); Administração (Usuários, Nova Igreja, Atualizar acessos e Modo master). Os botões "Atualizar acessos" e "Modo master" saíram de baixo do seletor de igreja e foram para o fim do menu. Como "Atualizar acessos" também serve a quem ainda aguarda acesso, o grupo Administração continua visível para todos; os itens restritos (Usuários, Importar) seguem escondidos por permissão. `atualizarGruposMenu()` esconde sozinha o título de qualquer grupo cujos itens estejam todos ocultos, e ela roda depois de aplicadas todas as permissões. O menu agora tem rolagem própria também no computador.

O Painel ganhou o cartão "Relatório do mês", que usa o mês e o ano já escolhidos no topo e reaproveita as mesmas funções da aba Relatórios (`gerarPdfMensal` e `gerarPdfCaebMes`), então o PDF sai idêntico. O botão do PDF CAEB só aparece em igrejas Caebeiras. "Ver todos os relatórios" leva à aba Relatórios já com o mesmo mês e ano.

## Aviso de lembretes na agenda semanal (versão 23)

A tela da semana, em Agendas semanais, ganhou no topo a faixa "🔔 Lembretes — não esqueça". Ela lista os lembretes do calendário (aba Lembretes) que caem dentro da semana exibida, com o dia da semana e a data, e, quando a semana contém o dia de hoje, também os que já entraram na janela de "avisar X dias antes" mesmo caindo depois (ex.: "em 2 dias"). Lembretes anuais valem para qualquer ano. Quem pode editar vê o botão "+ Agenda pastoral" para levar o lembrete direto para a Agenda Pastoral da semana, sem duplicar.

Decisões: é apenas um aviso na tela, não faz parte do PDF nem da imagem da agenda e não grava nada na semana; a leitura dos lembretes é feita dentro de try/catch para que uma falha de rede ou permissão não impeça a agenda de abrir. Os lembretes continuam sendo cadastrados na aba Lembretes, com a antecedência em dias que o próprio lembrete define.

## Agenda semanal: ordem manual, linha sem horário e aviso em duas linhas (versão 24)

Por padrão as atividades de um dia continuam ordenadas pelo horário. Agora cada atividade tem setas ▲▼ para mudar a posição à mão, independente do horário. Ao mexer nas setas o dia recebe `manual: true` e a ordem do array passa a valer (tela, PDF e imagem); o botão "Ordenar por horário", que aparece no cabeçalho do dia nessa situação, desliga a flag e volta à ordenação automática. Ao duplicar um dia/semana por substituição, a ordem manual vai junto; ao acrescentar a um dia que já tinha atividades, vale a ordem do destino.

Cada atividade ganhou a caixa "sem horário" (`semHorario`). Marcada, o horário é limpo (para não influenciar ordenação, mensagens e calendário) e, no PDF, a célula do horário some e a atividade ocupa também esse espaço, deixando a linha inteira sem a coluna. `aplicarCulto` não devolve um horário a uma linha marcada assim.

O "Aviso (linha inteira)" agora aceita uma segunda linha: o texto principal sai em preto e negrito e a observação sai logo abaixo, em laranja, itálico e sublinhada, ambos centralizados na linha inteira.

## Correção do saldo anterior da CAEB (versão 25)

O saldo anterior da CAEB somava toda receita, inclusive as que não entram no relatório da CAEB e também não são repasse (por exemplo, "Outras Receitas" e a devolução/doação de prebenda lançada como receita para corrigir o caixa da igreja). Esse dinheiro ficava como sobra acumulada e, no mês seguinte, anulava o déficit a cobrir: em novembro/2026 de Riacho da Cruz o saldo anterior saiu como R$ 1.832,00 (R$ 161,00 + R$ 1.671,00) em vez de zero, e o relatório mostrava "sem necessidade de cobertura".

Agora o saldo conta apenas: as receitas que entram no relatório da CAEB, o repasse da CAEB e as despesas com papel CAEB. O repasse é o tipo escolhido em Dados da Igreja ("Tipo de receita do repasse da CAEB"); sem escolha, vale o único tipo fora do relatório. Quando há vários tipos fora do relatório e nenhum foi escolhido, o comportamento antigo é mantido e a tela mostra um aviso pedindo a escolha. A linha "Repasse da CAEB já lançado" também passou a mostrar só o tipo de repasse. Não há migração de dados: o saldo é recalculado a cada abertura do relatório.

## Modo simples e Modo completo (versão 26)

Cada pessoa escolhe como quer ver o sistema, em "Modo de visualização" (no pé do menu; no Modo simples, em "Mais"). O **Modo completo** são as telas de sempre. O **Modo simples** (`modo-simples.js` e `modo-simples.css`) tem cinco itens (Início, Registros, Fechar o mês, Pessoas e Mais), pergunta uma coisa por vez e usa palavras do dia a dia. Os dados são os mesmos: o módulo recebe do `app.js` as funções de lançamento, saldo, CAEB, PDF e competência e não tem conta própria. Todos começam no Modo completo.

- **Tutorial**: nas 3 primeiras entradas aparece um aviso que mostra onde fica a opção, com "Não mostrar mais". Quem troca para o Modo simples não o vê de novo.
- **Onde fica guardado**: em `perfis/{uid}` (`modoVisual`, `letrasMaiores`, `tutorialModo`, `simplesMeses`). A regra do Firestore já permite que cada um grave só o próprio perfil, então `firestore.rules` não mudou.
- **"A igreja tem hoje"**: com contas cadastradas, é a soma real das contas até hoje (igual ao extrato); sem contas, é o "Saldo atual" do Painel.
- **Contas de todo mês**: tipos de despesa lançados nos dois meses anteriores e ainda não lançados neste. Não há cadastro novo.
- **Conferir com o banco**: compara o saldo digitado com o do sistema. Vale enquanto o saldo não mudar e não marca lançamentos como conciliados (isso continua em Financeiro, Conciliação).
- **Desfazer**: cada registro, correção ou exclusão no Modo simples pode ser desfeito logo em seguida.

Na mesma versão: quem não tem acesso à aba Competências ficava com o sistema travado ao abrir a igreja (a regra negava a leitura e o erro parava o carregamento), corrigido; a biblioteca de planilhas passou de 0.18.5 (com falha conhecida) para 0.20.3, guardada em `vendor/`; as abas de Categorias e Grupos não alargam mais a tela no celular.

## Agenda semanal mais simples (versão 27)

A tela da semana foi redesenhada para leitura: cada dia mostra só o que tem, e a edição abre numa janela. Os dados gravados, o PDF, a imagem e as mensagens não mudaram.

- **Dia**: "+" abre a lista de cultos padrão (os daquele dia primeiro); um toque traz nome, horário e funções. "⋮" copia o dia, ordena por horário ou limpa. Tocar no nome da atividade edita (tipo, horário, "sem horário", funções, observação, ordem); tocar numa função escolhe a pessoa.
- **Sugerir pelo rodízio**: preenche só as funções vazias, de hoje em diante, com quem está na vez e ainda não foi escalado naquela semana (`sugerirEscala`, mesma ordem da escolha manual, `rodizioPara`). Nada é gravado antes de "Salvar semana" e há "Desfazer".
- **Compartilhar** reúne imagem, PDF e mensagens de aviso; **Opções** reúne cultos de sempre (semana modelo), cópias e publicar/reabrir.
- A barra "Mudanças não salvas" só aparece quando há algo a salvar. Trocar de aba ou de tela não perde mais as mudanças; trocar de semana continua perguntando, e fechar a página avisa.

## Demais telas no estilo do Modo simples (versão 28)

As telas do Modo completo (as mesmas que o Modo simples abre em "Mais") ganharam o mesmo visual. Nenhum cálculo, PDF, planilha ou regra do banco mudou.

- **Base comum no `index.html`**: fonte única Inter, letras em `rem` (as "Letras maiores" passam a valer aqui também), botões e campos com 44 px, `.bloco` (abre e fecha), `.fin-resumo` (totais).
- **Tabelas no celular** viram cartões por CSS, sem rolagem de lado: `.p` principal, `.v` valor, `.s` secundário (rótulo em `data-r`), `.a` ações, `.m` marcação.
- **"⋮"** (`maisAcoes` e `[data-mais]` no `app.js`): os botões menos usados continuam na página, escondidos, e o menu só os aciona. Usa o `abrirMenu` da agenda.
- **Painel**: uma faixa com o saldo e a conta que leva a ele, no lugar de seis cartões.
- **Mês e ano** com um par de setas só.
- **Relatórios** em abas (Do mês, CAEB, Do ano, Por pessoa); só a aba aberta consulta o banco.
- **Competências**: os 12 meses do ano com "Fechar" ou "Reabrir" em cada um.
- **Dados da Igreja** em blocos que abrem e fecham.

Corrigido: abrir uma aba do Financeiro deixava Categorias e Grupos vazia até recarregar (os botões das duas telas respondiam ao mesmo clique); e "Ver todos os relatórios" não levava o mês do Painel na primeira vez.

## Agenda em grade e folha igual à impressão (versão 29)

- **Semana em grade**: uma linha por dia (programação, escalados e quantos faltam) e a última com porteiros e agenda pastoral. Botões: "Adicionar" no dia vazio, "Editar" (ou "Ver", para quem só consulta ou com a semana publicada) e "⋮".
- **Folha** (`desenharFolha` no `agendas.js`): as mesmas células, cores e ordem do PDF, com os campos dentro delas. Abre um dia por vez, com setas, ou a semana inteira em "Ver a folha". No celular, as funções descem para baixo do nome do culto.
- O "⋮" da atividade guarda o que não aparece no papel: tipo, culto padrão, sem horário, funções, ordem e remover.
- Mudou o PDF (`agenda-pdf.js`), conferir a folha. Banco e PDF não mudaram.

**Versão 30**: os botões "Entrou dinheiro", "Saiu dinheiro" e "Registrar um culto" do Início aparecem também em Entradas e saídas (`botoesRegistrar` no `modo-simples.js`).

## Mais rápido (versão 31)

Nenhum cálculo mudou; mudou o caminho até os dados. Medido com 4.165 lançamentos numa conexão de 10 Mb/s: abrir com o saldo completo leva cerca de 2 s (antes 7,8 s) e trocar de mês no Painel, 0,4 s (antes 4,3 s).

- **Saldos somados no servidor** (`somaAntesDe` e `somaConta` no `app.js`): antes, cada tela e cada troca de mês baixavam todo o histórico. Agora volta só o número. Depende dos índices da seção 5. Conta nova que precise do histórico deve usar essas funções, nunca baixar os lançamentos.
- **Uma leitura do mês** serve para somas, lista, filtros e totais (Painel e Lançamentos); a tabela de saldos e o fluxo do ano leem o ano uma vez.
- **Entrada**: perfil, convites, igrejas e cadastros são pedidos juntos ("..." enquanto os números não chegam).
- **PDF e planilha** (`usarPdf`, `usarPlanilha`): as bibliotecas só são baixadas quando alguém usa.
- **`sw.js`**: arquivo com `?v=` sai do aparelho sem consultar a internet. **Mudou o arquivo, troque o `?v=`**, senão quem já usa continua com o antigo.
- **Menu do Modo completo** com as cores do Modo simples (tokens `--menu*` no `index.html`, usados pelos dois).

Corrigido: um aviso podia sumir antes da hora por causa do aviso anterior.

## Relatórios em PDF no propósito do Modo simples (versão 32)

Os seis PDFs do `relatorios-pdf.js` (mês, CAEB, ano, contribuições do fiel, extrato da conta e campanha) foram redesenhados. Nenhum cálculo mudou.

- **Resposta primeiro:** o quadro do topo, em azul bem claro, mostra quanto ficou e a conta (saldo anterior, entradas, saídas, saldo final). Mês e CAEB têm também "Entradas por categoria" e "Saídas por categoria". Termos formais, a pedido.
- **Cores por parte** (`TONS`): verde nas entradas, vermelho nas saídas, azul no restante; só no título, no cabeçalho e no somatório; as linhas ficam brancas, a pedido.
- **Letra maior** (8,5 pontos nas relações, antes 6,5), sem grade, com o total no título de cada relação. Nomes em duas colunas, folha a folha.
- **CAEB:** a apuração agora mostra o saldo anterior, que já entrava no cálculo mas não aparecia. Apuração e assinaturas ficam na mesma folha.
- **Ano:** meses depois do último registro ficam em branco e não entram na média.
- **Contas:** os saldos reais saem em "Saldo das contas no fim do mês"; a explicação só aparece quando o total difere do saldo do relatório.
- Quem chama passa `titulo` e `periodo` separados. Assinatura nunca sai sozinha numa folha: o resultado vai junto.
- **Dois modelos:** em Relatórios, no extrato, na campanha e no relatório do Modo simples a pessoa escolhe "Modelo atual" ou "Modelo antigo" (`relatorios-pdf-antigo.js`, baixado só quando usado). A escolha fica em `perfis.modeloPdf` e vale para todos os PDFs dela. Mudou os dados passados a um relatório: conferir os dois modelos.

## Escolher o mês e saldo do mês (versão 33)

- **Início do Modo simples:** setas e lista para escolher o mês (`seletorMes`, a mesma peça em Entradas e saídas, Fechar o mês e Relatório do mês). No mês passado o quadro azul mostra quanto a igreja tinha no fim dele (`saldoDoMes`, mesma soma do extrato), os botões de registrar dão lugar a "Voltar para o mês atual" (eles registram com a data de hoje) e "Ver todos" abre o mesmo mês. Mês anterior ao saldo inicial das contas mostra só entradas, saídas e a diferença.
- **Lançamentos:** "Saldo do mês" (entradas menos saídas) no Modo simples, sempre do mês inteiro, com a soma da lista filtrada logo abaixo. No Modo completo o campo "Resultado" passou a se chamar "Saldo do mês" ("Saldo do filtro" quando há filtro).

## Pular etapas do fechamento e novos nomes (versão 34)

- **Fechar o mês (Modo simples):** toda etapa pendente (contas, CAEB, banco e relatório) tem "Pular esta etapa" e, depois, "Fazer agora". A lista fica em `simplesMeses[...].pulados`; antes de fechar, a tela mostra o que foi pulado.
- Os botões "Entrou dinheiro" e "Saiu dinheiro" passaram a se chamar "Registrar receita" e "Registrar despesa", a pedido.
