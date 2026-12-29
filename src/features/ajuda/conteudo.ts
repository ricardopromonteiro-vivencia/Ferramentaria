import type { Papel } from '../../app/navegacao'

export type TopicoAjuda = {
  id: string
  titulo: string
  /** Quem vê este tópico. Omitido: todos. */
  papeis?: Papel[]
  /** Ecrã onde a funcionalidade está, para ligação direta. */
  rota?: string
  /** Parágrafos curtos. */
  texto: string[]
  /** Passos numerados, se for um procedimento. */
  passos?: string[]
}

export type SeccaoAjuda = {
  id: string
  titulo: string
  topicos: TopicoAjuda[]
}

const GESTAO: Papel[] = ['responsavel', 'administrador']
const ADMIN: Papel[] = ['administrador']

export const SECCOES_AJUDA: SeccaoAjuda[] = [
  {
    id: 'comecar',
    titulo: 'Começar',
    topicos: [
      {
        id: 'papeis',
        titulo: 'Os três papéis',
        texto: [
          'Utilizador: consulta as ferramentas, levanta-as, devolve-as e faz reservas.',
          'Responsável: tudo o que o utilizador faz, mais a gestão das ferramentas, a manutenção, a auditoria, o dashboard e as exportações.',
          'Administrador: tudo o que o responsável faz, mais a gestão de contas e papéis.',
          'As contas são criadas pelo administrador e entram sempre como utilizador. O administrador altera o papel quando for preciso.',
        ],
      },
      {
        id: 'instalar',
        titulo: 'Instalar no telemóvel',
        texto: [
          'No Android, abra o menu do Chrome e escolha "Instalar aplicação". No iPhone, use o Safari, toque em Partilhar e escolha "Adicionar ao ecrã principal".',
          'A aplicação precisa de ligação à internet. Sem rede aparece um aviso no topo do ecrã.',
        ],
      },
      {
        id: 'conta',
        titulo: 'O meu perfil e a palavra-passe',
        rota: '/perfil',
        texto: [
          'Em "O meu perfil" pode ver os seus dados, alterar a palavra-passe e ativar os avisos neste dispositivo.',
          'Se se esquecer da palavra-passe, use "Esqueceu-se da palavra-passe?" no ecrã de entrada. Recebe um email com a ligação para escolher uma nova.',
        ],
      },
    ],
  },
  {
    id: 'ferramentas',
    titulo: 'Encontrar ferramentas',
    topicos: [
      {
        id: 'lista',
        titulo: 'Ver e pesquisar ferramentas',
        rota: '/ferramentas',
        texto: [
          'A lista mostra o estado de cada ferramenta (disponível, em uso ou indisponível) e onde está: na ferramentaria, com o local físico, ou na posse de alguém.',
          'Pesquise por nome, código, local ou pessoa e filtre por categoria, estado e localização. Toque numa ferramenta para abrir a ficha.',
        ],
      },
      {
        id: 'ficha',
        titulo: 'A ficha da ferramenta',
        texto: [
          'A ficha reúne os dados, as fotografias, o histórico de utilização, a manutenção, o histórico de estado e as reservas, em separadores.',
        ],
      },
      {
        id: 'ler',
        titulo: 'Ler um código (QR, código de barras ou NFC)',
        rota: '/ler',
        texto: [
          'Aponte a câmara ao código da etiqueta, aproxime o telemóvel da tag NFC ou escreva o código à mão. A aplicação abre a ferramenta e propõe a ação certa.',
          'A câmara só funciona se der permissão ao navegador. O NFC só existe em alguns telemóveis Android.',
        ],
      },
    ],
  },
  {
    id: 'utilizacao',
    titulo: 'Levantar e devolver',
    topicos: [
      {
        id: 'levantar',
        titulo: 'Levantar uma ferramenta',
        passos: [
          'Abra a ferramenta, ou leia o código dela.',
          'Toque em "Levantar".',
          'Indique quando prevê devolvê-la, ou escolha "indeterminada" se não sabe.',
          'Escolha o estado em que o equipamento se encontra (obrigatório). Se for diferente do último registado, o estado da ferramenta é atualizado e fica no histórico.',
          'Confirme. A ferramenta passa a estar na sua posse.',
        ],
        texto: ['Uma ferramenta indisponível (em reparação, abatida, perdida ou incompleta) não pode ser levantada.'],
      },
      {
        id: 'transferir-direto',
        titulo: 'Levantar uma ferramenta que está com um colega',
        texto: [
          'Se a ferramenta está com outra pessoa e precisa dela, levante-a normalmente. A posse passa para si diretamente, sem passar pela ferramentaria, e fica registada no histórico.',
        ],
      },
      {
        id: 'devolver',
        titulo: 'Devolver',
        rota: '/minhas',
        texto: [
          'Em "As minhas ferramentas" vê tudo o que tem consigo e a previsão de devolução. Toque em "Devolver" e, se quiser, deixe uma nota sobre o estado em que ficou.',
        ],
      },
      {
        id: 'pessoais',
        titulo: 'Ferramentas pessoais',
        rota: '/minhas',
        texto: [
          'Algumas ferramentas pertencem a uma pessoa e não à ferramentaria. Se tem alguma, aparece em "As minhas ferramentas", no bloco "Ferramentas pessoais", com as datas de vencimento de manutenções, calibrações e licenças.',
          'Só você e a gestão as veem. Não se levantam nem se reservam. A gestão regista as manutenções e recebe os avisos de vencimento, e você recebe-os também.',
        ],
      },
      {
        id: 'atribuir',
        titulo: 'Atribuir ou transferir para outra pessoa',
        papeis: GESTAO,
        texto: [
          'Numa ferramenta disponível, "Atribuir a utilizador" entrega-a a quem indicar. Numa ferramenta em uso, "Transferir" muda a posse para outra pessoa. Em ambos os casos tem de indicar o estado em que o equipamento se encontra. Também pode devolver ferramentas em nome de quem as tem.',
        ],
      },
      {
        id: 'reservas',
        titulo: 'Reservas',
        rota: '/reservas',
        texto: [
          'Uma reserva avisa os colegas de que pretende usar uma ferramenta num dado período. É apenas informativa: não bloqueia ninguém.',
          'Pode cancelar as suas reservas quando quiser.',
        ],
      },
    ],
  },
  {
    id: 'avisos',
    titulo: 'Avisos',
    topicos: [
      {
        id: 'notificacoes',
        titulo: 'Notificações',
        rota: '/notificacoes',
        texto: [
          'Os avisos aparecem aqui e, se os ativar em "O meu perfil", também como notificações do telemóvel ou do computador.',
          'No iPhone, as notificações só funcionam com a aplicação instalada no ecrã principal.',
        ],
      },
    ],
  },
  {
    id: 'gestao',
    titulo: 'Gestão das ferramentas',
    topicos: [
      {
        id: 'criar',
        titulo: 'Criar e editar ferramentas',
        papeis: GESTAO,
        rota: '/ferramentas/nova',
        texto: [
          'Em "Nova ferramenta" indique o nome, a categoria, o código interno, o local físico e o estado de conservação. O peso, o ID de rastreamento e as observações são opcionais.',
          'Se uma ferramenta tem histórico, não pode ser apagada: fica arquivada e deixa de aparecer na lista normal. Pode restaurá-la depois.',
        ],
      },
      {
        id: 'categorias',
        titulo: 'Categorias',
        papeis: GESTAO,
        rota: '/ferramentas/categorias',
        texto: ['Crie e renomeie categorias. Uma categoria com ferramentas não pode ser apagada.'],
      },
      {
        id: 'fotos',
        titulo: 'Fotografias e anexos',
        papeis: GESTAO,
        texto: [
          'No separador "Fotos e anexos" da ficha, carregue fotografias, manuais e certificados. As imagens são reduzidas automaticamente para ocuparem pouco espaço.',
          'Escolha qual é a fotografia principal: é a que aparece na lista.',
        ],
      },
      {
        id: 'indisponivel',
        titulo: 'Marcar uma ferramenta como indisponível',
        papeis: GESTAO,
        texto: [
          'Na ficha, escolha o motivo (em reparação, abatida, perdida ou incompleta) e escreva sempre uma nota. Enquanto estiver indisponível, ninguém a pode levantar.',
          'Se a ferramenta estava em uso, a devolução é registada automaticamente. Quando estiver de novo operacional, use "Tornar disponível".',
          'Também pode registar a alteração do estado de conservação (novo, bom, razoável, mau).',
        ],
      },
      {
        id: 'manutencao',
        titulo: 'Manutenção, inspeções e licenças',
        papeis: GESTAO,
        texto: [
          'No separador "Manutenção" registe renovações, reparações, inspeções, calibrações e licenças, com a data, a validade, o responsável e um documento, se existir.',
          'Pode criar alertas com data de vencimento. A aplicação avisa com a antecedência que escolher (por omissão, 30, 15 e 7 dias).',
        ],
      },
      {
        id: 'pessoais-gestao',
        titulo: 'Gerir ferramentas pessoais',
        papeis: GESTAO,
        texto: [
          'Ao criar ou editar uma ferramenta, escolha em "Pertence a" a pessoa que a tem em posse permanente. Também pode devolvê-la à ferramentaria; para isso não pode estar em uso nem ter reservas por terminar.',
          'Na lista de ferramentas, o filtro "Pertence a" mostra as pessoais. Elas ficam fora das contagens do início e do dashboard, mas os vencimentos aparecem em "A vencer e vencidos".',
          'Registe manutenções, calibrações e licenças e crie alertas como nas outras ferramentas. Os avisos de vencimento vão para a gestão e para o dono.',
        ],
      },
      {
        id: 'vencimentos',
        titulo: 'A vencer e vencidos',
        papeis: GESTAO,
        rota: '/vencimentos',
        texto: ['Lista todos os alertas por ordem de urgência. Filtre por tipo e por prazo para ver o que precisa de atenção.'],
      },
      {
        id: 'etiquetas',
        titulo: 'Etiquetas com QR',
        papeis: GESTAO,
        rota: '/etiquetas',
        texto: [
          'Escolha as ferramentas e imprima as etiquetas em folha A4 ou em rolo. Cole-as nas ferramentas. Na ficha de cada ferramenta pode também gravar uma tag NFC.',
        ],
      },
    ],
  },
  {
    id: 'analise',
    titulo: 'Análise e relatórios',
    topicos: [
      {
        id: 'dashboard',
        titulo: 'Dashboard',
        papeis: GESTAO,
        rota: '/painel',
        texto: [
          'Mostra as ferramentas mais requisitadas, o tempo médio de utilização, a taxa de ocupação, quem requisita mais e as ferramentas sem uso, para o período que escolher.',
          'Os blocos "Situação atual" (atrasos, indisponíveis, vencimentos) mostram o estado de hoje e não mudam com o período.',
        ],
      },
      {
        id: 'auditoria',
        titulo: 'Auditoria',
        papeis: GESTAO,
        rota: '/auditoria',
        texto: [
          'Regista quem alterou o quê e quando. Não pode ser editada nem apagada. Filtre por datas, entidade, ação, utilizador e ferramenta; toque numa linha para ver o que mudou.',
        ],
      },
      {
        id: 'exportar',
        titulo: 'Exportar para Excel, CSV e PDF',
        papeis: GESTAO,
        rota: '/exportar',
        texto: [
          'A lista de ferramentas e a auditoria têm botões de exportação que respeitam os filtros ativos. Em "Exportar dados" pode obter as utilizações e a manutenção de um período.',
          'A ficha de cada ferramenta tem um PDF com todo o histórico, e o dashboard tem um relatório em PDF.',
          'O CSV abre diretamente no Excel em português.',
        ],
      },
    ],
  },
  {
    id: 'administracao',
    titulo: 'Administração',
    topicos: [
      {
        id: 'utilizadores',
        titulo: 'Gerir utilizadores',
        papeis: ADMIN,
        rota: '/utilizadores',
        texto: [
          'Para criar uma conta, toque em "Criar utilizador", indique o nome e o email e toque em "Criar". Depois toque em "Enviar email": abre o seu programa de email com a mensagem de boas-vindas e a palavra-passe gerada pela aplicação. A palavra-passe só aparece nesse momento. O utilizador pode alterá-la em "O meu perfil".',
          'Veja todas as contas, altere o papel (utilizador, responsável ou administrador) e desative contas de quem já não deve ter acesso.',
          'Uma conta desativada deixa de poder entrar, mas o histórico dela mantém-se.',
          'Não pode alterar o papel nem desativar a sua própria conta, e tem de existir sempre pelo menos um administrador ativo.',
        ],
      },
    ],
  },
]

/** Os tópicos que o papel pode ver; as secções que ficam vazias desaparecem. */
export function ajudaParaPapel(papel: Papel | undefined, seccoes: SeccaoAjuda[] = SECCOES_AJUDA): SeccaoAjuda[] {
  return seccoes
    .map((s) => ({ ...s, topicos: s.topicos.filter((t) => !t.papeis || (papel !== undefined && t.papeis.includes(papel))) }))
    .filter((s) => s.topicos.length > 0)
}

function normalizar(t: string): string {
  return t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
}

/** Pesquisa no título e no texto dos tópicos. */
export function filtrarAjuda(seccoes: SeccaoAjuda[], termo: string): SeccaoAjuda[] {
  const q = normalizar(termo.trim())
  if (!q) return seccoes
  return seccoes
    .map((s) => ({
      ...s,
      topicos: s.topicos.filter((t) => normalizar([t.titulo, ...t.texto, ...(t.passos ?? [])].join(' ')).includes(q)),
    }))
    .filter((s) => s.topicos.length > 0)
}
