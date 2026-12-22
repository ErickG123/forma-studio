export type AppPage = 'home' | 'editor' | 'rooms' | 'gallery' | 'rankings' | 'profile' | 'settings';

export type AppLanguage = 'pt-BR' | 'en';

export interface ToastMessage {
  id: string;
  kind: 'info' | 'success' | 'warning' | 'error';
  text: string;
}

export const CATEGORIES = [
  { id: 'livre', label: 'Tema Livre' },
  { id: 'anime', label: 'Anime Original' },
  { id: 'fantasia', label: 'Fantasia' },
  { id: 'ficcao', label: 'Ficção Científica' },
  { id: 'objetos', label: 'Objetos' },
  { id: 'criaturas', label: 'Criaturas' },
  { id: 'cenarios', label: 'Cenários' },
] as const;
