import { supabase } from './supabase-auth.js';

async function protegerRotaPrivada() {
  const paginaAtual = window.location.pathname.split('/').pop() || 'index.html';
  const destinoLogin = `Login.html?redirect=${encodeURIComponent(paginaAtual + window.location.search)}`;

  try {
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError) throw authError;

    if (!user) {
      window.location.replace(destinoLogin);
      return;
    }

    const { data: perfil, error: perfilError } = await supabase
      .from('clientes')
      .select('role')
      .eq('auth_user_id', user.id)
      .maybeSingle();

    if (perfilError) throw perfilError;

    if (!perfil || !['adm', 'user'].includes(perfil.role)) {
      window.location.replace(`${destinoLogin}&acesso=negado`);
      return;
    }

    document.documentElement.classList.remove('auth-checking');
  } catch (error) {
    console.error('Não foi possível validar o acesso à página:', error);
    window.location.replace(`${destinoLogin}&acesso=indisponivel`);
  }
}

protegerRotaPrivada();
