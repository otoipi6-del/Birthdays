// ====== НАСТРОЙКИ ======
const GAS_URL = 'https://script.google.com/macros/s/AKfycbwdahigdXXE8kfyvRcyStG4nBb2WbP37ST94JxvRHjPMdkYUSditZ_bWFimsAkjFbJapg/exec';
const BOT_USERNAME = 'Days_Birth_bot';
// =======================

let allPeople = [];
let currentUserId = null;
let currentTab = 'all';
let currentSettingsView = 'menu';
let currentGroupFilter = '';
let authPollTimer = null;

// Режим standalone (иконка на экране iPhone)
function isStandaloneMode() {
  return window.navigator.standalone === true ||
    window.matchMedia('(display-mode: standalone)').matches;
}

// Следим за результатом авторизации от auth-callback.html
function startAuthWatcher() {
  window.addEventListener('message', (e) => {
    if (e.data && e.data.type === 'tg-auth-ready') processPendingAuth();
  });
  if (!authPollTimer) {
    authPollTimer = setInterval(() => {
      if (!currentUserId && localStorage.getItem('tg_auth_pending')) {
        processPendingAuth();
      }
    }, 1000);
  }
}

// Обрабатываем данные авторизации, сохранённые auth-callback.html
async function processPendingAuth() {
  const raw = localStorage.getItem('tg_auth_pending');
  if (!raw) return;
  localStorage.removeItem('tg_auth_pending');
  if (currentUserId) return;

  let user;
  try { user = JSON.parse(raw); } catch (e) { return; }
  await loginOnServer(user);
}

// Общая логика входа: проверка на сервере (GAS) и сохранение сессии
async function loginOnServer(user) {
  try {
    const resp = await fetch(GAS_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify({ action: 'login', authData: user })
    });
    const data = await resp.json();
    if (!data.ok) {
      alert('Сервер: ' + (data.error || 'Ошибка'));
      return;
    }
    currentUserId = data.userId;
    localStorage.setItem('tg_user_id', data.userId);
    showAppInterface();
    loadBirthdays();
  } catch (e) {
    alert('Ошибка соединения: ' + e.message);
  }
}

document.addEventListener('DOMContentLoaded', () => {
  initTheme();
  initBackToTop();
  initTabs();
  checkAuth();
});

// ====== КНОПКА "НАВЕРХ" ======
function initBackToTop() {
  const btn = document.createElement('button');
  btn.id = 'backToTopBtn';
  btn.innerHTML = '↑';
  btn.title = 'Наверх';
  document.body.appendChild(btn);

  btn.addEventListener('click', () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  window.addEventListener('scroll', () => {
    if (window.scrollY > 300) {
      btn.classList.add('show');
    } else {
      btn.classList.remove('show');
    }
  });
}

// ====== ВКЛАДКИ ======
function initTabs() {
  document.querySelectorAll('.nav-btn[data-tab]').forEach(btn => {
    btn.addEventListener('click', () => {
      if (!currentUserId) return;
      const tab = btn.dataset.tab;
      if (tab === currentTab) return;
      currentTab = tab;
      updateTabButtons();
      if (currentTab === 'settings') {
        currentSettingsView = 'menu';
        renderSettingsMenu();
      } else {
        renderMain();
      }
    });
  });
}

function updateTabButtons() {
  document.querySelectorAll('.nav-btn[data-tab]').forEach(btn => {
    if (btn.dataset.tab === currentTab) {
      btn.classList.add('active');
    } else {
      btn.classList.remove('active');
    }
  });
}

// ====== АВТОРИЗАЦИЯ ======
function checkAuth() {
  startAuthWatcher();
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

  const script = document.createElement('script');
  script.src = 'https://telegram.org/js/telegram-widget.js?22';
  script.setAttribute('data-telegram-login', BOT_USERNAME);
  script.setAttribute('data-size', 'large');
  script.setAttribute('data-radius', '12');
  if (isStandaloneMode()) {
    // В standalone-режиме (иконка на экране) виджет не может вернуть
    // результат через callback — используем redirect на свою страницу,
    // которая пишет результат в localStorage этого же web-view.
    const base = location.href.substring(0, location.href.lastIndexOf('/') + 1);
    script.setAttribute('data-auth-url', base + 'auth-callback.html');
  } else {
    script.setAttribute('data-onauth', 'onTelegramAuth(user)');
  }
  script.setAttribute('data-request-access', 'write');
  document.getElementById('telegram-widget').appendChild(script);

  window.onTelegramAuth = function(user) {
    loginOnServer(user);
  };
}

function showAppInterface() {
  document.querySelector('.app-header').style.display = 'flex';
  document.querySelector('.app-footer').style.display = 'block';
}

// ====== ВЫХОД ======
window.logout = function() {
  localStorage.removeItem('tg_user_id');
  currentUserId = null;
  showLoginScreen();
  updateTabButtons();
};

// ====== ЗАГРУЗКА ДАННЫХ ======
async function loadBirthdays() {
  const app = document.getElementById('app');
  app.innerHTML = '<div class="loading">Загрузка...</div>';

  try {
    const resp = await fetch(GAS_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify({ action: 'getBirthdays', userId: currentUserId })
    });
    const data = await resp.json();
    if (!data.ok) throw new Error(data.error || 'Ошибка доступа');

    allPeople = data.people || [];
    
    if (currentTab === 'settings') {
      if (currentSettingsView === 'list') {
        renderSettingsList();
      } else {
        renderSettingsMenu();
      }
    } else {
      renderMain();
    }
  } catch (e) {
    app.innerHTML = '<div class="error">' + e.message + '</div>';
  }
}

