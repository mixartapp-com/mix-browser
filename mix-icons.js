(function () {
  window.MIX_ICONS_SVG = `<svg xmlns="http://www.w3.org/2000/svg" style="display:none" aria-hidden="true">
    <defs>
      <linearGradient id="mix-g1" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#38bdf8"/><stop offset="1" stop-color="#8b5cf6"/></linearGradient>
      <linearGradient id="mix-g2" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#e2e8f0"/><stop offset="1" stop-color="#64748b"/></linearGradient>
      <linearGradient id="mix-g3" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#fde68a"/><stop offset="1" stop-color="#f87171"/></linearGradient>
      <filter id="mix-shadow"><feDropShadow dx="0" dy="1.5" stdDeviation="1.6" flood-color="#000" flood-opacity="0.28"/></filter>
      <radialGradient id="mix-h1" cx="30%" cy="25%" r="70%"><stop stop-color="#fff" stop-opacity="0.18"/><stop offset="100%" stop-color="#fff" stop-opacity="0"/></radialGradient>
    </defs>
    <!-- 1. Поиск по данным (uds) -->
    <symbol id="mix-icon-uds" viewBox="0 0 24 24">
      <g filter="url(#mix-shadow)">
        <rect x="2" y="4.5" width="20" height="15" rx="4" ry="4" fill="url(#mix-g1)"><animate attributeName="ry" from="4" to="6" dur="3s" repeatCount="indefinite"/></rect>
        <rect x="4.5" y="7" width="11" height="10" rx="2" ry="2" fill="url(#mix-g2)" stroke="url(#mix-g1)" stroke-width="1"/>
        <rect x="4.5" y="7" width="11" height="3" rx="1.5" fill="#fff" fill-opacity="0.25"/>
        <line x1="5" y1="12" x2="9" y2="12" stroke="#fff" stroke-width="1.2" stroke-opacity="0.6"/>
        <line x1="5" y1="15" x2="12" y2="15" stroke="#fff" stroke-width="1.2" stroke-opacity="0.6"/>
      </g>
    </symbol>
    <!-- 2. Сжатие данных (compress) -->
    <symbol id="mix-icon-compress" viewBox="0 0 24 24">
      <g filter="url(#mix-shadow)">
        <rect x="4" y="3" width="16" height="18" rx="4" ry="4" fill="url(#mix-g2)" stroke="url(#mix-g1)" stroke-width="1.2"/>
        <rect x="4" y="3" width="16" height="6" rx="3" ry="3" fill="url(#mix-g1)" opacity="0.8"/>
        <path d="M9 14 L12 14 M12 14 L15 14 M12 14 L12 17 M12 14 L12 11" stroke="url(#mix-g1)" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
      </g>
    </symbol>
    <!-- 3. Новости (news) -->
    <symbol id="mix-icon-news" viewBox="0 0 24 24">
      <g filter="url(#mix-shadow)">
        <rect x="4" y="4" width="16" height="16" rx="4" ry="4" fill="url(#mix-g2)" stroke="url(#mix-g1)" stroke-width="1.2"/>
        <path d="M4.5 11.5 L19.5 11.5" stroke="url(#mix-g1)" stroke-width="1.5"/>
        <circle cx="6.5" cy="7.5" r="1.6" fill="url(#mix-g1)"/>
        <line x1="7.5" y1="14.5" x2="15.5" y2="14.5" stroke="#fff" stroke-width="1.2" stroke-opacity="0.7"/>
        <line x1="7.5" y1="17" x2="12.5" y2="17" stroke="#fff" stroke-width="1.2" stroke-opacity="0.5"/>
      </g>
    </symbol>
    <!-- 4. Печать (print) -->
    <symbol id="mix-icon-print" viewBox="0 0 24 24">
      <g filter="url(#mix-shadow)">
        <rect x="6" y="3" width="12" height="3.5" rx="1" fill="url(#mix-g1)"/>
        <rect x="6" y="6.5" width="12" height="10" rx="2" fill="url(#mix-g2)" stroke="url(#mix-g1)" stroke-width="1"/>
        <rect x="6" y="6.5" width="12" height="6" fill="#fff" fill-opacity="0.15"/>
        <rect x="6" y="12.5" width="12" height="4" fill="url(#mix-g2)"/>
        <path d="M6 9 L6 11" stroke="url(#mix-g1)" stroke-width="1.2" stroke-linecap="round"/>
      </g>
    </symbol>
    <!-- 5. Режим чтения (reader) -->
    <symbol id="mix-icon-reader" viewBox="0 0 24 24">
      <g filter="url(#mix-shadow)">
        <path d="M8 3.5 L13 3 L14.5 5 L10 6 L8 3.5 Z" fill="url(#mix-g1)"/>
        <rect x="8" y="5" width="11" height="15" rx="2.5" fill="url(#mix-g2)" stroke="url(#mix-g1)" stroke-width="1"/>
        <rect x="8" y="5" width="11" height="4" rx="1" fill="#fff" fill-opacity="0.2"/>
        <line x1="11" y1="12" x2="16" y2="12" stroke="#fff" stroke-width="1.2" stroke-opacity="0.6"/>
        <line x1="11" y1="16" x2="14" y2="16" stroke="#fff" stroke-width="1.2" stroke-opacity="0.5"/>
        <path d="M9 7.5 L15 7.5" stroke="#fff" stroke-width="1.2" stroke-opacity="0.5"/>
      </g>
    </symbol>
    <!-- 6. Масштаб (zoom) -->
    <symbol id="mix-icon-zoom" viewBox="0 0 24 24">
      <g filter="url(#mix-shadow)">
        <circle cx="12" cy="12" r="6.2" fill="url(#mix-g1)" stroke="#fff" stroke-width="0.8" stroke-opacity="0.5"/>
        <circle cx="12" cy="12" r="2.4" fill="url(#mix-g2)" stroke="url(#mix-g1)" stroke-width="1.4"/>
        <circle cx="12" cy="12" r="2.4" fill="radial-gradient(circle, #fff 0%, #38bdf8 60%)" opacity="0.35"/>
        <path d="M15 15 L19 19 M19 19 L15 22.5 M19 19 L22.5 19" stroke="#fff" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
      </g>
    </symbol>
    <!-- 7. Новое окно (window) -->
    <symbol id="mix-icon-window" viewBox="0 0 24 24">
      <g filter="url(#mix-shadow)">
        <rect x="4" y="5" width="16" height="14" rx="3" fill="url(#mix-g2)" stroke="url(#mix-g1)" stroke-width="1.2"/>
        <path d="M4 10 L20 10" stroke="url(#mix-g1)" stroke-width="1.4"/>
        <circle cx="6.5" cy="7.5" r="1.4" fill="#fff" fill-opacity="0.5"/>
        <circle cx="9" cy="7.5" r="1.4" fill="#fff" fill-opacity="0.5"/>
        <circle cx="11.5" cy="7.5" r="1.4" fill="#fff" fill-opacity="0.5"/>
        <rect x="6" y="13.5" width="4" height="4" rx="1" fill="url(#mix-g1)" opacity="0.8"/>
        <rect x="10.5" y="13.5" width="4" height="4" rx="1" fill="#fff" fill-opacity="0.4"/>
      </g>
    </symbol>
    <!-- 8. Очистить данные (trash) -->
    <symbol id="mix-icon-trash" viewBox="0 0 24 24">
      <g filter="url(#mix-shadow)">
        <path d="M8 4.5 L9.2 3.5 L11.2 6 L12.8 6 L14.8 3.5 L16 4.5 L14.6 8 L9.4 8 Z" fill="url(#mix-g2)" stroke="url(#mix-g1)" stroke-width="1.2"/>
        <rect x="8.8" y="8" width="6.4" height="11.5" rx="2.4" fill="url(#mix-g2)" stroke="url(#mix-g1)" stroke-width="1.2"/>
        <rect x="9.2" y="9.5" width="2" height="2" rx="1" fill="url(#mix-g3)"/>
        <rect x="13" y="9.5" width="2" height="2" rx="1" fill="url(#mix-g3)"/>
        <rect x="9.2" y="14" width="2" height="2" rx="1" fill="url(#mix-g3)"/>
        <rect x="13" y="14" width="2" height="2" rx="1" fill="url(#mix-g3)"/>
        <rect x="9.2" y="18.5" width="2" height="2" rx="1" fill="url(#mix-g3)"/>
        <rect x="13" y="18.5" width="2" height="2" rx="1" fill="url(#mix-g3)"/>
        <line x1="7.5" y1="8" x2="7.5" y2="21" stroke="url(#mix-g1)" stroke-width="1.4" stroke-linecap="round"/>
        <line x1="16.5" y1="8" x2="16.5" y2="21" stroke="url(#mix-g1)" stroke-width="1.4" stroke-linecap="round"/>
      </g>
    </symbol>
    <!-- 9. Настройки (settings) -->
    <symbol id="mix-icon-settings" viewBox="0 0 24 24">
      <g filter="url(#mix-shadow)">
        <circle cx="12" cy="4" r="2.5" fill="#fff" fill-opacity="0.45"/>
        <circle cx="12" cy="20" r="2.5" fill="#fff" fill-opacity="0.35"/>
        <circle cx="4" cy="10" r="2.4" fill="#fff" fill-opacity="0.55"/>
        <circle cx="20" cy="10" r="2.4" fill="#fff" fill-opacity="0.25"/>
        <circle cx="4.5" cy="18.5" r="2" fill="#fff" fill-opacity="0.4"/>
        <circle cx="19.5" cy="5.5" r="2" fill="#fff" fill-opacity="0.5"/>
        <circle cx="12" cy="12" r="5.6" fill="url(#mix-g2)" stroke="url(#mix-g1)" stroke-width="1.4"/>
        <circle cx="12" cy="12" r="3.2" fill="url(#mix-g2)" stroke="url(#mix-g1)" stroke-width="1.2"/>
        <circle cx="12" cy="12" r="1.2" fill="url(#mix-g1)"/>
      </g>
    </symbol>
    <!-- 10. Клавиатура (keyboard) -->
    <symbol id="mix-icon-keyboard" viewBox="0 0 24 24">
      <g filter="url(#mix-shadow)">
        <rect x="4" y="6.5" width="16" height="11" rx="2.5" fill="url(#mix-g2)" stroke="url(#mix-g1)" stroke-width="1.2"/>
        <g stroke="url(#mix-g1)" stroke-width="1.4" fill="none" stroke-linecap="round">
          <line x1="7" y1="16" x2="17" y2="16"/>
          <line x1="8.5" y1="11" x2="8.5" y2="11" stroke-width="2.4"/>
          <line x1="15.5" y1="11" x2="15.5" y2="11" stroke-width="2.4"/>
          <line x1="12.5" y1="11" x2="12.5" y2="11" stroke-width="2.2"/>
        </g>
        <rect x="11.5" y="12.5" width="1.8" height="1.8" rx="1" fill="url(#mix-g1)"?>
        <rect x="15" y="12.5" width="1.8" height="1.8" rx="1" fill="#fff" fill-opacity="0.5"/>
        <rect x="6.5" y="12.5" width="1.8" height="1.8" rx="1" fill="#fff" fill-opacity="0.4"/>
        <rect x="9" y="12.5" width="1.8" height="1.8" rx="1" fill="#fff" fill-opacity="0.6"/>
        <rect x="13" y="12.5" width="1.8" height="1.8" rx="1" fill="#fff" fill-opacity="0.3"/>
        <rect x="17.5" y="12.5" width="1.8" height="1.8" rx="1" fill="#fff" fill-opacity="0.5"/>
      </g>
    </symbol>
    <!-- 11. Щит (tor) -->
    <symbol id="mix-icon-shield" viewBox="0 0 24 24">
      <g filter="url(#mix-shadow)">
        <path d="M12 3 L20 7 L18.5 16 L12 20 L5.5 16 L4 7 Z" fill="url(#mix-g2)" stroke="url(#mix-g1)" stroke-width="1.4"/>
        <path d="M12 3 L20 7 L18.5 16 L12 20 L5.5 16 L4 7 Z" fill="#fff" fill-opacity="0.08"/>
        <path d="M12 8.5 L12.6 11.2 L15.2 11.6 L13.2 13 L13.8 15.6 L12 14.6 L10.2 15.6 L10.8 13 L8.8 12.6 L11.4 11.2 Z" fill="url(#mix-g1)" opacity="0.9"/>
      </g>
    </symbol>
    <symbol id="mix-icon-zoom-2" viewBox="0 0 24 24">
      <g filter="url(#mix-shadow)">
        <circle cx="10.5" cy="10.5" r="6" fill="url(#mix-g1)" stroke="#fff" stroke-width="0.7" stroke-opacity="0.5"/>
        <circle cx="10.5" cy="10.5" r="2.4" fill="url(#mix-g2)" stroke="url(#mix-g1)" stroke-width="1.4"/>
        <path d="M13 13 L16.5 16.5 M16.5 16.5 L13.5 20" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/>
      </g>
    </symbol>
    <!-- 12. PDF-документ (pdf) -->
    <symbol id="mix-icon-pdf" viewBox="0 0 24 24">
      <g filter="url(#mix-shadow)">
        <path d="M10 5.5 L12.5 8 L10 8 Z" fill="url(#mix-g1)" stroke="#fff" stroke-width="0.5" stroke-opacity="0.4"/>
        <rect x="8" y="5.5" width="13" height="14" rx="3" fill="url(#mix-g2)" stroke="url(#mix-g1)" stroke-width="1.2"/>
        <line x1="10" y1="7.5" x2="10.5" y2="7.5" stroke="url(#mix-g1)" stroke-width="1.6" stroke-linecap="round"/>
        <line x1="10" y1="9.5" x2="12.5" y2="9.5" stroke="url(#mix-g1)" stroke-width="1.2"/>
        <line x1="10" y1="11.5" x2="12.5" y2="11.5" stroke="url(#mix-g1)" stroke-width="1.2"/>
        <line x1="10" y1="13.5" x2="11.5" y2="13.5" stroke="url(#mix-g1)" stroke-width="1.2"/>
        <line x1="10" y1="16" x2="10" y2="18" stroke="#fff" stroke-width="1.2" stroke-opacity="0.5"/>
      </g>
    </symbol>
    <!-- 13. Инкогнито (spy) -->
    <symbol id="mix-icon-incognito" viewBox="0 0 24 24">
      <g filter="url(#mix-shadow)">
        <path d="M5.5 10.5 L18.5 10.5 L20 17 L4 17 Z" fill="url(#mix-g2)" stroke="url(#mix-g1)" stroke-width="1.2"/>
        <circle cx="7.5" cy="9.5" r="2.2" fill="url(#mix-g2)" stroke="url(#mix-g1)" stroke-width="1.2"/>
        <circle cx="16.5" cy="9.5" r="2.2" fill="url(#mix-g2)" stroke="url(#mix-g1)" stroke-width="1.2"/>
        <path d="M8.2 9.5 L8.8 10.6 L7.8 10.6 Z M15.5 9.5 L16.1 10.6 L15.1 10.6 Z" fill="url(#mix-g1)" opacity="0.85"/>
        <circle cx="12" cy="12.5" r="1.5" fill="url(#mix-g1)" opacity="0.8"/>
      </g>
    </symbol>
    <!-- 14. Закрыть вкладку (X) -->
    <symbol id="mix-icon-close" viewBox="0 0 24 24">
      <g filter="url(#mix-shadow)">
        <path d="M7 7 L17 17 M17 7 L7 17" stroke="url(#mix-g1)" stroke-width="2.4" stroke-linecap="round"/>
      </g>
    </symbol>
    <!-- 15. Новая вкладка (+) -->
    <symbol id="mix-icon-plus" viewBox="0 0 24 24">
      <g filter="url(#mix-shadow)">
        <rect x="10" y="5" width="4" height="14" rx="2" fill="url(#mix-g1)"/>
        <rect x="5" y="10" width="14" height="4" rx="2" fill="url(#mix-g1)"/>
        <path d="M9 5 L9 5" stroke="url(#mix-g1)" stroke-width="2"/>
      </g>
    </symbol>
    <!-- 16. Навигация назад (back) -->
    <symbol id="mix-icon-back" viewBox="0 0 24 24">
      <g filter="url(#mix-shadow)">
        <line x1="20" y1="12" x2="5" y2="12" stroke="url(#mix-g1)" stroke-width="1.2" stroke-linecap="round"/>
        <path d="M12 5l-7 7 7 7" stroke="url(#mix-g1)" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>
      </g>
    </symbol>
    <!-- 17. Навигация вперёд (forward) -->
    <symbol id="mix-icon-forward" viewBox="0 0 24 24">
      <g filter="url(#mix-shadow)">
        <line x1="4" y1="12" x2="19" y2="12" stroke="url(#mix-g1)" stroke-width="1.2" stroke-linecap="round"/>
        <path d="M12 19l7-7-7-7" stroke="url(#mix-g1)" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>
      </g>
    </symbol>
    <!-- 18. Перезагрузить (reload) -->
    <symbol id="mix-icon-reload" viewBox="0 0 24 24">
      <g filter="url(#mix-shadow)">
        <path d="M13.5 4.5a7.5 7.5 0 1 0 5.6 2.6" stroke="url(#mix-g1)" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
      </g>
    </symbol>
    <!-- 19. Перейти вперёд (go) -->
    <symbol id="mix-icon-go" viewBox="0 0 24 24">
      <g filter="url(#mix-shadow)">
        <line x1="5" y1="12" x2="19" y2="12" stroke="url(#mix-g1)" stroke-width="1.2" stroke-linecap="round"/>
        <path d="M12 5l7 7-7 7" stroke="url(#mix-g1)" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>
      </g>
    </symbol>
    <!-- 20. Скриншот страницы (camera) -->
    <symbol id="mix-icon-shot" viewBox="0 0 24 24">
      <g filter="url(#mix-shadow)">
        <rect x="4" y="6" width="16" height="12" rx="3" stroke="url(#mix-g1)" stroke-width="1.2"/>
        <circle cx="12" cy="12" r="4" fill="url(#mix-g1)"/>
      </g>
    </symbol>
    <!-- 21. Скриншот области (frame) -->
    <symbol id="mix-icon-shot-area" viewBox="0 0 24 24">
      <g filter="url(#mix-shadow)">
        <rect x="7" y="7" width="12" height="12" rx="2" stroke="url(#mix-g1)" stroke-width="1.2"/>
        <rect x="10" y="10" width="6" height="6" rx="1" stroke="url(#mix-g1)" stroke-width="1.2" stroke-dasharray="2 2"/>
      </g>
    </symbol>
  </svg>`;

  // --- Icons8 3D Fluency (PNG) — https://icons8.com/icons/3d-fluency ---
  window.applyIcon = function (el, id) {
    if (!el) return;
    el.innerHTML = '<img src="assets/mix-icons/' + id + '.png" class="mix-icon" width="24" height="24" alt="">';
  };

  // Иконки из своего SVG-набора — для тех, где нет PNG в 3D Fluency
  window.applyIconSvg = function (el, id) {
    if (!el) return;
    el.innerHTML = '<svg class="mix-icon" width="18" height="18" viewBox="0 0 24 24" fill="none"><use href="#mix-icon-' + id + '"></use></svg>';
  };

  window.renderIcons = function () {
    var d = document.createElement('div');
    d.className = 'mix-icons-defs';
    d.innerHTML = window.MIX_ICONS_SVG;
    document.body.appendChild(d);
    document.head.insertAdjacentHTML('beforeend', '<style>.mix-icon{width:20px;height:20px;display:inline-flex;align-items:center;justify-content:center;vertical-align:-4px;object-fit:contain;}</style>');
    // Icons8 3D Fluency — PNG по контексту кнопок
    applyIcon(elBtnBack, 'back');
    applyIcon(elBtnForward, 'forward');
    applyIcon(elBtnReload, 'reload');
    applyIcon(elBtnGo, 'go');
    applyIcon(elBtnShot, 'shot');
    applyIcon(elBtnShotArea, 'shot-area');
    applyIcon(elBtnSettings, 'settings');
    applyIcon(elBtnTor, 'shield');
    applyIcon(elBtnClearData, 'trash');
    applyIcon(elBtnShortcuts, 'keyboard');
    applyIcon(elBtnZoom, 'zoom');
    applyIcon(elBtnNewsFeed, 'news');
    applyIcon(elBtnReader, 'reading');
    // Без PNG в 3D Fluency — свои символы из MIX_ICONS_SVG
    applyIconSvg(elBtnUserDataSearch, 'uds');
    applyIconSvg(elBtnCompressData, 'compress');
    applyIconSvg(elBtnNewWindow, 'window');
    applyIconSvg(elBtnPrint, 'print');
  };

  // Кнопка "+" новая вкладка — иконка Icons8 3D Fluency (PNG)
  document.querySelectorAll('.new-tab').forEach((el) => {
    if (el) el.innerHTML = '<img src="assets/mix-icons/plus.png" class="mix-icon" width="20" height="20" alt="">';
  });
  if (document.readyState === 'complete') window.renderIcons();
  else document.addEventListener('DOMContentLoaded', window.renderIcons);
})();
