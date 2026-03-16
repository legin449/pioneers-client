// Mobile Navigation Module
(function() {
  'use strict';
  
  const mobileNavToggle = document.getElementById('mobile-nav-toggle');
  const mobileOverlay = document.getElementById('mobile-overlay');
  const sidebar = document.querySelector('.sidebar');
  const channelsPanel = document.querySelector('.channels-panel');
  
  function closeMobileNav() {
    if (sidebar) sidebar.classList.remove('mobile-open');
    if (channelsPanel) channelsPanel.classList.remove('mobile-open');
    if (mobileOverlay) mobileOverlay.classList.remove('mobile-visible');
    const icon = mobileNavToggle?.querySelector('span');
    if (icon) icon.textContent = '☰';
  }
  
  function openMobileNav() {
    if (sidebar) sidebar.classList.add('mobile-open');
    if (channelsPanel) channelsPanel.classList.add('mobile-open');
    if (mobileOverlay) mobileOverlay.classList.add('mobile-visible');
    const icon = mobileNavToggle?.querySelector('span');
    if (icon) icon.textContent = '✕';
  }
  
  function toggleMobileNav() {
    const isOpen = sidebar?.classList.contains('mobile-open');
    if (isOpen) {
      closeMobileNav();
    } else {
      openMobileNav();
    }
  }
  
  if (mobileNavToggle) {
    mobileNavToggle.addEventListener('click', toggleMobileNav);
  }
  
  if (mobileOverlay) {
    mobileOverlay.addEventListener('click', closeMobileNav);
  }
  
  // Close mobile nav on window resize (e.g., rotating device)
  window.addEventListener('resize', () => {
    if (window.innerWidth > 768) {
      closeMobileNav();
    }
  });
  
  // Export for use by other modules
  window.MobileNav = {
    open: openMobileNav,
    close: closeMobileNav,
    toggle: toggleMobileNav
  };
})();
