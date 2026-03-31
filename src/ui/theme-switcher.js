/**
 * Theme Switcher Module
 * Manages theme switching between macOS Dark, macOS Light, and Discord themes
 */

const THEME_KEY = 'electroneers-theme';
const THEMES = {
  'macos-dark': {
    name: 'macOS Dark',
    description: 'Elegant dark theme inspired by macOS Big Sur'
  },
  'macos-light': {
    name: 'macOS Light',
    description: 'Clean light theme inspired by macOS Big Sur'
  },
  'discord': {
    name: 'Discord',
    description: 'Classic Discord-style dark theme'
  }
};

let currentTheme = 'macos-dark';
let themeSwitcherModal = null;
let themeSwitcherButton = null;
let themeSwitcherClose = null;
let themeOptions = null;

/**
 * Initialize theme from localStorage or default
 */
function initTheme() {
  const savedTheme = localStorage.getItem(THEME_KEY);
  if (savedTheme && THEMES[savedTheme]) {
    currentTheme = savedTheme;
  }
  applyTheme(currentTheme);
}

/**
 * Apply theme to document
 * @param {string} theme - Theme name
 */
function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  currentTheme = theme;
  localStorage.setItem(THEME_KEY, theme);
  
  // Update active state in theme options
  if (themeOptions) {
    themeOptions.forEach(option => {
      if (option.dataset.theme === theme) {
        option.classList.add('active');
      } else {
        option.classList.remove('active');
      }
    });
  }
}

/**
 * Open theme switcher modal
 */
function openThemeSwitcher() {
  if (themeSwitcherModal) {
    themeSwitcherModal.classList.remove('hidden');
    // Update active state
    applyTheme(currentTheme);
  }
}

/**
 * Close theme switcher modal
 */
function closeThemeSwitcher() {
  if (themeSwitcherModal) {
    themeSwitcherModal.classList.add('hidden');
  }
}

/**
 * Handle theme option click
 * @param {Event} event - Click event
 */
function handleThemeOptionClick(event) {
  const option = event.currentTarget;
  const theme = option.dataset.theme;
  
  if (theme && THEMES[theme]) {
    applyTheme(theme);
  }
}

/**
 * Handle click outside modal
 * @param {Event} event - Click event
 */
function handleModalBackdropClick(event) {
  if (event.target === themeSwitcherModal) {
    closeThemeSwitcher();
  }
}

/**
 * Handle keyboard escape
 * @param {KeyboardEvent} event
 */
function handleKeyDown(event) {
  if (event.key === 'Escape' && themeSwitcherModal && !themeSwitcherModal.classList.contains('hidden')) {
    closeThemeSwitcher();
  }
}

/**
 * Initialize theme switcher module
 */
function init() {
  // Initialize theme
  initTheme();
  
  // Get DOM elements
  themeSwitcherModal = document.getElementById('theme-switcher-modal');
  themeSwitcherButton = document.getElementById('theme-switcher-button');
  themeSwitcherClose = document.getElementById('theme-switcher-close');
  themeOptions = document.querySelectorAll('.theme-option');
  
  // Setup event listeners
  if (themeSwitcherButton) {
    themeSwitcherButton.addEventListener('click', openThemeSwitcher);
  }
  
  if (themeSwitcherClose) {
    themeSwitcherClose.addEventListener('click', closeThemeSwitcher);
  }
  
  if (themeSwitcherModal) {
    themeSwitcherModal.addEventListener('click', handleModalBackdropClick);
  }
  
  if (themeOptions) {
    themeOptions.forEach(option => {
      option.addEventListener('click', handleThemeOptionClick);
    });
  }
  
  // Handle escape key
  document.addEventListener('keydown', handleKeyDown);
}

/**
 * Get current theme
 * @returns {string} Current theme name
 */
function getCurrentTheme() {
  return currentTheme;
}

/**
 * Get all available themes
 * @returns {Object} Theme definitions
 */
function getThemes() {
  return { ...THEMES };
}

export {
  init,
  applyTheme,
  getCurrentTheme,
  getThemes,
  openThemeSwitcher,
  closeThemeSwitcher
};