// ====== ГЛАВНЫЙ ЭКРАН ======
function renderMain() {
  currentTab = 'all';
  updateTabButtons();

  const app = document.getElementById('app');
  const today = new Date();
  const todayMonth = today.getMonth() + 1;
  const todayDay = today.getDate();

  // Фильтр группы действует на ВСЕ карточки главного экрана
  const visiblePeople = currentGroupFilter
    ? allPeople.filter(p => p.group === currentGroupFilter)
    : allPeople;

  const todayPeople = visiblePeople.filter(p => {
    const d = parseDate(p.birthDate);
    return d.month === todayMonth && d.day === todayDay;
  });

  const weekPeople = getThisWeekPeople(today, visiblePeople);
  const groups = getUniqueGroups();

  let topHtml = '';

  // ===== КНОПКИ ГРУПП С КОЛИЧЕСТВОМ =====
  if (groups.length > 0) {
    topHtml += `
      <div style="margin-bottom: 16px; overflow-x: auto; white-space: nowrap; padding: 4px 0; position: relative; z-index: 10;">
        <button onclick="filterByGroup('')" 
                class="group-btn ${currentGroupFilter === '' ? 'active-group' : ''}">
          Все-${allPeople.length}
        </button>
        ${groups.map(g => {
          const count = allPeople.filter(p => p.group === g).length;
          return `
            <button onclick="filterByGroup('${escapeHtml(g)}')" 
                    class="group-btn ${currentGroupFilter === g ? 'active-group' : ''}">
              ${escapeHtml(g)}-${count}
            </button>
          `;
        }).join('')}
      </div>
    `;
  }

  // Карточка "Сегодня"
  const dateStr = formatDate(today);
  topHtml += `
    <div class="today-card">
      <div class="card-header">
        <div class="today-date-label">${dateStr}</div>
        <div class="today-subtitle-label">Сегодня день рождения</div>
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
  renderFilteredMonths(visiblePeople);
}

// ====== ФИЛЬТР ПО ГРУППЕ ======
window.filterByGroup = function(groupName) {
  currentGroupFilter = groupName;
  renderMain();
};

function renderFilteredMonths(peopleList) {
  const monthNames = ['Январь','Февраль','Март','Апрель','Май','Июнь',
                      'Июль','Август','Сентябрь','Октябрь','Ноябрь','Декабрь'];
  const now = new Date();
  const curMonth = now.getMonth() + 1;
  const curDay = now.getDate();

  const container = document.getElementById('allMonths');
  if (!container) return;

  const order = [];
  for (let i = 0; i < 12; i++) {
    let m = curMonth + i;
    if (m > 12) m -= 12;
    order.push(m);
  }

  container.innerHTML = order.map(m => {
    const name = monthNames[m - 1];
    const people = peopleList
      .filter(p => parseDate(p.birthDate).month === m)
      .sort((a, b) => parseDate(a.birthDate).day - parseDate(b.birthDate).day);
    
    let rows = '';
    if (people.length === 0) {
      rows = `<div class="row-item empty-row">Нет именинников</div>`;
    } else {
      rows = people.map(p => {
        const d = parseDate(p.birthDate);
        const isPast = m < curMonth || (m === curMonth && d.day < curDay);
        const dateLabel = `${d.day} ${getMonthShort(m)}`;
        return `
          <div class="row-item ${isPast ? 'past' : ''}" onclick="showPerson('${escapeHtml(p.fullName)}')">
            <span class="row-name">${escapeHtml(p.fullName)}</span>
            <span class="row-date">${dateLabel}</span>
          </div>
        `;
      }).join('');
    }

    return `
      <div class="month-card">
        <div class="month-header">${name}</div>
        <div class="month-body">${rows}</div>
      </div>
    `;
  }).join('');
}

function getUniqueGroups() {
  const groups = new Set();
  allPeople.forEach(p => {
    if (p.group && p.group !== 'Другое') groups.add(p.group);
  });
  return Array.from(groups).sort();
}

// ====== ЭКРАН НАСТРОЕК: МЕНЮ ======
function renderSettingsMenu() {
  currentTab = 'settings';
  currentSettingsView = 'menu';
  updateTabButtons();

  const app = document.getElementById('app');
  
  app.innerHTML = `
    <div class="card-block">
      <div class="card-header">Настройки</div>
      <div class="card-body">
        <div class="row-item" onclick="renderSettingsList()" style="cursor: pointer;">
          <span class="row-name">📋 Список именинников</span>
          <span style="color: var(--text-muted);">→</span>
        </div>
      </div>
    </div>
  `;
}

// ====== ЭКРАН НАСТРОЕК: СПИСОК ======
function renderSettingsList() {
  currentTab = 'settings';
  currentSettingsView = 'list';
  updateTabButtons();

  const app = document.getElementById('app');
  
  const sortedPeople = [...allPeople].sort((a, b) => 
    a.fullName.localeCompare(b.fullName, 'ru')
  );

  const firstLetters = [...new Set(sortedPeople.map(p => p.fullName[0].toUpperCase()))].sort();

  let alphabetHtml = '';
  if (firstLetters.length > 0) {
    alphabetHtml = `
      <div style="display: flex; flex-wrap: wrap; gap: 4px; margin-bottom: 16px; justify-content: center;">
        ${firstLetters.map(letter => `
          <button onclick="filterSettingsByLetter('${letter}')" 
                  style="background: var(--accent-light); color: var(--accent); border: none; border-radius: 6px; padding: 4px 10px; font-size: 14px; font-weight: 600; cursor: pointer;">
            ${letter}
          </button>
        `).join('')}
        <button onclick="filterSettingsByLetter('')" 
                style="background: var(--accent); color: #fff; border: none; border-radius: 6px; padding: 4px 10px; font-size: 14px; font-weight: 600; cursor: pointer;">
          Все
        </button>
      </div>
    `;
  }

  let rows = '';
  if (sortedPeople.length === 0) {
    rows = `<div class="row-item empty-row">Список пуст</div>`;
  } else {
    rows = sortedPeople.map(p => `
      <div class="row-item" style="justify-content: space-between; align-items: center;">
        <span class="row-name" style="flex: 1; cursor: pointer;" onclick="showPersonFromSettings('${escapeHtml(p.fullName)}')">${escapeHtml(p.fullName)}</span>
        <div style="display: flex; gap: 8px;">
          <button onclick="editPerson(${p.rowIndex})" 
                  style="background: none; border: none; color: var(--accent); font-size: 18px; cursor: pointer; padding: 0 4px;">
            ✏️
          </button>
          <button onclick="deletePerson(${p.rowIndex}, '${escapeHtml(p.fullName)}')" 
                  style="background: none; border: none; color: #d32f2f; font-size: 18px; cursor: pointer; padding: 0 4px;">
            🗑
          </button>
        </div>
      </div>
    `).join('');
  }

  app.innerHTML = `
    <div style="padding: 10px 0;">
      <button onclick="renderSettingsMenu()" class="back-btn">← Назад в настройки</button>
    </div>
    <div class="card-block">
      <div class="card-header" style="display: flex; justify-content: space-between; align-items: center;">
        <span>Список именинников</span>
        <button onclick="openAddForm()" class="add-btn" style="padding: 8px 16px; font-size: 14px;">+ Добавить</button>
      </div>
      <div class="card-body">
        ${alphabetHtml}
        <div id="settingsList">
          ${rows}
        </div>
      </div>
    </div>
  `;
}

window.filterSettingsByLetter = function(letter) {
  const sortedPeople = [...allPeople].sort((a, b) => 
    a.fullName.localeCompare(b.fullName, 'ru')
  );
  
  const filtered = letter 
    ? sortedPeople.filter(p => p.fullName[0].toUpperCase() === letter)
    : sortedPeople;

  const container = document.getElementById('settingsList');
  if (!container) return;

  let rows = '';
  if (filtered.length === 0) {
    rows = `<div class="row-item empty-row">Никого не найдено</div>`;
  } else {
    rows = filtered.map(p => `
      <div class="row-item" style="justify-content: space-between; align-items: center;">
        <span class="row-name" style="flex: 1; cursor: pointer;" onclick="showPersonFromSettings('${escapeHtml(p.fullName)}')">${escapeHtml(p.fullName)}</span>
        <div style="display: flex; gap: 8px;">
          <button onclick="editPerson(${p.rowIndex})" 
                  style="background: none; border: none; color: var(--accent); font-size: 18px; cursor: pointer; padding: 0 4px;">
            ✏️
          </button>
          <button onclick="deletePerson(${p.rowIndex}, '${escapeHtml(p.fullName)}')" 
                  style="background: none; border: none; color: #d32f2f; font-size: 18px; cursor: pointer; padding: 0 4px;">
            🗑
          </button>
        </div>
      </div>
    `).join('');
  }
  container.innerHTML = rows;
};

// ====== КАРТОЧКА ИЗ НАСТРОЕК ======
window.showPersonFromSettings = function(fullName) {
  const person = allPeople.find(p => p.fullName === fullName);
  if (!person) return;

  const app = document.getElementById('app');
  const today = new Date();
  const birthYear = parseDate(person.birthDate).year;
  const age = today.getFullYear() - birthYear;
  const greeting = generateGreeting(person);
  
  let tgLink = '#';
  if (person.telegramId) {
    tgLink = `tg://user?id=${person.telegramId}`;
  } else if (person.telegramUsername) {
    tgLink = `https://t.me/${person.telegramUsername.replace('@', '')}`;
  }

  app.innerHTML = `
    <div style="padding: 10px 0;">
      <button onclick="renderSettingsList()" class="back-btn">← Назад к списку</button>
    </div>
    <div class="person-detail-card">
      <div class="name">${escapeHtml(person.fullName)}</div>
      <div class="age">${age} <span class="age-label">лет</span></div>
      <div class="birth-date">Дата рождения: ${formatDate(new Date(person.birthDate))}</div>
      ${person.group ? `<div class="birth-date">Группа: ${escapeHtml(person.group)}</div>` : ''}
      
      <a href="${tgLink}" target="_blank" class="greet-btn">
        ✈️ Написать в Telegram
      </a>
      
      <div class="greeting-box">
        <div class="greeting-title">Поздравление:</div>
        <div class="greeting-text">${escapeHtml(greeting)}</div>
      </div>
    </div>
  `;
};

