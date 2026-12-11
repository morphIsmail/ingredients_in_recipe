const CONFIG = {
  fontSize: { min: 10, max: 20, step: 1 },
  themeKey: 'theme'
};

const quantityFormat = new Intl.NumberFormat('ru-RU', {
  maximumSignificantDigits: 12,
  useGrouping: false
});
const scientificQuantityFormat = new Intl.NumberFormat('ru-RU', {
  notation: 'scientific',
  maximumSignificantDigits: 12
});
const calculatedQuantityFormat = new Intl.NumberFormat('ru-RU', {
  maximumFractionDigits: 2,
  useGrouping: false
});
const smallCalculatedQuantityFormat = new Intl.NumberFormat('ru-RU', {
  maximumSignificantDigits: 2,
  useGrouping: false
});

const elements = {
  decreaseFontBtn: document.getElementById('decrease_fs_btn'),
  increaseFontBtn: document.getElementById('increase_fs_btn'),
  themeToggle: document.getElementById('change_theme_btn'),
  ingredientForm: document.getElementById('ingredient_form'),
  ingredientError: document.getElementById('ingredient_error'),
  itemName: document.getElementById('item_name'),
  itemCount: document.getElementById('item_count'),
  itemType: document.getElementById('item_type'),
  originalRecipe: document.getElementById('original_recipe'),
  calculateForm: document.getElementById('calculate_form'),
  calculateError: document.getElementById('calculate_error'),
  ratioType: document.getElementById('how_many_times_to_change'),
  ratioValue: document.getElementById('how_many_times'),
  anchorForm: document.getElementById('anchor_form'),
  anchorIngredient: document.getElementById('anchor_ingredient'),
  anchorQuantity: document.getElementById('anchor_quantity'),
  anchorUnit: document.getElementById('anchor_unit'),
  anchorCalculateBtn: document.getElementById('anchor_calculate_btn'),
  anchorHint: document.getElementById('anchor_hint'),
  anchorError: document.getElementById('anchor_error'),
  recipeName: document.getElementById('recipe_name'),
  resultStatus: document.getElementById('result_status'),
  modifiedRecipe: document.getElementById('modified_recipe_body'),
  copyBtn: document.getElementById('copy_btn'),
  copyStatus: document.getElementById('copy_status'),
  copyFallback: document.getElementById('copy_fallback'),
  copyText: document.getElementById('copy_text')
};

const state = {
  ingredients: [],
  nextIngredientId: 1,
  result: null,
  resultSource: null,
  resultIsStale: false
};

function changeFontSize(direction) {
  const currentSize = Number.parseFloat(window.getComputedStyle(document.body).fontSize);
  const nextSize = currentSize + direction * CONFIG.fontSize.step;
  const { min, max } = CONFIG.fontSize;
  document.body.style.fontSize = Math.min(max, Math.max(min, nextSize)) + 'px';
}

function applyTheme(theme) {
  const isDark = theme === 'dark';
  document.documentElement.dataset.bsTheme = theme;
  elements.themeToggle.firstElementChild.className = isDark
    ? 'bi bi-sun-fill'
    : 'bi bi-moon-stars-fill';
  elements.themeToggle.setAttribute('aria-label', isDark
    ? 'Включить светлую тему'
    : 'Включить тёмную тему');
}

function initializeTheme() {
  let theme = 'light';

  try {
    if (localStorage.getItem(CONFIG.themeKey) === 'dark') {
      theme = 'dark';
    }
  } catch {
    // Калькулятор работает и при недоступном хранилище.
  }

  applyTheme(theme);
}

function toggleTheme() {
  const theme = document.documentElement.dataset.bsTheme === 'dark' ? 'light' : 'dark';
  applyTheme(theme);

  try {
    localStorage.setItem(CONFIG.themeKey, theme);
  } catch {
    // Выбранная тема действует до закрытия страницы.
  }
}

function scaleIngredients(ingredients, scaleQuantity) {
  return ingredients.map(ingredient => {
    if (ingredient.quantity === null) {
      return ingredient;
    }

    return { ...ingredient, quantity: scaleQuantity(ingredient) };
  });
}

function formatIngredient({ name, quantity, unit }, format = quantityFormat) {
  if (quantity === null) {
    return name + ' по вкусу';
  }

  const formatter = quantity < 1e-6 || quantity >= 1e12
    ? scientificQuantityFormat
    : format;
  return name + ' ' + formatter.format(quantity) + ' ' + unit;
}

function formatCalculatedIngredient(ingredient) {
  const formatter = ingredient.quantity !== null && ingredient.quantity < 0.01
    ? smallCalculatedQuantityFormat
    : calculatedQuantityFormat;
  return formatIngredient(ingredient, formatter);
}

