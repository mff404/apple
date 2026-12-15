(function () {
    const DATA = window.APPLE_GUIDE_DATA;
    if (!DATA) return;

    const state = {
        activeTab: 'iphone', // 'iphone' | 'watch' | 'airpods' | 'cheatsheets'
        subfilter: 'all',
        searchQuery: '',
        compareIds: [] // max 2 device IDs
    };

    // DOM Elements
    const segmentControl = document.getElementById('categorySegments');
    const segmentIndicator = document.getElementById('segmentIndicator');
    const segmentBtns = document.querySelectorAll('.segment-btn');
    const subfiltersContainer = document.getElementById('subfiltersContainer');
    const subfiltersRow = document.getElementById('subfiltersRow');
    const presetRow = document.getElementById('presetRow');
    const searchInput = document.getElementById('searchInput');
    const searchClear = document.getElementById('searchClear');
    const viewPanel = document.getElementById('viewPanel');

    // Header & Dock Compare UI
    const headerCompareBtn = document.getElementById('headerCompareBtn');
    const headerCompareCount = document.getElementById('headerCompareCount');
    const compareDock = document.getElementById('compareDock');
    const compareDockSlots = document.getElementById('compareDockSlots');
    const dockOpenBtn = document.getElementById('dockOpenBtn');
    const dockClearBtn = document.getElementById('dockClearBtn');

    // Compare Modal
    const compareModal = document.getElementById('compareModal');
    const compareModalClose = document.getElementById('compareModalClose');
    const compareModalBody = document.getElementById('compareModalBody');

    // Lightbox
    const lightbox = document.getElementById('lightbox');
    const lightboxClose = document.getElementById('lightboxClose');
    const lightboxImg = document.getElementById('lightboxImg');
    const lightboxTitle = document.getElementById('lightboxTitle');
    const lightboxSub = document.getElementById('lightboxSub');

    function getCategoryMeta(catId) {
        return DATA.categories.find(c => c.id === catId) || DATA.categories[0];
    }

    function getDeviceById(id) {
        return DATA.devices.find(d => d.id === id);
    }

    function escapeHtml(str) {
        return String(str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    function escapeRegExp(str) {
        return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }

    function highlightText(text, query) {
        const safe = escapeHtml(text);
        if (!query || query.trim().length < 2) return safe;
        const pattern = new RegExp(`(${escapeRegExp(escapeHtml(query.trim()))})`, 'gi');
        return safe.replace(pattern, '<mark class="hl">$1</mark>');
    }

    // Sliding Pill Indicator (exact portfolio_site behavior)
    function updateSegmentIndicator() {
        const activeBtn = segmentControl.querySelector('.segment-btn.active');
        if (!activeBtn || !segmentIndicator) return;
        const offsetLeft = activeBtn.offsetLeft;
        const width = activeBtn.offsetWidth;
        segmentIndicator.style.transform = `translateX(${offsetLeft}px)`;
        segmentIndicator.style.width = `${width}px`;
    }

    window.addEventListener('resize', updateSegmentIndicator);

    // Subfilters & Popular Comparison Presets
    function renderSubfilters() {
        if (state.activeTab === 'cheatsheets') {
            subfiltersRow.style.display = 'none';
            presetRow.style.display = 'none';
            return;
        }

        subfiltersRow.style.display = 'flex';
        presetRow.style.display = 'flex';

        const cat = getCategoryMeta(state.activeTab);
        const catDevices = DATA.devices.filter(d => d.category === state.activeTab);

        subfiltersContainer.innerHTML = cat.subfilters.map(sf => {
            const count = sf.id === 'all'
                ? catDevices.length
                : catDevices.filter(d => d.subline === sf.id).length;
            const isActive = state.subfilter === sf.id ? 'active' : '';
            return `<button type="button" class="filter-chip ${isActive}" data-subfilter="${sf.id}">${escapeHtml(sf.label)} · ${count}</button>`;
        }).join('');

        subfiltersContainer.querySelectorAll('.filter-chip').forEach(chip => {
            chip.addEventListener('click', () => {
                if (state.subfilter === chip.dataset.subfilter) return;
                state.subfilter = chip.dataset.subfilter;
                renderSubfilters();
                renderMainView(true);
            });
        });

        // Popular quick comparisons
        const presetsHtml = (cat.popularComparisons || []).map(([idA, idB]) => {
            const dA = getDeviceById(idA);
            const dB = getDeviceById(idB);
            if (!dA || !dB) return '';
            const shortA = dA.name.replace(/^Apple Watch\s+/i, 'Watch ').replace(/\s*\(.*?\)/g, '');
            const shortB = dB.name.replace(/^Apple Watch\s+/i, 'Watch ').replace(/\s*\(.*?\)/g, '');
            return `<button type="button" class="preset-btn" data-pair="${idA},${idB}">${escapeHtml(shortA)} vs ${escapeHtml(shortB)}</button>`;
        }).join('');

        presetRow.innerHTML = `<span class="preset-label">Быстрое сравнение:</span>${presetsHtml}`;
        presetRow.querySelectorAll('.preset-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const [a, b] = btn.dataset.pair.split(',');
                state.compareIds = [a, b];
                syncCompareUI();
                renderMainView(false);
                openCompareModal();
            });
        });
    }

    function matchesSearch(device, query) {
        if (!query) return true;
        const q = query.toLowerCase().trim();
        if (!q) return true;
        const haystack = [
            device.name,
            String(device.year),
            device.sublineLabel,
            device.visualNote || '',
            device.whatChanged || '',
            device.focus || '',
            ...Object.values(device.specs || {})
        ].join(' ').toLowerCase();
        return haystack.includes(q);
    }

    function renderDeviceCard(device, catMeta, query) {
        const isCompared = state.compareIds.includes(device.id);
        const specsHtml = catMeta.compareRows.map(row => {
            const val = device.specs[row.key];
            if (!val) return '';
            return `
                <li class="spec-row">
                    <span class="spec-label">${escapeHtml(row.label)}</span>
                    <span class="spec-value">${highlightText(val, query)}</span>
                </li>
            `;
        }).join('');

        const whatChangedHtml = device.whatChanged
            ? `<div class="what-changed-badge"><span class="what-changed-label">Что изменилось:</span>${highlightText(device.whatChanged, query)}</div>`
            : '';

        const btnIcon = isCompared
            ? `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>`
            : `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>`;

        return `
            <article class="device-card ${isCompared ? 'is-compared' : ''}" data-device-id="${device.id}">
                <div class="device-visual" role="button" tabindex="0" aria-label="Увеличить фото ${escapeHtml(device.name)}" data-zoom-id="${device.id}">
                    <img src="${escapeHtml(device.image)}" alt="${escapeHtml(device.name)}" loading="lazy">
                    ${device.visualNote ? `<span class="visual-caption-pill">${escapeHtml(device.visualNote)}</span>` : ''}
                    <span class="visual-zoom-btn" aria-hidden="true">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
                            <polyline points="15 3 21 3 21 9"></polyline>
                            <polyline points="9 21 3 21 3 15"></polyline>
                            <line x1="21" y1="3" x2="14" y2="10"></line>
                            <line x1="3" y1="21" x2="10" y2="14"></line>
                        </svg>
                    </span>
                </div>

                <div class="device-meta">
                    <span class="device-badge">${escapeHtml(device.sublineLabel)}</span>
                    <button type="button" class="compare-toggle-btn ${isCompared ? 'active' : ''}" data-compare-id="${device.id}">
                        ${btnIcon}
                        <span>${isCompared ? 'В сравнении' : 'Сравнить'}</span>
                    </button>
                </div>

                <div class="device-title-row">
                    <h3>${highlightText(device.name, query)}</h3>
                    <span class="device-year">${device.year}</span>
                </div>

                ${whatChangedHtml}

                <p class="device-focus">${highlightText(device.focus, query)}</p>

                <ul class="spec-list">
                    ${specsHtml}
                </ul>
            </article>
        `;
    }

    function renderCheatsheets(query) {
        const q = (query || '').toLowerCase().trim();
        const groupsHtml = DATA.cheatsheets.map(group => {
            const filteredBlocks = group.blocks.filter(b => {
                if (!q) return true;
                const text = (b.heading + ' ' + b.items.join(' ')).replace(/<[^>]+>/g, '').toLowerCase();
                return text.includes(q);
            });
            if (!filteredBlocks.length) return '';

            const cardsHtml = filteredBlocks.map(block => `
                <div class="cheat-card">
                    <h3>${escapeHtml(block.heading)}</h3>
                    <ul>
                        ${block.items.map(item => `<li>${item}</li>`).join('')}
                    </ul>
                </div>
            `).join('');

            return `
                <section class="cheatsheet-group">
                    <h2>${escapeHtml(group.title)}</h2>
                    <div class="cheatsheet-grid">${cardsHtml}</div>
                </section>
            `;
        }).filter(Boolean).join('');

        if (!groupsHtml) {
            return renderEmptyState([]);
        }
        return `<div class="cheatsheets-wrap">${groupsHtml}</div>`;
    }

    function renderEmptyState(otherTabMatches) {
        const crossButtons = otherTabMatches.map(m =>
            `<button type="button" class="header-pill cross-tab-btn" data-goto-tab="${m.id}">Показать в «${escapeHtml(m.label)}» (${m.count})</button>`
        ).join('');

        return `
            <div class="empty-state">
                <h3>Ничего не найдено в текущем разделе</h3>
                <p>Попробуйте изменить поисковый запрос или переключить фильтр линейки.</p>
                <div class="empty-actions">
                    ${crossButtons}
                    <button type="button" class="header-pill" id="resetFiltersBtn">Сбросить фильтры</button>
                </div>
            </div>
        `;
    }

    function bindViewEvents() {
        // Lightbox triggers
        viewPanel.querySelectorAll('[data-zoom-id]').forEach(el => {
            const open = () => {
                const dev = getDeviceById(el.dataset.zoomId);
                if (dev) openLightbox(dev);
            };
            el.addEventListener('click', open);
            el.addEventListener('keydown', e => {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    open();
                }
            });
        });

        // Compare buttons
        viewPanel.querySelectorAll('[data-compare-id]').forEach(btn => {
            btn.addEventListener('click', () => {
                toggleCompareDevice(btn.dataset.compareId);
            });
        });

        // Reset button in empty state
        const resetBtn = document.getElementById('resetFiltersBtn');
        if (resetBtn) {
            resetBtn.addEventListener('click', () => {
                state.searchQuery = '';
                state.subfilter = 'all';
                searchInput.value = '';
                searchClear.classList.remove('visible');
                renderSubfilters();
                renderMainView(true);
            });
        }

        // Cross-tab jump buttons
        viewPanel.querySelectorAll('[data-goto-tab]').forEach(btn => {
            btn.addEventListener('click', () => {
                switchTab(btn.dataset.gotoTab);
            });
        });
    }

    function renderMainView(animate) {
        const updateDom = () => {
            if (state.activeTab === 'cheatsheets') {
                viewPanel.innerHTML = renderCheatsheets(state.searchQuery);
                bindViewEvents();
                return;
            }

            const catMeta = getCategoryMeta(state.activeTab);
            const filtered = DATA.devices.filter(d => {
                if (d.category !== state.activeTab) return false;
                if (state.subfilter !== 'all' && d.subline !== state.subfilter) return false;
                return matchesSearch(d, state.searchQuery);
            });

            if (!filtered.length) {
                // Check if query matches devices in other categories
                const otherMatches = DATA.categories
                    .filter(c => c.id !== state.activeTab)
                    .map(c => ({
                        id: c.id,
                        label: c.label,
                        count: DATA.devices.filter(d => d.category === c.id && matchesSearch(d, state.searchQuery)).length
                    }))
                    .filter(m => m.count > 0);

                viewPanel.innerHTML = renderEmptyState(otherMatches);
                bindViewEvents();
                return;
            }

            const cardsHtml = filtered.map(d => renderDeviceCard(d, catMeta, state.searchQuery)).join('');
            viewPanel.innerHTML = `<div class="devices-grid">${cardsHtml}</div>`;
            bindViewEvents();
        };

        if (animate) {
            viewPanel.classList.add('switching');
            setTimeout(() => {
                updateDom();
                requestAnimationFrame(() => {
                    viewPanel.classList.remove('switching');
                });
            }, 130);
        } else {
            updateDom();
        }
    }

    // ================= COMPARE LOGIC =================
    function toggleCompareDevice(deviceId) {
        const dev = getDeviceById(deviceId);
        if (!dev) return;

        const existingIdx = state.compareIds.indexOf(deviceId);
        if (existingIdx !== -1) {
            state.compareIds.splice(existingIdx, 1);
        } else {
            // If selecting a device from a different category than the current selection, reset to keep comparison apples-to-apples
            if (state.compareIds.length > 0) {
                const firstDev = getDeviceById(state.compareIds[0]);
                if (firstDev && firstDev.category !== dev.category) {
                    state.compareIds = [deviceId];
                    syncCompareUI();
                    renderMainView(false);
                    return;
                }
            }

            if (state.compareIds.length >= 2) {
                state.compareIds = [state.compareIds[1], deviceId];
            } else {
                state.compareIds.push(deviceId);
            }
        }

        syncCompareUI();
        renderMainView(false);
    }

    function syncCompareUI() {
        const count = state.compareIds.length;
        headerCompareCount.textContent = `${count}/2`;
        headerCompareBtn.classList.toggle('has-selection', count > 0);

        if (count === 0) {
            compareDock.classList.remove('visible');
            return;
        }

        compareDock.classList.add('visible');

        const chipsHtml = state.compareIds.map(id => {
            const dev = getDeviceById(id);
            if (!dev) return '';
            const shortName = dev.name.replace(/^Apple Watch\s+/i, 'Watch ').replace(/\s*\(.*?\)/g, '');
            return `
                <span class="dock-chip">
                    <img src="${escapeHtml(dev.image)}" alt="">
                    <span>${escapeHtml(shortName)}</span>
                    <button type="button" class="dock-chip-remove" data-remove-id="${dev.id}" aria-label="Убрать ${escapeHtml(shortName)}">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
                            <line x1="18" y1="6" x2="6" y2="18"></line>
                            <line x1="6" y1="6" x2="18" y2="18"></line>
                        </svg>
                    </button>
                </span>
            `;
        }).join('');

        const placeholderHtml = count === 1
            ? `<span class="dock-placeholder">Выберите 2-ю модель</span>`
            : '';

        compareDockSlots.innerHTML = chipsHtml + placeholderHtml;
        dockOpenBtn.disabled = count < 2;
        dockOpenBtn.textContent = count === 2 ? 'Сравнить рядом' : 'Сравнить (1/2)';

        compareDockSlots.querySelectorAll('[data-remove-id]').forEach(btn => {
            btn.addEventListener('click', () => {
                toggleCompareDevice(btn.dataset.removeId);
            });
        });
    }

    function openCompareModal() {
        let [idA, idB] = state.compareIds;
        const fallbackCat = state.activeTab === 'cheatsheets' ? 'iphone' : state.activeTab;
        const catDevices = DATA.devices.filter(d => d.category === (idA ? getDeviceById(idA).category : fallbackCat));

        if (!idA && catDevices.length >= 2) {
            idA = catDevices[catDevices.length - 2].id;
            idB = catDevices[catDevices.length - 1].id;
            state.compareIds = [idA, idB];
            syncCompareUI();
            renderMainView(false);
        } else if (idA && !idB) {
            const alt = catDevices.find(d => d.id !== idA);
            if (alt) {
                idB = alt.id;
                state.compareIds = [idA, idB];
                syncCompareUI();
                renderMainView(false);
            }
        }

        renderCompareModalContent();
        compareModal.classList.add('active');
        compareModal.setAttribute('aria-hidden', 'false');
        document.body.style.overflow = 'hidden';
    }

    function closeCompareModal() {
        compareModal.classList.remove('active');
        compareModal.setAttribute('aria-hidden', 'true');
        document.body.style.overflow = '';
    }

    function renderCompareModalContent() {
        const [idA, idB] = state.compareIds;
        const devA = getDeviceById(idA);
        const devB = getDeviceById(idB);
        if (!devA || !devB) return;

        const catMeta = getCategoryMeta(devA.category);
        const sameCategoryDevices = DATA.devices.filter(d => d.category === devA.category);

        const buildOptions = (selectedId) => sameCategoryDevices.map(d =>
            `<option value="${d.id}" ${d.id === selectedId ? 'selected' : ''}>${escapeHtml(d.name)} (${d.year})</option>`
        ).join('');

        const specRowsHtml = [
            {
                label: 'Что изменилось к прошлому поколению',
                valA: devA.whatChanged || 'Базовая точка отсчёта в справочнике',
                valB: devB.whatChanged || 'Базовая точка отсчёта в справочнике'
            },
            {
                label: 'Главный фокус',
                valA: devA.focus,
                valB: devB.focus
            },
            ...catMeta.compareRows.map(r => ({
                label: r.label,
                valA: devA.specs[r.key] || '—',
                valB: devB.specs[r.key] || '—'
            }))
        ].map(row => `
            <div class="compare-row-block">
                <div class="compare-row-title">${escapeHtml(row.label)}</div>
                <div class="compare-row-cells">
                    <div>${escapeHtml(row.valA)}</div>
                    <div>${escapeHtml(row.valB)}</div>
                </div>
            </div>
        `).join('');

        compareModalBody.innerHTML = `
            <div class="compare-selectors">
                <select class="compare-select" id="compareSelectA" aria-label="Первая модель">${buildOptions(devA.id)}</select>
                <select class="compare-select" id="compareSelectB" aria-label="Вторая модель">${buildOptions(devB.id)}</select>
            </div>

            <div class="compare-visuals-grid">
                <div class="compare-hero-col">
                    <div class="compare-hero-img"><img src="${escapeHtml(devA.image)}" alt="${escapeHtml(devA.name)}"></div>
                    <h3>${escapeHtml(devA.name)}</h3>
                    <div class="compare-hero-sub">${devA.year} · ${escapeHtml(devA.visualNote || devA.sublineLabel)}</div>
                </div>
                <div class="compare-hero-col">
                    <div class="compare-hero-img"><img src="${escapeHtml(devB.image)}" alt="${escapeHtml(devB.name)}"></div>
                    <h3>${escapeHtml(devB.name)}</h3>
                    <div class="compare-hero-sub">${devB.year} · ${escapeHtml(devB.visualNote || devB.sublineLabel)}</div>
                </div>
            </div>

            <div class="compare-table">
                ${specRowsHtml}
            </div>
        `;

        document.getElementById('compareSelectA').addEventListener('change', (e) => {
            state.compareIds[0] = e.target.value;
            syncCompareUI();
            renderMainView(false);
            renderCompareModalContent();
        });

        document.getElementById('compareSelectB').addEventListener('change', (e) => {
            state.compareIds[1] = e.target.value;
            syncCompareUI();
            renderMainView(false);
            renderCompareModalContent();
        });
    }

    // ================= LIGHTBOX =================
    function openLightbox(device) {
        lightboxImg.src = device.image;
        lightboxImg.alt = device.name;
        lightboxTitle.textContent = `${device.name} (${device.year})`;
        lightboxSub.textContent = device.visualNote || device.focus;
        lightbox.classList.add('active');
        lightbox.setAttribute('aria-hidden', 'false');
        document.body.style.overflow = 'hidden';
    }

    function closeLightbox() {
        lightbox.classList.remove('active');
        lightbox.setAttribute('aria-hidden', 'true');
        document.body.style.overflow = '';
    }

    // ================= TAB SWITCHING =================
    function switchTab(tabId) {
        if (state.activeTab === tabId) return;
        state.activeTab = tabId;
        state.subfilter = 'all';

        segmentBtns.forEach(b => {
            const active = b.dataset.tab === tabId;
            b.classList.toggle('active', active);
            b.setAttribute('aria-selected', active ? 'true' : 'false');
        });

        updateSegmentIndicator();
        renderSubfilters();
        renderMainView(true);
    }

    // ================= EVENT LISTENERS =================
    segmentBtns.forEach(btn => {
        btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });

    searchInput.addEventListener('input', () => {
        state.searchQuery = searchInput.value;
        searchClear.classList.toggle('visible', state.searchQuery.length > 0);
        renderMainView(false);
    });

    searchClear.addEventListener('click', () => {
        state.searchQuery = '';
        searchInput.value = '';
        searchClear.classList.remove('visible');
        searchInput.focus();
        renderMainView(false);
    });

    headerCompareBtn.addEventListener('click', openCompareModal);
    dockOpenBtn.addEventListener('click', openCompareModal);
    dockClearBtn.addEventListener('click', () => {
        state.compareIds = [];
        syncCompareUI();
        renderMainView(false);
    });

    compareModalClose.addEventListener('click', closeCompareModal);
    compareModal.addEventListener('click', (e) => {
        if (e.target === compareModal) closeCompareModal();
    });

    lightboxClose.addEventListener('click', closeLightbox);
    lightbox.addEventListener('click', (e) => {
        if (e.target === lightbox || e.target.classList.contains('lightbox-caption')) {
            closeLightbox();
        }
    });

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            if (lightbox.classList.contains('active')) closeLightbox();
            else if (compareModal.classList.contains('active')) closeCompareModal();
        }
    });

    // Initial Render
    renderSubfilters();
    renderMainView(false);
    syncCompareUI();
    requestAnimationFrame(updateSegmentIndicator);
    if (document.fonts && document.fonts.ready) {
        document.fonts.ready.then(updateSegmentIndicator);
    }
})();