// ====== УДАЛЕНИЕ / РЕДАКТИРОВАНИЕ ======
window.deletePerson = async function(rowIndex, name) {
  if (!confirm(`Удалить «${name}» из списка?`)) return;

  try {
    const resp = await fetch(GAS_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify({ action: 'deleteBirthday', userId: currentUserId, rowIndex })
    });
    const result = await resp.json();
    
    if (!result.ok) {
      alert('Ошибка: ' + (result.error || 'Не удалось удалить'));
      return;
    }

    loadBirthdays();
  } catch (e) {
    alert('Ошибка соединения: ' + e.message);
  }
};

window.editPerson = function(rowIndex) {
  const person = allPeople.find(p => p.rowIndex === rowIndex);
  if (!person) return;
  openAddForm(true, person);
};

// ====== ФОРМА ДОБАВЛЕНИЯ/РЕДАКТИРОВАНИЯ ======
window.openAddForm = function(isEdit = false, person = null) {
  const modal = document.createElement('div');
  modal.className = 'modal-overlay';
  modal.id = 'addModal';
  
  const title = isEdit ? 'Редактировать именинника' : 'Добавить именинника';
  const surname = person ? person.fullName.split(' ')[0] || '' : '';
  const name = person ? person.fullName.split(' ')[1] || '' : '';
  const patronymic = person ? person.fullName.split(' ')[2] || '' : '';
  const birthDate = person ? person.birthDate : '';
  const telegram = person ? person.telegramUsername || '' : '';
  const telegramId = person ? person.telegramId || '' : '';
  const group = person ? person.group || '' : '';

  // «Другое» — только триггер для ввода своего названия, не сохраняется как значение
  const STANDARD_GROUPS = ['Родственники', 'Друзья'];
  let selectVal = group;
  let customVal = '';
  if (group && ![...STANDARD_GROUPS, 'Другое'].includes(group)) {
    // Группа введена вручную в таблице — показываем её в поле "Своя группа"
    selectVal = 'Другое';
    customVal = group;
  }
  const groupOptions = ['', ...STANDARD_GROUPS, 'Другое'].map(g => {
    const label = g === 'Другое' ? 'Другое (ввести название)' : (g || '— не указана —');
    return `<option value="${g}" ${selectVal === g ? 'selected' : ''}>${label}</option>`;
  }).join('');

  modal.innerHTML = `
    <div class="modal-content">
      <div class="modal-header">
        <h2>${title}</h2>
        <button onclick="closeAddForm()" class="close-btn">&times;</button>
      </div>
      <form id="addForm" onsubmit="submitAddForm(event, ${isEdit}, ${person ? person.rowIndex : 'null'})">
        <div class="form-group">
          <label>Фамилия *</label>
          <input type="text" id="addSurname" value="${escapeHtml(surname)}" required>
        </div>
        <div class="form-group">
          <label>Имя *</label>
          <input type="text" id="addName" value="${escapeHtml(name)}" required>
        </div>
        <div class="form-group">
          <label>Отчество</label>
          <input type="text" id="addPatronymic" value="${escapeHtml(patronymic)}">
        </div>
        <div class="form-group">
          <label>Дата рождения *</label>
          <input type="date" id="addBirthDate" value="${birthDate}" required>
        </div>
        <div class="form-group">
          <label>Telegram (username)</label>
          <input type="text" id="addTelegram" value="${escapeHtml(telegram)}" placeholder="@username">
        </div>
        <div class="form-group">
          <label>ID Telegram (без @)</label>
          <input type="text" id="addTelegramId" value="${escapeHtml(telegramId)}" placeholder="123456789">
        </div>
        <div class="form-group">
          <label>Группа</label>
          <select id="addGroupSelect" onchange="toggleCustomGroup()">
            ${groupOptions}
          </select>
          <input type="text" id="addGroupCustom" value="${escapeHtml(customVal)}" placeholder="Своя группа" style="margin-top: 8px; display: ${selectVal === 'Другое' ? 'block' : 'none'};">
        </div>
        <button type="submit" class="submit-btn" id="addSubmitBtn">${isEdit ? 'Обновить' : 'Сохранить'}</button>
      </form>
    </div>
  `;
  document.body.appendChild(modal);
};

