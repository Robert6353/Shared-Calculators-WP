(function (global) {
  function byId(id) {
    return document.getElementById(id);
  }

  function hasSubmittedContactForm() {
    return localStorage.getItem('hasSubmittedContactForm') === 'true';
  }

  function toggleBlurOverlay() {
    const unlocked = hasSubmittedContactForm();
    document.querySelectorAll('.blur-container').forEach((container) => {
      container.classList.toggle('blur-removed', unlocked);
    });
  }

  function markContactFormSubmitted() {
    localStorage.setItem('hasSubmittedContactForm', 'true');
    toggleBlurOverlay();
  }

  function isElementorPopupAvailable() {
    return (
      typeof elementorProFrontend !== 'undefined' &&
      elementorProFrontend.modules?.popup
    );
  }

  function formatCurrency(value, fractionDigits = 0) {
    return `£${Number(value).toLocaleString(undefined, {
      minimumFractionDigits: fractionDigits,
      maximumFractionDigits: fractionDigits,
    })}`;
  }

  function validateInput(element, value, min, max) {
    const valid = Number.isFinite(value) && value >= min && value <= max;
    if (!element) return valid;
    element.classList.toggle('calc-input--invalid', !valid);
    element.style.backgroundColor = valid ? 'white' : '#F8D7DA';
    element.style.color = valid ? 'black' : '#7A1C21';
    return valid;
  }

  function attachPopupObservers() {
    const observer = new MutationObserver(() => {
      const popupForm = document.querySelector('.elementor-popup form');
      if (popupForm) {
        popupForm.addEventListener('submit', markContactFormSubmitted);
        observer.disconnect();
      }
    });

    observer.observe(document.body, { childList: true, subtree: true });

    window.addEventListener('message', (event) => {
      if (
        event.data?.type === 'hsFormCallback' &&
        event.data.eventName === 'onFormSubmitted'
      ) {
        markContactFormSubmitted();
      }
    });
  }

  global.CalcShared = {
    byId,
    hasSubmittedContactForm,
    markContactFormSubmitted,
    toggleBlurOverlay,
    isElementorPopupAvailable,
    formatCurrency,
    validateInput,
    attachPopupObservers,
  };
})(window);