window.WorkspaceNavigation = (() => {
  'use strict';
  const layouts = new WeakMap();
  let unreadCount = 0;

  function paintUnread(root) {
    for (const button of root.querySelectorAll('button[data-view="loop"]')) {
      let badge = button.querySelector('.workspace-unread');
      if (!badge) {
        badge = document.createElement('span');
        badge.className = 'workspace-unread';
        badge.setAttribute('aria-hidden', 'true');
        button.append(badge);
      }
      badge.textContent = unreadCount > 99 ? '99+' : String(unreadCount);
      badge.hidden = unreadCount === 0;
      button.setAttribute(
        'aria-label',
        unreadCount ? `Loop, ${unreadCount} unread messages` : 'Loop',
      );
    }
  }

  function setUnread(count) {
    unreadCount = Math.max(0, Math.floor(Number(count) || 0));
    paintUnread(document);
  }

  function render(root, items, active, icons, desktop = false) {
    const signature = JSON.stringify(items);
    if (layouts.get(root) !== signature) {
      const fragment = document.createDocumentFragment();
      const buttons = new Map(
        items.map(([key, label]) => {
          const button = document.createElement('button');
          button.type = 'button';
          button.dataset.view = key;
          button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + icons[key] + '</svg>';
          const text = document.createElement('span');
          text.textContent =
            desktop && key === 'admin'
              ? 'Administration'
              : desktop && key === 'profile'
                ? 'My account'
                : label;
          button.append(text);
          return [key, button];
        }),
      );
      if (desktop) {
        for (const [label, keys] of [
          ['General', ['clock', 'work', 'portfolio']],
          ['Workforce', ['history', 'loop']],
          ['', ['admin', 'profile']],
        ]) {
          const group = document.createElement('div');
          group.className = label
            ? 'workspace-nav-group'
            : 'workspace-nav-group workspace-nav-account';
          if (label) {
            const heading = document.createElement('p');
            heading.className = 'workspace-nav-label';
            heading.textContent = label;
            group.append(heading);
          }
          for (const key of keys) if (buttons.has(key)) group.append(buttons.get(key));
          fragment.append(group);
        }
      } else for (const button of buttons.values()) fragment.append(button);
      root.replaceChildren(fragment);
      layouts.set(root, signature);
    }
    for (const button of root.querySelectorAll('button[data-view]')) {
      const selected = button.dataset.view === active;
      button.classList.toggle('active', selected);
      if (selected) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    }
    paintUnread(root);
  }

  return { render, setUnread };
})();