function renderRecipeList(list, ingredients, formatRow, canRemove = false) {
  const rows = ingredients.map(ingredient => {
    const row = document.createElement('li');
    row.className = 'list-group-item text-break';
    row.textContent = formatRow(ingredient);

    if (canRemove) {
      row.classList.add('d-flex', 'justify-content-between', 'align-items-start', 'gap-2');
      const name = document.createElement('span');
      name.textContent = row.textContent;

      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'btn btn-danger btn-sm flex-shrink-0';
      button.dataset.ingredientId = ingredient.id;
      button.setAttribute('aria-label', 'Удалить: ' + ingredient.name);

      const icon = document.createElement('i');
      icon.className = 'bi bi-trash-fill';
      icon.setAttribute('aria-hidden', 'true');
      button.append(icon);
      row.replaceChildren(name, button);
    }

    return row;
  });

  list.replaceChildren(...rows);
}

function showError(messageElement, message, field) {
  messageElement.textContent = message;
  field?.focus();
}

function clearCopyFeedback() {
  elements.copyStatus.textContent = '';
  elements.copyFallback.hidden = true;
  elements.copyText.value = '';
}

function invalidateResult(source = state.resultSource) {
  if (!state.result || state.resultSource !== source) {
    return;
  }

  clearCopyFeedback();
  state.resultIsStale = true;
  elements.copyBtn.disabled = true;
  elements.resultStatus.textContent = 'Результат устарел. Пересчитайте рецепт.';
}

function getAnchorIngredient() {
  const id = Number(elements.anchorIngredient.value);
  return state.ingredients.find(ingredient => ingredient.id === id && ingredient.quantity !== null);
}

function updateAnchorQuantity(ingredient) {
  elements.anchorQuantity.disabled = !ingredient;
  elements.anchorCalculateBtn.disabled = !ingredient;
  elements.anchorUnit.textContent = ingredient?.unit ?? '';
  elements.anchorUnit.hidden = !ingredient;
}

function updateIngredientLists() {
  renderRecipeList(elements.originalRecipe, state.ingredients, formatIngredient, true);

  const selectedId = elements.anchorIngredient.value;
  const options = state.ingredients.map(ingredient => {
    const option = new Option(formatIngredient(ingredient), ingredient.id);
    option.disabled = ingredient.quantity === null;
    return option;
  });
  const hasChoices = options.some(option => !option.disabled);
  const placeholder = new Option('Выберите ингредиент', '');
  elements.anchorIngredient.replaceChildren(placeholder, ...options);
  elements.anchorIngredient.disabled = !hasChoices;
  elements.anchorHint.textContent = hasChoices
    ? 'Ингредиенты «по вкусу» сохраняются в рецепте.'
    : 'Добавьте ингредиент с количеством больше нуля.';

  elements.anchorIngredient.value = selectedId;
  const selected = getAnchorIngredient();
  if (!selected) {
    elements.anchorIngredient.value = '';
    elements.anchorQuantity.value = '';
  }
  updateAnchorQuantity(selected);

  elements.calculateError.textContent = '';
  elements.anchorError.textContent = '';
  invalidateResult();
}

function addIngredient(event) {
  event.preventDefault();
  const name = elements.itemName.value.trim();
  const quantity = elements.itemCount.valueAsNumber;

  if (!name) {
    showError(elements.ingredientError, 'Введите название ингредиента.', elements.itemName);
    return;
  }

  if (elements.itemCount.validity.badInput ||
      (elements.itemCount.value !== '' && (!Number.isFinite(quantity) || quantity < 0))) {
    showError(elements.ingredientError, 'Введите число от 0 или оставьте поле пустым.', elements.itemCount);
    return;
  }

  if (state.ingredients.some(ingredient => ingredient.name === name)) {
    showError(elements.ingredientError, 'Такой ингредиент уже есть.', elements.itemName);
    return;
  }

  state.ingredients.push({
    id: state.nextIngredientId++,
    name,
    quantity: quantity > 0 ? quantity : null,
    unit: elements.itemType.value
  });

  updateIngredientLists();
  elements.ingredientError.textContent = '';
  elements.itemName.value = '';
  elements.itemCount.value = '';
  elements.itemName.focus();
}

function removeIngredient(event) {
  const button = event.target.closest('button[data-ingredient-id]');
  if (!button) {
    return;
  }

  const id = Number(button.dataset.ingredientId);
  state.ingredients = state.ingredients.filter(ingredient => ingredient.id !== id);
  updateIngredientLists();
  elements.itemName.focus();
}

