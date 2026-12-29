import { defineStore } from 'pinia';
import { api, session } from '../services/secureApi.js';

export const useAuthStore = defineStore('auth', {
  state: () => ({ user: null, ready: false, notice: '' }),
  getters: { authenticated: (state) => Boolean(state.user) },
  actions: {
    reset(notice = '') {
      session.clear();
      this.user = null;
      this.notice = notice;
    },
    // Додаткове завдання 1: сервер відхилив токен під час роботи.
    expire() {
      this.reset('Строк дії сесії завершився. Увійдіть ще раз, щоб продовжити.');
    },
    async restore() {
      try {
        if (session.get()) this.user = await api('/auth/me');
        this.ready = true;
      } catch (error) {
        this.ready = true;
        if (error.status !== 401) throw error;
      }
    },
    async authenticate(mode, email, password) {
      const { token, user } = await api(`/auth/${mode}`, 'POST', {
        email, password,
      });
      session.set(token);
      this.notice = '';
      this.user = user;
    },
    async logout() {
      try { await api('/auth/logout', 'POST'); }
      catch (error) {
        if (error.status !== 401) throw error;
      }
      this.reset();
    },
  },
});
