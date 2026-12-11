import { supabase } from './supabase-auth.js';

const $ = (id) => document.getElementById(id);
const roleFilter = $('roleFilter');
const userTableBody = $('userTableBody');
const exerciseList = $('exerciseList');
const workoutList = $('workoutList');
const formNotice = $('formNotice');

let usuarios = [];
let exercicios = [];
let treinos = [];
let treinoExercicios = [];
let editingExercicioId = null;

const regioes = {
  'Braço': 1, 'Peito': 1, 'Costas': 1, 'Ombro': 1,
  'Perna': 2, 'Glúteo': 2, 'Abdômen': 1, 'Cardio': 3
};
const intensidades = {
  'Superior': 2, 'Inferior': 2, 'Cardio': 4,
  'Funcional': 3, 'Emagrecimento': 2
};

function escapar(valor = '') {
  return String(valor).replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);
}

function aviso(mensagem, tipo = 'success') {
  if (!formNotice) return;
  formNotice.textContent = mensagem;
  formNotice.classList.add('visible');
  formNotice.style.color = tipo === 'success' ? '#a6f3d5' : '#ffd779';
}

function avisoTreino(mensagem, tipo = 'warning') {
  const notice = $('trainingNotice');
  notice.textContent = mensagem;
  notice.classList.add('visible');
  notice.style.color = tipo === 'success' ? '#a6f3d5' : '#ffd779';
}

function selecionarModoCadastro(modo) {
  const adicionandoExercicio = modo === 'exercise';
  $('exerciseCreationPanel').hidden = !adicionandoExercicio;
  $('trainingCreationPanel').hidden = adicionandoExercicio;
  $('creationPanelTitle').textContent = adicionandoExercicio ? 'Adicionar exercício' : 'Montar treino';
  $('toggleExerciseMode').classList.toggle('active', adicionandoExercicio);
  $('toggleTrainingMode').classList.toggle('active', !adicionandoExercicio);
  $('toggleExerciseMode').setAttribute('aria-pressed', String(adicionandoExercicio));
  $('toggleTrainingMode').setAttribute('aria-pressed', String(!adicionandoExercicio));
}

$('toggleExerciseMode').addEventListener('click', () => selecionarModoCadastro('exercise'));
$('toggleTrainingMode').addEventListener('click', () => selecionarModoCadastro('training'));

async function protegerPainel() {
  const { data: { session }, error: sessionError } = await supabase.auth.getSession();
  if (sessionError || !session) {
    window.location.replace('Login.html');
    return false;
  }

  const { data: perfil, error } = await supabase
    .from('clientes')
    .select('id, role')
    .eq('auth_user_id', session.user.id)
    .maybeSingle();

  if (error || !perfil || perfil.role !== 'adm') {
    await supabase.auth.signOut();
    window.location.replace('Login.html?acesso=negado');
    return false;
  }

  document.body.classList.remove('admin-loading');
  return true;
}

async function carregarUsuarios() {
  const { data, error } = await supabase.rpc('listar_usuarios_fenix');

  if (error) {
    const fallback = await supabase
      .from('clientes')
      .select('id, auth_user_id, nome, email, role')
      .order('id', { ascending: true });
    if (fallback.error) throw fallback.error;
    usuarios = (fallback.data || []).map((u) => ({
      ...u,
      perfil_id: String(u.id),
      status: 'Ativo'
    }));
  } else {
    usuarios = (data || []).map((u) => ({
      ...u,
      id: u.perfil_id,
      nome: u.nome || '-',
      email: u.email || '-',
      role: u.role || 'user',
      status: u.status || 'Ativo'
    }));
  }

  renderUsuarios();
}

async function carregarExercicios() {
  const { data, error } = await supabase
    .from('exercicios')
    .select('*')
    .order('id', { ascending: false });

  if (error) throw error;
  exercicios = data || [];
  renderExercicios();
  renderTreinos();
}

async function carregarTreinos() {
  const [treinosResult, itensResult] = await Promise.all([
    supabase.from('treinos').select('*').order('id', { ascending: false }),
    supabase.from('treino_exercicios').select('*').order('ordem', { ascending: true })
  ]);

  if (treinosResult.error) throw treinosResult.error;
  if (itensResult.error) throw itensResult.error;
  treinos = treinosResult.data || [];
  treinoExercicios = itensResult.data || [];
  renderTreinos();
}

