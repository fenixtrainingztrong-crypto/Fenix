import { supabase } from './supabase-auth.js';

document.addEventListener('DOMContentLoaded', () => {
  const form = document.getElementById('questionnaire-form');
  const backButton = document.getElementById('back-button');
  const body = document.body;

  if (!form) {
    return;
  }

  const currentPage = window.location.pathname.toLowerCase();

  const navigateWithTransition = (targetUrl, useTransition = false) => {
    if (!useTransition || !body.classList.contains('quest-page')) {
      window.location.href = targetUrl;
      return;
    }

    body.classList.add('page-leaving');
    setTimeout(() => {
      window.location.href = targetUrl;
    }, 180);
  };

  if (backButton) {
    backButton.addEventListener('click', () => {
      if (currentPage.includes('quest2.html')) {
        navigateWithTransition('Quest.html', true);
        return;
      }

      if (window.history.length > 1) {
        window.history.back();
        return;
      }

      window.location.href = 'index.html';
    });
  }

  // Primeiro questionario avanca para a segunda etapa.
  if (currentPage.includes('quest.html') && !currentPage.includes('quest2.html')) {
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const altura = Number(form.querySelector('[name="altura"]')?.value);
      const peso = Number(form.querySelector('[name="peso"]')?.value);
      const objetivoTexto = form.querySelector('[name="objetivo"]')?.value || null;

      if (altura) sessionStorage.setItem('fenixAltura', altura);
      if (peso) sessionStorage.setItem('fenixPeso', peso);
      if (objetivoTexto) sessionStorage.setItem('fenixObjetivo', objetivoTexto);
      sessionStorage.setItem('fenixFlowQuest1', 'ok');

      navigateWithTransition('Quest2.html', true);
    });
    return;
  }

  // Segundo questionario envia para a tela de loading.
  if (currentPage.includes('quest2.html')) {
    form.addEventListener('submit', async (event) => {
      event.preventDefault();

      const experiencia = Number(form.querySelector('[name="experiencia"]:checked')?.value || 0);
      const tempoTexto = form.querySelector('[name="tempo"]:checked')?.value || null;
      const frequenciaTexto = form.querySelector('[name="frequencia"]:checked')?.value || null;
      const tempo = tempoTexto === '5-10' ? 1 : tempoTexto === '10-20' ? 2 : tempoTexto === '40-60' ? 3 : null;
      const frequencia = frequenciaTexto === '1-3' ? 1 : frequenciaTexto === '3-5' ? 2 : frequenciaTexto === '5-7' ? 3 : null;

      if (!tempo || !frequencia || !form.querySelector('[name="experiencia"]:checked')) {
        const message = document.getElementById('form-message');
        if (message) message.textContent = 'Responda todas as perguntas antes de continuar.';
        return;
      }

      sessionStorage.setItem('fenixExperiencia', String(experiencia));
      sessionStorage.setItem('fenixTempo', tempoTexto || '');
      sessionStorage.setItem('fenixFrequencia', frequenciaTexto || '');

      try {
        const { data: { user }, error: authError } = await supabase.auth.getUser();
        if (authError) throw authError;
        if (!user) throw new Error('Usuário não autenticado.');

        const { data: cliente, error: clienteError } = await supabase
          .from('clientes')
          .select('id')
          .eq('auth_user_id', user.id)
          .maybeSingle();
        if (clienteError) throw clienteError;
        if (!cliente?.id) throw new Error('Perfil do cliente não encontrado.');

        const objetivoTexto = sessionStorage.getItem('fenixObjetivo');
        const objetivos = {
          'Emagrecer': 1,
          'Ganhar massa muscular': 2,
          'Condicionamento físico': 3,
          'Manter a saúde': 4,
          'Aumentar força': 5
        };
        const objetivo = objetivos[objetivoTexto];
        if (!objetivo) throw new Error('Objetivo não encontrado. Volte à primeira etapa e selecione um objetivo.');

        const alturaCm = Number(sessionStorage.getItem('fenixAltura')) || null;
        const altura = alturaCm ? Number((alturaCm / 100).toFixed(2)) : null;
        const peso = Number(sessionStorage.getItem('fenixPeso')) || null;
        const dadosPreferencias = {
          client_id: cliente.id,
          altura,
          peso,
          objetivo,
          experiencia,
          tempo,
          frequencia
        };

        const { data: existente, error: buscaError } = await supabase
          .from('preferencias_treino')
          .select('id')
          .eq('client_id', cliente.id)
          .maybeSingle();
        if (buscaError) throw buscaError;

        let preferenciasSalvas;
        let preferenciasError;
        if (existente) {
          ({ data: preferenciasSalvas, error: preferenciasError } = await supabase
            .from('preferencias_treino')
            .update(dadosPreferencias)
            .eq('id', existente.id)
            .select('id')
            .maybeSingle());
        } else {
          ({ data: preferenciasSalvas, error: preferenciasError } = await supabase
            .from('preferencias_treino')
            .insert(dadosPreferencias)
            .select('id')
            .maybeSingle());
        }
        if (preferenciasError) throw preferenciasError;
        if (!preferenciasSalvas) throw new Error('O banco não confirmou a gravação das preferências.');
      } catch (error) {
        console.error('Erro ao salvar preferências:', error);
        const message = document.getElementById('form-message');
        if (message) message.textContent = `Não foi possível salvar suas preferências: ${error.message}`;
        return;
      }

      sessionStorage.setItem('fenixFlowQuest2', 'ok');
      navigateWithTransition('Loading.html', true);
    });
  }
});
