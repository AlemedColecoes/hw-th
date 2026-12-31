(function () {
  'use strict';
  const h = React.createElement;
  const { useState, useEffect, useMemo, useCallback, useRef } = React;
  const catalog = window.initialMiniaturesByYear || {};
  const TABLE = window.SUPABASE_TABLE || 'colecao_hotwheels_thunt';
  const THEME_STORAGE_KEY = 'thunt_theme_mode';
  const LOCK_STORAGE_KEY = 'thunt_edit_locked';
  const configMissing = !window.SUPABASE_URL || !window.SUPABASE_ANON_KEY ||
    window.SUPABASE_URL.includes('COLE_AQUI') || window.SUPABASE_ANON_KEY.includes('COLE_AQUI');
  const supabase = !configMissing && window.supabase
    ? window.supabase.createClient(window.SUPABASE_URL, window.SUPABASE_ANON_KEY)
    : null;

  const THEMES = {
    default: {
      label: 'Padrão',
      wrapperClass: 'min-h-screen app-bg flex flex-col items-center justify-start text-white p-3 sm:p-5',
      panelClass: 'app-panel relative bg-black/80 backdrop-blur-md border border-white/15 w-full flex flex-col items-center justify-start p-4 sm:p-7 rounded-2xl max-w-6xl mx-auto shadow-2xl min-h-[95vh]',
      headerClass: 'bg-neutral-950/95 border-white/15 text-gray-100',
      lockUnlockedClass: 'bg-white/15 text-white border-white/25 hover:bg-white/25',
      lockLockedClass: 'bg-amber-400 text-slate-950 border-amber-300 hover:bg-amber-500',
      titleClass: 'text-purple-300',
      mutedText: 'text-gray-300',
      summaryBox: 'bg-white/10 border-white/20 text-white',
      yearCard: 'bg-white/10 border-white/20 text-white hover:border-purple-300/60',
      yearTitle: 'text-purple-200',
      trackClass: 'bg-white/15'
    },
    carbon: {
      label: 'Garagem Escura',
      wrapperClass: 'min-h-screen bg-[#0B0D12] flex flex-col items-center justify-start text-slate-100 p-3 sm:p-5',
      panelClass: 'app-panel relative bg-[#131722] border border-slate-800 w-full flex flex-col items-center justify-start p-4 sm:p-7 rounded-2xl max-w-6xl mx-auto shadow-2xl min-h-[95vh]',
      headerClass: 'bg-[#181D2B] border-slate-800 text-slate-100',
      lockUnlockedClass: 'bg-slate-800 text-slate-100 border-slate-700 hover:bg-slate-700',
      lockLockedClass: 'bg-amber-400 text-slate-950 border-amber-300 hover:bg-amber-500',
      titleClass: 'text-amber-400',
      mutedText: 'text-slate-400',
      summaryBox: 'bg-[#181D2B] border-slate-800 text-slate-100',
      yearCard: 'bg-[#181D2B] border-slate-800 text-slate-100 hover:border-amber-400/50',
      yearTitle: 'text-amber-300',
      trackClass: 'bg-slate-800'
    },
    light: {
      label: 'Vitrine Clara',
      wrapperClass: 'min-h-screen bg-[#F6F7F9] flex flex-col items-center justify-start text-slate-900 p-3 sm:p-5',
      panelClass: 'app-panel relative bg-white border border-slate-200 w-full flex flex-col items-center justify-start p-4 sm:p-7 rounded-2xl max-w-6xl mx-auto shadow-xl min-h-[95vh]',
      headerClass: 'bg-white border-slate-300 text-slate-900',
      lockUnlockedClass: 'bg-slate-200 text-slate-900 border-slate-400 hover:bg-slate-300',
      lockLockedClass: 'bg-amber-400 text-slate-950 border-amber-500 hover:bg-amber-500',
      titleClass: 'text-slate-900',
      mutedText: 'text-slate-700',
      summaryBox: 'bg-slate-100 border-slate-300 text-slate-900',
      yearCard: 'bg-white border-slate-300 text-slate-900 hover:border-slate-500',
      yearTitle: 'text-slate-900',
      trackClass: 'bg-slate-200'
    }
  };

  function rowsToCollection(rows) {
    const result = {};
    (rows || []).forEach(row => {
      const year = String(row.year), category = row.category, id = String(row.mini_id);
      if (!result[year]) result[year] = {};
      if (!result[year][category]) result[year][category] = {};
      result[year][category][id] = true;
    });
    return result;
  }

  function App() {
    const [session, setSession] = useState(null);
    const [authReady, setAuthReady] = useState(false);
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [authError, setAuthError] = useState('');
    const [busy, setBusy] = useState(false);
    const [selectedYear, setSelectedYear] = useState(null);
    const [collection, setCollection] = useState({});
    const [loadingCollection, setLoadingCollection] = useState(false);
    const [syncStatus, setSyncStatus] = useState('idle'); // 'idle' | 'syncing' | 'synced' | 'unsynced'
    const [syncMessage, setSyncMessage] = useState('');

    const [editLocked, setEditLocked] = useState(() => {
      try { return localStorage.getItem(LOCK_STORAGE_KEY) === '1'; } catch (_e) { return false; }
    });

    const toggleLock = () => {
      setEditLocked(prev => {
        const next = !prev;
        try { localStorage.setItem(LOCK_STORAGE_KEY, next ? '1' : '0'); } catch (_e) {}
        setSyncMessage(next ? 'Coleção bloqueada' : 'Coleção desbloqueada');
        return next;
      });
    };

    const [themeMode, setThemeMode] = useState(() => {
      try {
        const saved = localStorage.getItem(THEME_STORAGE_KEY);
        return THEMES[saved] ? saved : 'default';
      } catch (_e) { return 'default'; }
    });
    const [menuOpen, setMenuOpen] = useState(false);
    const searchInputRef = useRef(null);

    const [searchQuery, setSearchQuery] = useState('');
    const [filterStatus, setFilterStatus] = useState('all');
    const [filterType, setFilterType] = useState('all');
    const [filterYear, setFilterYear] = useState('all');

    const theme = THEMES[themeMode] || THEMES.default;

    const changeTheme = (nextTheme) => {
      if (!THEMES[nextTheme]) return;
      setThemeMode(nextTheme);
      try { localStorage.setItem(THEME_STORAGE_KEY, nextTheme); } catch (_e) {}
    };

    const orderedYears = useMemo(() => Object.keys(catalog).map(Number).sort((a, b) => b - a).map(String), []);

    const allMiniatures = useMemo(() => {
      const list = [];
      orderedYears.forEach(year => {
        ['super', 'regular'].forEach(type => {
          const minis = catalog[year]?.[type] || [];
          minis.forEach(m => list.push({ ...m, year, type }));
        });
      });
      return list;
    }, [orderedYears]);

    const yearsStats = useMemo(() => {
      let totalAvailable = 0, totalCollected = 0;
      allMiniatures.forEach(m => {
        totalAvailable++;
        if (collection[m.year]?.[m.type]?.[String(m.id)]) totalCollected++;
      });
      const pct = totalAvailable ? Math.round((totalCollected / totalAvailable) * 100) : 0;
      return { totalAvailable, totalCollected, pct };
    }, [allMiniatures, collection]);

    const hasActiveGlobalFilter = searchQuery.trim() !== '' || filterStatus !== 'all' || filterType !== 'all' || filterYear !== 'all';

    const globalFilteredMinis = useMemo(() => {
      if (!hasActiveGlobalFilter) return [];
      const q = searchQuery.trim().toLowerCase();
      return allMiniatures.filter(m => {
        if (filterYear !== 'all' && m.year !== filterYear) return false;
        if (filterType !== 'all' && m.type !== filterType) return false;
        const owned = !!collection[m.year]?.[m.type]?.[String(m.id)];
        if (filterStatus === 'owned' && !owned) return false;
        if (filterStatus === 'missing' && owned) return false;
        if (q) {
          const name = (m.name || 'a definir').toLowerCase();
          if (!name.includes(q) && !m.year.includes(q)) return false;
        }
        return true;
      });
    }, [allMiniatures, collection, searchQuery, filterStatus, filterType, filterYear, hasActiveGlobalFilter]);

    const clearFilters = () => {
      setSearchQuery('');
      setFilterStatus('all');
      setFilterType('all');
      setFilterYear('all');
    };

    useEffect(() => {
      if (!menuOpen) return;
      const onKey = (e) => { if (e.key === 'Escape') setMenuOpen(false); };
      window.addEventListener('keydown', onKey);
      return () => window.removeEventListener('keydown', onKey);
    }, [menuOpen]);

    useEffect(() => {
      const pop = event => {
        if (!window.location.hash || !event.state) setSelectedYear(null);
        else if (event.state.year && event.state.type) setSelectedYear({ year: event.state.year, type: event.state.type });
      };
      const match = window.location.hash.match(/^#(\d{4})-(super|regular)$/);
      if (match) {
        setSelectedYear({ year: match[1], type: match[2] });
        window.history.replaceState({ year: match[1], type: match[2] }, '', '#' + match[1] + '-' + match[2]);
      } else {
        window.history.replaceState(null, '', window.location.pathname);
      }
      window.addEventListener('popstate', pop);
      return () => window.removeEventListener('popstate', pop);
    }, []);

    const loadCollection = useCallback(async (userId) => {
      if (!supabase || !userId) return;
      setLoadingCollection(true);
      setSyncStatus('syncing');
      const { data, error } = await supabase.from(TABLE)
        .select('year, category, mini_id').eq('user_id', userId);
      if (error) {
        setSyncStatus('unsynced');
        setSyncMessage('Não foi possível sincronizar: ' + error.message);
      } else {
        setCollection(rowsToCollection(data));
        setSyncStatus('synced');
        setSyncMessage('Coleção sincronizada');
      }
      setLoadingCollection(false);
    }, []);

    useEffect(() => {
      if (!supabase) { setAuthReady(true); return; }
      let alive = true;
      supabase.auth.getSession().then(({ data }) => {
        if (!alive) return;
        setSession(data.session);
        setAuthReady(true);
      }).catch(() => {
        if (alive) setAuthReady(true);
      });
      const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
        setSession(nextSession);
        setCollection({});
        setSelectedYear(null);
        setSyncStatus('idle');
      });
      return () => { alive = false; listener.subscription.unsubscribe(); };
    }, []);

    useEffect(() => {
      if (!session?.user?.id || !supabase) return;
      loadCollection(session.user.id);
      const channel = supabase.channel('thunt-collection-' + session.user.id)
        .on('postgres_changes', {
          event: '*', schema: 'public', table: TABLE,
          filter: 'user_id=eq.' + session.user.id
        }, () => loadCollection(session.user.id))
        .subscribe();
      const refresh = () => loadCollection(session.user.id);
      window.addEventListener('focus', refresh);
      return () => {
        window.removeEventListener('focus', refresh);
        supabase.removeChannel(channel);
      };
    }, [session?.user?.id, loadCollection]);

    const signIn = async (event) => {
      event.preventDefault();
      if (!supabase) return;
      setBusy(true); setAuthError('');
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (error) setAuthError('Não foi possível entrar: ' + error.message);
      setBusy(false);
    };

    const signOut = async () => {
      setMenuOpen(false);
      if (supabase) await supabase.auth.signOut();
      setCollection({}); setSelectedYear(null); clearFilters();
      setSyncStatus('idle');
    };

    const toggleMiniature = async (year, category, id) => {
      if (editLocked) {
        setSyncMessage('Coleção bloqueada — desbloqueie para editar');
        return;
      }
      if (!session?.user?.id || busy || !supabase) return;
      const key = String(id);
      const wasOwned = !!(collection[year]?.[category]?.[key]);
      const next = JSON.parse(JSON.stringify(collection));
      if (!next[year]) next[year] = {};
      if (!next[year][category]) next[year][category] = {};
      if (wasOwned) delete next[year][category][key];
      else next[year][category][key] = true;
      if (!Object.keys(next[year][category]).length) delete next[year][category];
      if (!Object.keys(next[year]).length) delete next[year];
      setCollection(next);
      setBusy(true);
      setSyncStatus('syncing');
      setSyncMessage('Salvando…');
      const match = { user_id: session.user.id, year: String(year), category, mini_id: Number(id) };
      const result = wasOwned
        ? await supabase.from(TABLE).delete().match(match)
        : await supabase.from(TABLE).upsert(match, { onConflict: 'user_id,year,category,mini_id' });
      if (result.error) {
        setSyncStatus('unsynced');
        setSyncMessage('Erro ao salvar: ' + result.error.message);
        await loadCollection(session.user.id);
      } else {
        setSyncStatus('synced');
        setSyncMessage('Salvo e sincronizado');
      }
      setBusy(false);
    };

    if (configMissing) return h('div', { className: 'min-h-screen flex items-center justify-center p-5' },
      h('div', { className: 'bg-white rounded-2xl shadow-xl p-6 max-w-xl w-full' },
        h('h1', { className: 'text-2xl font-bold mb-3' }, 'Configuração do Supabase pendente'),
        h('p', { className: 'text-gray-700' }, 'Abra js/supabase-config.js e informe a URL e a chave pública (anon) do seu projeto Supabase.')));

    if (!authReady) return h('div', { className: 'min-h-screen flex items-center justify-center bg-slate-950 text-white' }, 'Carregando…');
    if (!session) return h('div', { className: 'min-h-screen flex items-center justify-center p-4 app-bg' },
      h('form', { onSubmit: signIn, className: 'bg-black/85 text-white rounded-2xl p-7 w-full max-w-md shadow-2xl border border-white/15' },
        h('h1', { className: 'text-3xl font-extrabold text-purple-300 mb-2 text-center' }, 'Hot Wheels T-Hunt'),
        h('p', { className: 'text-gray-300 text-center mb-6' }, 'Entre para acessar e sincronizar sua coleção.'),
        h('label', { className: 'block text-sm mb-1' }, 'E-mail'),
        h('input', { type: 'email', required: true, value: email, onChange: e => setEmail(e.target.value), autoComplete: 'username', className: 'w-full rounded-xl p-3 text-gray-900 mb-4' }),
        h('label', { className: 'block text-sm mb-1' }, 'Senha'),
        h('input', { type: 'password', required: true, value: password, onChange: e => setPassword(e.target.value), autoComplete: 'current-password', className: 'w-full rounded-xl p-3 text-gray-900 mb-4' }),
        authError && h('p', { className: 'text-red-300 text-sm mb-3' }, authError),
        h('button', { disabled: busy, className: 'w-full bg-slate-900 hover:bg-slate-800 border border-white/15 rounded-xl p-3 font-bold' }, busy ? 'Entrando…' : 'Entrar')));

    const goHome = () => {
      setMenuOpen(false);
      clearFilters();
      if (selectedYear) {
        window.history.pushState(null, '', window.location.pathname);
        setSelectedYear(null);
      }
    };

    const navigateToYear = (year, type) => {
      setMenuOpen(false);
      setSearchQuery('');
      setFilterStatus('all');
      window.history.pushState({ year, type }, '', '#' + year + '-' + type);
      setSelectedYear({ year, type });
    };

    const goBack = () => {
      setMenuOpen(false);
      setSearchQuery('');
      setFilterStatus('all');
      window.history.back();
    };

    const lockButtonClass =
      'w-full flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold border transition ' +
      (editLocked
        ? 'bg-amber-400 hover:bg-amber-500 text-slate-950 border-amber-300'
        : 'bg-white/10 hover:bg-white/20 text-white border-white/20');

    const syncButtonConfig = (() => {
      if (loadingCollection || syncStatus === 'syncing') {
        return {
          label: '🔄 Sincronizando…',
          className: 'bg-sky-600 hover:bg-sky-700 text-white'
        };
      }
      if (syncStatus === 'unsynced') {
        return {
          label: '⚠️ Não sincronizada • Sincronizar',
          className: 'bg-amber-500 hover:bg-amber-600 text-slate-950'
        };
      }
      if (syncStatus === 'synced') {
        return {
          label: '✓ Sincronizada • Sincronizar',
          className: 'bg-[#10B981] hover:bg-[#059669] text-white'
        };
      }
      return {
        label: '🔄 Sincronizar',
        className: 'bg-[#10B981] hover:bg-[#059669] text-white'
      };
    })();

    const header = h('div', { className: 'w-full sticky top-2 z-30 mb-5' },
      h('div', { className: 'w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-2xl border shadow-sm ' + theme.headerClass },
        h('button', {
          type: 'button',
          onClick: () => setMenuOpen(o => !o),
          className: 'bg-slate-900 hover:bg-slate-800 text-white rounded-xl px-3.5 py-2 text-xs sm:text-sm font-bold whitespace-nowrap shrink-0'
        }, menuOpen ? '✕ Fechar' : '☰ Menu'),
        h('div', { className: 'flex items-center gap-1.5 shrink-0' },
          h('button', {
            type: 'button',
            onClick: toggleLock,
            title: editLocked ? 'Desbloquear coleção' : 'Bloquear coleção',
            className: 'inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl text-xs font-bold border whitespace-nowrap transition ' +
              (editLocked ? theme.lockLockedClass : theme.lockUnlockedClass)
          },
            h('span', { className: 'leading-none' }, editLocked ? '🔒' : '🔓'),
            h('span', { className: 'leading-none' }, editLocked ? 'Bloqueado' : 'Desbloqueado')
          ),
          selectedYear && h('button', {
            type: 'button',
            onClick: goBack,
            className: 'bg-slate-900 hover:bg-slate-800 text-white font-bold py-2 px-3 rounded-xl text-xs sm:text-sm whitespace-nowrap shrink-0'
          }, '← Voltar')
        )
      )
    );

    const drawer = menuOpen && h('div', {
      className: 'fixed inset-0 z-50 flex',
      role: 'dialog',
      'aria-label': 'Menu lateral'
    },
      h('div', {
        className: 'fixed inset-0 bg-black/65 backdrop-blur-[1px]',
        onClick: () => setMenuOpen(false)
      }),
      h('aside', {
        className: 'relative z-10 w-[82vw] max-w-[320px] h-full bg-[#0A0C0E] text-white border-r border-white/10 p-4 flex flex-col overflow-y-auto shadow-2xl',
        onClick: e => e.stopPropagation()
      },
        h('div', { className: 'flex items-center justify-between mb-2' },
          h('span', { className: 'text-sm font-extrabold tracking-wide text-white/90' }, 'MENU'),
          h('button', {
            type: 'button',
            onClick: () => setMenuOpen(false),
            className: 'text-xs px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 font-bold'
          }, '✕')
        ),

        h('div', { className: 'mb-4 px-3 py-2.5 rounded-xl bg-white/5 border border-white/10' },
          h('div', { className: 'text-[10px] font-bold uppercase tracking-wider text-white/50' }, 'USUÁRIO'),
          h('div', { className: 'text-xs font-bold text-white truncate mt-0.5' }, session.user.email),
          syncMessage && h('div', { className: 'text-[11px] text-white/70 truncate mt-0.5' }, syncMessage)
        ),

        h('div', { className: 'text-[11px] font-bold uppercase tracking-wider text-white/60 mb-2' }, 'NAVEGAÇÃO'),
        h('div', { className: 'space-y-2.5 mb-4' },
          h('button', {
            type: 'button',
            onClick: goHome,
            className: 'w-full text-left px-3.5 py-2.5 rounded-xl bg-[#0F172A] hover:bg-[#1E293B] text-white text-sm font-bold border border-white/10'
          }, '🏠 Início'),
          h('input', {
            ref: searchInputRef,
            type: 'text',
            placeholder: selectedYear ? 'Buscar neste ano...' : 'Buscar modelo ou ano...',
            value: searchQuery,
            onChange: e => setSearchQuery(e.target.value),
            className: 'w-full rounded-xl px-3.5 py-2.5 text-sm text-slate-900 bg-white placeholder-slate-500 border border-white/20 focus:outline-none focus:ring-2 focus:ring-emerald-500'
          }),
          h('select', {
            value: filterStatus,
            onChange: e => setFilterStatus(e.target.value),
            className: 'w-full rounded-xl px-3.5 py-2.5 text-sm text-slate-900 bg-white border border-white/20 focus:outline-none focus:ring-2 focus:ring-emerald-500'
          },
            h('option', { value: 'all' }, 'Status: Todas'),
            h('option', { value: 'owned' }, 'Status: Tenho'),
            h('option', { value: 'missing' }, 'Status: Faltam')
          ),
          !selectedYear && h('select', {
            value: filterType,
            onChange: e => setFilterType(e.target.value),
            className: 'w-full rounded-xl px-3.5 py-2.5 text-sm text-slate-900 bg-white border border-white/20 focus:outline-none focus:ring-2 focus:ring-emerald-500'
          },
            h('option', { value: 'all' }, 'Categoria: Todas'),
            h('option', { value: 'super' }, 'Super T-Hunt'),
            h('option', { value: 'regular' }, 'Regular T-Hunt')
          ),
          !selectedYear && h('select', {
            value: filterYear,
            onChange: e => setFilterYear(e.target.value),
            className: 'w-full rounded-xl px-3.5 py-2.5 text-sm text-slate-900 bg-white border border-white/20 focus:outline-none focus:ring-2 focus:ring-emerald-500'
          },
            h('option', { value: 'all' }, 'Ano: Todos'),
            orderedYears.map(y => h('option', { key: y, value: y }, y))
          )
        ),

        h('div', { className: 'mb-5' },
          h('button', {
            type: 'button',
            onClick: () => { toggleLock(); setMenuOpen(false); },
            className: lockButtonClass
          },
            h('span', { className: 'leading-none' }, editLocked ? '🔓' : '🔒'),
            h('span', { className: 'leading-none' }, editLocked ? 'Desbloquear coleção' : 'Bloquear coleção')
          )
        ),

        h('div', { className: 'text-[11px] font-bold uppercase tracking-wider text-white/60 mb-2' }, 'APARÊNCIA'),
        h('div', { className: 'space-y-2 mb-6' },
          Object.entries(THEMES).map(([key, cfg]) => {
            const active = themeMode === key;
            return h('button', {
              key,
              type: 'button',
              onClick: () => { changeTheme(key); setMenuOpen(false); },
              className: 'w-full text-left px-4 py-2.5 rounded-xl text-sm font-bold border transition ' +
                (active
                  ? 'bg-[#10B981] text-white border-[#10B981]'
                  : 'bg-[#111317] text-white/90 border-white/25 hover:bg-white/10')
            }, (active ? '✓ ' : '') + cfg.label);
          })
        ),

        h('div', { className: 'mt-auto pt-3 space-y-2.5 border-t border-white/10' },
          hasActiveGlobalFilter && h('button', {
            type: 'button',
            onClick: () => { clearFilters(); setMenuOpen(false); },
            className: 'w-full text-left px-4 py-2.5 rounded-xl text-sm font-bold bg-white/15 hover:bg-white/25 text-white'
          }, '🧹 Limpar filtros'),
          h('button', {
            type: 'button',
            disabled: loadingCollection,
            onClick: () => loadCollection(session.user.id),
            className: 'w-full text-left px-4 py-2.5 rounded-xl text-sm font-bold transition ' + syncButtonConfig.className
          }, syncButtonConfig.label),
          h('button', {
            type: 'button',
            onClick: signOut,
            className: 'w-full text-left px-4 py-2.5 rounded-xl text-sm font-bold bg-[#F43F5E] hover:bg-[#E11D48] text-white'
          }, '🚪 Sair')
        )
      )
    );

    const renderMiniCard = (mini, year, type, showBadge = false) => {
      const owned = !!collection[year]?.[type]?.[String(mini.id)];
      return h('div', {
        key: `${year}-${type}-${mini.id}`,
        className: 'mini-card card bg-white rounded-2xl border border-slate-200 shadow-sm p-3 flex flex-col items-center relative ' + (owned ? 'collected-card' : '')
      },
        h('div', { className: 'w-full flex items-center justify-between gap-1 mb-2 text-[10px] sm:text-[11px] font-bold' },
          h('span', { className: 'text-slate-600' }, showBadge ? `${year} • ${type === 'super' ? 'SUPER' : 'REGULAR'}` : `#${mini.id}`),
          owned && h('span', { className: 'px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-800' }, 'TENHO')
        ),
        h('div', { className: 'mini-image w-full aspect-[4/3] bg-white border border-slate-100 rounded-xl overflow-hidden flex items-center justify-center mb-2.5' },
          h('img', {
            src: mini.image || 'https://via.placeholder.com/150',
            alt: mini.name,
            className: 'object-contain w-full h-full',
            onError: e => { e.currentTarget.onerror = null; e.currentTarget.src = 'https://via.placeholder.com/266x333?text=IMAGEM+NAO+ENCONTRADA'; }
          })
        ),
        h('p', { className: 'text-slate-900 text-xs sm:text-sm font-bold text-center leading-snug mb-2.5' }, mini.name || 'A definir'),
        h('label', {
          className: 'flex items-center justify-center gap-2 text-slate-900 text-xs sm:text-sm font-semibold py-1.5 px-2 rounded-xl border border-slate-200 w-full mt-auto ' +
            (editLocked ? 'opacity-75 cursor-not-allowed bg-slate-100' : 'cursor-pointer')
        },
          h('input', {
            type: 'checkbox',
            checked: owned,
            disabled: editLocked || busy,
            onChange: () => toggleMiniature(year, type, mini.id),
            className: 'w-4 h-4 accent-emerald-600'
          }),
          editLocked ? (owned ? '🔒 Tenho' : '🔒 Não tenho') : 'Tenho'
        )
      );
    };

    if (!selectedYear) {
      return h(React.Fragment, null,
        drawer,
        h('div', { className: theme.wrapperClass },
          h('div', { className: theme.panelClass },
            header,
            h('div', { className: 'w-full text-center mt-1' },
              h('h1', { className: 'app-title text-3xl sm:text-4xl font-black tracking-tight mb-3 ' + theme.titleClass }, 'Coleção Hot Wheels T-Hunt'),
              h('div', { className: 'border rounded-2xl p-4 w-full max-w-md mx-auto my-4 ' + theme.summaryBox },
                h('div', { className: 'flex items-center justify-between text-xs font-bold uppercase tracking-wider opacity-80 mb-2.5' },
                  h('span', null, 'Resumo da Coleção'),
                  h('span', { className: themeMode === 'light' ? 'text-emerald-700' : 'text-emerald-400' }, yearsStats.pct + '%')
                ),
                h('div', { className: 'w-full h-2 rounded-full overflow-hidden mb-3 ' + theme.trackClass },
                  h('div', { className: 'h-full bg-emerald-500 transition-all', style: { width: yearsStats.pct + '%' } })
                ),
                h('div', { className: 'flex justify-between text-sm' }, h('span', null, 'Minis cadastradas:'), h('b', null, yearsStats.totalAvailable)),
                h('div', { className: 'flex justify-between text-sm mt-1.5' }, h('span', null, 'Minis que tenho:'), h('b', { className: themeMode === 'light' ? 'text-emerald-700' : 'text-emerald-400' }, yearsStats.totalCollected))
              )
            ),

            hasActiveGlobalFilter && h('div', { className: 'w-full max-w-5xl flex flex-wrap items-center justify-between gap-2 mb-4 px-3.5 py-2.5 rounded-xl border text-xs sm:text-sm ' + theme.summaryBox },
              h('span', { className: 'font-semibold' },
                globalFilteredMinis.length + (globalFilteredMinis.length === 1 ? ' miniatura encontrada' : ' miniaturas encontradas')
              ),
              h('button', {
                type: 'button',
                onClick: clearFilters,
                className: 'bg-slate-900 hover:bg-slate-800 text-white px-3 py-1.5 rounded-lg font-semibold'
              }, 'Limpar filtros')
            ),

            hasActiveGlobalFilter
              ? (globalFilteredMinis.length > 0
                  ? h('div', { className: 'mini-grid grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4 w-full max-w-6xl' },
                      globalFilteredMinis.map(m => renderMiniCard(m, m.year, m.type, true))
                    )
                  : h('div', { className: 'text-center py-10 ' + theme.mutedText },
                      h('p', { className: 'text-lg font-semibold mb-1' }, 'Nenhuma miniatura encontrada'),
                      h('p', { className: 'text-sm opacity-80' }, 'Abra o menu para alterar a busca ou limpar os filtros.')
                    )
                )
              : h(React.Fragment, null,
                  h('p', { className: 'mb-5 text-center max-w-lg mx-auto text-sm ' + theme.mutedText }, 'Selecione o ano e a categoria para visualizar sua coleção.'),
                  h('div', { className: 'grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3.5 w-full max-w-5xl' },
                    orderedYears.map(year => {
                      const yd = catalog[year] || {}, yc = collection[year] || {}, old = Number(year) >= 1995 && Number(year) <= 2006;
                      const sc = (yd.super || []).length, rc = (yd.regular || []).length;
                      const so = (yd.super || []).filter(m => yc.super?.[String(m.id)]).length;
                      const ro = (yd.regular || []).filter(m => yc.regular?.[String(m.id)]).length;
                      const yearTotal = sc + (old ? 0 : rc);
                      const yearOwned = so + (old ? 0 : ro);
                      const yearPct = yearTotal ? Math.round((yearOwned / yearTotal) * 100) : 0;
                      return h('div', { key: year, className: 'border rounded-2xl p-4 shadow-sm flex flex-col justify-between transition ' + theme.yearCard },
                        h('div', { className: 'flex items-baseline justify-between mb-2' },
                          h('h2', { className: 'text-2xl font-black ' + theme.yearTitle }, year),
                          h('span', { className: 'text-xs font-bold opacity-80' }, yearPct + '%')
                        ),
                        h('div', { className: 'w-full h-1.5 rounded-full overflow-hidden mb-3 ' + theme.trackClass },
                          h('div', { className: 'h-full bg-emerald-500', style: { width: yearPct + '%' } })
                        ),
                        h('div', { className: 'space-y-2 w-full' },
                          h('button', {
                            type: 'button',
                            onClick: () => navigateToYear(year, 'super'),
                            className: 'w-full bg-amber-300 hover:bg-amber-400 text-slate-950 rounded-xl py-2.5 px-3 text-xs font-bold flex flex-col items-center justify-center gap-0.5'
                          },
                            h('span', { className: 'whitespace-nowrap' }, 'SUPER T-HUNT'),
                            h('span', { className: 'tabular-nums opacity-90' }, so + ' / ' + sc)
                          ),
                          !old && h('button', {
                            type: 'button',
                            onClick: () => navigateToYear(year, 'regular'),
                            className: 'w-full bg-slate-200 hover:bg-slate-300 text-slate-900 rounded-xl py-2.5 px-3 text-xs font-bold flex flex-col items-center justify-center gap-0.5'
                          },
                            h('span', { className: 'whitespace-nowrap' }, 'REGULAR T-HUNT'),
                            h('span', { className: 'tabular-nums opacity-90' }, ro + ' / ' + rc)
                          )
                        )
                      );
                    })
                  )
                )
          )
        )
      );
    }

    const year = selectedYear.year, type = selectedYear.type;
    const minis = (catalog[year] && catalog[year][type]) || [];
    const current = collection[year]?.[type] || {};
    const hasYearFilter = searchQuery.trim() !== '' || filterStatus !== 'all';
    const filteredYearMinis = minis.filter(m => {
      const owned = !!current[String(m.id)];
      if (filterStatus === 'owned' && !owned) return false;
      if (filterStatus === 'missing' && owned) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        if (!(m.name || 'a definir').toLowerCase().includes(q)) return false;
      }
      return true;
    });

    return h(React.Fragment, null,
      drawer,
      h('div', { className: theme.wrapperClass },
        h('div', { className: theme.panelClass },
          header,
          h('h1', { className: 'app-title text-2xl sm:text-4xl font-black tracking-tight text-center mb-5 ' + theme.titleClass }, (type === 'super' ? 'T-HUNT SUPER' : 'T-HUNT REGULAR') + ' - ' + year),

          hasYearFilter && h('div', { className: 'w-full max-w-5xl flex flex-wrap items-center justify-between gap-2 mb-4 px-3.5 py-2.5 rounded-xl border text-xs sm:text-sm ' + theme.summaryBox },
            h('span', { className: 'font-semibold' }, filteredYearMinis.length + ' de ' + minis.length + ' miniaturas'),
            h('button', {
              type: 'button',
              onClick: () => { setSearchQuery(''); setFilterStatus('all'); },
              className: 'bg-slate-900 hover:bg-slate-800 text-white px-3 py-1.5 rounded-lg font-semibold'
            }, 'Limpar filtros')
          ),

          filteredYearMinis.length > 0
            ? h('div', { className: 'mini-grid grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4 w-full' },
                filteredYearMinis.map(mini => renderMiniCard(mini, year, type, false))
              )
            : h('p', { className: 'text-center py-8 ' + theme.mutedText }, 'Nenhuma miniatura corresponde ao filtro selecionado.')
        )
      )
    );
  }
  ReactDOM.createRoot(document.getElementById('root')).render(h(App));
})();