function renderUsuarios() {
  const filtro = roleFilter.value;
  const lista = filtro === 'all' ? usuarios : usuarios.filter((u) => u.role === filtro);

  userTableBody.innerHTML = lista.length ? lista.map((u) => {
    const temPerfil = u.perfil_id !== null && u.perfil_id !== undefined;
    const classeStatus = u.status === 'Ativo' ? 'adm' : u.status === 'Pendente' ? 'user' : 'danger';
    return `
    <tr>
      <td><div class="user-name">${escapar(u.nome)}</div><div class="user-email">${escapar(u.email)}</div></td>
      <td><span class="badge ${u.role === 'adm' ? 'adm' : 'user'}">${u.role === 'adm' ? 'Admin' : 'User'}</span></td>
      <td><span class="badge ${classeStatus}">${escapar(u.status)}</span></td>
      <td><div class="action-group">
        ${temPerfil ? `<button class="btn btn-secondary" data-action="toggle-role" data-id="${escapar(u.id)}">${u.role === 'adm' ? 'Remover adm' : 'Promover adm'}</button>` : ''}
        ${(u.auth_user_id || temPerfil) ? `<button class="btn btn-danger" data-action="delete-user" data-auth-id="${escapar(u.auth_user_id || '')}" data-profile-id="${temPerfil ? escapar(u.id) : ''}">Excluir conta</button>` : ''}
      </div></td>
    </tr>`;
  }).join('') : '<tr><td colspan="4"><div class="empty-state">Nenhum usuário encontrado.</div></td></tr>';

  $('totalUsers').textContent = usuarios.length;
  $('totalAdmins').textContent = usuarios.filter((u) => u.role === 'adm').length;
  $('totalUsersActive').textContent = usuarios.filter((u) => u.status === 'Ativo').length;
  $('userCountBadge').textContent = `${lista.length} usuários`;
}