function calculateRecipe(event) {
  event.preventDefault();
  const ratio = elements.ratioValue.valueAsNumber;

  if (state.ingredients.length === 0) {
    invalidateResult('factor');
    showError(elements.calculateError, 'Добавьте хотя бы один ингредиент.', elements.itemName);
    return;
  }

  if (!Number.isFinite(ratio) || ratio < 1) {
    invalidateResult('factor');
    showError(elements.calculateError, 'Введите конечное число от 1.', elements.ratioValue);
    return;
  }

  const divide = elements.ratioType.value === 'divide';
  const result = scaleIngredients(state.ingredients, ({ quantity }) => divide ? quantity / ratio : quantity * ratio);
  showResult(result, 'factor', elements.calculateError, elements.ratioValue);
}

function calculateByIngredient(event) {
  event.preventDefault();
  const ingredient = getAnchorIngredient();
  if (!ingredient) {
    invalidateResult('ingredient');
    showError(elements.anchorError, 'Выберите ингредиент с количеством больше нуля.', elements.anchorIngredient);
    return;
  }

  const target = elements.anchorQuantity.valueAsNumber;
  if (!Number.isFinite(target) || target <= 0) {
    invalidateResult('ingredient');
    showError(elements.anchorError, 'Введите фактическое количество больше нуля.', elements.anchorQuantity);
    return;
  }

  const ratio = target / ingredient.quantity;
  if (!Number.isFinite(ratio) || ratio <= 0) {
    invalidateResult('ingredient');
    showError(elements.anchorError, 'Пропорция выходит за пределы допустимых чисел. Измените количество.', elements.anchorQuantity);
    return;
  }

  const result = scaleIngredients(state.ingredients, ({ quantity }) => (
    quantity === ingredient.quantity ? target : quantity * ratio
  ));
  showResult(result, 'ingredient', elements.anchorError, elements.anchorQuantity);
}

function showResult(result, source, errorElement, field) {
  if (result.some(({ quantity }) => quantity !== null && (!Number.isFinite(quantity) || quantity === 0))) {
    invalidateResult(source);
    showError(errorElement, 'Результат выходит за пределы допустимых чисел. Измените введённое значение.', field);
    return;
  }

  state.result = result;
  state.resultSource = source;
  state.resultIsStale = false;
  renderRecipeList(elements.modifiedRecipe, result, formatCalculatedIngredient);
  errorElement.textContent = '';
  elements.resultStatus.textContent = source === 'ingredient' ? 'Рецепт рассчитан по ингредиенту.' : 'Рецепт рассчитан.';
  elements.copyBtn.disabled = false;
  clearCopyFeedback();
}

async function copyRecipe() {
  if (!state.result || state.resultIsStale) {
    return;
  }

  const result = state.result;
  const title = elements.recipeName.value.trim();
  const text = [title, ...result.map(formatCalculatedIngredient)].filter(Boolean).join('\n');
  clearCopyFeedback();

  let copied = false;
  try {
    await navigator.clipboard.writeText(text);
    copied = true;
  } catch {
    // При отказе браузера покажем тот же текст для ручного копирования.
  }

  if (result !== state.result || state.resultIsStale || title !== elements.recipeName.value.trim()) {
    return;
  }

  if (copied) {
    elements.copyStatus.textContent = 'Рецепт скопирован.';
  } else {
    elements.copyStatus.textContent = 'Автоматическое копирование недоступно. Скопируйте выделенный текст вручную.';
    elements.copyText.value = text;
    elements.copyFallback.hidden = false;
    elements.copyText.focus();
    elements.copyText.select();
  }
}

function init() {
  elements.decreaseFontBtn.addEventListener('click', () => changeFontSize(-1));
  elements.increaseFontBtn.addEventListener('click', () => changeFontSize(1));
  initializeTheme();
  elements.themeToggle.addEventListener('click', toggleTheme);

  elements.ingredientForm.addEventListener('submit', addIngredient);
  elements.ingredientForm.addEventListener('input', () => {
    elements.ingredientError.textContent = '';
  });
  elements.originalRecipe.addEventListener('click', removeIngredient);

  elements.calculateForm.addEventListener('submit', calculateRecipe);
  elements.calculateForm.addEventListener('input', () => {
    elements.calculateError.textContent = '';
    invalidateResult('factor');
  });
  elements.anchorForm.addEventListener('submit', calculateByIngredient);
  elements.anchorForm.addEventListener('input', event => {
    if (event.target === elements.anchorIngredient) {
      elements.anchorQuantity.value = '';
      updateAnchorQuantity(getAnchorIngredient());
    }

    elements.anchorError.textContent = '';
    invalidateResult('ingredient');
  });
  elements.recipeName.addEventListener('input', clearCopyFeedback);
  elements.copyBtn.addEventListener('click', copyRecipe);
}

init();
