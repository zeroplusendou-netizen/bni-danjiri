/* BNI Danjiri: keep actual portrait photos ahead of unregistered avatars within each category. */
(() => {
  'use strict';
  function reorderMembers() {
    document.querySelectorAll('.category-section .members-grid').forEach(grid => {
      const cards = Array.from(grid.children).filter(el => el.classList.contains('member-card'));
      const hasPortrait = card => {
        const img = card.querySelector('img.avatar-img');
        if (!img) return false;
        const source = img.getAttribute('src') || '';
        return !!source && !source.includes('member-avatar-placeholder');
      };
      cards.sort((a, b) => Number(hasPortrait(b)) - Number(hasPortrait(a)));
      cards.forEach(card => grid.appendChild(card));
    });
  }
  if (document.readyState === 'loading')
    document.addEventListener('DOMContentLoaded', reorderMembers, {once: true});
  else reorderMembers();
})();