function renderExercicios() {
  exerciseList.innerHTML = exercicios.length ? exercicios.map((exercicio) => `
    <article class="workout-card">
      <img class="thumb" src="${escapar(exercicio.exercicioimg || './FIREImgs/Treino grande.png')}" alt="Exercício" />
      <h4>${escapar(exercicio.nomeexercicio || `Exercício #${Number(exercicio.id)}`)}</h4>
      <div class="meta"><span>Região: ${escapar(exercicio.regiao ?? '-')}</span><span>Intensidade: ${escapar(exercicio.intensidade ?? '-')}</span></div>
      <p>${escapar(exercicio.gastocalorico ?? '-')} kcal · ${escapar(exercicio.repeticoes ?? '-')} repetições sugeridas</p>
      <div class="card-actions">
        <button class="btn btn-secondary" data-action="edit-exercise" data-id="${Number(exercicio.id)}">Editar</button>
        <button class="btn btn-neutral" data-action="delete-exercise" data-id="${Number(exercicio.id)}">Excluir</button>
      </div>
    </article>`).join('') : '<div class="empty-state">Nenhum exercício cadastrado.</div>';

  $('totalExercises').textContent = exercicios.length;
  $('exerciseCountBadge').textContent = `${exercicios.length} exercícios`;
}

function renderTreinos() {
  const options = exercicios.map((exercicio) =>
    `<option value="${Number(exercicio.id)}">${escapar(exercicio.nomeexercicio)}</option>`
  ).join('');

  workoutList.innerHTML = treinos.length ? treinos.map((treino) => {
    const itens = treinoExercicios
      .filter((item) => Number(item.treino_id) === Number(treino.id))
      .sort((a, b) => a.ordem - b.ordem);
    const listaItens = itens.length ? `
      <ol class="workout-assignment-list">
        ${itens.map((item) => {
          const exercicio = exercicios.find((entry) => Number(entry.id) === Number(item.exercicio_id));
          return `
            <li class="workout-assignment">
              <span>${escapar(exercicio?.nomeexercicio || 'Exercício indisponível')} — ${item.series} séries × ${item.repeticoes} repetições · descanso ${item.descanso_segundos}s</span>
              <button class="btn btn-neutral" data-action="remove-workout-exercise" data-assignment-id="${Number(item.id)}" aria-label="Remover exercício do treino">Remover</button>
            </li>`;
        }).join('')}
      </ol>` : '<p class="empty-state">Ainda não há exercícios neste treino.</p>';

    return `
      <article class="workout-card workout-folder-card">
        <div class="panel-header">
          <div>
            <h4>${escapar(treino.nome)}</h4>
            <p>${escapar(treino.descricao || 'Sem descrição')}</p>
          </div>
          <button class="btn btn-danger" data-action="delete-workout" data-id="${Number(treino.id)}">Excluir treino</button>
        </div>
        <div class="workout-compose-fields" data-workout-id="${Number(treino.id)}">
          <label class="field">Exercício
            <select data-exercise-select>
              <option value="">Selecione um exercício</option>
              ${options}
            </select>
          </label>
          <label class="field">Séries
            <input type="number" min="1" step="1" value="3" data-series />
          </label>
          <label class="field">Repetições
            <input type="number" min="1" step="1" value="12" data-repetitions />
          </label>
          <label class="field">Descanso (segundos)
            <input type="number" min="0" step="1" value="60" data-rest />
          </label>
          <button class="btn btn-primary" type="button" data-action="add-exercise-to-workout" data-id="${Number(treino.id)}">Adicionar exercício</button>
        </div>
        ${listaItens}
      </article>`;
  }).join('') : '<div class="empty-state">Nenhum treino montado. Crie uma pasta acima.</div>';

  $('totalBuiltWorkouts').textContent = treinos.length;
  $('workoutCountBadge').textContent = `${treinos.length} treinos`;
}

function obterDadosExercicio(prefixo) {
  const nome = $(`${prefixo}Name`).value.trim();
  const categoria = $(`${prefixo}Category`).value;
  const regiaoNome = $(`${prefixo}Level`).value;
  const imagem = $(`${prefixo}Image`).value.trim();
  const calorias = Number($(`${prefixo}Calories`).value);
  const repeticoes = Number($(`${prefixo}Repetitions`).value);

  if (!nome || !imagem || !Number.isInteger(calorias) || calorias < 0 ||
      !Number.isInteger(repeticoes) || repeticoes < 1 ||
      intensidades[categoria] === undefined || regioes[regiaoNome] === undefined) {
    return null;
  }

  return {
    nomeexercicio: nome,
    gastocalorico: calorias,
    intensidade: intensidades[categoria],
    repeticoes,
    regiao: regioes[regiaoNome],
    exercicioimg: imagem
  };
}

function avisoEdicao(mensagem) {
  const notice = $('editExerciseNotice');
  notice.textContent = mensagem;
  notice.classList.add('visible');
  notice.style.color = '#ffd779';
}

$('exerciseEditModal').addEventListener('close', () => {
  editingExercicioId = null;
  $('editExerciseForm').reset();
  $('editExerciseNotice').textContent = '';
  $('editExerciseNotice').classList.remove('visible');
});

$('closeExerciseEdit').addEventListener('click', () => $('exerciseEditModal').close());
$('cancelExerciseEdit').addEventListener('click', () => $('exerciseEditModal').close());

$('exerciseForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  const dados = obterDadosExercicio('exercise');
  if (!dados) {
    aviso('Preencha os dados do exercício com valores válidos.', 'warning');
    return;
  }

  const { error } = await supabase.from('exercicios').insert(dados);
  if (error) return aviso(`Erro ao salvar exercício: ${error.message}`, 'warning');
  event.target.reset();
  $('exerciseRepetitions').value = '12';
  await carregarExercicios();
  aviso('Exercício adicionado com sucesso!');
}
);

$('trainingForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  const nome = $('trainingName').value.trim();
  const descricao = $('trainingDescription').value.trim();
  if (!nome) {
    avisoTreino('Informe o nome do treino.');
    return;
  }

  const { error } = await supabase.from('treinos').insert({ nome, descricao: descricao || null });
  if (error) {
    avisoTreino(`Erro ao criar treino: ${error.message}`);
    return;
  }

  event.target.reset();
  await carregarTreinos();
  avisoTreino('Pasta de treino criada.', 'success');
});

document.addEventListener('click', async (event) => {
  const botao = event.target.closest('button[data-action]');
  if (!botao) return;

  const action = botao.dataset.action;
  const id = Number(botao.dataset.id);

  if (action === 'edit-exercise') {
    const exercicio = exercicios.find((item) => Number(item.id) === id);
    if (!exercicio) return;

    editingExercicioId = id;
    $('editExerciseName').value = exercicio.nomeexercicio || '';
    $('editExerciseCategory').value = Number(exercicio.intensidade) === 4
      ? 'Cardio'
      : Number(exercicio.intensidade) === 3 ? 'Funcional' : 'Superior';
    $('editExerciseLevel').value = Number(exercicio.regiao) === 2
      ? 'Perna'
      : Number(exercicio.regiao) === 3 ? 'Cardio' : 'Braço';
    $('editExerciseImage').value = exercicio.exercicioimg || '';
    $('editExerciseCalories').value = exercicio.gastocalorico ?? '';
    $('editExerciseRepetitions').value = exercicio.repeticoes ?? 12;
    $('exerciseEditModal').showModal();
    $('editExerciseName').focus();
    return;
  }

  if (action === 'toggle-role') {
    const usuario = usuarios.find((u) => Number(u.id) === id);
    if (!usuario) return;
    const { data: { user } } = await supabase.auth.getUser();
    if (usuario.auth_user_id === user?.id && usuario.role === 'adm') {
      alert('Você não pode remover sua própria permissão de administrador.');
      return;
    }
    const novoRole = usuario.role === 'adm' ? 'user' : 'adm';
    const { error } = await supabase.from('clientes').update({ role: novoRole }).eq('id', id);
    if (error) return alert(`Erro ao alterar função: ${error.message}`);
    await carregarUsuarios();
    return;
  }

  if (action === 'delete-user') {
    if (!confirm('Excluir permanentemente esta conta e seus dados? Esta ação não pode ser desfeita.')) return;
    const { error } = await supabase.rpc('excluir_usuario_fenix', {
      p_auth_user_id: botao.dataset.authId || null,
      p_perfil_id: botao.dataset.profileId ? Number(botao.dataset.profileId) : null
    });
    if (error) return alert(`Erro ao excluir conta: ${error.message}`);
    await carregarUsuarios();
    return;
  }

  if (action === 'delete-exercise') {
    if (!confirm('Excluir este exercício? Ele também será removido dos treinos montados.')) return;
    const { error } = await supabase.from('exercicios').delete().eq('id', id);
    if (error) return alert(`Erro ao excluir exercício: ${error.message}`);
    await Promise.all([carregarExercicios(), carregarTreinos()]);
    return;
  }

  if (action === 'delete-workout') {
    if (!confirm('Excluir este treino e os exercícios associados?')) return;
    const { error } = await supabase.from('treinos').delete().eq('id', id);
    if (error) return alert(`Erro ao excluir treino: ${error.message}`);
    await carregarTreinos();
    return;
  }

  if (action === 'add-exercise-to-workout') {
    const card = botao.closest('.workout-card');
    const select = card.querySelector('[data-exercise-select]');
    const exercicioId = Number(select.value);
    const series = Number(card.querySelector('[data-series]').value);
    const repeticoes = Number(card.querySelector('[data-repetitions]').value);
    const descanso = Number(card.querySelector('[data-rest]').value);

    if (!Number.isInteger(exercicioId) || !exercicioId ||
        !Number.isInteger(series) || series < 1 ||
        !Number.isInteger(repeticoes) || repeticoes < 1 ||
        !Number.isInteger(descanso) || descanso < 0) {
      avisoTreino('Selecione um exercício e informe séries, repetições e descanso válidos.');
      return;
    }

    const treinoId = id;
    const ordem = treinoExercicios
      .filter((item) => Number(item.treino_id) === treinoId)
      .reduce((max, item) => Math.max(max, Number(item.ordem)), 0) + 1;
    const { error } = await supabase.from('treino_exercicios').insert({
      treino_id: treinoId,
      exercicio_id: exercicioId,
      ordem,
      series,
      repeticoes,
      descanso_segundos: descanso
    });
    if (error) {
      avisoTreino(`Erro ao adicionar exercício: ${error.message}`);
      return;
    }
    await carregarTreinos();
    avisoTreino('Exercício adicionado ao treino.', 'success');
    return;
  }

  if (action === 'remove-workout-exercise') {
    const assignmentId = Number(botao.dataset.assignmentId);
    const { error } = await supabase.from('treino_exercicios').delete().eq('id', assignmentId);
    if (error) return avisoTreino(`Erro ao remover exercício: ${error.message}`);
    await carregarTreinos();
  }
});

$('editExerciseForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  const dados = obterDadosExercicio('editExercise');
  if (!dados) {
    avisoEdicao('Preencha os dados do exercício com valores válidos.');
    return;
  }

  const { data, error } = await supabase
    .from('exercicios')
    .update(dados)
    .eq('id', editingExercicioId)
    .select('id')
    .maybeSingle();

  if (error) {
    avisoEdicao(`Erro ao editar exercício: ${error.message}`);
    return;
  }
  if (!data) {
    avisoEdicao('O exercício não foi encontrado ou não pôde ser atualizado.');
    return;
  }

  $('exerciseEditModal').close();
  await Promise.all([carregarExercicios(), carregarTreinos()]);
  aviso('Exercício atualizado com sucesso!');
});

workoutList.addEventListener('change', (event) => {
  if (!event.target.matches('[data-exercise-select]')) return;
  const exercicio = exercicios.find((item) => Number(item.id) === Number(event.target.value));
  const card = event.target.closest('.workout-card');
  if (exercicio) card.querySelector('[data-repetitions]').value = exercicio.repeticoes || 12;
});

roleFilter.addEventListener('change', renderUsuarios);

$('adminLogout')?.addEventListener('click', async (event) => {
  event.preventDefault();
  await supabase.auth.signOut();
  window.location.replace('Login.html');
});

(async function iniciar() {
  try {
    if (!await protegerPainel()) return;
    await Promise.all([carregarUsuarios(), carregarExercicios(), carregarTreinos()]);
  } catch (error) {
    console.error(error);
    aviso(`Não foi possível carregar o painel: ${error.message}`, 'warning');
  }
})();
