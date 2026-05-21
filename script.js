'use strict';

/* ══════════════════════════════════════════════
   Дані слотів
══════════════════════════════════════════════ */
const SLOTS = {
  'slot-1': {
    title:      'Ранкова йога',
    time:       'Пн 16 черв · 08:00–09:00',
    type:       'Пряме бронювання',
    isWaitlist: false,
    capacity:   3,
    spots:      2,
  },
  'slot-2': {
    title:      'Вечірній пілатес',
    time:       'Пн 16 черв · 19:00–20:00',
    type:       'Список очікування (черга)',
    isWaitlist: true,
    capacity:   3,
    spots:      0,
  },
  'slot-3': {
    title:      'HIIT тренування',
    time:       'Вт 17 черв · 07:00–08:00',
    type:       'Список очікування (черга)',
    isWaitlist: true,
    capacity:   3,
    spots:      0,
  },
};

// Зберігаємо хто вже записаний: { 'slot-id': Set(['email1', 'email2']) }
const bookings = {
  'slot-1': new Set(),
  'slot-2': new Set(),
  'slot-3': new Set(),
};

/* ══════════════════════════════════════════════
   Словник помилок
══════════════════════════════════════════════ */
const ERRORS = {
  slot_required:       'Оберіть заняття зі списку.',
  name_required:       "Вкажіть ваше повне ім'я.",
  name_short:          "Ім'я має містити щонайменше 2 символи.",
  name_long:           "Ім'я не може перевищувати 100 символів.",
  email_required:      'Вкажіть email для підтвердження черги.',
  email_format:        'Вкажіть email у форматі name@example.com',
  phone_required:      'Вкажіть номер телефону.',
  phone_format:        'Телефон має починатися з +380 і містити 9 цифр.',
  consent_missing:     'Підтвердіть згоду з політикою конфіденційності.',
  waitlist_full:       'Черга на це заняття вже заповнена. Спробуйте інший час.',
  already_in_waitlist: 'Ви вже стоїте в черзі на це заняття.',
  already_booked:      'Ви вже записані на це заняття.',
  server_error:        'Щось пішло не так. Спробуйте ще раз.',
};

/* ══════════════════════════════════════════════
   Мітки полів (для Error Summary)
══════════════════════════════════════════════ */
const FIELD_LABELS = {
  customer_name:  "Повне ім'я",
  customer_email: 'Email',
  customer_phone: 'Телефон',
  consent:        'Згода з політикою',
};

/* ══════════════════════════════════════════════
   Правила валідації
══════════════════════════════════════════════ */
const RULES = {
  customer_name(value) {
    if (!value.trim())            return 'name_required';
    if (value.trim().length < 2)  return 'name_short';
    if (value.trim().length > 100) return 'name_long';
    return null;
  },
  customer_email(value) {
    if (!value.trim()) return 'email_required';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())) return 'email_format';
    return null;
  },
  customer_phone(value) {
    if (!value.trim()) return 'phone_required';
    if (!/^\+380\d{9}$/.test(value.trim())) return 'phone_format';
    return null;
  },
  consent(checked) {
    if (!checked) return 'consent_missing';
    return null;
  },
};

/* ══════════════════════════════════════════════
   Стан форми
══════════════════════════════════════════════ */
const state = {
  currentStep:  1,
  selectedSlot: null,
};

/* ══════════════════════════════════════════════
   Утиліти
══════════════════════════════════════════════ */

/** Анонс для screen reader через прихований live-регіон */
function announce(message) {
  const region = document.getElementById('live-region');
  region.textContent = '';
  setTimeout(() => { region.textContent = message; }, 60);
}

/** Показати inline-помилку під полем */
function showFieldError(fieldId, errorCode) {
  const input   = document.getElementById(fieldId);
  const errorEl = document.getElementById(fieldId + '-error');
  if (!input || !errorEl) return;

  input.classList.add('field__input--error');
  input.setAttribute('aria-invalid', 'true');
  errorEl.textContent = ERRORS[errorCode] || ERRORS.server_error;
  errorEl.removeAttribute('hidden');
}

/** Прибрати inline-помилку під полем */
function clearFieldError(fieldId) {
  const input   = document.getElementById(fieldId);
  const errorEl = document.getElementById(fieldId + '-error');
  if (!input || !errorEl) return;

  input.classList.remove('field__input--error');
  input.removeAttribute('aria-invalid');
  errorEl.textContent = '';
  errorEl.setAttribute('hidden', '');
}