window.toggleCustomGroup = function() {
  const select = document.getElementById('addGroupSelect');
  const customInput = document.getElementById('addGroupCustom');
  if (select.value === 'Другое') {
    customInput.style.display = 'block';
  } else {
    customInput.style.display = 'none';
    customInput.value = '';
  }
};

window.closeAddForm = function() {
  const modal = document.getElementById('addModal');
  if (modal) modal.remove();
};

window.submitAddForm = async function(event, isEdit, rowIndex) {
  event.preventDefault();
  
  const btn = document.getElementById('addSubmitBtn');
  btn.disabled = true;
  btn.textContent = 'Сохранение...';

  const groupSelect = document.getElementById('addGroupSelect').value;
  const groupCustom = document.getElementById('addGroupCustom').value.trim();
  if (groupSelect === 'Другое' && !groupCustom) {
    alert('Введите название своей группы');
    btn.disabled = false;
    btn.textContent = isEdit ? 'Обновить' : 'Сохранить';
    return;
  }
  const finalGroup = groupSelect === 'Другое' ? groupCustom : groupSelect;

  const data = {
    surname: document.getElementById('addSurname').value.trim(),
    name: document.getElementById('addName').value.trim(),
    patronymic: document.getElementById('addPatronymic').value.trim(),
    birthDate: document.getElementById('addBirthDate').value,
    telegram: document.getElementById('addTelegram').value.trim(),
    telegramId: document.getElementById('addTelegramId').value.trim(),
    group: finalGroup
  };

  const action = isEdit ? 'updateBirthday' : 'addBirthday';

  try {
    const resp = await fetch(GAS_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify({ action, userId: currentUserId, rowIndex, data })
    });
    const result = await resp.json();
    
    if (!result.ok) {
      alert('Ошибка: ' + (result.error || 'Не удалось сохранить'));
      btn.disabled = false;
      btn.textContent = isEdit ? 'Обновить' : 'Сохранить';
      return;
    }

    closeAddForm();
    loadBirthdays();
  } catch (e) {
    alert('Ошибка соединения: ' + e.message);
    btn.disabled = false;
    btn.textContent = isEdit ? 'Обновить' : 'Сохранить';
  }
};

