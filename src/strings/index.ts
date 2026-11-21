/**
 * Every piece of text the interface shows, in pt-BR. Code and identifiers stay in
 * English; this module is the one place Portuguese lives.
 */
export const strings = {
  app: {
    name: 'Gym App',
    nameDevelopment: 'Gym App Dev',
  },
  common: {
    tryAgain: 'Tentar de novo',
    copyDetails: 'Copiar detalhes',
    copied: 'Detalhes copiados',
    cancel: 'Cancelar',
    close: 'Fechar',
    loading: 'Carregando',
  },
  errors: {
    title: 'Algo quebrou nesta tela',
    body: 'O que você já registrou está salvo no aparelho. Tente de novo ou copie os detalhes para investigar.',
    sessionTitle: 'Algo quebrou durante o treino',
    sessionBody: 'Seu treino continua salvo. Tente de novo para voltar à série em que você estava.',
  },
  tabs: {
    today: 'Hoje',
    calendar: 'Calendário',
    progress: 'Progresso',
    coach: 'Coach',
    profile: 'Perfil',
  },
} as const;