/** Показати або сховати Error Summary */
function showErrorSummary(errors) {
  const summary = document.getElementById('error-summary');
  const list    = document.getElementById('error-summary-list');

  list.innerHTML = '';

  errors.forEach(({ fieldId, errorCode }) => {
    const li = document.createElement('li');
    const a  = document.createElement('a');
    a.href        = '#' + fieldId;
    a.textContent = FIELD_LABELS[fieldId] + ': ' + (ERRORS[errorCode] || ERRORS.server_error);
    li.appendChild(a);
    list.appendChild(li);
  });

  summary.removeAttribute('hidden');
  summary.focus();
  announce(`Знайдено ${errors.length} помилок. Перевірте форму.`);
}

function hideErrorSummary() {
  const summary = document.getElementById('error-summary');
  summary.setAttribute('hidden', '');
  document.getElementById('error-summary-list').innerHTML = '';
}

/* ══════════════════════════════════════════════
   Навігація між кроками
══════════════════════════════════════════════ */
function goToStep(stepNumber) {
  // Ховаємо поточний крок
  const currentSection = document.getElementById('step-' + state.currentStep);
  if (currentSection) currentSection.setAttribute('hidden', '');

  // Оновлюємо прогрес-індикатор
  [1, 2, 3].forEach(n => {
    const item = document.getElementById('progress-step-' + n);
    item.classList.remove('progress__item--active', 'progress__item--done');
    item.removeAttribute('aria-current');

    if (n === stepNumber) {
      item.classList.add('progress__item--active');
      item.setAttribute('aria-current', 'step');
    } else if (n < stepNumber) {
      item.classList.add('progress__item--done');
    }
  });

  // Показуємо новий крок
  state.currentStep = stepNumber;
  const nextSection = document.getElementById('step-' + stepNumber);
  if (nextSection) {
    nextSection.removeAttribute('hidden');

    // Переміщуємо фокус на заголовок кроку
    setTimeout(() => {
      const heading = nextSection.querySelector('h1');
      if (heading) {
        heading.setAttribute('tabindex', '-1');
        heading.focus();
      }
    }, 50);
  }
}

/* ══════════════════════════════════════════════
   КРОК 1 — логіка
══════════════════════════════════════════════ */
function handleStep1Next() {
  const selected = document.querySelector('input[name="slot"]:checked');

  if (!selected) {
    const errorEl = document.getElementById('slot-error');
    errorEl.removeAttribute('hidden');
    errorEl.focus();
    announce(ERRORS.slot_required);
    // Аналітика
    trackEvent('form_error', { field: 'slot', error_code: 'slot_required', step: 1 });
    return;
  }

  // Ховаємо помилку якщо була
  document.getElementById('slot-error').setAttribute('hidden', '');

  state.selectedSlot = selected.value;

  // Заповнюємо підзаголовок кроку 2
  const slot      = SLOTS[state.selectedSlot];
  const subtitle  = document.getElementById('step-2-subtitle');
  subtitle.textContent = slot.isWaitlist
    ? `Усі місця на «${slot.title}» зайняті. Ви станете в список очікування — ми повідомимо вас якщо місце звільниться.`
    : `Ви бронюєте місце на «${slot.title}». Заповніть контактні дані для підтвердження.`;

  // Аналітика
  trackEvent('slot_selected', { slot_id: state.selectedSlot, slot_type: slot.type, step: 1 });
  trackEvent('step_complete', { step: 1 });

  goToStep(2);
  announce('Крок 2 з 3: Ваші контактні дані');
}

/* ══════════════════════════════════════════════
   КРОК 2 — валідація і логіка
══════════════════════════════════════════════ */

/** Валідація одного поля (текстові поля) */
function validateTextField(fieldId) {
  const input     = document.getElementById(fieldId);
  const errorCode = RULES[fieldId](input.value);
  if (errorCode) {
    showFieldError(fieldId, errorCode);
  } else {
    clearFieldError(fieldId);
  }
  return errorCode;
}

