const menuToggle = document.getElementById('menuToggle');
const nav = document.getElementById('nav');

menuToggle.addEventListener('click', () => {
  const isOpen = nav.classList.toggle('open');
  menuToggle.setAttribute('aria-expanded', String(isOpen));
});

nav.querySelectorAll('a').forEach((link) => {
  link.addEventListener('click', () => {
    nav.classList.remove('open');
    menuToggle.setAttribute('aria-expanded', 'false');
  });
});

document.getElementById('year').textContent = new Date().getFullYear();

document.querySelectorAll('.faq-list details').forEach((item) => {
  item.addEventListener('toggle', () => {
    if (item.open) {
      document.querySelectorAll('.faq-list details').forEach((other) => {
        if (other !== item) other.open = false;
      });
    }
  });
});

const byId = (id) => document.getElementById(id);
let currentAccount = null;

function setMessage(message, isError = false) {
  const node = byId('account-message');
  if (!node) return;
  node.textContent = message || '';
  node.style.color = isError ? '#ff9b9b' : '';
}

function showAccount(account) {
  currentAccount = account;
  byId('auth-guest').hidden = Boolean(account);
  byId('auth-user').hidden = !account;
  if (!account) return;
  byId('account-name').textContent = account.firstName || account.username || 'пользователь';
  byId('referral-url').textContent = account.referralUrl;
  byId('stat-invited').textContent = account.invited;
  byId('stat-paid').textContent = account.paidInvited;
  byId('stat-bonus').textContent = account.bonusDays;
}

async function loadAccount() {
  try {
    const response = await fetch('/api/me', { credentials: 'same-origin' });
    if (!response.ok) {
      showAccount(null);
      return;
    }
    showAccount(await response.json());
  } catch {
    showAccount(null);
    setMessage('Не удалось связаться с сервером личного кабинета.', true);
  }
}

window.onTelegramAuth = async function onTelegramAuth(telegramUser) {
  setMessage('Проверяем вход через Telegram…');
  try {
    const response = await fetch('/api/auth/telegram', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(telegramUser)
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Не удалось войти.');
    setMessage('Вход выполнен.');
    await loadAccount();
  } catch (error) {
    setMessage(error.message, true);
  }
};

async function setupTelegramLogin() {
  const container = byId('telegram-login');
  if (!container) return;
  try {
    const response = await fetch('/api/config');
    const config = await response.json();
    if (!config.telegramLoginEnabled) {
      container.innerHTML = '<span class="muted">Вход станет доступен после настройки Telegram Bot Token на сервере.</span>';
      return;
    }
    container.textContent = '';
    const script = document.createElement('script');
    script.async = true;
    script.src = 'https://telegram.org/js/telegram-widget.js?22';
    script.dataset.telegramLogin = config.telegramBotUsername;
    script.dataset.size = 'large';
    script.dataset.radius = '8';
    script.dataset.requestAccess = 'write';
    script.dataset.onauth = 'onTelegramAuth(user)';
    container.appendChild(script);
  } catch {
    container.textContent = 'Не удалось загрузить вход через Telegram.';
  }
}

document.querySelectorAll('.buy-button').forEach((button) => {
  button.addEventListener('click', async () => {
    if (!currentAccount) {
      setMessage('Сначала войдите через Telegram, затем выберите тариф.', true);
      byId('account').scrollIntoView({ behavior: 'smooth' });
      return;
    }
    const plan = button.dataset.plan;
    const endpoint = plan === 'max-12m' ? '/api/checkout/max-12m' : `/api/checkout/${plan}`;
    button.disabled = true;
    const originalText = button.textContent;
    button.textContent = 'Создаём оплату…';
    try {
      const response = await fetch(endpoint, { method: 'POST', credentials: 'same-origin' });
      const data = await response.json();
      if (!response.ok || !data.confirmationUrl) throw new Error(data.error || 'Не удалось создать платёж.');
      window.location.assign(data.confirmationUrl);
    } catch (error) {
      setMessage(error.message, true);
      button.disabled = false;
      button.textContent = originalText;
      byId('account').scrollIntoView({ behavior: 'smooth' });
    }
  });
});

byId('copy-referral')?.addEventListener('click', async () => {
  if (!currentAccount) return;
  try {
    await navigator.clipboard.writeText(currentAccount.referralUrl);
    setMessage('Уникальная ссылка скопирована!');
  } catch {
    setMessage(`Скопируйте ссылку: ${currentAccount.referralUrl}`);
  }
});

byId('logout-button')?.addEventListener('click', async () => {
  await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' });
  showAccount(null);
  setMessage('Вы вышли из аккаунта.');
});

setupTelegramLogin();
loadAccount();
