document.querySelectorAll<HTMLElement>('[data-datatable]').forEach((section) => {
  const tbody = section.querySelector<HTMLTableSectionElement>('tbody');
  if (!tbody) return;

  const allRows = Array.from(tbody.querySelectorAll<HTMLTableRowElement>('tr'));
  const searchInput = section.querySelector<HTMLInputElement>('[data-dt-search]');
  const filterSelect = section.querySelector<HTMLSelectElement>('[data-dt-filter]');
  const perPageSelect = section.querySelector<HTMLSelectElement>('[data-dt-per-page]');
  const paginationEl = section.querySelector<HTMLElement>('[data-dt-pagination]');
  const emptyEl = section.querySelector<HTMLElement>('[data-dt-empty]');

  let currentPage = 1;
  let perPage = Number(perPageSelect?.value ?? 10) || 10;

  function getFilteredRows(): HTMLTableRowElement[] {
    const query = (searchInput?.value ?? '').trim().toLowerCase();
    const filterVal = (filterSelect?.value ?? '').trim().toLowerCase();

    return allRows.filter((row) => {
      if (query) {
        const text = (row.dataset.search ?? row.textContent ?? '').toLowerCase();
        if (!text.includes(query)) return false;
      }
      if (filterVal) {
        const rowFilter = (row.dataset.filter ?? '').toLowerCase();
        if (!rowFilter.split('|').includes(filterVal)) return false;
      }
      return true;
    });
  }

  function render() {
    const filtered = getFilteredRows();
    const totalPages = Math.max(1, Math.ceil(filtered.length / perPage));
    if (currentPage > totalPages) currentPage = totalPages;

    const start = (currentPage - 1) * perPage;
    const end = start + perPage;
    const visibleSet = new Set(filtered.slice(start, end));

    allRows.forEach((row) => {
      row.hidden = !visibleSet.has(row);
    });

    if (emptyEl) {
      emptyEl.hidden = filtered.length > 0;
    }

    if (!paginationEl) return;
    paginationEl.innerHTML = '';

    if (filtered.length <= perPage && totalPages <= 1) {
      paginationEl.hidden = true;
      return;
    }
    paginationEl.hidden = false;

    const makeBtn = (
      label: string,
      page: number,
      disabled: boolean,
      active = false,
    ): HTMLButtonElement => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = label;
      btn.disabled = disabled;
      btn.className = active
        ? 'inline-flex h-8 min-w-8 items-center justify-center rounded-lg bg-violet-600 px-2.5 text-xs font-medium text-white'
        : 'inline-flex h-8 min-w-8 items-center justify-center rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 text-xs font-medium text-zinc-300 transition hover:bg-zinc-800 disabled:pointer-events-none disabled:opacity-40';
      if (!disabled && !active) {
        btn.addEventListener('click', () => {
          currentPage = page;
          render();
        });
      }
      return btn;
    };

    paginationEl.appendChild(makeBtn('‹', currentPage - 1, currentPage <= 1));

    const maxVisible = 5;
    let startPage = Math.max(1, currentPage - Math.floor(maxVisible / 2));
    const endPage = Math.min(totalPages, startPage + maxVisible - 1);
    if (endPage - startPage + 1 < maxVisible) {
      startPage = Math.max(1, endPage - maxVisible + 1);
    }

    for (let p = startPage; p <= endPage; p += 1) {
      paginationEl.appendChild(makeBtn(String(p), p, false, p === currentPage));
    }

    paginationEl.appendChild(makeBtn('›', currentPage + 1, currentPage >= totalPages));
  }

  searchInput?.addEventListener('input', () => {
    currentPage = 1;
    render();
  });

  filterSelect?.addEventListener('change', () => {
    currentPage = 1;
    render();
  });

  perPageSelect?.addEventListener('change', () => {
    perPage = Number(perPageSelect.value) || 10;
    currentPage = 1;
    render();
  });

  render();
});
