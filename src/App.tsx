import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookOpenCheck,
  CloudMoon,
  GitBranch,
  Keyboard,
  Library,
  Lock,
  Moon,
  RefreshCw,
  Search,
  Sun,
  Waves,
  X,
} from 'lucide-react';
import type { AppView, EvidenceItem, PracticeState, StudyDataset } from './types/study';
import { loadPracticeState, savePracticeState } from './utils/storage';
import {
  THEME_CYCLE,
  THEME_META,
  applyThemeToDom,
  cycleThemeManually,
  loadEffectiveTheme,
  type EffectiveThemeResult,
} from './utils/themeSchedule';
import {
  fetchAndDecryptJson,
  lockVault,
  onVaultLock,
  tryRestoreVaultSession,
} from './utils/cryptoVault';
import { LibraryView } from './components/LibraryView';
import { LightboxModal } from './components/LightboxModal';
import { MockExamBank } from './components/MockExamBank';
import { PasswordGate } from './components/PasswordGate';
import { ProofMapView } from './components/ProofMapView';
import { RichMathMarkdown } from './components/RichMathMarkdown';
import { BrandMarkIcon, ProgressRing, ToastNotice } from './components/UiPrimitives';

const NAV_ITEMS: Array<{
  id: AppView;
  label: string;
  shortLabel: string;
  icon: typeof BookOpenCheck;
}> = [
  { id: 'mockbank', label: '在线刷题', shortLabel: '刷题', icon: BookOpenCheck },
  { id: 'proofmap', label: '主稿证明链', shortLabel: '证明', icon: GitBranch },
  { id: 'library', label: '全库分卷索引', shortLabel: '索引', icon: Library },
];

function readInitialView(): AppView {
  if (typeof window === 'undefined') return 'mockbank';
  const v = new URLSearchParams(window.location.search).get('view');
  if (v === 'proofmap' || v === 'library' || v === 'mockbank') return v;
  return 'mockbank';
}