// ====== ПОДРОБНАЯ КАРТОЧКА ======
window.showPerson = function(fullName) {
  const person = allPeople.find(p => p.fullName === fullName);
  if (!person) return;

  const app = document.getElementById('app');
  const today = new Date();
  const birthYear = parseDate(person.birthDate).year;
  const age = today.getFullYear() - birthYear;
  const greeting = generateGreeting(person);
  
  let tgLink = '#';
  if (person.telegramId) {
    tgLink = `tg://user?id=${person.telegramId}`;
  } else if (person.telegramUsername) {
    tgLink = `https://t.me/${person.telegramUsername.replace('@', '')}`;
  }

  app.innerHTML = `
    <div style="padding: 10px 0;">
      <button onclick="renderMain()" class="back-btn">← Назад</button>
    </div>
    <div class="person-detail-card">
      <div class="name">${escapeHtml(person.fullName)}</div>
      <div class="age">${age} <span class="age-label">лет</span></div>
      <div class="birth-date">Дата рождения: ${formatDate(new Date(person.birthDate))}</div>
      ${person.group ? `<div class="birth-date">Группа: ${escapeHtml(person.group)}</div>` : ''}
      
      <a href="${tgLink}" target="_blank" class="greet-btn">
        ✈️ Написать в Telegram
      </a>
      
      <div class="greeting-box">
        <div class="greeting-title">Поздравление:</div>
        <div class="greeting-text">${escapeHtml(greeting)}</div>
      </div>
    </div>
  `;
};

