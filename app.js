/* GoodBoyWriter Script Archive — table rendering, search, filters and sort. */
(function () {
  'use strict';

  var archive = window.SCRIPT_ARCHIVE;
  if (!archive || !Array.isArray(archive.scripts)) {
    return;
  }

  var REDDIT_BASE = 'https://www.reddit.com/r/gonewildaudio/comments/';
  var TAGS_VISIBLE = 4;
  var dateFormatter = new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC'
  });
  var longDateFormatter = new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC'
  });

  var scripts = archive.scripts.map(function (script, index) {
    var performers = script.fills.map(function (fill) { return fill.performer; }).join(' ');
    var plainTags = (script.tags || []).join(' ');
    var bracketedTags = (script.tags || []).map(function (tag) { return '[' + tag + ']'; }).join(' ');
    return {
      id: script.id,
      no: index + 1,
      date: script.date,
      dateLabel: formatDate(script.date),
      gender: script.gender,
      title: script.title,
      tags: script.tags || [],
      summary: script.summary,
      fills: script.fills || [],
      searchText: normalize([script.title, script.gender, plainTags, bracketedTags, script.summary, performers].join(' '))
    };
  });

  var state = {
    query: '',
    gender: 'all',
    fill: 'all',
    sort: 'newest'
  };

  var els = {
    tbody: document.getElementById('scriptRows'),
    search: document.getElementById('searchInput'),
    genderFilters: document.getElementById('genderFilters'),
    fillFilters: document.getElementById('fillFilters'),
    sort: document.getElementById('sortSelect'),
    resultCount: document.getElementById('resultCount'),
    reset: document.getElementById('resetFilters'),
    backToTop: document.getElementById('backToTop')
  };

  if (!els.tbody || !els.search) {
    return;
  }

  function formatDate(isoDate) {
    return dateFormatter.format(new Date(isoDate + 'T00:00:00Z'));
  }

  function normalize(value) {
    return String(value).toLowerCase();
  }

  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function offerUrl(id) {
    return REDDIT_BASE + encodeURIComponent(id) + '/';
  }

  function updateStaticNumbers() {
    var filledScripts = scripts.filter(function (script) { return script.fills.length > 0; }).length;
    var totalFills = scripts.reduce(function (total, script) { return total + script.fills.length; }, 0);
    var genderTypes = {};

    scripts.forEach(function (script) { genderTypes[script.gender] = true; });

    var stats = {
      scripts: scripts.length,
      filled: filledScripts,
      fills: totalFills,
      genders: Object.keys(genderTypes).length
    };

    Object.keys(stats).forEach(function (key) {
      document.querySelectorAll('[data-stat="' + key + '"]').forEach(function (el) {
        el.textContent = stats[key];
      });
    });

    var counts = { all: scripts.length };
    scripts.forEach(function (script) {
      counts[script.gender] = (counts[script.gender] || 0) + 1;
    });

    document.querySelectorAll('[data-count]').forEach(function (el) {
      var key = el.getAttribute('data-count');
      el.textContent = counts[key] || 0;
    });

    document.querySelectorAll('[data-updated]').forEach(function (el) {
      el.textContent = longDateFormatter.format(new Date(archive.updated + 'T00:00:00Z'));
    });
  }

  function syncSearchPlaceholder() {
    var compact = window.matchMedia('(max-width: 520px)').matches;
    els.search.placeholder = compact
      ? 'Search scripts or tags…'
      : 'Search titles, tags, summaries, performers…';
  }

  function tagClass(tag) {
    if (/\b(rape|incest|stepcest|non-con|blackmail|golden shower|piss|cousins|cheating)\b/i.test(tag)) {
      return 'tag tag--warning';
    }
    if (/^(gentle |rough )?(fdom|mdom|fsub|msub)(\/| to |$)/i.test(tag)) {
      return 'tag tag--orientation';
    }
    return 'tag';
  }

  function renderTags(script) {
    var extraCount = script.tags.length - TAGS_VISIBLE;
    var chips = script.tags.map(function (tag, index) {
      var isExtra = index >= TAGS_VISIBLE;
      return '<span class="' + tagClass(tag) + (isExtra ? ' tag-extra' : '') + '"' + (isExtra ? ' hidden' : '') + '>[' + escapeHtml(tag) + ']</span>';
    }).join('');

    var more = extraCount > 0
      ? '<button type="button" class="tag-more" data-action="toggle-tags" data-extra="' + extraCount + '" aria-expanded="false">+' + extraCount + ' more</button>'
      : '';

    return '<div class="tags">' + chips + more + '</div>';
  }

  function renderFillLinks(script) {
    return script.fills.map(function (fill) {
      var name = escapeHtml(fill.performer);
      return '<li><a class="fill-link" href="' + offerUrl(fill.id) + '" target="_blank" rel="noopener noreferrer" title="Open this fill by ' + name + ' on Reddit"><span>' + name + '</span><span class="fill-arrow" aria-hidden="true">↗</span></a></li>';
    }).join('');
  }

  function renderFills(script) {
    if (script.fills.length === 0) {
      return { cell: '<span class="no-fills">No fills yet</span>', drawer: '' };
    }

    var links = renderFillLinks(script);

    if (script.fills.length <= 2) {
      return { cell: '<ul class="fill-list" aria-label="Script fills">' + links + '</ul>', drawer: '' };
    }

    var drawerId = 'fills-' + script.id;
    var cell = '<button type="button" class="fill-toggle" data-action="toggle-fills" data-target="' + drawerId + '" aria-expanded="false" aria-controls="' + drawerId + '">' +
      '<span class="fill-count"><strong>' + script.fills.length + '</strong> fills</span>' +
      '<span class="fill-view"><span class="when-closed">View</span><span class="when-open">Hide</span></span>' +
    '</button>';

    var drawer = '<tr class="fill-drawer" id="' + drawerId + '" hidden>' +
      '<td colspan="5">' +
        '<div class="fill-drawer__inner">' +
          '<div class="fill-drawer__head">' +
            '<span class="fill-drawer__label">Fills</span>' +
            '<span class="fill-drawer__hint">Each name opens the fill post on Reddit</span>' +
          '</div>' +
          '<ul class="fill-grid" aria-label="Script fills">' + links + '</ul>' +
        '</div>' +
      '</td>' +
    '</tr>';

    return { cell: cell, drawer: drawer };
  }

  function renderRow(script, position) {
    var positionLabel = String(position + 1).padStart(2, '0');
    var title = escapeHtml(script.title);
    var fills = renderFills(script);

    return '<tr class="script-row">' +
      '<td class="cell-title" data-label="Script Title &amp; Link">' +
        '<div class="title-meta"><span class="row-no">' + positionLabel + '</span><time datetime="' + script.date + '">' + script.dateLabel + '</time></div>' +
        '<a class="script-link" href="' + offerUrl(script.id) + '" target="_blank" rel="noopener noreferrer" title="Open the script offer on Reddit">' +
          '<span>' + title + '</span>' +
          '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4.5 11.5l7-7M5.5 4.5h6v6"></path></svg>' +
        '</a>' +
      '</td>' +
      '<td class="cell-gender" data-label="Gender"><span class="gender gender--' + escapeHtml(script.gender.toLowerCase()) + '">' + escapeHtml(script.gender) + '</span></td>' +
      '<td class="cell-tags" data-label="Tags">' + renderTags(script) + '</td>' +
      '<td class="cell-summary" data-label="Summary"><p class="summary">' + escapeHtml(script.summary) + '</p></td>' +
      '<td class="cell-fills" data-label="Script Fills">' + fills.cell + '</td>' +
    '</tr>' + fills.drawer;
  }

  function getVisibleScripts() {
    var terms = normalize(state.query).trim().split(/\s+/).filter(Boolean);

    var filtered = scripts.filter(function (script) {
      if (state.gender !== 'all' && script.gender !== state.gender) {
        return false;
      }
      if (state.fill === 'filled' && script.fills.length === 0) {
        return false;
      }
      if (state.fill === 'unfilled' && script.fills.length > 0) {
        return false;
      }
      return terms.every(function (term) {
        return script.searchText.indexOf(term) !== -1;
      });
    });

    var sorters = {
      newest: function (a, b) { return b.no - a.no; },
      oldest: function (a, b) { return a.no - b.no; },
      fills: function (a, b) { return (b.fills.length - a.fills.length) || (b.no - a.no); },
      title: function (a, b) { return a.title.localeCompare(b.title, 'en', { sensitivity: 'base' }) || (a.no - b.no); }
    };

    return filtered.sort(sorters[state.sort] || sorters.newest);
  }

  function isDefaultView() {
    return state.query.trim() === '' && state.gender === 'all' && state.fill === 'all' && state.sort === 'newest';
  }

  function render() {
    var visible = getVisibleScripts();
    var total = scripts.length;

    els.resultCount.textContent = visible.length === total
      ? 'All ' + total + ' scripts'
      : 'Showing ' + visible.length + ' of ' + total + ' scripts';

    els.reset.hidden = isDefaultView();

    if (visible.length === 0) {
      els.tbody.innerHTML = '<tr class="empty-row"><td colspan="5">' +
        '<div class="empty-state">' +
          '<span class="empty-state__mark" aria-hidden="true">∅</span>' +
          '<h3>No scripts match</h3>' +
          '<p>Try a different word, or clear the filters to see all my scripts.</p>' +
          '<button type="button" class="button button--dark" data-action="reset-filters">Clear all filters</button>' +
        '</div>' +
      '</td></tr>';
      return;
    }

    els.tbody.innerHTML = visible.map(renderRow).join('');
  }

  function syncControls() {
    els.search.value = state.query;
    els.sort.value = state.sort;

    els.genderFilters.querySelectorAll('button[data-gender]').forEach(function (button) {
      var active = button.getAttribute('data-gender') === state.gender;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });

    els.fillFilters.querySelectorAll('button[data-fill]').forEach(function (button) {
      var active = button.getAttribute('data-fill') === state.fill;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
  }

  function resetFilters() {
    state.query = '';
    state.gender = 'all';
    state.fill = 'all';
    state.sort = 'newest';
    syncControls();
    render();
  }

  els.search.addEventListener('input', function () {
    state.query = els.search.value;
    render();
  });

  els.search.addEventListener('search', function () {
    state.query = els.search.value;
    render();
  });

  els.genderFilters.addEventListener('click', function (event) {
    var button = event.target.closest('button[data-gender]');
    if (!button) {
      return;
    }
    state.gender = button.getAttribute('data-gender');
    syncControls();
    render();
  });

  els.fillFilters.addEventListener('click', function (event) {
    var button = event.target.closest('button[data-fill]');
    if (!button) {
      return;
    }
    state.fill = button.getAttribute('data-fill');
    syncControls();
    render();
  });

  els.sort.addEventListener('change', function () {
    state.sort = els.sort.value;
    render();
  });

  els.reset.addEventListener('click', resetFilters);

  els.tbody.addEventListener('click', function (event) {
    var tagButton = event.target.closest('[data-action="toggle-tags"]');
    if (tagButton) {
      var tagList = tagButton.closest('.tags');
      var expanded = tagList.classList.toggle('is-expanded');
      tagList.querySelectorAll('.tag-extra').forEach(function (tag) {
        tag.hidden = !expanded;
      });
      tagButton.setAttribute('aria-expanded', String(expanded));
      tagButton.textContent = expanded ? 'Show less' : '+' + tagButton.getAttribute('data-extra') + ' more';
      return;
    }

    var fillButton = event.target.closest('[data-action="toggle-fills"]');
    if (fillButton) {
      var drawer = document.getElementById(fillButton.getAttribute('data-target'));
      if (!drawer) {
        return;
      }
      var willOpen = drawer.hidden;
      drawer.hidden = !willOpen;
      fillButton.setAttribute('aria-expanded', String(willOpen));
      fillButton.closest('.script-row').classList.toggle('is-open', willOpen);
      return;
    }

    var resetButton = event.target.closest('[data-action="reset-filters"]');
    if (resetButton) {
      resetFilters();
      els.search.focus();
    }
  });

  function updateBackToTop() {
    if (!els.backToTop) {
      return;
    }
    els.backToTop.classList.toggle('is-visible', window.scrollY > 720);
  }

  if (els.backToTop) {
    els.backToTop.addEventListener('click', function () {
      var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
    });
    window.addEventListener('scroll', updateBackToTop, { passive: true });
    updateBackToTop();
  }

  updateStaticNumbers();
  syncControls();
  syncSearchPlaceholder();
  window.addEventListener('resize', syncSearchPlaceholder);
  render();
})();