/** Валідація checkbox */
function validateConsent() {
  const checkbox  = document.getElementById('consent');
  const errorCode = RULES.consent(checkbox.checked);
  const errorEl   = document.getElementById('consent-error');

  if (errorCode) {
    checkbox.setAttribute('aria-invalid', 'true');
    errorEl.textContent = ERRORS[errorCode];
    errorEl.removeAttribute('hidden');
  } else {
    checkbox.removeAttribute('aria-invalid');
    errorEl.setAttribute('hidden', '');
    errorEl.textContent = '';
  }
  return errorCode;
}

/** Валідація всієї форми при submit */
function validateStep2() {
  const textFields = ['customer_name', 'customer_email', 'customer_phone'];
  const errors     = [];

  textFields.forEach(fieldId => {
    const errorCode = validateTextField(fieldId);
    if (errorCode) errors.push({ fieldId, errorCode });
  });

  const consentError = validateConsent();
  if (consentError) errors.push({ fieldId: 'consent', errorCode: consentError });

  return errors;
}

function handleStep2Next() {
  const errors = validateStep2();

  if (errors.length > 0) {
    showErrorSummary(errors);
    // Аналітика
    errors.forEach(({ fieldId, errorCode }) => {
      trackEvent('form_error', { field: fieldId, error_code: errorCode, step: 2 });
    });
    return;
  }

  hideErrorSummary();
  fillConfirmation();

  trackEvent('step_complete', { step: 2 });

  goToStep(3);
  announce('Крок 3 з 3: Підтвердження даних');
}

function handleStep2Back() {
  hideErrorSummary();
  goToStep(1);
  announce('Крок 1 з 3: Вибір заняття');
}

/* ══════════════════════════════════════════════
   КРОК 3 — підтвердження і submit
══════════════════════════════════════════════ */
function fillConfirmation() {
  const slot = SLOTS[state.selectedSlot];
  document.getElementById('confirm-slot').textContent  = slot.title;
  document.getElementById('confirm-time').textContent  = slot.time;
  document.getElementById('confirm-type').textContent  = slot.type;
  document.getElementById('confirm-name').textContent  = document.getElementById('customer_name').value;
  document.getElementById('confirm-email').textContent = document.getElementById('customer_email').value;

  // Показуємо правильну нотатку залежно від типу запису
  const noteBooking  = document.getElementById('note-booking');
  const noteWaitlist = document.getElementById('note-waitlist');
  if (slot.isWaitlist) {
    noteBooking.setAttribute('hidden', '');
    noteWaitlist.removeAttribute('hidden');
  } else {
    noteWaitlist.setAttribute('hidden', '');
    noteBooking.removeAttribute('hidden');
  }
}

function handleStep3Back() {
  document.getElementById('confirm-server-error').setAttribute('hidden', '');
  goToStep(2);
  announce('Крок 2 з 3: Ваші контактні дані');
}

function handleSubmit() {
  const btn       = document.getElementById('btn-submit');
  const serverErr = document.getElementById('confirm-server-error');
  const email     = document.getElementById('customer_email').value.trim().toLowerCase();
  const slotId    = state.selectedSlot;
  const slot      = SLOTS[slotId];

  btn.disabled    = true;
  btn.textContent = 'Відправка…';
  serverErr.setAttribute('hidden', '');

  // Симуляція API-запиту (1.2 сек)
  setTimeout(() => {
    showSuccess();

    trackEvent('form_submit_success', {
      slot_id:     slotId,
      slot_type:   slot.type,
      is_waitlist: slot.isWaitlist,
    });

  }, 1200);
}

/** Оновлює бейдж слота на кроці 1 після бронювання */
function updateSlotBadge(slotId) {
  const slot      = SLOTS[slotId];
  const badgeEl   = document.querySelector(`#slot-card-${slotId.replace('slot-', '')} .slot-card__badge`);
  if (!badgeEl) return;

  if (slot.spots <= 0) {
    badgeEl.textContent = 'Черга';
    badgeEl.className   = 'slot-card__badge slot-card__badge--full';
  } else {
    badgeEl.textContent = slot.spots === 1 ? '1 місце' : `${slot.spots} місця`;
    badgeEl.className   = 'slot-card__badge slot-card__badge--available';
  }
}

