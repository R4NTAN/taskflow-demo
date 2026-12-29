const key = 'taskflow.session';

export const session = {
  get: () => sessionStorage.getItem(key),
  set: (token) => sessionStorage.setItem(key, token),
  clear: () => sessionStorage.removeItem(key),
};

// token передається явно, коли дія належить конкретній сесії (синхронізація дошки).
export async function api(path, method = 'GET', data, token = session.get()) {
  const response = await fetch(`/api${path}`, {
    method,
    cache: 'no-store',
    headers: {
      Accept: 'application/json',
      ...(data !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(data !== undefined ? { body: JSON.stringify(data) } : {}),
  });
  // Проксі без запущеного Worker відповідає не JSON — це не помилка розбору.
  const result = await response.json().catch(() => null);
  if (!response.ok || result === null) {
    const error = new Error(result?.error ?? 'Request failed');
    error.status = response.status;
    error.retryAfter = Number(response.headers.get('Retry-After')) || null;
    if (response.status === 401 && !path.startsWith('/auth/login')
      && session.get() === token) {
      session.clear();
      window.dispatchEvent(new Event('taskflow:unauthorized'));
    }
    throw error;
  }
  return result;
}

// Повідомлення для користувача: що сталося і що робити далі.
export function describeError(error) {
  if (error instanceof TypeError || error.status >= 500) {
    return 'Сервер недоступний. Перевірте з’єднання і спробуйте ще раз.';
  }
  if (error.status === 429) {
    const minutes = Math.ceil((error.retryAfter ?? 60) / 60);
    return `Забагато невдалих спроб входу. Спробуйте через ${minutes} хв.`;
  }
  return {
    'Invalid credentials': 'Неправильний email або пароль.',
    'Invalid email or password': 'Перевірте email. Пароль має містити від 12 до 128 символів.',
    'Email already registered': 'Акаунт із таким email уже існує. Увійдіть.',
    'Project is not empty': 'У проєкті є завдання. Спершу видаліть або перенесіть їх.',
    'Project not found': 'Проєкт недоступний. Оновіть список.',
    'Not found': 'Запис недоступний. Оновіть список.',
    Unauthorized: 'Сесія завершилася. Увійдіть ще раз.',
  }[error.message] ?? error.message;
}
