// ====== НАСТРОЙКИ ======
const GAS_URL = 'https://script.google.com/macros/s/AKfycbwdahigdXXE8kfyvRcyStG4nBb2WbP37ST94JxvRHjPMdkYUSditZ_bWFimsAkjFbJapg/exec';
const BOT_USERNAME = 'QwikPassBot';
// =======================

let allPeople = [];
let currentUserId = null;
let currentTab = 'all';

document.addEventListener('DOMContentLoaded', () => {
  // Обработка возврата после выхода
  const urlParams = new URLSearchParams(window.location.search);
  if (urlParams.get('logged_out') === '1') {
    localStorage.removeItem('tg_user_id');
    window.history.replaceState({}, document.title, window.location.pathname);
  }

  initTheme();
  initBackToTop();
  initTabs();
  checkAuth();
});

function initBackToTop() { /* ... код без изменений ... */ }

function initTabs() {
  document.querySelectorAll('.nav-btn[data-tab]').forEach(btn => {
    btn.addEventListener('click', () => {
      if (!currentUserId) return;
      const tab = btn.dataset.tab;
      if (tab === currentTab) return;
      currentTab = tab;
      updateTabButtons();
      if (currentTab === 'settings') renderSettings(); else renderMain();
    });
  });
}

function updateTabButtons() { /* ... без изменений ... */ }

function checkAuth() {
  const savedId = localStorage.getItem('tg_user_id');
  if (savedId) {
    currentUserId = savedId;
    showAppInterface();
    loadBirthdays();
  } else {
    showLoginScreen();
  }
}

function showLoginScreen() {
  document.querySelector('.app-header').style.display = 'none';
  document.querySelector('.app-footer').style.display = 'none';
  
  const app = document.getElementById('app');
  app.innerHTML = `
    <div class="login-container">
      <div class="login-title">Дни рождения</div>
      <div class="login-subtitle">Войдите через Telegram, чтобы продолжить</div>
      <div id="telegram-widget"></div>
    </div>
  `;
  document.getElementById('loading')?.classList.add('hidden');

  const oldWidget = document.getElementById('telegram-widget');
  if (oldWidget) oldWidget.innerHTML = '';

  // Добавляем случайный параметр, чтобы избежать кэширования
  const script = document.createElement('script');
  script.src = 'https://telegram.org/js/telegram-widget.js?22&t=' + Date.now();
  script.setAttribute('data-telegram-login', BOT_USERNAME);
  script.setAttribute('data-size', 'large');
  script.setAttribute('data-radius', '12');
  script.setAttribute('data-onauth', 'onTelegramAuth(user)');
  script.setAttribute('data-request-access', 'write');
  document.getElementById('telegram-widget').appendChild(script);

  window.onTelegramAuth = async function(user) {
    try {
      const resp = await fetch(GAS_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain' },
        body: JSON.stringify({ action: 'login', authData: user })
      });
      const data = await resp.json();
      if (!data.ok) { alert('Сервер: ' + (data.error || 'Ошибка')); return; }
      currentUserId = data.userId;
      localStorage.setItem('tg_user_id', data.userId);
      showAppInterface();
      loadBirthdays();
    } catch (e) { alert('Ошибка соединения: ' + e.message); }
  };
}

function showAppInterface() {
  document.querySelector('.app-header').style.display = 'flex';
  document.querySelector('.app-footer').style.display = 'block';
}

// ====== ИСПРАВЛЕННЫЙ ВЫХОД ======
window.logout = function() {
  localStorage.removeItem('tg_user_id');
  currentUserId = null;
  
  // Перенаправляем на официальный логаут Telegram
  const returnUrl = encodeURIComponent(window.location.origin + window.location.pathname + '?logged_out=1');
  window.location.href = `https://oauth.telegram.org/logout?return_to=${returnUrl}`;
};

async function loadBirthdays() { /* ... без изменений ... */ }

