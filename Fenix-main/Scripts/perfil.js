import { supabase } from './supabase-auth.js';

const profileName = document.getElementById('profile-name');
const headerName = document.getElementById('header-user-name');
const profilePhoto = document.getElementById('profile-photo');
const profileHeight = document.getElementById('profile-height');
const profileWeight = document.getElementById('profile-weight');
const profileImc = document.getElementById('profile-imc');
const profilePlan = document.getElementById('profile-plan');
const adminDashboardLink = document.getElementById('admin-dashboard-link');
const routineList = document.getElementById('profile-routine-list');
const trainingPreferences = document.getElementById('profile-training-preferences');

const objetivos = {
  1: 'Emagrecer',
  2: 'Ganhar massa muscular',
  3: 'Condicionamento físico',
  4: 'Manter a saúde',
  5: 'Aumentar força'
};

const experiencias = {
  0: 'Nunca treinou',
  1: 'Poucas vezes',
  2: 'Regularmente'
};

const tempos = {
  1: '5 a 10 minutos',
  2: '10 a 20 minutos',
  3: '40 a 60 minutos'
};

const frequencias = {
  1: '1 a 3 vezes por semana',
  2: '3 a 5 vezes por semana',
  3: '5 a 7 vezes por semana'
};

function encontrarValor(dados, chaves) {
  if (!dados) return null;
  for (const chave of chaves) {
    if (dados[chave] !== undefined && dados[chave] !== null && dados[chave] !== '') {
      return dados[chave];
    }
  }
  return null;
}

function numeroValido(valor) {
  if (valor === null || valor === undefined || valor === '') return null;
  const numero = Number(valor);
  return Number.isFinite(numero) ? numero : null;
}

function calcularImc(alturaCm, pesoKg) {
  const altura = Number(alturaCm) / 100;
  const peso = Number(pesoKg);
  if (!altura || !peso) return null;
  return (peso / (altura * altura)).toFixed(1).replace('.', ',');
}

function formatarPreferencia(mapa, valor) {
  if (valor === null || valor === undefined || valor === '') return 'Não informado';
  return mapa[valor] || 'Não informado';
}

function exibirMensagemPreferencias(mensagem) {
  const texto = document.createElement('p');
  texto.textContent = mensagem;
  trainingPreferences.replaceChildren(texto);
}

function exibirPreferencias(preferencias) {
  if (!preferencias) {
    exibirMensagemPreferencias('Nenhuma preferência de treino foi encontrada.');
    return;
  }

  const itens = [
    ['Objetivo', formatarPreferencia(objetivos, preferencias.objetivo)],
    ['Experiência', formatarPreferencia(experiencias, preferencias.experiencia)],
    ['Tempo disponível', formatarPreferencia(tempos, preferencias.tempo)],
    ['Frequência', formatarPreferencia(frequencias, preferencias.frequencia)]
  ];
  const fragmento = document.createDocumentFragment();

  for (const [titulo, valor] of itens) {
    const card = document.createElement('article');
    card.className = 'profile-routine-card';

    const label = document.createElement('span');
    label.textContent = titulo;
    const conteudo = document.createElement('strong');
    conteudo.textContent = valor;

    card.append(label, conteudo);
    fragmento.append(card);
  }

  trainingPreferences.replaceChildren(fragmento);
}

function exibirRotina() {
  const rotina = [
    ['Segunda-feira', 'Costas + Bíceps'],
    ['Quarta-feira', 'Peito + Tríceps + Abdômen'],
    ['Sexta-feira', 'Pernas + Glúteo + Abdômen']
  ];
  const fragmento = document.createDocumentFragment();

  for (const [dia, treino] of rotina) {
    const card = document.createElement('article');
    card.className = 'profile-routine-card';
    const diaLabel = document.createElement('span');
    diaLabel.textContent = dia;
    const treinoLabel = document.createElement('strong');
    treinoLabel.textContent = treino;
    card.append(diaLabel, treinoLabel);
    fragmento.append(card);
  }

  routineList.replaceChildren(fragmento);
}

async function carregarPerfil() {
  try {
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError) throw authError;

    if (!user) {
      profileName.textContent = 'Usuário';
      headerName.textContent = 'usuário';
      exibirMensagemPreferencias('Entre na sua conta para ver suas preferências de treino.');
      return;
    }

    const { data: cliente, error: clienteError } = await supabase
      .from('clientes')
      .select('*')
      .eq('auth_user_id', user.id)
      .maybeSingle();
    if (clienteError) throw clienteError;

    if (cliente?.role === 'adm') adminDashboardLink.hidden = false;

    const nome = encontrarValor(cliente, ['nome', 'name']) || user.user_metadata?.nome || user.user_metadata?.name || user.email?.split('@')[0] || 'Usuário';
    profileName.textContent = nome;
    headerName.textContent = nome;

    const foto = encontrarValor(cliente, ['foto_perfil', 'foto', 'avatar_url', 'photo_url']) || user.user_metadata?.avatar_url || user.user_metadata?.foto;
    if (foto) profilePhoto.src = foto;

    let preferencias = null;
    if (cliente?.id) {
      const { data, error: preferenciasError } = await supabase
        .from('preferencias_treino')
        .select('altura, peso, objetivo, experiencia, tempo, frequencia')
        .eq('client_id', cliente.id)
        .maybeSingle();
      if (preferenciasError) throw preferenciasError;
      preferencias = data;
    }

    const alturaPreferencias = numeroValido(preferencias?.altura);
    const alturaCliente = numeroValido(encontrarValor(cliente, ['altura', 'height', 'altura_cm']) || user.user_metadata?.altura);
    const alturaArmazenada = numeroValido(sessionStorage.getItem('fenixAltura'));
    const altura = alturaPreferencias !== null
      ? alturaPreferencias * 100
      : alturaCliente ?? alturaArmazenada;

    const pesoPreferencias = numeroValido(preferencias?.peso);
    const pesoCliente = numeroValido(encontrarValor(cliente, ['peso', 'weight', 'peso_kg']) || user.user_metadata?.peso);
    const pesoArmazenado = numeroValido(sessionStorage.getItem('fenixPeso'));
    const peso = pesoPreferencias ?? pesoCliente ?? pesoArmazenado;

    if (altura !== null) profileHeight.textContent = `${altura.toLocaleString('pt-BR')} cm`;
    if (peso !== null) profileWeight.textContent = `${peso.toLocaleString('pt-BR')} kg`;

    const imc = calcularImc(altura, peso);
    if (imc) profileImc.textContent = imc;

    const planoSelecionado = sessionStorage.getItem('fenixPlanoSelecionado') || encontrarValor(cliente, ['plano', 'nivel']);
    const plano = !planoSelecionado || planoSelecionado.toLowerCase() === 'bronze' ? 'Treino Básico' : planoSelecionado;
    profilePlan.textContent = plano;

    exibirPreferencias(preferencias);
    exibirRotina();

    if (!cliente?.id) {
      exibirMensagemPreferencias('Não foi possível localizar o perfil do cliente para carregar as preferências.');
    }
  } catch (error) {
    console.error('Erro ao carregar perfil:', error);
    exibirMensagemPreferencias('Não foi possível carregar suas preferências de treino. Tente novamente mais tarde.');
  }
}

carregarPerfil();
