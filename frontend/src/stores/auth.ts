import { create } from 'zustand';

interface User {
  id: number;
  username: string;
  email: string | null;
}

interface AuthState {
  token: string | null;
  user: User | null;
  isAuthenticated: boolean;
  login: (token: string, user: User) => void;
  logout: () => void;
  setAuthenticatedUser: (user: User) => void;
}

export const useAuthStore = create<AuthState>((set) => {
  const token = localStorage.getItem('dev_spaces_token');
  const userStr = localStorage.getItem('dev_spaces_user');
  let user: User | null = null;
  
  if (userStr) {
    try {
      user = JSON.parse(userStr);
    } catch {
      localStorage.removeItem('dev_spaces_user');
    }
  }

  return {
    token,
    user,
    isAuthenticated: !!token,
    login: (token, user) => {
      localStorage.setItem('dev_spaces_token', token);
      localStorage.setItem('dev_spaces_user', JSON.stringify(user));
      set({ token, user, isAuthenticated: true });
    },
    logout: () => {
      localStorage.removeItem('dev_spaces_token');
      localStorage.removeItem('dev_spaces_user');
      set({ token: null, user: null, isAuthenticated: false });
    },
    setAuthenticatedUser: (user) => {
      localStorage.setItem('dev_spaces_user', JSON.stringify(user));
      set({ user });
    }
  };
});