function showSuccess() {
  const slot  = SLOTS[state.selectedSlot];
  const email = document.getElementById('customer_email').value;

  // Ховаємо прогрес-індикатор
  document.querySelector('.progress').setAttribute('hidden', '');

  // Ховаємо крок 3 явно
  document.getElementById('step-3').setAttribute('hidden', '');

  // Заголовок і контент залежно від типу запису
  const heading = document.getElementById('success-heading');

  if (slot.isWaitlist) {
    heading.textContent = 'Ви в черзі!';
    document.getElementById('success-email-waitlist').textContent = email;
    document.getElementById('success-waitlist').removeAttribute('hidden');
    document.getElementById('success-booked').setAttribute('hidden', '');
    announce('Ви успішно стали в чергу. Перевірте пошту — ми повідомимо вас коли місце звільниться.');
  } else {
    heading.textContent = 'Запис підтверджено!';
    document.getElementById('success-email-booked').textContent = email;
    document.getElementById('success-booked').removeAttribute('hidden');
    document.getElementById('success-waitlist').setAttribute('hidden', '');
    announce('Ваше місце заброньовано. Підтвердження надіслано на вашу пошту.');
  }

  // Показуємо екран успіху
  const screen = document.getElementById('success-screen');
  screen.removeAttribute('hidden');

  // Фокус на заголовок
  setTimeout(() => {
    heading.setAttribute('tabindex', '-1');
    heading.focus();
  }, 50);
}

/* ══════════════════════════════════════════════
   Автоформатування телефону
══════════════════════════════════════════════ */
function handlePhoneInput(e) {
  let value = e.target.value.replace(/[^\d+]/g, '');

  // Якщо починається з 0 — підставляємо +380
  if (value.startsWith('0')) {
    value = '+380' + value.slice(1);
  }
  // Якщо починається з 380 без плюса — додаємо плюс
  if (value.startsWith('380') && !value.startsWith('+')) {
    value = '+' + value;
  }

  e.target.value = value;
}

/* ══════════════════════════════════════════════
   Аналітика (заглушки)
══════════════════════════════════════════════ */
function trackEvent(eventName, params) {
  console.log('[Analytics]', eventName, params);
}

/* ══════════════════════════════════════════════
   Abandon tracking (покидання сторінки)
══════════════════════════════════════════════ */
window.addEventListener('beforeunload', () => {
  if (state.currentStep < 3) {
    trackEvent('abandon_step', {
      step:          state.currentStep,
      selected_slot: state.selectedSlot,
    });
  }
});

/* ══════════════════════════════════════════════
   Ініціалізація — прив'язка подій
══════════════════════════════════════════════ */
document.addEventListener('DOMContentLoaded', () => {

  // ── Крок 1 ──────────────────────────────────
  document.getElementById('btn-step1-next')
    .addEventListener('click', handleStep1Next);

  // ── Крок 2 ──────────────────────────────────
  document.getElementById('btn-step2-next')
    .addEventListener('click', handleStep2Next);

  document.getElementById('btn-step2-back')
    .addEventListener('click', handleStep2Back);

  // onBlur валідація для текстових полів
  ['customer_name', 'customer_email', 'customer_phone'].forEach(fieldId => {
    const input = document.getElementById(fieldId);

    input.addEventListener('blur', () => {
      validateTextField(fieldId);
      trackEvent('field_focus', { field: fieldId, step: 2 });
    });

    // Очищаємо помилку коли починають виправляти
    input.addEventListener('input', () => {
      if (input.classList.contains('field__input--error')) {
        const errorCode = RULES[fieldId](input.value);
        if (!errorCode) clearFieldError(fieldId);
      }
    });
  });

  // Автоформат телефону
  document.getElementById('customer_phone')
    .addEventListener('input', handlePhoneInput);

  // Очищаємо помилку consent при зміні
  document.getElementById('consent')
    .addEventListener('change', () => {
      const checked = document.getElementById('consent').checked;
      if (checked) {
        document.getElementById('consent').removeAttribute('aria-invalid');
        const errorEl = document.getElementById('consent-error');
        errorEl.setAttribute('hidden', '');
        errorEl.textContent = '';
      }
    });

  // ── Крок 3 ──────────────────────────────────
  document.getElementById('btn-step3-back')
    .addEventListener('click', handleStep3Back);

  document.getElementById('btn-submit')
    .addEventListener('click', handleSubmit);

  // Кнопка "Змінити дані" повертає на крок 1
  document.getElementById('btn-edit-data')
    .addEventListener('click', () => {
      goToStep(1);
      announce('Крок 1 з 3: Вибір заняття');
    });

});