// ====== УТИЛИТЫ ======
function formatDate(date) {
  const months = ['января','февраля','марта','апреля','мая','июня',
                  'июля','августа','сентября','октября','ноября','декабря'];
  return `${date.getDate()} ${months[date.getMonth()]} ${date.getFullYear()}`;
}

function getMonthShort(monthNum) {
  const months = ['янв','фев','мар','апр','мая','июн','июл','авг','сен','окт','ноя','дек'];
  return months[monthNum - 1];
}

function parseDate(str) {
  if (!str) return { year: 0, month: 0, day: 0 };
  if (str.includes('-')) {
    const [y, m, d] = str.split('-').map(Number);
    return { year: y, month: m, day: d };
  }
  const [d, m, y] = str.split('.').map(Number);
  return { year: y, month: m, day: d };
}

function getAllMonthPeople(month) {
  return allPeople
    .filter(p => parseDate(p.birthDate).month === month)
    .sort((a, b) => parseDate(a.birthDate).day - parseDate(b.birthDate).day);
}

function getThisWeekPeople(today, list = allPeople) {
  const dayOfWeek = today.getDay();
  const mondayOffset = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  const monday = new Date(today);
  monday.setDate(today.getDate() + mondayOffset);
  monday.setHours(0, 0, 0, 0);
  
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  sunday.setHours(23, 59, 59, 999);

  return list.filter(p => {
    const d = parseDate(p.birthDate);
    const thisYear = today.getFullYear();
    let bd = new Date(thisYear, d.month - 1, d.day);
    return bd >= monday && bd <= sunday;
  }).sort((a, b) => {
    const da = parseDate(a.birthDate);
    const db = parseDate(b.birthDate);
    return da.day - db.day;
  });
}