export function App() {
  const [themeState, setThemeState] = useState<EffectiveThemeResult>(() => loadEffectiveTheme());
  const theme = themeState.theme;
  const [globalToast, setGlobalToast] = useState<string | null>(null);
  const [swWaitingWorker, setSwWaitingWorker] = useState<ServiceWorker | null>(null);
  const [scrolled, setScrolled] = useState(false);
  const [mobileQuizFocus, setMobileQuizFocus] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);

  const [authReady, setAuthReady] = useState(false);
  const [unlocked, setUnlocked] = useState(false);
  const [view, setView] = useState<AppView>(() => readInitialView());
  const [dataset, setDataset] = useState<StudyDataset | null>(null);
  const [dataError, setDataError] = useState<string | null>(null);
  const [practice, setPractice] = useState<PracticeState>(() => loadPracticeState());
  const [zoomItem, setZoomItem] = useState<EvidenceItem | null>(null);
  const [jumpQuestionId, setJumpQuestionId] = useState<string | null>(null);
  const [jumpPaperId, setJumpPaperId] = useState<number | null>(null);
  const [jumpTab, setJumpTab] = useState<'papers' | 'srs' | null>(null);
  const [quickOpen, setQuickOpen] = useState(false);
  const [quickQuery, setQuickQuery] = useState('');

  useEffect(() => {
    applyThemeToDom(theme);
  }, [theme]);

  // Automatic Beijing-time (UTC+8) 4-theme schedule watcher
  useEffect(() => {
    const syncByBeijingClock = () => {
      const next = loadEffectiveTheme();
      setThemeState((prev) => {
        if (prev.theme !== next.theme) {
          const root = document.documentElement;
          root.classList.add('theme-switching');
          applyThemeToDom(next.theme);
          window.requestAnimationFrame(() => {
            window.requestAnimationFrame(() => {
              root.classList.remove('theme-switching');
            });
          });
          setGlobalToast(
            `北京时间 ${next.scheduled.timeLabel}（${next.scheduled.slotLabel}），已自动切换至：${THEME_META[next.theme].label}`,
          );
          window.setTimeout(() => setGlobalToast(null), 3000);
          return next;
        }
        if (
          prev.isManual !== next.isManual ||
          prev.scheduled.slotKey !== next.scheduled.slotKey ||
          prev.scheduled.timeLabel !== next.scheduled.timeLabel
        ) {
          return next;
        }
        return prev;
      });
    };

    const timerId = window.setInterval(syncByBeijingClock, 20000);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') syncByBeijingClock();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(timerId);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  // Listen for Service Worker update readiness
  useEffect(() => {
    const onSwUpdate = (ev: Event) => {
      const customEv = ev as CustomEvent<{ waiting?: ServiceWorker }>;
      if (customEv.detail?.waiting) setSwWaitingWorker(customEv.detail.waiting);
    };
    window.addEventListener('sat-ftc-sw-update', onSwUpdate);
    return () => window.removeEventListener('sat-ftc-sw-update', onSwUpdate);
  }, []);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 4);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (view !== 'mockbank') setMobileQuizFocus(false);
  }, [view]);

  useEffect(() => {
    let active = true;
    tryRestoreVaultSession().then((restored) => {
      if (!active) return;
      setUnlocked(restored);
      setAuthReady(true);
    });
    const unsubscribe = onVaultLock(() => {
      setUnlocked(false);
      setDataset(null);
      setDataError(null);
      setZoomItem(null);
      setQuickOpen(false);
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!unlocked) return;
    let active = true;
    setDataError(null);
    fetchAndDecryptJson<StudyDataset>('./docs-enc/mock-exams.json.enc')
      .then((d) => {
        if (!d || !Array.isArray(d.papers) || !Array.isArray(d.questions)) {
          throw new Error('题库数据结构不完整，请刷新页面重试');
        }
        if (active) setDataset(d);
      })
      .catch((err) => {
        if (active) setDataError(err instanceof Error ? err.message : '加密题库解密失败');
      });
    return () => {
      active = false;
    };
  }, [unlocked]);

  useEffect(() => {
    if (!unlocked) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setShortcutsOpen(false);
        setQuickOpen((v) => !v);
      } else if (
        e.key === '?' &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        !['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement | null)?.tagName || '')
      ) {
        e.preventDefault();
        setQuickOpen(false);
        setShortcutsOpen((v) => !v);
      } else if (e.key === 'Escape') {
        if (quickOpen) setQuickOpen(false);
        if (shortcutsOpen) setShortcutsOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [quickOpen, shortcutsOpen, unlocked]);

  const switchView = useCallback((next: AppView) => {
    setView(next);
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('view', next);
      window.history.replaceState(null, '', url.toString());
    } catch {
      // ignore history errors
    }
  }, []);

  const handleChangePractice = useCallback((updater: (prev: PracticeState) => PracticeState) => {
    setPractice((prev) => {
      const next = updater(prev);
      savePracticeState(next);
      return next;
    });
  }, []);

  const handleJumpQuestion = useCallback(
    (qid: string) => {
      switchView('mockbank');
      setJumpQuestionId(qid);
    },
    [switchView],
  );

  const handleSelectPaperFromLibrary = useCallback(
    (paperId: number) => {
      switchView('mockbank');
      setJumpPaperId(paperId);
    },
    [switchView],
  );

  const handleToggleTheme = useCallback(() => {
    const root = document.documentElement;
    root.classList.add('theme-switching');
    const next = cycleThemeManually(themeState.theme);
    applyThemeToDom(next.theme);
    setThemeState(next);
    setGlobalToast(
      next.isManual
        ? `已手动切换至：${THEME_META[next.theme].label}（当前时段内有效，下一北京时间时段自动恢复）`
        : `已恢复当前北京时间自动主题：${THEME_META[next.theme].label}`,
    );
    window.setTimeout(() => setGlobalToast(null), 2600);
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        root.classList.remove('theme-switching');
      });
    });
  }, [themeState.theme]);

  const quickResults = useMemo(() => {
    const kw = quickQuery.trim().toLowerCase();
    if (!kw || !dataset) return { qs: [], papers: [] };
    const qs = dataset.questions
      .filter(
        (q) =>
          q.id.toLowerCase().includes(kw) ||
          q.title.toLowerCase().includes(kw) ||
          q.moduleTag.toLowerCase().includes(kw) ||
          q.sectionTag.toLowerCase().includes(kw) ||
          q.evidence.some((e) => e.quote.toLowerCase().includes(kw)),
      )
      .slice(0, 8);
    const papers = dataset.papers
      .filter(
        (p) =>
          p.code.toLowerCase().includes(kw) ||
          p.title.toLowerCase().includes(kw) ||
          p.subtitle.toLowerCase().includes(kw) ||
          p.authors.toLowerCase().includes(kw),
      )
      .slice(0, 6);
    return { qs, papers };
  }, [quickQuery, dataset]);

  const topbarStats = useMemo(() => {
    const total = dataset?.questions.length || 0;
    const now = Date.now();
    let done = 0;
    let due = 0;
    if (dataset) {
      for (const q of dataset.questions) {
        if (practice.doneKeys[q.id]) done++;
        const nextDue = practice.srsNextDue[q.id];
        if (nextDue !== undefined && nextDue <= now) due++;
      }
    }
    const pct = total > 0 ? Math.round((done / total) * 100) : 0;
    return { total, done, due, pct };
  }, [dataset, practice.doneKeys, practice.srsNextDue]);

  const nextTheme = THEME_CYCLE[(THEME_CYCLE.indexOf(theme) + 1) % THEME_CYCLE.length];
  const themeTooltip = `当前：${THEME_META[theme].label}（${
    themeState.isManual ? '手动覆盖' : '自动'
  } · 北京时间 ${themeState.scheduled.timeLabel} ${themeState.scheduled.slotLabel}）· 点击切换至「${
    THEME_META[nextTheme].short
  }」`;

  if (!authReady) {
    return (
      <div className="gate-shell">
        <main className="gate-stage">
          <div className="panel panel--framed empty-state">正在检查当前会话解锁状态…</div>
        </main>
      </div>
    );
  }

  if (!unlocked) {
    return (
      <>
        <ToastNotice message={globalToast} />
        <PasswordGate
          theme={theme}
          onToggleTheme={handleToggleTheme}
          onUnlocked={() => setUnlocked(true)}
        />
      </>
    );
  }

  return (
    <div className={mobileQuizFocus ? 'app-shell app-shell--quiz-focus' : 'app-shell'}>
      <ToastNotice message={globalToast} />

      <header className={scrolled ? 'topbar topbar--scrolled' : 'topbar'}>
        <div className="topbar__inner">
          <div className="brand-wrap">
            <button
              type="button"
              className="brand-link"
              onClick={() => switchView('mockbank')}
            >
              <span className="brand-stamp" aria-hidden="true">
                <BrandMarkIcon />
              </span>
              <span className="brand-title">卫星动力</span>
            </button>
          </div>

          <nav className="primary-tabs" role="tablist" aria-label="主功能导航">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const selected = view === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  className="primary-tab"
                  onClick={() => switchView(item.id)}
                >
                  <Icon size={15} aria-hidden="true" />
                  <span>
                    {item.id === 'library' && dataset
                      ? `全部 ${dataset.papers.length} 卷索引`
                      : item.label}
                  </span>
                </button>
              );
            })}
          </nav>

          <div className="topbar__actions">
            <button
              type="button"
              className="topbar-search-btn"
              onClick={() => setQuickOpen(true)}
              title="全局检索题目、原文引句与文献卷"
            >
              <Search size={14} aria-hidden="true" />
              <span className="hide-mobile">搜索</span>
              <kbd className="kbd mono hide-mobile">Ctrl K</kbd>
            </button>

            {topbarStats.due > 0 && (
              <button
                type="button"
                className="srs-due-pill num"
                onClick={() => {
                  switchView('mockbank');
                  setJumpTab('srs');
                }}
                title="点击前往今日待复习题目"
              >
                待复习 {topbarStats.due}
              </button>
            )}

            {topbarStats.total > 0 && (
              <button
                type="button"
                className="progress-widget hide-mobile"
                onClick={() => switchView('mockbank')}
                title={`已练习 ${topbarStats.done}/${topbarStats.total} · ${topbarStats.pct}%`}
              >
                <ProgressRing value={topbarStats.done} max={topbarStats.total} size={20} />
                <span className="progress-widget__pair num">
                  <strong>
                    {topbarStats.done}/{topbarStats.total}
                  </strong>
                  <span>· {topbarStats.pct}%</span>
                </span>
              </button>
            )}

            <button
              type="button"
              className="icon-btn hide-mobile"
              aria-label="键盘快捷键速查"
              title="键盘快捷键速查"
              onClick={() => setShortcutsOpen(true)}
            >
              <Keyboard size={15} aria-hidden="true" />
            </button>

            <button
              type="button"
              className="icon-btn"
              onClick={() => lockVault()}
              aria-label="锁定题库"
              title="清除本地解锁密钥并重新锁定题库"
            >
              <Lock size={15} aria-hidden="true" />
            </button>

            <button
              type="button"
              className="theme-cycle-btn"
              aria-label={themeTooltip}
              title={themeTooltip}
              onClick={handleToggleTheme}
            >
              {theme === 'suncoast' ? (
                <Waves size={16} aria-hidden="true" />
              ) : theme === 'suncoast-dark' ? (
                <CloudMoon size={16} aria-hidden="true" />
              ) : theme === 'light' ? (
                <Sun size={16} aria-hidden="true" />
              ) : (
                <Moon size={16} aria-hidden="true" />
              )}
              <span>{THEME_META[theme].short}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="main-stage">
        {dataError && (
          <div className="panel pdf-error-box" role="alert">
            <p className="pdf-error-title">{dataError}</p>
          </div>
        )}

        {!dataset && !dataError && (
          <div className="panel empty-state">正在本地解密重写主稿、84 张术语与符号出处图、全套代码与 64 篇文献完整题库…</div>
        )}

        {dataset && view === 'mockbank' && (
          <MockExamBank
            dataset={dataset}
            practice={practice}
            onChangePractice={handleChangePractice}
            onZoomEvidence={setZoomItem}
            jumpQuestionId={jumpQuestionId}
            onClearJump={() => setJumpQuestionId(null)}
            jumpPaperId={jumpPaperId}
            onClearJumpPaper={() => setJumpPaperId(null)}
            jumpTab={jumpTab}
            onClearJumpTab={() => setJumpTab(null)}
            onQuizFocusChange={setMobileQuizFocus}
          />
        )}

        {dataset && view === 'proofmap' && (
          <ProofMapView
            dataset={dataset}
            practice={practice}
            onJumpQuestion={handleJumpQuestion}
          />
        )}

        {dataset && view === 'library' && (
          <LibraryView
            dataset={dataset}
            practice={practice}
            onSelectPaper={handleSelectPaperFromLibrary}
          />
        )}
      </main>

      <nav className="mobile-bottom-nav" role="tablist" aria-label="移动端主导航">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const selected = view === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={selected}
              className="mobile-bottom-nav__btn"
              onClick={() => switchView(item.id)}
            >
              <Icon size={20} aria-hidden="true" />
              <span>{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>

      <LightboxModal item={zoomItem} onClose={() => setZoomItem(null)} />

      {/* Ctrl+K Quick Jump Modal */}
      {quickOpen && (
        <div
          className="modal-scrim"
          onClick={() => setQuickOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="全局题库与文献检索"
        >
          <div className="panel panel--framed quick-modal" onClick={(e) => e.stopPropagation()}>
            <div className="quick-modal__bar">
              <Search size={16} aria-hidden="true" />
              <input
                autoFocus
                type="search"
                className="quick-modal__input"
                placeholder="检索主稿五定理、九图、84 张术语与符号出处图、MATLAB/R 代码或 64 篇参考文献，例如：Proj、braking curve、OFU、ca_sim、fig6…"
                value={quickQuery}
                onChange={(e) => setQuickQuery(e.target.value)}
              />
              <button
                type="button"
                className="icon-btn icon-btn--sm"
                aria-label="关闭检索弹窗"
                onClick={() => setQuickOpen(false)}
              >
                <X size={15} aria-hidden="true" />
              </button>
            </div>

            <div className="quick-modal__body">
              {!quickQuery.trim() ? (
                <p className="quick-modal__hint">
                  输入关键词即可直达对应选择题、证明推导题或任意一篇参考文献题库。
                </p>
              ) : (
                <>
                  {quickResults.qs.length > 0 && (
                    <div className="quick-group">
                      <div className="quick-group__title">匹配题目</div>
                      {quickResults.qs.map((q) => (
                        <button
                          key={q.id}
                          type="button"
                          className="quick-row"
                          onClick={() => {
                            setQuickOpen(false);
                            handleJumpQuestion(q.id);
                          }}
                        >
                          <span className="mono quick-row__id">{q.id}</span>
                          <span className="quick-row__text">
                            <RichMathMarkdown content={q.title} inline />
                          </span>
                          <span className="meta-chip">{q.type}</span>
                        </button>
                      ))}
                    </div>
                  )}

                  {quickResults.papers.length > 0 && (
                    <div className="quick-group">
                      <div className="quick-group__title">匹配论文与文献卷</div>
                      {quickResults.papers.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          className="quick-row"
                          onClick={() => {
                            setQuickOpen(false);
                            handleSelectPaperFromLibrary(p.id);
                          }}
                        >
                          <span className="mono quick-row__id">{p.code}</span>
                          <span className="quick-row__text">
                            {p.authors} / {p.title}
                          </span>
                          <span className="meta-chip">{p.questionCount} 题</span>
                        </button>
                      ))}
                    </div>
                  )}

                  {quickResults.qs.length === 0 && quickResults.papers.length === 0 && (
                    <p className="quick-modal__hint">没有找到匹配结果，请更换关键词重试。</p>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Shortcuts Help Modal */}
      {shortcutsOpen && (
        <div
          className="modal-scrim"
          onClick={() => setShortcutsOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="键盘快捷键速查"
        >
          <div className="shortcuts-modal" onClick={(e) => e.stopPropagation()}>
            <div className="tip-popover__head">
              <strong>键盘快捷键速查</strong>
              <button
                type="button"
                className="icon-btn icon-btn--xs"
                aria-label="关闭快捷键帮助"
                onClick={() => setShortcutsOpen(false)}
              >
                <X size={15} aria-hidden="true" />
              </button>
            </div>
            <div className="shortcuts-list">
              <div className="shortcuts-row">
                <span>单选 / 多选快速作答</span>
                <kbd className="kbd mono">A – D / 1 – 4</kbd>
              </div>
              <div className="shortcuts-row">
                <span>切换上一题 / 下一题</span>
                <kbd className="kbd mono">← / →</kbd>
              </div>
              <div className="shortcuts-row">
                <span>全局搜索题目与全部套卷文献</span>
                <kbd className="kbd mono">Ctrl + K</kbd>
              </div>
              <div className="shortcuts-row">
                <span>打开或关闭快捷键说明</span>
                <kbd className="kbd mono">?</kbd>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* PWA Service Worker Update Toast */}
      {swWaitingWorker && (
        <div className="sw-update-toast" role="status" aria-live="polite">
          <span>发现新版本内容已就绪</span>
          <button
            type="button"
            className="btn btn--primary btn--xs"
            onClick={() => swWaitingWorker.postMessage({ type: 'SKIP_WAITING' })}
          >
            <RefreshCw size={13} aria-hidden="true" />
            <span>点击刷新</span>
          </button>
          <button
            type="button"
            className="icon-btn icon-btn--xs"
            aria-label="稍后刷新"
            onClick={() => setSwWaitingWorker(null)}
          >
            <X size={14} aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}

export default App;