function renderMain() {
  currentTab = 'all';
  updateTabButtons();

  const app = document.getElementById('app');
  const today = new Date();
  const todayMonth = today.getMonth() + 1;
  const todayDay = today.getDate();

  const todayPeople = allPeople.filter(p => {
    const d = parseDate(p.birthDate);
    return d.month === todayMonth && d.day === todayDay;
  });

  const weekPeople = getThisWeekPeople(today);
  const groups = getUniqueGroups();

  let topHtml = '';

  // ===== КНОПКИ ГРУПП ПЕРЕМЕЩЕНЫ ВВЕРХ =====
  if (groups.length > 0) {
    topHtml += `
      <div style="margin-bottom: 16px; overflow-x: auto; white-space: nowrap; padding: 4px 0;">
        <button onclick="filterByGroup('')" 
                style="background: var(--accent); color: #fff; border: none; border-radius: 20px; padding: 8px 16px; margin-right: 8px; font-size: 14px; cursor: pointer;">
          Все
        </button>
        ${groups.map(g => `
          <button onclick="filterByGroup('${escapeHtml(g)}')" 
                  style="background: var(--accent-light); color: var(--accent); border: none; border-radius: 20px; padding: 8px 16px; margin-right: 8px; font-size: 14px; cursor: pointer;">
            ${escapeHtml(g)}
          </button>
        `).join('')}
      </div>
    `;
  }

  // Карточка "Сегодня"
  const dateStr = formatDate(today);
  topHtml += `
    <div class="card-block">
      <div class="card-header">
        ${dateStr}
        <div style="font-size: 14px; font-weight: 400; color: var(--text); margin-top: 2px;">Сегодня день рождения</div>
      </div>
      <div class="card-body">
        ${todayPeople.length > 0 
          ? todayPeople.map(p => {
              const age = today.getFullYear() - parseDate(p.birthDate).year;
              return `
                <div class="row-item" onclick="showPerson('${escapeHtml(p.fullName)}')">
                  <span class="row-name">${escapeHtml(p.fullName)}</span>
                  <span class="row-date">${age} лет</span>
                </div>
              `;
            }).join('')
          : `<div class="row-item empty-row">Нет именинников</div>`
        }
      </div>
    </div>
  `;

  // Карточка "На этой неделе"
  topHtml += `
    <div class="card-block">
      <div class="card-header">На этой неделе</div>
      <div class="card-body">
        ${weekPeople.length > 0 
          ? weekPeople.map(p => {
              const d = parseDate(p.birthDate);
              const isPast = d.day < todayDay;
              const dateLabel = `${d.day} ${getMonthShort(d.month)}`;
              return `
                <div class="row-item ${isPast ? 'past' : ''}" onclick="showPerson('${escapeHtml(p.fullName)}')">
                  <span class="row-name">${escapeHtml(p.fullName)}</span>
                  <span class="row-date">${dateLabel}</span>
                </div>
              `;
            }).join('')
          : `<div class="row-item empty-row">Нет именинников</div>`
        }
      </div>
    </div>
  `;

  app.innerHTML = `
    ${topHtml}
    <section id="allMonths" class="months-container"></section>
  `;
  renderAllMonths();
}

window.filterByGroup = function(groupName) {
  if (!groupName) { renderAllMonths(); return; }
  const filtered = allPeople.filter(p => p.group === groupName);
  renderFilteredMonths(filtered);
};

function renderFilteredMonths(peopleList) { /* ... без изменений ... */ }
function getUniqueGroups() { /* ... без изменений ... */ }
function renderSettings() { /* ... без изменений ... */ }
window.deletePerson = async function(rowIndex, name) { /* ... без изменений ... */ };
window.editPerson = function(rowIndex) { /* ... без изменений ... */ };
window.openAddForm = function(isEdit = false, person = null) { /* ... без изменений ... */ };
window.toggleCustomGroup = function() { /* ... без изменений ... */ };
window.closeAddForm = function() { /* ... без изменений ... */ };
window.submitAddForm = async function(event, isEdit, rowIndex) { /* ... без изменений ... */ };
window.showPerson = function(fullName) { /* ... без изменений ... */ };
function renderAllMonths() { renderFilteredMonths(allPeople); }
function formatDate(date) { /* ... без изменений ... */ }
function getMonthShort(monthNum) { /* ... без изменений ... */ }
function parseDate(str) { /* ... без изменений ... */ }
function getAllMonthPeople(month) { /* ... без изменений ... */ }
function getThisWeekPeople(today) { /* ... без изменений ... */ }
const GREETING_TEMPLATES = [ /* ... без изменений ... */ ];
function generateGreeting(person) { /* ... без изменений ... */ }
function initTheme() { /* ... без изменений ... */ }
function updateThemeIcon() { /* ... без изменений ... */ }
function escapeHtml(str) { /* ... без изменений ... */ }