const GREETING_TEMPLATES = [
  '{name}, с днём рождения! Пусть каждый день приносит что-то хорошее.',
  'Поздравляю, {name}! Желаю здоровья, сил и людей рядом, на которых можно положиться.',
  '{name}, с днём рождения! Пусть этот год будет легче и интереснее предыдущего.',
  'С днём рождения, {name}! Желаю, чтобы задуманное сбывалось без лишних усилий.',
  '{name}, поздравляю! Пусть вокруг будет больше поводов для улыбок.',
  'С днём рождения! {name}, желаю спокойствия, ясности и хороших новостей.',
  '{name}, с праздником! Пусть всё важное получается, а мелочи не расстраивают.',
  'Поздравляю с днём рождения, {name}! Желаю тепла, уюта и верных людей рядом.'
];

function generateGreeting(person) {
  const firstName = person.fullName.split(' ')[1] || person.fullName.split(' ')[0];
  const key = `greet_${person.fullName}`;
  let used = JSON.parse(localStorage.getItem(key) || '[]');

  if (used.length >= GREETING_TEMPLATES.length) used = [];

  const available = GREETING_TEMPLATES
    .map((t, i) => ({ t, i }))
    .filter(x => !used.includes(x.i));

  const pick = available[Math.floor(Math.random() * available.length)];
  used.push(pick.i);
  localStorage.setItem(key, JSON.stringify(used));

  return pick.t.replace('{name}', firstName);
}

function initTheme() {
  const saved = localStorage.getItem('theme');
  if (saved === 'dark') document.documentElement.setAttribute('data-theme', 'dark');
  updateThemeIcon();

  document.getElementById('themeToggle').addEventListener('click', () => {
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    document.documentElement.setAttribute('data-theme', isDark ? 'light' : 'dark');
    localStorage.setItem('theme', isDark ? 'light' : 'dark');
    updateThemeIcon();
  });
}

function updateThemeIcon() {
  const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
  document.querySelector('.theme-icon').textContent = isDark ? '☀️' : '🌙';
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}
